import { CONFIG } from './config.js';
import { readPages } from './data.js';

const SESSION_KEY = 'zenith-attendance-staff-v1';
let session;
try { session = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null'); } catch { session = null; }
let refreshing;
let generation = 0;

function saveSession(value) {
  session = value;
  try {
    if (value) sessionStorage.setItem(SESSION_KEY, JSON.stringify(value));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch { /* The current tab can still operate with an in-memory session. */ }
}

async function raw(path, { method = 'GET', body, token } = {}) {
  let response;
  try {
    response = await fetch(new URL(path, CONFIG.url), {
      method,
      headers: { apikey: CONFIG.publishableKey, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20000), cache: 'no-store'
    });
  } catch { throw new Error('Cannot reach the member database. Check your connection and try again.'); }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(path.startsWith('/auth/') ? 'Sign-in failed or your session expired. Check your details and sign in again.' : 'Could not read members. Check your connection and staff permissions.');
    error.status = response.status;
    throw error;
  }
  return data;
}

async function token() {
  if (!session?.access_token) throw Object.assign(new Error('Sign in to view members.'), { status: 401 });
  if (session.expires_at * 1000 > Date.now() + 60000) return session.access_token;
  if (!refreshing) {
    const currentGeneration = generation;
    refreshing = raw('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: session.refresh_token } })
      .then(value => {
        if (generation !== currentGeneration) throw Object.assign(new Error('Session ended.'), { status: 401 });
        saveSession(value); return value.access_token;
      }).catch(error => { if (generation === currentGeneration && [400, 401, 403].includes(error.status)) saveSession(null); throw error; }).finally(() => { refreshing = null; });
  }
  return refreshing;
}

export async function request(path) { return raw(path, { token: await token() }); }
export function hasSession() { return Boolean(session?.access_token); }
export async function signIn(login, password) {
  let email = login.trim();
  if (!email.includes('@')) {
    const phone = email.replace(/[\s()+-]/g, '').replace(/^91(?=\d{10}$)/, '');
    // The administrator's contact alias is resolved privately by the main dashboard.
    if (phone === '8999699811') throw new Error('Use your administrator email here. Your contact-number login is available in the Staff dashboard.');
    email = /^\d{10,15}$/.test(phone) ? `${phone}@staff.zenith.local` : email;
  }
  saveSession(await raw('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } }));
}
export async function signOut() {
  const accessToken = session?.access_token;
  generation++;
  saveSession(null);
  if (accessToken) await raw('/auth/v1/logout?scope=local', { method: 'POST', token: accessToken }).catch(() => {});
}
export async function staffAccess() {
  const user = await request('/auth/v1/user');
  const rows = await request(`/rest/v1/staff?select=id,gym_id,full_name,role&gym_id=eq.${CONFIG.gymId}&user_id=eq.${encodeURIComponent(user.id)}&is_active=eq.true`);
  const staff = rows.find(row => ['admin', 'receptionist'].includes(row.role));
  if (!staff) throw Object.assign(new Error('This portal requires an active Zenith administrator or receptionist account.'), { status: 403 });
  return staff;
}
export async function loadMemberData() {
  const gym = `gym_id=eq.${CONFIG.gymId}`;
  const [members, memberships] = await Promise.all([
    readPages(request, 'members', `select=id,admission_id,full_name,is_archived&${gym}&is_archived=eq.false&order=id.asc`),
    readPages(request, 'memberships', `select=id,member_id,start_date,end_date,status&${gym}&status=eq.confirmed&order=id.asc`)
  ]);
  return { members, memberships };
}
