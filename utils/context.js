const CONTEXT_ENGINE = {
    // Keywords in URLs that suggest "Deep Work" vs "Passive Browsing"
    WORK_URLS: ['github.com', 'stackoverflow.com', 'jira.atlassian', 'confluence', 'figma.com', 'aws.amazon.com', 'localhost', '127.0.0.1', 'docs.google.com/document', 'gitlab.com'],
    SOCIAL_URLS: ['youtube.com', 'facebook.com', 'twitter.com', 'x.com', 'netflix.com', 'instagram.com', 'reddit.com'],

    /**
     * Determine if the user is currently in a "Deep Work" session.
     * Uses chrome.idle + URL heuristics + window focus.
     */
    async isDeepWorkSession() {
        return new Promise(async (resolve) => {
            const { lastIdleState } = await chrome.storage.local.get(['lastIdleState']);

            // 1. If user is IDLE, they aren't in deep work.
            if (lastIdleState !== 'active' && lastIdleState !== undefined) return resolve(false);

            // 2. Check active tab context
            chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
                if (tabs.length === 0) {
                    // No browser window active? Likely in IDE (VS Code, IntelliJ)
                    return resolve(true);
                }

                const activeTab = tabs[0];
                const url = (activeTab.url || '').toLowerCase();

                // 3. User is actively on a social site -> Not deep work
                if (this.SOCIAL_URLS.some(s => url.includes(s))) return resolve(false);

                // 4. User is on a developer/work site -> Boost Deep Work
                if (this.WORK_URLS.some(w => url.includes(w))) return resolve(true);

                // 5. User is on a generic site but browser is 'active' for long
                resolve(false);
            });
        });
    },

    /**
     * Check for 'Safe Mode' (Build/Deploy activity detected manually)
     */
    async isSafeModeActive() {
        const { safeMode } = await chrome.storage.local.get(['safeMode']);
        return !!safeMode;
    }
};

export default CONTEXT_ENGINE;

