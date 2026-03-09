import GMAIL_DISCOVERY from '/utils/gmail-discovery.js';

document.addEventListener('DOMContentLoaded', () => {
    const modeSwitch = document.getElementById('modeSwitch');
    const countdown = document.getElementById('countdown');
    const nextTitle = document.getElementById('nextTitle');
    const profileSection = document.getElementById('user-profile');
    const userName = document.getElementById('user-name');
    const userEmail = document.getElementById('user-email');
    const userAvatar = document.getElementById('user-avatar');

    // Load mode
    chrome.storage.local.get(['autoJoinMode', 'meetings'], (result) => {
        modeSwitch.checked = result.autoJoinMode !== false;
        updateNextMeeting(result.meetings || []);
    });

    // Load Profile
    GMAIL_DISCOVERY.getUserProfile().then(profile => {
        if (profile && profile.email) {
            profileSection.style.display = 'block';
            userName.textContent = profile.name || 'User';
            userEmail.textContent = profile.email;
            userAvatar.src = profile.picture || '';
        }
    });

    modeSwitch.onchange = () => {
        chrome.storage.local.set({ autoJoinMode: modeSwitch.checked });
    };

    chrome.storage.onChanged.addListener((changes) => {
        if (changes.meetings || changes.autoJoinMode) {
            chrome.storage.local.get(['autoJoinMode', 'meetings'], (result) => {
                modeSwitch.checked = result.autoJoinMode !== false;
                updateNextMeeting(result.meetings || []);
            });
        }
    });

    let currentInterval = null;

    function updateNextMeeting(meetings) {
        if (currentInterval) clearInterval(currentInterval);

        const upcoming = meetings
            .map(m => ({ ...m, timestamp: typeof m.time === 'number' ? m.time : new Date(m.time).getTime() }))
            .filter(m => !m.joined && m.timestamp > Date.now())
            .sort((a, b) => a.timestamp - b.timestamp);

        if (upcoming.length > 0) {
            const next = upcoming[0];
            nextTitle.textContent = next.title || 'Meeting';

            currentInterval = setInterval(() => {
                const diff = next.timestamp - Date.now();
                if (diff <= 0) {
                    clearInterval(currentInterval);
                    countdown.textContent = "JOINING...";
                } else {
                    const h = Math.floor(diff / 3600000);
                    const m = Math.floor((diff % 3600000) / 60000);
                    const s = Math.floor((diff % 60000) / 1000);
                    countdown.textContent = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
                }
            }, 1000);
        } else {
            nextTitle.textContent = "No upcoming meetings";
            countdown.textContent = "--:--:--";
        }
    }
});
