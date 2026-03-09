const GMAIL_DISCOVERY = {
    /**
     * Get OAuth2 Token from Chrome Identity
     */
    async getAuthToken(interactive = false) {
        return new Promise((resolve) => {
            try {
                chrome.identity.getAuthToken({ interactive }, (token) => {
                    if (chrome.runtime.lastError) {
                        const errMsg = chrome.runtime.lastError.message;
                        console.error('🔴 GMAIL OAUTH ERROR 🔴 ->', errMsg);
                        return resolve({ error: errMsg });
                    }
                    if (!token && !interactive) return resolve({ error: 'TOKEN_NOT_FOUND' });
                    if (!token) return resolve({ error: 'Google did not return a token.' });
                    resolve({ token });
                });
            } catch (e) {
                console.error('GmailDiscovery: Critical Identity Exception:', e);
                resolve({ error: e.message });
            }
        });
    },

    /**
     * Run a health check on the connection
     */
    async runDiagnostics() {
        console.group('🔍 MeetAutoJoiner: Sync Diagnostics');
        const auth = await this.getAuthToken(false);
        console.log('Token Presence:', auth.token ? '✅ ACTIVE' : '❌ MISSING');

        if (auth.token) {
            const profile = await this.getUserProfile();
            console.log('Gmail Access:', profile.email ? `✅ AUTHORIZED (${profile.email})` : '❌ DENIED');
        }
        console.groupEnd();
        return {
            authenticated: !!auth.token,
            lastError: auth.error || null
        };
    },

    /**
     * Fetch user profile info
     */
    async getUserProfile() {
        const result = await this.getAuthToken(false);
        if (!result.token) return { error: result.error };

        try {
            const response = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
                headers: { 'Authorization': `Bearer ${result.token}` }
            });
            if (!response.ok) throw new Error('UserInfo API Failed');
            return await response.json();
        } catch (e) {
            console.error('GmailDiscovery: Profile fetch failed:', e);
            return { error: e.message };
        }
    },

    /**
     * Repair connection by flushing cache
     */
    async repairConnection() {
        console.log('GmailDiscovery: Clearing cached identity tokens...');
        const current = await this.getAuthToken(false);
        if (current.token) {
            await new Promise(r => chrome.identity.removeCachedAuthToken({ token: current.token }, r));
        }
        return await this.getAuthToken(true);
    },

    /**
     * Scan for meeting links
     */
    async scan() {
        const result = await this.getAuthToken(false);
        if (!result || !result.token) {
            return { meetings: [], error: result?.error || 'TOKEN_NOT_FOUND' };
        }
        const token = result.token;

        try {
            // Greedy query - 60 days ensures we catch meetings scheduled in advance
            const query = '(meet.google.com OR zoom.us OR teams.microsoft.com OR "meeting invitation" OR "joining link" OR "vc link" OR "video call") newer_than:60d';
            console.log('GmailDiscovery: Search Query ->', query);
            const listUrl = `https://www.googleapis.com/gmail/v1/users/me/messages?q=${encodeURIComponent(query)}&maxResults=500`;

            const response = await fetch(listUrl, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (!response.ok) {
                const errData = await response.json().catch(() => ({}));
                console.error(`Sync API Error: ${response.status} - ${errData.error?.message}`);

                let diagnostic = `ERR_${response.status}`;
                if (response.status === 403) diagnostic = '403_ACCESS_DENIED';
                else if (response.status === 401) diagnostic = '401_UNAUTHORIZED';

                return { meetings: [], error: diagnostic };
            }

            const data = await response.json();
            if (!data.messages) return { meetings: [], scanCount: 0 };

            console.log(`GmailDiscovery: Fetching ${data.messages.length} messages in parallel...`);

            // SPEED OPTIMIZATION: Use Promise.all to fetch all messages at once instead of one-by-one
            const promises = data.messages.map(msg => this.fetchAndParseMessage(msg.id, token));
            const results = await Promise.all(promises);
            const discovered = results.filter(m => m !== null);

            return { meetings: discovered, scanCount: data.messages.length };
        } catch (e) {
            console.error('GmailDiscovery: Scan failed', e);
            return { meetings: [], error: e.message };
        }
    },

    /**
     * Parse single message
     */
    async fetchAndParseMessage(messageId, token) {
        try {
            // Fetch RAW format to ensure we get the absolute complete email string 
            // without relying on Gmail's potentially lossy JSON payload slicing
            const fetchUrl = `https://www.googleapis.com/gmail/v1/users/me/messages/${messageId}?format=raw`;
            const response = await fetch(fetchUrl, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (!response.ok) return null;
            const msg = await response.json();
            if (!msg.raw) return null;

            // Decode RAW Base64URL string
            const base64 = msg.raw.replace(/-/g, '+').replace(/_/g, '/');
            const binStr = atob(base64);
            const bytes = Uint8Array.from(binStr, c => c.charCodeAt(0));
            const rawEmail = new TextDecoder().decode(bytes);

            // Extract Headers manually from raw email
            const headerBlock = rawEmail.split(/\r?\n\r?\n/)[0];

            const extractHeader = (name) => {
                const regex = new RegExp(`^${name}:\\s*(.*)$`, 'im');
                const match = headerBlock.match(regex);
                return match ? match[1].trim() : '';
            };

            const rawSubject = extractHeader('Subject');
            let subject = rawSubject;
            const from = extractHeader('From') || 'Dept Office';

            // The body is everything after the first double newline
            const body = rawEmail.substring(headerBlock.length);

            // Detect confirmed status (Already accepted by user in Gmail UI)
            const isAcceptedInvite = /^(Accepted|Invitation|Confirmed|Confirmed\s+Invitation):/i.test(subject) || body.includes('PARTSTAT=ACCEPTED');

            subject = subject.replace(/^(Meeting|Invitation|Update|Accepted|Confirmed):\s*/i, '').trim();

            // Hunter patterns - Broader to catch redirects and various formats
            const patterns = [
                // Meet
                /https?:\/\/meet\.google\.com\/[a-z0-9#-]+/i,
                /https?:\/\/www\.google\.com\/url\?q=https:\/\/meet\.google\.com\/[a-z0-9#-]+/i,
                // Zoom
                /https?:\/\/[a-z0-9.]+\.zoom\.us\/(?:j|wc|my)\/[a-z0-9?=_-]+/i,
                /https?:\/\/zoom\.us\/(?:j|wc|my)\/[a-z0-9?=_-]+/i,
                // Teams
                /https?:\/\/(?:teams\.microsoft\.com|teams\.live\.com)\/l\/meetup-join\/[A-Z0-9%._\/-]+/i,
                // Other platforms
                /https?:\/\/[a-z0-9.]+\.webex\.com\/[a-z0-9.\/=?_-]+/i,
                /https?:\/\/join\.skype\.com\/[a-z0-9?=_-]+/i,
                /https?:\/\/[a-z0-9.]+\.bluejeans\.com\/[a-z0-9.\/=?_-]+/i
            ];

            let meetingUrl = null;
            for (const p of patterns) {
                const match = body.match(p);
                if (match) {
                    meetingUrl = match[0].split(/[ "'<>\n\r\t]/)[0];
                    if (meetingUrl.includes('google.com/url?q=')) {
                        const urlParams = new URLSearchParams(meetingUrl.split('?')[1]);
                        meetingUrl = urlParams.get('q');
                    }
                    if (meetingUrl) meetingUrl = meetingUrl.split(/[?#]/)[0];
                    if (meetingUrl && meetingUrl.endsWith('.')) meetingUrl = meetingUrl.slice(0, -1);
                    break;
                }
            }

            if (!meetingUrl) return null;

            // Better Timestamp Extractor - Full Body Scan
            let time = Date.now();

            // Strategy 1: Look for explicit Calendar .ics data (DTSTART)
            // DTSTART:20251125T143000Z or DTSTART;TZID=America/New_York:20251125T143000
            const dtStartMatch = body.match(/DTSTART(?:;TZID=[^:]+)?:(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)/i);
            if (dtStartMatch) {
                const [, year, month, day, hour, min, sec, isUtc] = dtStartMatch;
                let dateStr = `${year}-${month}-${day}T${hour}:${min}:${sec}${isUtc ? 'Z' : ''}`;
                const parsed = new Date(dateStr).getTime();
                if (!isNaN(parsed) && parsed > Date.now() - 1800000) {
                    time = parsed;
                }
            }

            // Strategy 2: Look for specific "When: ..." pattern (common in Google Calendar emails)
            if (time === Date.now()) {
                const whenMatch = body.match(/When:\s*(?:(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Mon|Tue|Wed|Thu|Fri|Sat|Sun)[,\s]+)?([A-Za-z]+\s+\d{1,2},?\s+\d{4},?\s+\d{1,2}:\d{2}\s*(?:AM|PM|am|pm))/i);

                if (whenMatch) {
                    const parsed = new Date(whenMatch[1].replace(/([ap]m)/i, ' $1')).getTime(); // Ensure space before AM/PM
                    if (!isNaN(parsed) && parsed > Date.now() - 1800000) time = parsed;
                }
            }

            // Strategy 3: Find generic date/time pattern in email text
            if (time === Date.now()) {
                const dates = body.match(/(?:(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),\s+)?(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d+,\s+\d{4}/i);
                const times = body.match(/\d{1,2}:\d{2}\s*(?:AM|PM|am|pm)/i);

                if (dates && times) {
                    const parsed = new Date(`${dates[0]} ${times[0]}`).getTime();
                    if (!isNaN(parsed) && parsed > Date.now() - 1800000) time = parsed;
                }
            }

            // FALLBACK: Use Google internal Date header if available
            if (time === Date.now()) {
                const internalDate = parseInt(msg.internalDate);
                if (!isNaN(internalDate) && internalDate > Date.now() - 1800000) time = internalDate + 300000;
            }

            return {
                id: 'sync_' + messageId,
                url: meetingUrl,
                title: subject,
                organizer: from,
                time: time,
                joined: false,
                source: 'Gmail Intel',
                isAccepted: isAcceptedInvite // Flag for auto-scheduling
            };
        } catch (e) { return null; }
    },

    decodeBody(payload) {
        // Keeping this for backwards compatibility if needed elsewhere,
        // but fetchAndParseMessage now uses RAW format directly.
        return '';
    }
};

export default GMAIL_DISCOVERY;

