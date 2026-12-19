# Zenith Fitness attendance

The existing GitHub Pages links forward to the production attendance origin.
Staff enter a name or device label and request access. Verify the displayed
code with the operator before approving. In One Membership, use Administration
> Attendance Device Management to approve, reject, revoke or restore browsers.
Only signed-in Zenith admins can manage requests. No separate admin password.

At most ten approvals can be active. A Secure HttpOnly cookie identifies the
browser for 90 days. Clearing cookies or changing profiles needs a new request.
Revoke unused slots. Pending and rejected entries can expire after seven days.
The server checks every read and save. The page refreshes permissions when
visible every 20 seconds and on return. Save before reloading. Drafts stay in
memory. After saving, WhatsApp opens with the date, day, headcount and a
numbered list of names, admission IDs and membership end dates.

Attendance uses SUPABASE_URL, SUPABASE_SECRET_KEY, OPEN_OPERATIONS_GYM_ID,
private BLOB_READ_WRITE_TOKEN and ATTENDANCE_SERVICE_HASH. The latter is the
SHA-256 hex digest of the Management project's ATTENDANCE_SERVICE_KEY, a
random 32-byte base64url service secret. Keep both server-side and rotate
together. Keep historical deployments protected. Run npm ci and npm test.
