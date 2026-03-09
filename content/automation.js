/**
 * content/automation.js
 * MeetAutoJoiner - Universal Meeting Automation
 */

console.log('MeetAutoJoiner: Automation engine active.');

// Configuration mapping for different platforms
const PLATFORM_CONFIGS = {
    'meet.google.com': {
        name: 'Google Meet',
        muteSelectors: ['[aria-label*="microphone"]', '[aria-label*="camera"]', '[data-is-muted="false"]'],
        joinTexts: ['Join now', 'Ask to join', 'Unirse ahora', 'Pedir unirse', 'Participar agora'],
        bridgeTexts: [],
        meetingActiveSelector: '[data-meeting-title]'
    },
    'zoom.us': {
        name: 'Zoom',
        muteSelectors: ['.join-audio-container', '.video-container button', 'button[aria-label*="audio"]'],
        joinTexts: ['Join', 'Join Meeting', 'Launch Meeting', 'Join from Browser'],
        bridgeTexts: ['Join from Your Browser', 'Join from Browser', 'Having issues with Zoom Client?'],
        meetingActiveSelector: '.meeting-info-container'
    },
    'teams.microsoft.com': {
        name: 'Microsoft Teams',
        muteSelectors: ['button[data-tid="toggle-mute"]', 'button[data-tid="toggle-video"]', '[aria-label*="Mute"]'],
        joinTexts: ['Join now', 'Join'],
        bridgeTexts: ['Continue on this browser', 'Join on the web instead'],
        meetingActiveSelector: '[data-tid="calling-screen"]'
    },
    'skype.com': {
        name: 'Skype',
        muteSelectors: ['[aria-label*="Mute"]', '[aria-label*="Camera"]'],
        joinTexts: ['Join call', 'Start call', 'Join'],
        bridgeTexts: ['Join as guest', 'Join on the web'],
        meetingActiveSelector: '.calling-screen'
    },
    'webex.com': {
        name: 'WebEx',
        muteSelectors: ['[aria-label*="Mute"]', '[aria-label*="Stop video"]', 'button[title*="Mute"]'],
        joinTexts: ['Join meeting', 'Join'],
        bridgeTexts: ['Join from your browser', 'Join by browser'],
        meetingActiveSelector: '#meeting-container'
    }
};

/**
 * Detect the current platform based on the URL.
 */
function getCurrentPlatform() {
    const host = window.location.hostname;
    for (const domain in PLATFORM_CONFIGS) {
        if (host.includes(domain)) return PLATFORM_CONFIGS[domain];
    }
    return {
        name: 'Generic Meeting',
        muteSelectors: ['button[title*="Mute"]', 'button[title*="Camera"]', '[aria-label*="mute"]', '[aria-label*="camera"]'],
        joinTexts: ['Join', 'Enter', 'Participate', 'Start'],
        bridgeTexts: []
    };
}

const CONFIG = getCurrentPlatform();
console.log(`MeetAutoJoiner: Engine localized for -> ${CONFIG.name}`);

let automationActive = true;
let isMuted = false;

/**
 * Deep search function to traverse Shadow DOM.
 */
function findDeep(selector, root = document) {
    const el = root.querySelector(selector);
    if (el) return el;

    const shadows = root.querySelectorAll('*');
    for (const s of shadows) {
        if (s.shadowRoot) {
            const found = findDeep(selector, s.shadowRoot);
            if (found) return found;
        }
    }
    return null;
}

/**
 * Enhanced silence enforcement.
 */
function enforceSilence() {
    if (!automationActive && isMuted) return; // Stop if we've successfully joined and confirmed mute

    try {
        CONFIG.muteSelectors.forEach(selector => {
            const btn = findDeep(selector);
            if (btn) {
                const label = (btn.getAttribute('aria-label') || btn.innerText || '').toLowerCase();
                const isPressed = btn.getAttribute('aria-pressed') === 'true';

                // Detection logic:
                // If it's a microphone and NOT muted -> Click it
                const needsClick = (label.includes('mute') && !label.includes('unmute')) ||
                    (label.includes('turn off') && !label.includes('on')) ||
                    (isPressed === false && label.includes('microphone'));

                if (needsClick) {
                    console.log(`MeetAutoJoiner: Auto-silencing ${CONFIG.name} device...`);
                    btn.click();
                    isMuted = true;
                }
            }
        });
    } catch (e) { }
}

