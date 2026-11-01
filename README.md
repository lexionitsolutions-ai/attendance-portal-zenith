# Zenith Attendance Portal

Simple, login-free attendance page using the original two-column UI.

- Search all members by name or admission ID, check them in, remove check-ins,
  select a date and share the list on WhatsApp.
- Expired memberships are red; memberships ending within five days are amber.
- `index.html` and `attandance.html` are identical entry points.
- Member data comes from the current Zenith Supabase database through the
  read-only `api/members.js` endpoint, hosted on Vercel. GitHub Pages remains the
  main website. Sync Members fetches new admissions and the latest confirmed
  renewal expiry dates. Archived members are excluded. All rows are paginated.
- The login-free endpoint exposes only member name, admission ID and expiry date.
  Phone numbers, medical details, finances, staff credentials and full database
  tables remain private. Existing Supabase access policies are unchanged.
- Supabase URL, server secret and gym ID are private Vercel environment settings
  (`SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `OPEN_OPERATIONS_GYM_ID`). Never commit
  them. The HTML contains only the public directory endpoint URL.
- Manual attendance remains saved in the browser for each date, as before.
  It does not write fingerprint attendance to Supabase. Old attendance storage
  keys are preserved. The member cache has a new key to avoid old database data.

Run `npm test` to verify pagination, expiry selection, limited public fields and
failure handling. No build step or npm dependencies are required.
