/**
 * The Google Apps Script attendance backend has been retired.
 *
 * index.html and attandance.html now share app.js, supabase.js and data.js.
 * Member reads use the Supabase project in config.js with staff authentication
 * and the existing row-level policies. No Google spreadsheet is used.
 *
 * Manual check-ins remain browser-local; fingerprint attendance is managed by
 * the main Zenith Membership Manager. See README.md for operation and hosting.
 */
