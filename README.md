# MeetAutoJoiner AI Agent
Version: 1.0.0

MeetAutoJoiner is a smart, automated Chrome Extension designed to scan your Gmail inbox for meeting links (Google Meet, Zoom, Teams, Webex) and automatically join them based on your schedule.

---

## 🚀 Link-Based Distribution & Installation Methods (Free)
You don't need to pay the Google Developer fee to share this extension. You can distribute it completely for free using simple download links:

### 1. Direct Download Link (Cloud Storage)
- **How to host:** Upload the `MeetAutoJoiner_Production.zip` file to platforms like Google Drive, Dropbox, OneDrive, or Mega.
- **How to share:** Right-click the uploaded file, configure the sharing settings to "Anyone with the link", and send this direct download link to your users. 
- **User Action:** They click the link, download the `.zip`, and install using Chrome Developer Mode (instructions below).

### 2. GitHub Repository Installation
- **How to host:** Create a free account on [GitHub](https://github.com/) and create a new public repository containing your extension code.
- **How to share:** Send the GitHub repository URL to your users.
- **User Action:** Users visit the URL, click the green **"Code"** button, select **"Download ZIP"**, extract the folder, and install via the **Load Unpacked** option in their browser.

### 3. Self-Hosted Website Download
- **How to host:** Build a simple, free website (using GitHub Pages, Netlify, or Vercel). 
- **How to share:** Add a clear **“Download Extension”** button on your site that links directly to your `.zip` file.
- **User Action:** Users visit your website, click the button to download the extension files, and follow the simple visual instructions you post on your landing page to install it in their browser.

### 4. CRX File Installation
- **How to host:** Package the extension into a standalone `.crx` file (Go to `chrome://extensions/` -> Turn on Developer Mode -> click **Pack extension** and select your folder). Host this `.crx` file on your website or cloud storage.
- **User Action:** Users download the `.crx` file to their computer. They then open the `chrome://extensions/` page in Google Chrome and simply **drag and drop** the `.crx` file straight into the browser window to install it instantly.

---

## 📦 How to Install (For Non-Technical Users)
Since this extension is not on the official Chrome Web Store, you will install it manually. It only takes 60 seconds!

### Step 1: Download and Extract
1. Download the `MeetAutoJoiner_Production.zip` file from the link provided by the developer.
2. Important: **Right-click** the downloaded `.zip` file and select **Extract All...** (Windows) or double-click it (Mac) to extract the folder.
3. Place the extracted folder somewhere safe on your computer (like your Documents folder). Do not delete this folder later, or the extension will stop working.

### Step 2: Turn on Chrome Developer Mode
1. Open your Google Chrome browser.
2. Type `chrome://extensions/` into the URL bar exactly as written and press **Enter**.
3. In the very top-right corner of the page, find the switch labeled **Developer mode** and turn it **ON**.

### Step 3: Load the Extension
1. Look at the top-left corner of the page and click the button that says **Load unpacked**.
2. A file browser window will pop up. 
3. Find and select the *extracted folder* from Step 1 (make sure you open the folder until you see a file named `manifest.json` inside it, then select that folder).
4. Click **Select Folder**.

### Step 4: Pin and Login!
1. The MeetAutoJoiner icon (a blue camera) should now appear in your browser!
2. Click the **Puzzle piece icon** 🧩 in the top right of Chrome, find MeetAutoJoiner, and click the **Pin icon** 📌 to keep it visible.
3. Click the new Blue Camera icon, click **Manage All Meetings**, and hit **Link Account**. 
4. Sign in with your Google Account safely to grant the extension permission to scan your inbox for meetings!

---

## 🔐 Privacy & Security Note
Even though you are installing this manually, it is completely secure. Your Google Login happens directly through Chrome's native security systems (`chrome.identity`). Your emails are processed securely inside your own browser and are never sent to external third-party servers.