// Re-apply silence every 2 seconds until joined
const silenceInterval = setInterval(enforceSilence, 2000);

/**
 * Observer to detect and click join buttons.
 */
const observer = new MutationObserver((mutations) => {
    if (!automationActive) return;

    try {
        const roots = [document.body];
        document.querySelectorAll('*').forEach(el => {
            if (el.shadowRoot) roots.push(el.shadowRoot);
        });

        for (const root of roots) {
            const allElements = root.querySelectorAll('button, span, div[role="button"], a');
            for (const el of allElements) {
                const text = el.textContent.trim();

                // 1. Bypass Landing Pages
                if (CONFIG.bridgeTexts && CONFIG.bridgeTexts.some(t => text.includes(t))) {
                    console.log(`MeetAutoJoiner: Bypassing ${CONFIG.name} landing bridge...`);
                    el.click();
                    continue;
                }

                // 2. Click Join
                if (CONFIG.joinTexts.some(t => text.includes(t))) {
                    console.log(`MeetAutoJoiner: Found Join Action -> "${text}"`);
                    enforceSilence();
                    el.click();

                    // Safety double-click for tricky UIs
                    setTimeout(() => { if (automationActive) el.click(); }, 1000);

                    stopAutomation();
                    return;
                }
            }
        }
    } catch (e) {
        console.error('MeetAutoJoiner: Automation loop error:', e);
    }
});

/**
 * AI Presence: Automated polite messaging.
 */
async function sendPoliteStatus() {
    const { politeStatusMode } = await chrome.storage.local.get(['politeStatusMode']);
    if (!politeStatusMode) return;
    if (automationActive) return; // Wait until joined

    const messages = [
        "MeetAutoJoiner: I've joined automatically. Please ping me if I'm needed urgently.",
        "AI Status: Auto-joined session. Currently active.",
        "Joined via MeetAutoJoiner automation. Listening in."
    ];
    const msg = messages[Math.floor(Math.random() * messages.length)];

    console.log('MeetAutoJoiner: Preparing polite status message...');

    // Attempt logic (10 retries)
    for (let i = 0; i < 10; i++) {
        const chatBtn = findDeep('[aria-label*="chat"], .chat-button');
        if (chatBtn) {
            chatBtn.click();
            await new Promise(r => setTimeout(r, 2000));

            const input = findDeep('textarea, [role="textbox"], .chat-input');
            if (input) {
                input.focus();
                document.execCommand('insertText', false, msg);
                input.dispatchEvent(new Event('input', { bubbles: true }));

                await new Promise(r => setTimeout(r, 1000));
                const sendBtn = findDeep('[aria-label*="send"], .send-button');
                if (sendBtn) {
                    sendBtn.click();
                    console.log('MeetAutoJoiner: Status message sent.');
                    return;
                }
            }
        }
        await new Promise(r => setTimeout(r, 5000));
    }
}

/**
 * Auto-Leave logic if room is empty.
 */
let inactivityCounter = 0;
function checkRoomLiveliness() {
    if (automationActive) return;

    const participantLabel = findDeep('[aria-label*="participant"], .participant-count');
    if (participantLabel) {
        const count = parseInt(participantLabel.innerText.replace(/[^0-9]/g, '') || '0');
        if (count > 0 && count <= 1) inactivityCounter++;
        else inactivityCounter = 0;
    }

    if (inactivityCounter > 150) { // ~2.5 mins
        console.log('MeetAutoJoiner: Isolation detected. Auto-leaving room...');
        chrome.runtime.sendMessage({ action: 'closeTab' });
    }
}

setInterval(checkRoomLiveliness, 1000);
setTimeout(sendPoliteStatus, 10000);

function stopAutomation() {
    automationActive = false;
    clearInterval(silenceInterval);
    observer.disconnect();
    console.log('MeetAutoJoiner: Automation detached (Mission Complete).');
}

observer.observe(document.body, { childList: true, subtree: true });
setTimeout(stopAutomation, 600000); // 10 min hard timeout

