import AI_BRAIN from '/utils/ai-brain.js';
import GMAIL_DISCOVERY from '/utils/gmail-discovery.js';

document.addEventListener('DOMContentLoaded', async () => {
    // Selectors
    const list = document.getElementById('meeting-list');
    const emptyState = document.getElementById('empty-state');
    const addBtn = document.getElementById('addBtn');
    const addModal = document.getElementById('addModal');
    const saveBtn = document.getElementById('saveBtn');
    const cancelBtn = document.getElementById('cancelBtn');
    const navItems = Array.from(document.querySelectorAll('.nav-item'));
    const views = Array.from(document.querySelectorAll('.view'));
    const historyList = document.getElementById('history-list');
    const historyEmpty = document.getElementById('history-empty');
    const autoJoinToggle = document.getElementById('setting-auto-join');
    const saveSettingsBtn = document.getElementById('saveSettingsBtn');
    const killSwitch = document.getElementById('killSwitch');
    const statHours = document.getElementById('stat-hours');
    const statCount = document.getElementById('stat-count');
    const nextCounter = document.getElementById('next-meeting-countdown');

    // --- Navigation ---
    function switchSection(sectionId) {
        console.log('MeetAutoJoiner: Switching to section ->', sectionId);

        views.forEach(v => {
            if (v) {
                v.style.display = 'none';
                v.style.opacity = '0';
                v.style.transform = 'translateY(10px)';
            }
        });
        navItems.forEach(n => { if (n) n.classList.remove('active'); });

        const targetView = document.getElementById(`view-${sectionId}`);
        if (targetView) {
            targetView.style.display = 'block';
            requestAnimationFrame(() => {
                targetView.style.opacity = '1';
                targetView.style.transform = 'translateY(0)';
            });
        } else {
            console.error('MeetAutoJoiner: Target view not found ->', sectionId);
        }

        const targetNav = document.getElementById(`nav-${sectionId}`);
        if (targetNav) targetNav.classList.add('active');

        // Load specific data when switching
        try {
            if (sectionId === 'history') loadHistory();
            if (sectionId === 'settings') loadSettings();
            if (sectionId === 'meetings') loadMeetings();
            if (sectionId === 'timeline') loadTimeline();
            if (sectionId === 'analytics') loadAnalytics();
        } catch (e) {
            console.error('MeetAutoJoiner: Internal Switch Error:', e);
        }
    }

    navItems.forEach(item => {
        item.onclick = (e) => {
            e.preventDefault();
            const section = item.id.replace('nav-', '');
            switchSection(section);
        };
    });

    // --- Core Data Loading ---
    async function loadMeetings() {
        try {
            const { meetings } = await chrome.storage.local.get(['meetings']);
            const now = Date.now();

            // Separate pending from accepted
            const allMeetings = meetings || [];
            const pending = allMeetings.filter(m => m.status === 'pending');
            const accepted = allMeetings.filter(m => m.status !== 'pending' && !m.joined && m.time >= (now - 7200000));

            // 1. Handle Pending Approvals
            const approvalContainer = document.getElementById('approval-container');
            const pendingList = document.getElementById('pending-list');
            const pendingCountBadge = document.getElementById('pending-count-badge');

            if (pending.length > 0) {
                approvalContainer.style.display = 'block';
                pendingCountBadge.textContent = pending.length;
                pendingList.innerHTML = '';

                pending.forEach(meeting => {
                    const li = document.createElement('li');
                    li.className = 'meeting-item';
                    li.style.background = 'rgba(255, 255, 255, 0.05)';
                    li.style.border = '1px solid var(--primary)';


                    const time = new Date(meeting.time).toLocaleString([], {
                        month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
                    });

                    li.innerHTML = `
                        <div class="meeting-info">
                            <h3 style="color: var(--primary-light);">✨ ${meeting.title || 'New Discovery'}</h3>
                            <p>${time} | From: ${meeting.organizer || 'Unknown'}</p>
                        </div>
                        <div style="display: flex; gap: 10px;">
                            <button class="btn approve-btn" data-id="${meeting.id}" style="background: var(--accent); padding: 0.6rem 1.2rem; font-size: 0.8rem;">Accept</button>
                            <button class="btn-secondary reject-btn" data-id="${meeting.id}" style="padding: 0.6rem 1.2rem; font-size: 0.8rem; border: 1px solid var(--danger); color: var(--danger); background: transparent;">Ignore</button>
                        </div>
                    `;
                    pendingList.appendChild(li);
                });

                document.querySelectorAll('.approve-btn').forEach(btn => {
                    btn.onclick = async () => {
                        const id = btn.getAttribute('data-id');
                        const { meetings: cur } = await chrome.storage.local.get(['meetings']);
                        const updated = cur.map(m => m.id === id ? { ...m, status: 'accepted' } : m);
                        await chrome.storage.local.set({ meetings: updated });
                        loadMeetings();
                    };
                });

                document.querySelectorAll('.reject-btn').forEach(btn => {
                    btn.onclick = async () => {
                        const id = btn.getAttribute('data-id');
                        const { meetings: cur } = await chrome.storage.local.get(['meetings']);
                        const filtered = cur.filter(m => m.id !== id);
                        await chrome.storage.local.set({ meetings: filtered });
                        loadMeetings();
                    };
                });
            } else {
                approvalContainer.style.display = 'none';
            }

            // 2. Handle Accepted Agenda
            const upcoming = accepted;
            list.innerHTML = '';
            if (upcoming.length === 0) {
                emptyState.style.display = 'block';
            } else {
                emptyState.style.display = 'none';
                // 3. Populate Scheduler Board
                const zoneToday = document.getElementById('zone-today');
                const zoneTomorrow = document.getElementById('zone-tomorrow');
                const zoneAuto = document.getElementById('zone-auto');

                // Clear board
                if (zoneToday) zoneToday.innerHTML = '';
                if (zoneTomorrow) zoneTomorrow.innerHTML = '';
                if (zoneAuto) zoneAuto.innerHTML = '';

                upcoming.forEach(meeting => {
                    const li = document.createElement('li');
                    li.className = 'meeting-item';
                    li.setAttribute('data-id', meeting.id);
                    li.setAttribute('draggable', 'true');

                    const mTime = new Date(meeting.time);
                    const timeStr = mTime.toLocaleString([], {
                        weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
                    });

                    let platformIcon = '📅';
                    if (meeting.url.includes('meet.google.com')) platformIcon = '📹';
                    if (meeting.url.includes('zoom.us')) platformIcon = '🔵';
                    if (meeting.url.includes('teams.microsoft.com')) platformIcon = '🟣';

                    li.innerHTML = `
                        <div class="meeting-info" style="cursor: pointer;">
                            <h3 style="display: flex; align-items: center; gap: 10px; font-size: 1.1rem;">
                                <span>${platformIcon}</span>
                                ${meeting.title || 'Untitled'}
                            </h3>
                            <p style="font-size: 0.85rem; opacity: 0.7;">${timeStr}</p>
                            <div class="meeting-countdown" data-time="${meeting.time}" style="font-family: monospace; font-size: 0.9rem; font-weight: 800; color: var(--accent); margin-top: 8px;">
                                Calculating...
                            </div>
                        </div>
                        <div style="display: flex; align-items: center; gap: 10px;">
                            <span class="ai-badge" style="font-size: 0.6rem; padding: 0.3rem 0.6rem;">${meeting.decision || 'PENDING'}</span>
                            <button class="delete-btn" data-id="${meeting.id}" style="padding: 0.4rem 0.8rem; font-size: 0.7rem;">×</button>
                        </div>
                    `;

                    const infoDiv = li.querySelector('.meeting-info');
                    if (infoDiv) {
                        infoDiv.onclick = (e) => {
                            // Don't trigger link if clicking specifically on the countdown or buttons
                            if (!e.target.classList.contains('delete-btn')) {
                                window.open(meeting.url, '_blank');
                            }
                        };
                    }

                    // Main Agenda List
                    list.appendChild(li);

                    // Clone for Board (a node can only have one parent)
                    const card = li.cloneNode(true);
                    card.classList.add('board-card');
                    card.style.padding = '1rem';
                    card.style.marginBottom = '1rem';
                    card.style.cursor = 'grab';

                    // Re-bind click for cloned nodes
                    const cardInfoDiv = card.querySelector('.meeting-info');
                    if (cardInfoDiv) {
                        cardInfoDiv.onclick = (e) => {
                            if (!e.target.classList.contains('delete-btn')) {
                                window.open(meeting.url, '_blank');
                            }
                        };
                    }

                    // Re-bind click/drag for cloned nodes
                    card.ondragstart = (e) => e.dataTransfer.setData('text', meeting.id);
                    const del = card.querySelector('.delete-btn');
                    if (del) {
                        del.onclick = async () => {
                            const { meetings: cur } = await chrome.storage.local.get(['meetings']);
                            await chrome.storage.local.set({ meetings: (cur || []).filter(m => m.id !== meeting.id) });
                            loadMeetings();
                        };
                    }

                    // Sort into Board Columns
                    const isToday = mTime.toDateString() === new Date().toDateString();
                    const isTomorrow = mTime.toDateString() === new Date(Date.now() + 86400000).toDateString();
                    const isAuto = meeting.priority >= 90 || meeting.decision === 'MUST JOIN';

                    if (isAuto && zoneAuto) zoneAuto.appendChild(card);
                    else if (isToday && zoneToday) zoneToday.appendChild(card);
                    else if (isTomorrow && zoneTomorrow) zoneTomorrow.appendChild(card);
                });

                document.querySelectorAll('.delete-btn').forEach(btn => {
                    btn.onclick = async () => {
                        const id = btn.getAttribute('data-id');
                        const { meetings: cur } = await chrome.storage.local.get(['meetings']);
                        await chrome.storage.local.set({ meetings: (cur || []).filter(m => m.id !== id) });
                        loadMeetings();
                    };
                });
                setupDragAndDrop();
            }
        } catch (e) {
            console.error('Load Error:', e);
            if (list) list.innerHTML = `<li style="padding: 1rem; color: var(--danger);">Error loading meetings: ${e.message}</li>`;
        }
    }

    async function loadHistory() {
        const { meetings } = await chrome.storage.local.get(['meetings']);
        const now = Date.now();
        const past = (meetings || []).filter(m => m.joined === true || m.time < now);
        historyList.innerHTML = '';
        if (past.length === 0) historyEmpty.style.display = 'block';
        else {
            historyEmpty.style.display = 'none';
            past.sort((a, b) => b.time - a.time).forEach((m, idx) => {
                const li = document.createElement('li');
                li.className = 'meeting-item';
                li.innerHTML = `
                    <div class="meeting-info">
                        <h3>${m.title}</h3>
                        <p>${new Date(m.time).toLocaleString()}</p>
                    </div>
                    <span class="status-badge ${m.joined ? 'status-joined' : 'status-upcoming'}" style="background: ${m.joined ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)'}; color: ${m.joined ? 'var(--accent)' : 'var(--danger)'}; border: 1px solid ${m.joined ? 'rgba(16, 185, 129, 0.2)' : 'rgba(239, 68, 68, 0.2)'};">
                        ${m.joined ? 'Joined' : 'Missed/Skipped'}
                    </span>`;
                historyList.appendChild(li);
            });
        }
    }

    // --- AI & Analytics ---
    async function loadAnalytics() {
        const { meetings } = await chrome.storage.local.get(['meetings']);
        const all = meetings || [];
        const joined = all.filter(m => m.joined).length;
        if (statCount) statCount.textContent = joined;
        if (statHours) statHours.textContent = (joined * 0.5).toFixed(1);
    }

    async function loadTimeline() {
        const { meetings } = await chrome.storage.local.get(['meetings']);
        const container = document.getElementById('timeline-viz');
        container.innerHTML = '';
        const now = Date.now();
        const upcoming = (meetings || []).filter(m => m.time > now - 3600000 && m.time < now + 86400000);

        upcoming.sort((a, b) => a.time - b.time).forEach((m, idx) => {
            const el = document.createElement('div');
            el.className = 'timeline-item';
            el.style.opacity = '0';
            el.style.transform = 'translateY(10px)';
            el.style.transition = `all 0.4s ease ${idx * 0.1}s`;

            el.innerHTML = `
                <div class="timeline-dot" style="width: 12px; height: 12px; background: var(--primary-light); border-radius: 50%; box-shadow: 0 0 10px var(--primary);"></div>
                <div class="card" style="padding: 1rem 1.5rem; margin-left: 2rem; background: rgba(255,255,255,0.03); margin-bottom: 1rem;">
                    <b style="color: var(--primary-light); font-size: 1.1rem; letter-spacing: 0.05em;">
                        ${new Date(m.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </b>
                    <div style="margin-top: 0.25rem; font-weight: 600;">${m.title}</div>
                </div>`;
            container.appendChild(el);
            setTimeout(() => {
                el.style.opacity = '1';
                el.style.transform = 'translateY(0)';
            }, 10);
        });
    }

    // --- Actions ---
    addBtn.onclick = () => addModal.style.display = 'block';
    cancelBtn.onclick = () => addModal.style.display = 'none';
    saveBtn.onclick = async () => {
        const url = document.getElementById('meetUrl').value.trim();
        const title = document.getElementById('meetTitle').value.trim();
        const time = document.getElementById('meetTime').value;
        if (!url || !time) return alert('Fill required fields');

        const meetingData = await AI_BRAIN.computePriority({ url, title, time: new Date(time).getTime() });
        const newMeeting = {
            id: 'm_' + Date.now(), url, title, time: new Date(time).getTime(),
            joined: false, priority: meetingData.priority,
            decision: meetingData.decision, aiReason: meetingData.aiReason
        };
        const { meetings } = await chrome.storage.local.get(['meetings']);
        await chrome.storage.local.set({ meetings: [...(meetings || []), newMeeting] });
        addModal.style.display = 'none';
        loadMeetings();
    };

    // --- Kill Switch ---
    async function updateKillSwitchUI() {
        const { killSwitchActive } = await chrome.storage.local.get(['killSwitchActive']);
        killSwitch.classList.toggle('active', !!killSwitchActive);
        killSwitch.innerHTML = killSwitchActive ? '⚡ SYSTEM PAUSED' : '<span class="pulse"></span> 🛑 KILL ALL';
    }
    killSwitch.onclick = async () => {
        const { killSwitchActive } = await chrome.storage.local.get(['killSwitchActive']);
        await chrome.storage.local.set({ killSwitchActive: !killSwitchActive });
        updateKillSwitchUI();
    };

    // --- Drag & Drop ---
    function setupDragAndDrop() {
        const items = document.querySelectorAll('.meeting-item, .board-card');
        const zones = document.querySelectorAll('.drop-zone');

        items.forEach(it => {
            it.setAttribute('draggable', 'true');
            it.ondragstart = (e) => {
                e.dataTransfer.setData('text', it.getAttribute('data-id'));
                it.style.opacity = '0.5';
            };
            it.ondragend = () => it.style.opacity = '1';
        });

        zones.forEach(z => {
            z.ondragover = (e) => {
                e.preventDefault();
                z.style.background = 'rgba(99, 102, 241, 0.1)';
                z.style.border = '1px dashed var(--primary)';
            };
            z.ondragleave = () => {
                z.style.background = '';
                z.style.border = '';
            };
            z.ondrop = async (e) => {
                e.preventDefault();
                z.style.background = '';
                z.style.border = '';

                const id = e.dataTransfer.getData('text');
                const { meetings } = await chrome.storage.local.get(['meetings']);
                const m = (meetings || []).find(x => x.id === id);

                if (m) {
                    console.log(`MeetAutoJoiner: Dropped ${id} into ${z.id}`);

                    if (z.id === 'zone-auto') {
                        m.priority = 100;
                    } else if (z.id === 'zone-today') {
                        m.priority = 75;
                        const date = new Date(m.time);
                        const today = new Date();
                        date.setFullYear(today.getFullYear(), today.getMonth(), today.getDate());
                        m.time = date.getTime();
                    } else if (z.id === 'zone-tomorrow') {
                        m.priority = 75;
                        const date = new Date(m.time);
                        const tomorrow = new Date(Date.now() + 86400000);
                        date.setFullYear(tomorrow.getFullYear(), tomorrow.getMonth(), tomorrow.getDate());
                        m.time = date.getTime();
                    }

                    // Recalculate AI decision for the updated priority
                    const updated = await AI_BRAIN.computePriority(m);
                    const index = meetings.findIndex(x => x.id === id);
                    meetings[index] = updated;

                    await chrome.storage.local.set({ meetings });
                    loadMeetings();
                }
            };
        });
    }

    async function loadSettings() {
        console.log('MeetAutoJoiner: Loading Settings state...');
        const { autoJoinMode, politeStatusMode, safeMode } = await chrome.storage.local.get(['autoJoinMode', 'politeStatusMode', 'safeMode']);

        if (autoJoinToggle) autoJoinToggle.checked = autoJoinMode !== false;

        const politeToggle = document.getElementById('setting-polite-status');
        const safeToggle = document.getElementById('setting-safe-mode');
        if (politeToggle) politeToggle.checked = politeStatusMode !== false;
        if (safeToggle) safeToggle.checked = !!safeMode;

        updateSyncStatus();
    }

    async function updateSyncStatus() {
        const result = await GMAIL_DISCOVERY.getAuthToken(false);
        const { lastGmailScan } = await chrome.storage.local.get(['lastGmailScan']);
        const token = result?.token;

        const indicator = document.getElementById('sync-status-indicator');
        const connectBtn = document.getElementById('connectGmailBtn');
        const sidebarConnectBtn = document.getElementById('sidebarConnectBtn');
        const lastSyncLabel = document.getElementById('last-sync-time');
        const sidebarSyncLabel = document.getElementById('last-sync-sidebar');
        const profileSection = document.getElementById('user-profile');
        const userName = document.getElementById('user-name');
        const userEmail = document.getElementById('user-email');
        const userAvatar = document.getElementById('user-avatar');

        // HOISTED: Available to both connected and disconnected branches
        const triggerLogin = async () => {
            console.log('MeetAutoJoiner: Triggering Interactive Login...');
            if (indicator) {
                indicator.textContent = '🔄 LOGIN...';
            }
            try {
                const loginResult = await GMAIL_DISCOVERY.getAuthToken(true);

                if (loginResult && loginResult.token) {
                    console.log('MeetAutoJoiner: Login Successful, triggering initial scan.');
                    if (indicator) {
                        indicator.textContent = '🔄 SYNCING...';
                        indicator.style.color = 'var(--primary-light)';
                    }
                    const response = await chrome.runtime.sendMessage({ action: 'triggerGmailScan' });
                    await updateSyncStatus();
                    if (response && response.success) {
                        await loadMeetings();
                    }
                } else {
                    const errMsg = loginResult?.error || 'Unknown Error';
                    console.error('MeetAutoJoiner: Login Failed ->', errMsg);
                    if (indicator) {
                        indicator.textContent = '❌ FAILED';
                    }

                    // The "Friendly" Advanced Guide requested by USER
                    const troubleshootingMsg = `
Hey! It looks like you've reached the Google security screen. 👋

Don't worry, this is totally normal for apps in development! Here is the friendly way to skip it:

1️⃣  Click the "Advanced" link on the left of that Google page.
2️⃣  Click "Go to MeetAutoJoiner (unsafe)" at the very bottom.
3️⃣  Check the boxes for Gmail permission and click "Continue".

If you seeing a blank error, double check that your Extension ID (${chrome.runtime.id}) is whitelisted in your Google Cloud Console!
                    `.trim();

                    alert(troubleshootingMsg);
                }
            } catch (err) {
                console.error('MeetAutoJoiner: Critical Login Error:', err);
                alert(`Login Error: ${err.message}`);
            }
        };

        if (lastSyncLabel && lastGmailScan) {
            const minsAgo = Math.floor((Date.now() - lastGmailScan) / 60000);
            const timeText = `Last Sync: ${minsAgo === 0 ? 'Just now' : minsAgo + 'm ago'}`;
            lastSyncLabel.textContent = timeText;
            if (sidebarSyncLabel) sidebarSyncLabel.textContent = timeText;
        }

        if (token) {
            // Load Profile Info
            if (profileSection && profileSection.style.display === 'none') {
                GMAIL_DISCOVERY.getUserProfile().then(profile => {
                    if (profile && profile.email) {
                        profileSection.style.display = 'block';
                        userName.textContent = profile.name || 'User';
                        userEmail.textContent = profile.email;
                        userAvatar.src = profile.picture || '';
                    }
                });
            }

            // --- Debug / Setup Helper ---
            const debugInfo = document.getElementById('debug-extension-id');
            if (debugInfo) {
                debugInfo.textContent = chrome.runtime.id;
            }

            if (indicator) {
                indicator.textContent = 'CONNECTED';
                indicator.style.color = 'var(--accent)';
            }
            if (sidebarConnectBtn) sidebarConnectBtn.style.display = 'none';
            if (connectBtn) {
                const helper = document.getElementById('setup-helper-note');
                if (helper) helper.style.display = 'none';

                connectBtn.textContent = '🚀 Sync & Fix Engine';
                connectBtn.disabled = false;
                connectBtn.style.opacity = '1';

                const oldRepair = document.getElementById('repair-link-btn');
                if (oldRepair) oldRepair.remove();

                connectBtn.onclick = async () => {
                    const originalText = connectBtn.textContent;
                    connectBtn.textContent = '⚡ Running Deep Scan...';
                    connectBtn.disabled = true;
                    connectBtn.style.opacity = '0.7';

                    const logIndicator = document.getElementById('last-sync-time');
                    const setLog = (msg) => { if (logIndicator) logIndicator.textContent = msg; };

                    try {
                        setLog('Step 1/3: Checking Connection...');
                        // UI-LEVEL REPAIR: Force interactive login here in the dashboard script
                        // This ensures the Google popup is not blocked by background context
                        const repairResult = await GMAIL_DISCOVERY.repairConnection();

                        if (repairResult && repairResult.token) {
                            setLog('Step 2/3: Searching Gmail (Last 7 Days)...');
                            const response = await chrome.runtime.sendMessage({ action: 'triggerGmailScan' });

                            if (response && response.success) {
                                const stats = response.stats || { scanned: 0, found: 0 };
                                connectBtn.textContent = '✨ Sync Complete';
                                connectBtn.style.background = 'var(--accent)';

                                if (stats.scanned === 0) {
                                    setLog('Last Sync: NO EMAILS FOUND. Check your query or Gmail.');
                                } else if (stats.found === 0) {
                                    setLog(`Last Sync: SCANNED ${stats.scanned} EMAILS. NO LINKS FOUND.`);
                                } else {
                                    setLog(`Last Sync: SUCCESS (Scanned ${stats.scanned} emails, found ${stats.found} meetings)`);
                                }

                                await loadMeetings();
                            } else {
                                throw new Error(response?.error || 'Scan Phase Failed');
                            }
                        } else {
                            throw new Error(repairResult?.error || 'Auth Canceled');
                        }
                    } catch (e) {
                        console.error('Manual Sync Failed:', e);
                        setLog(`❌ Sync Issue: ${e.message}`);
                        connectBtn.textContent = '❌ Try Again';
                        connectBtn.style.background = 'var(--danger)';

                        if (e.message.includes('403') || e.message.includes('access_denied')) {
                            alert('🔒 ACCESS DENIED: Ensure "Gmail API" is enabled in your Google Cloud Console for project 843532543751');
                        }
                    }

                    setTimeout(() => {
                        connectBtn.textContent = '🚀 Sync & Fix Engine';
                        connectBtn.style.background = 'var(--primary)';
                        connectBtn.disabled = false;
                        connectBtn.style.opacity = '1';
                    }, 4000);
                };
            }
        } else {
            if (profileSection) profileSection.style.display = 'none';
            if (indicator) {
                indicator.textContent = 'DISCONNECTED';
                indicator.style.color = 'var(--danger)';
            }
            if (sidebarConnectBtn) {
                sidebarConnectBtn.style.display = 'block';
                sidebarConnectBtn.onclick = triggerLogin;
            }
            if (connectBtn) {
                const helper = document.getElementById('setup-helper-note');
                if (helper) helper.style.display = 'block';
                connectBtn.textContent = 'Link Account';
                connectBtn.disabled = false;
                connectBtn.style.opacity = '1';
                connectBtn.onclick = triggerLogin;
            }
        }
    }

    async function repairConnection() {
        const btn = document.getElementById('repair-link-btn') || document.getElementById('sync-now-btn');
        const originalText = btn.textContent;
        btn.textContent = '🛠️ Repairing...';
        btn.disabled = true;

        try {
            const response = await chrome.runtime.sendMessage({ action: 'repairConnection' });
            if (response && response.success) {
                btn.textContent = '✅ Connection Fixed';
                btn.style.background = 'var(--accent)';
                setTimeout(() => {
                    btn.textContent = originalText;
                    btn.disabled = false;
                    btn.style.background = '';
                }, 2000);
                await loadMeetings();
            } else {
                alert(`Repair Failed: ${response?.error || 'Unknown Error'}`);
                btn.textContent = originalText;
                btn.disabled = false;
            }
        } catch (e) {
            console.error('Repair Failed:', e);
            btn.textContent = originalText;
            btn.disabled = false;
        }
    }

    // --- Developer Simulation Tool ---
    document.getElementById('simulateDiscoveryBtn').onclick = async () => {
        const demoMeetings = [
            { url: 'https://meet.google.com/demo-test-call', title: '🚀 Feature Verification Call', organizer: 'MeetAutoJoiner AI' }
        ];

        // Trigger the background processing as if they were found in Gmail
        await chrome.runtime.sendMessage({ action: 'triggerGmailScan', demoData: demoMeetings });

        alert('Simulation Sent: The AI Brain is now processing the demo meeting. Check the "Overview" section!');
        setTimeout(loadMeetings, 1000);
    };

    if (saveSettingsBtn) {
        saveSettingsBtn.onclick = async () => {
            const aj = document.getElementById('setting-auto-join');
            const pt = document.getElementById('setting-polite-status');
            const sm = document.getElementById('setting-safe-mode');

            const autoJoin = aj ? aj.checked : true;
            const polite = pt ? pt.checked : true;
            const safe = sm ? sm.checked : false;

            console.log('MeetAutoJoiner: Saving settings...', { autoJoin, polite, safe });

            await chrome.storage.local.set({
                autoJoinMode: autoJoin,
                politeStatusMode: polite,
                safeMode: safe
            });

            // Visual feedback
            const originalText = saveSettingsBtn.innerText;
            saveSettingsBtn.innerText = '✨ PREFERENCES APPLIED';
            saveSettingsBtn.style.background = 'var(--accent)';
            saveSettingsBtn.style.boxShadow = '0 0 20px var(--accent)';

            setTimeout(() => {
                saveSettingsBtn.innerText = originalText;
                saveSettingsBtn.style.background = '';
                saveSettingsBtn.style.boxShadow = '';
            }, 2500);
        };
    }

    // --- Live Watchdog Simulation ---
    function updateWatchdog() {
        const text = document.getElementById('watchdog-text');
        chrome.storage.local.get(['lastIdleState'], (res) => {
            if (res.lastIdleState === 'idle') {
                text.textContent = 'IDLE MODE: Power saving active. Monitoring invites...';
            } else {
                text.textContent = 'SYSTEM ACTIVE: Monitoring for upcoming meeting invites...';
            }
        });
    }

    async function updateCountdown() {
        // Global header countdown (Next Event)
        const { meetings } = await chrome.storage.local.get(['meetings']);
        const now = Date.now();
        const next = (meetings || []).filter(m => !m.joined && m.time > now).sort((a, b) => a.time - b.time)[0];
        if (next) {
            const diff = next.time - now;
            const h = Math.floor(diff / 3600000), m = Math.floor((diff % 3600000) / 60000), s = Math.floor((diff % 60000) / 1000);
            nextCounter.textContent = `NEXT: ${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
        } else nextCounter.textContent = 'NO UPCOMING CALLS';

        // Update all individual meeting card countdowns
        document.querySelectorAll('.meeting-countdown').forEach(el => {
            const time = parseInt(el.getAttribute('data-time'), 10);
            const diff = time - now;
            if (diff <= 0) {
                el.textContent = '⏱️ STARTING / NOW ACTIVE';
                el.style.color = 'var(--danger)';
            } else {
                const parts = [];
                const d = Math.floor(diff / 86400000);
                const h = Math.floor((diff % 86400000) / 3600000);
                const mn = Math.floor((diff % 3600000) / 60000);
                const sc = Math.floor((diff % 60000) / 1000);

                if (d > 0) parts.push(`${d}d`);
                if (h > 0 || d > 0) parts.push(`${h.toString().padStart(2, '0')}h`);
                parts.push(`${mn.toString().padStart(2, '0')}m`);
                parts.push(`${sc.toString().padStart(2, '0')}s`);

                el.textContent = `⏳ Starts in: ${parts.join(' ')}`;
                el.style.color = diff < 300000 ? '#fbbf24' : 'var(--accent)'; // Yellow if < 5 mins
            }
        });
    }

    // Initialize
    updateKillSwitchUI();
    loadAnalytics();
    loadSettings(); // <-- LOAD ALL SETTINGS IMMEDIATELY ON STARTUP
    switchSection('meetings'); // <-- DEFAULT TO OVERVIEW
    updateSyncStatus(); // Run initial status check
    setInterval(updateSyncStatus, 60000); // Periodic status refresh
    setInterval(updateCountdown, 1000); // 1-second precision tick for all countdowns
    setInterval(updateWatchdog, 15000);

});
