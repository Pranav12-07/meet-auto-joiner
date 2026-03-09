const AI_BRAIN = {
    // Scoring Weights
    WEIGHTS: {
        TITLE_KEYWORD: 30,
        RECURRENCE: 15,
        TIME_PRIORITY: 10,
        PAST_JOIN_STREAK: 20
    },

    KEYWORDS: {
        HIGH: ['standup', 'sync', 'urgent', 'client', 'demo', 'pitch', 'viva', 'interview', 'onboarding'],
        MEDIUM: ['weekly', 'biweekly', 'planning', 'review', 'board', 'sprint'],
        LOW: ['hangout', 'social', 'coffee', 'optional', 'placeholder', 'break']
    },

    /**
     * Compute a priority score (0-100) for a meeting.
     */
    async computePriority(meeting) {
        let score = 40; // Baseline
        const title = (meeting.title || '').toLowerCase();
        const now = new Date(meeting.time || Date.now());
        const hour = now.getHours();

        // 1. Keyword Analysis
        this.KEYWORDS.HIGH.forEach(k => { if (title.includes(k)) score += this.WEIGHTS.TITLE_KEYWORD; });
        this.KEYWORDS.MEDIUM.forEach(k => { if (title.includes(k)) score += 15; });
        this.KEYWORDS.LOW.forEach(k => { if (title.includes(k)) score -= 25; });

        // 2. Time-of-Day Priority (Morning meetings are usually standups)
        if (hour >= 8 && hour <= 11) score += this.WEIGHTS.TIME_PRIORITY;
        if (hour >= 20) score -= 10; // Late night 

        // 3. Adaptive Learning (Streaks)
        const { joinsHistory } = await chrome.storage.local.get(['joinsHistory']);
        const history = joinsHistory || {};
        const cleanTitle = title.trim();
        if (history[cleanTitle] && history[cleanTitle] > 3) {
            score += this.WEIGHTS.PAST_JOIN_STREAK;
        }

        // 4. Platform Heuristics
        if (meeting.url.includes('teams.microsoft.com') || meeting.url.includes('zoom.us')) score += 5;

        // Normalize
        meeting.priority = Math.min(100, Math.max(0, score));
        meeting.decision = meeting.priority > 65 ? 'MUST JOIN' : (meeting.priority > 35 ? 'OPTIONAL' : 'IGNORE');
        meeting.aiReason = `Score ${meeting.priority}: ${this.explain(meeting)}`;

        return meeting;
    },

    explain(meeting) {
        if (meeting.priority > 80) return "Critical keyword and historical streak detected.";
        if (meeting.priority > 65) return "High-impact keyword or prime-time meeting.";
        if (meeting.priority < 35) return "Likely an optional, social, or late-night event.";
        return "Standard priority assigned by AI Brain.";
    }
};

export default AI_BRAIN;

