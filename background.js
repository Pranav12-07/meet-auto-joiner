import AI_BRAIN from '/utils/ai-brain.js';
import CONTEXT_ENGINE from '/utils/context.js';
import GMAIL_DISCOVERY from '/utils/gmail-discovery.js';

console.log('MeetAutoJoiner: Service Worker (Modular) initializing...');

// --- Lifecycle Handlers ---

chrome.runtime.onInstalled.addListener((details) => {
    console.log('MeetAutoJoiner: Installed / Updated:', details.reason);
    initializeExtension();
});

async function initializeExtension() {
    try {
        await ensureDefaults();
        setupAlarms();
        console.log('MeetAutoJoiner: Initialization complete.');
    } catch (e) {
        console.error('MeetAutoJoiner: Initialization failed:', e);
    }
}

chrome.runtime.onStartup.addListener(() => {
    setupAlarms();
});

chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === 'checkMeetings') {
        runCoreProcess();
    }
});

chrome.idle.onStateChanged.addListener((state) => {
    chrome.storage.local.set({ lastIdleState: state });
});

// --- Core Logic ---

async function ensureDefaults() {
    const defaults = {
        autoJoinMode: true,
        killSwitchActive: false,
        politeStatusMode: true,
        safeMode: false,
        meetings: []
    };
    const current = await chrome.storage.local.get(Object.keys(defaults));
    const toSet = {};
    for (const key in defaults) {
        if (current[key] === undefined) toSet[key] = defaults[key];
    }
    if (Object.keys(toSet).length > 0) {
        await chrome.storage.local.set(toSet);
    }
}

function setupAlarms() {
    chrome.alarms.get('checkMeetings', (alarm) => {
        if (!alarm) {
            chrome.alarms.create('checkMeetings', { periodInMinutes: 1 });
        }
    });
}

let isProcessing = false;

async function runCoreProcess(forceScan = false) {
    if (isProcessing) return;
    isProcessing = true;
    try {
        const { meetings, autoJoinMode, lastIdleState, killSwitchActive, lastGmailScan } = await chrome.storage.local.get(['meetings', 'autoJoinMode', 'lastIdleState', 'killSwitchActive', 'lastGmailScan']);

        if (killSwitchActive) {
            isProcessing = false;
            return;
        }

        const now = Date.now();
        let changed = false;

        // Sync Gmail
        const lastScanTime = lastGmailScan || 0;
        let currentMeetings = meetings || [];
        let scanError = null;

        const stats = {
            scanned: 0,
            found: 0
        };

        if (forceScan || !lastScanTime || (now - lastScanTime > 600000)) {
            console.log('MeetAutoJoiner: Triggering Gmail scan...');
            const scanResult = await GMAIL_DISCOVERY.scan();
            const discovered = scanResult.meetings || [];
            scanError = scanResult.error;

            stats.scanned = scanResult.scanCount || 0;
            stats.found = discovered.length;

            if (discovered.length > 0) {
                const hadNew = await processNewDiscoveries(discovered);
                if (hadNew) {
                    changed = true;
                    // Refresh our local list so we don't overwrite the new discoveries later
                    const refreshed = await chrome.storage.local.get(['meetings']);
                    currentMeetings = refreshed.meetings || [];

                    // NEW: Notify the user that something happened
                    notifySyncSuccess(discovered.length);
                }
            }
            if (!scanError) {
                await chrome.storage.local.set({ lastGmailScan: now });
            }

            if (forceScan) {
                isProcessing = false;
                return stats;
            }
        }

        if (scanError) {
            isProcessing = false;
            throw new Error(scanError);
        }

        if (currentMeetings.length === 0) {
            isProcessing = false;
            return;
        }

        const updatedMeetings = currentMeetings.map(m => ({
            ...m,
            time: typeof m.time === 'number' ? m.time : new Date(m.time).getTime()
        }));

        // Collision Resolver
        const dueMeetings = updatedMeetings.filter(m => !m.joined && now >= (m.time - 60000) && now <= (m.time + 600000));
        if (dueMeetings.length > 1) {
            dueMeetings.sort((a, b) => (b.priority || 0) - (a.priority || 0));
            const winner = dueMeetings[0];
            dueMeetings.slice(1).forEach(m => {
                const meetingInMaint = updatedMeetings.find(um => um.id === m.id);
                if (meetingInMaint && !meetingInMaint.joined) {
                    meetingInMaint.joined = true;
                    meetingInMaint.status = 'Skipped (Collision)';
                    changed = true;
                }
            });
        }

        for (let i = 0; i < updatedMeetings.length; i++) {
            const meeting = updatedMeetings[i];
            const meetingTime = meeting.time;

            if (isNaN(meetingTime)) {
                updatedMeetings[i].time = Date.now();
                continue;
            }

            const priority = meeting.priority || 50;
            let startOffset = 0; // Exactly at the system time

            const isWindowOpen = now >= (meetingTime + startOffset) && now <= (meetingTime + 600000);

            if (!meeting.joined && isWindowOpen) {
                const isIdle = lastIdleState === 'idle' || lastIdleState === 'locked';
                const isDeepWork = await CONTEXT_ENGINE.isDeepWorkSession();
                const isSafeMode = await CONTEXT_ENGINE.isSafeModeActive();

                let shouldJoin = autoJoinMode !== false;
                if (isSafeMode) shouldJoin = false;
                if (isDeepWork && priority < 70) {
                    shouldJoin = false;
                }
                if (isIdle) shouldJoin = true;
                if (priority >= 90) shouldJoin = true;

                if (shouldJoin) {
                    const approvalUrl = chrome.runtime.getURL(`approval/approval.html?url=${encodeURIComponent(meeting.url)}&title=${encodeURIComponent(meeting.title || 'Meeting')}`);
                    const tabCreated = await openMeetingTab(approvalUrl);
                    if (tabCreated) {
                        meeting.joined = true;
                        changed = true;
                        notifyUser(meeting.title || 'Meeting');

                        // Adaptive Learning
                        const { joinsHistory } = await chrome.storage.local.get(['joinsHistory']);
                        const history = joinsHistory || {};
                        const title = (meeting.title || 'Untitled').toLowerCase();
                        history[title] = (history[title] || 0) + 1;
                        await chrome.storage.local.set({ joinsHistory: history });
                    }
                }
            }
        }

        if (changed) {
            await chrome.storage.local.set({ meetings: updatedMeetings });
        }
    } catch (e) {
        console.error('MeetAutoJoiner: Core loop error:', e);
    } finally {
        isProcessing = false;
    }
}

