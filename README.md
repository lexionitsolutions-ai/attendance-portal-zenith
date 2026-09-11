# Zenith Attendance Portal

Static attendance portal for Zenith Fitness.

- `index.html` is the GitHub Pages entry point.
- `attandance.html` is the same portal view kept with the requested filename.
- `attendance-rendering.js` is the optional Google Apps Script backend reference.

The portal syncs members from the deployed Apps Script `getAllMembers` endpoint and keeps today's attendance locally in the browser until it is sent on WhatsApp.
