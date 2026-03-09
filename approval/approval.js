const urlParams = new URLSearchParams(window.location.search);
const targetUrl = urlParams.get('url');
const title = urlParams.get('title');
document.getElementById('title').textContent = `Joining: ${title || 'Meeting'}`;

let timeLeft = 20;
const countdownEl = document.getElementById('countdown');

const timer = setInterval(() => {
    timeLeft--;
    countdownEl.textContent = timeLeft;
    if (timeLeft <= 0) {
        clearInterval(timer);
        if (targetUrl && targetUrl !== 'null') {
            window.location.href = targetUrl;
        } else {
            console.error('MeetAutoJoiner: Abandoning join - targetUrl is missing.');
        }
    }
}, 1000);

document.getElementById('cancelBtn').onclick = () => {
    clearInterval(timer);
    chrome.runtime.sendMessage({ action: 'closeTab' });
};