function openMeetingTab(url) {
    return new Promise((resolve) => {
        chrome.tabs.create({ url, active: true }, (tab) => {
            if (chrome.runtime.lastError) {
                console.error('MeetAutoJoiner: Failed to open meeting tab:', chrome.runtime.lastError.message);
                resolve(false);
            } else {
                resolve(true);
            }
        });
    });
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'closeTab' && sender.tab) {
        chrome.tabs.remove(sender.tab.id);
        return;
    }
    if (request.action === 'triggerGmailScan') {
        if (request.demoData) {
            processNewDiscoveries(request.demoData.map(d => ({
                ...d,
                id: 'demo_' + Date.now(),
                time: Date.now() + 600000,
                status: 'pending'
            }))).then(() => sendResponse({ success: true }));
        } else {
            runCoreProcess(true).then((stats) => {
                sendResponse({ success: true, stats: stats });
            }).catch(e => {
                sendResponse({ success: false, error: e.message });
            });
        }
        return true;
    }
    if (request.action === 'repairConnection') {
        GMAIL_DISCOVERY.repairConnection().then(res => {
            sendResponse({ success: !res.error, error: res.error });
        }).catch(err => {
            sendResponse({ success: false, error: err.message });
        });
        return true;
    }
});

async function processNewDiscoveries(discovered) {
    const { meetings } = await chrome.storage.local.get(['meetings']);
    const current = meetings || [];
    let addedCount = 0;
    const now = Date.now();

    for (const d of discovered) {
        // Skip expired meetings (where time is more than 30 mins in the past)
        if (d.time < now - 1800000) {
            continue;
        }

        // De-duplicate based on URL and Time (30-min window for same URL)
        const isDuplicate = current.some(m => {
            const sameUrl = m.url === d.url;
            const timeDiff = Math.abs((m.time || 0) - (d.time || 0));
            return sameUrl && timeDiff < 1800000; // 30 mins
        });

        if (!isDuplicate) {
            const analyzed = await AI_BRAIN.computePriority(d);

            // AUTOMATION: If it's a confirmed/accepted invite from Gmail, 
            // skip the 'Review Required' and go straight to the active schedule.
            analyzed.status = d.isAccepted ? 'accepted' : 'pending';

            current.push(analyzed);
            addedCount++;
        }
    }

    if (addedCount > 0) {
        await chrome.storage.local.set({ meetings: current });
        return true;
    }
    return false;
}

function notifyUser(title) {
    chrome.notifications.create('joined_' + Date.now(), {
        type: 'basic',
        iconUrl: 'assets/icon128.png',
        title: 'Meeting Joined Successfully',
        message: `MeetAutoJoiner has entered: ${title}`,
        priority: 2
    });
}

function notifySyncSuccess(count) {
    chrome.notifications.create('sync_' + Date.now(), {
        type: 'basic',
        iconUrl: 'assets/icon128.png',
        title: 'Gmail Discovery Ready',
        message: `Identified ${count} meetings. Accepted invites were scheduled automatically.`,
        priority: 1
    });
}
