# Zenith Attendance Portal

Static GitHub Pages attendance workspace, connected to the **same Supabase project
as the Zenith Membership Manager**. Both `index.html` and the legacy
`attandance.html` address load the same shared application.

## Access and data

Sign in with an existing active Zenith administrator or receptionist account.
Administrators use their email; contact-only staff can use their registered phone
number. The administrator's private phone-to-email alias remains available in the
main staff dashboard. Trainers cannot use this reception portal.

`config.js` contains only the Supabase URL, **publishable** key, gym ID and dashboard
link. Never add secret/service-role keys, staff passwords or `.env` files. Existing
Supabase grants and row-level policies protect all member queries. No new SQL or
anonymous member access is required. Auth tokens are scoped to this browser tab's
session storage and cleared on sign-out. Staff passwords are never stored.

The directory reads non-archived `members` and confirmed `memberships`, with stable
pagination. Current periods take precedence over future renewals; future-only
memberships are shown as Upcoming. Status is calculated for the selected attendance
date, defaulting to today in India. Refresh loads new admissions, corrections and
renewals; automatic refresh runs every minute while visible and when returning to
the tab. Network failures are displayed explicitly. No old Sheets cache is read.

## Manual check-ins

The manual check-in list is **local to the browser, staff account and selected date**.
It is not written to Supabase and does not replace fingerprint attendance in the
main dashboard. Existing legacy local lists are not imported, because they were
not scoped to an authenticated gym/staff account. Signing out hides check-ins;
signing in again on this browser restores the same account's list.

WhatsApp sharing opens a draft for the gym's existing destination; staff still
choose whether to send it. Member names and dates are refreshed from the directory
before display/sharing. Removed or archived members already checked in remain in
the local list with a warning and can be removed manually.

## Local preview and verification

Serve this directory over HTTP (for example `python -m http.server 4178`), then
open `http://localhost:4178`. No build or npm dependencies are required.

Run `npm test` for India date, membership projection and pagination checks. GitHub
Pages publishes from `main` at the repository root. Both HTML files must remain
identical; presentation and behavior live in shared CSS/JavaScript files.

Supabase access model: https://supabase.com/docs/guides/api/securing-your-api
