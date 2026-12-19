# Zenith Fitness attendance

GitHub Pages forwards the two original links to the production Vercel origin.
Use /admin.html on that origin to review, approve or revoke up to three browser profiles.
Verify each 24-character pairing code directly with the operator. The code is not a login credential.
Access is tied to a Secure, HttpOnly browser cookie for 90 days. Revoke unused slots after clearing cookies.
The portal checks permissions for every read and save, on return and once per minute while visible.
Unsaved drafts are in memory only. Save before reloading. WhatsApp receives a date and count only.

Production requires SUPABASE_URL, SUPABASE_SECRET_KEY, OPEN_OPERATIONS_GYM_ID,
a private BLOB_READ_WRITE_TOKEN and ATTENDANCE_ADMIN_HASH (SHA-256 hex digest of a
random 32-byte base64url key). Keep the key outside the repository. Rotate the key
by replacing its digest and redeploying. Device approvals are independent of key rotation.
Keep historical deployment URLs protected by Vercel. Run npm ci and npm test before deploying.
