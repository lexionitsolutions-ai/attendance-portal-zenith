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
- Check-ins are kept as a local draft for each date. **Save and Send** first saves
  the selected members to Supabase through server-only `api/attendance.js`, then
  opens the WhatsApp attendance draft. On failure, the local draft is retained
  and WhatsApp does not open with an unsaved list.
- Saves add afternoon check-ins to the existing `attendance` table with
  `device_identifier=afternoon-portal` and a stable member/date `source_key`.
  Repeated saves cannot create duplicate check-ins. No schema migration is needed.
  Removing someone from the local draft does not erase previously saved attendance.
- The dashboard shows these records in **Afternoon attendance** and counts them
  as present in daily and seven-consecutive-day absence checks. Fingerprint
  history coverage is still required before declaring anyone absent.
- The save endpoint accepts only existing, non-archived members from the configured
  gym and valid dates up to today in India. Client-supplied names, expiry dates,
  gym IDs and member UUIDs are never used for writes. Browser credentials remain private.

Run `npm test` to verify pagination, expiry selection, limited public fields and
failure handling. No build step or npm dependencies are required.
