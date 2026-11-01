import { CONFIG } from './config.js';
import { indiaDate, projectMembers } from './data.js';
import { hasSession, signIn, signOut, staffAccess, loadMemberData } from './supabase.js';

const $ = id => document.getElementById(id);
const labels = { active: 'Active', ending: 'Ending soon', expired: 'Expired', upcoming: 'Upcoming', none: 'No membership' };
const state = { staff: null, raw: { members: [], memberships: [] }, members: [], present: [], filter: 'all', limit: 80, loading: false, loaded: false, generation: 0 };
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[c]);
const displayDate = date => date ? new Date(`${date}T12:00:00+05:30`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : 'Not available';
const initials = name => name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();

$('dashboardLink').href = CONFIG.dashboardUrl;
$('attendanceDate').value = indiaDate();
$('loginForm').addEventListener('submit', async event => {
  event.preventDefault();
  $('loginButton').disabled = true;
  $('loginError').textContent = '';
  try { await signIn($('login').value, $('password').value); $('password').value = ''; await openWorkspace(); }
  catch (error) { $('loginError').textContent = error.message; }
  finally { $('loginButton').disabled = false; }
});
$('logout').addEventListener('click', () => closeWorkspace());
$('syncMembersBtn').addEventListener('click', refresh);
$('attendanceDate').addEventListener('change', () => {
  if (!$('attendanceDate').value) { $('attendanceDate').value = indiaDate(); }
  state.limit = 80;
  loadPresent(); project(); render();
});
$('searchInput').addEventListener('input', () => { state.limit = 80; renderMembers(); });
document.querySelectorAll('[data-filter]').forEach(button => button.addEventListener('click', () => {
  state.filter = button.dataset.filter; state.limit = 80;
  document.querySelectorAll('[data-filter]').forEach(item => { item.classList.toggle('selected', item === button); item.setAttribute('aria-pressed', String(item === button)); });
  renderMembers();
}));
$('showMore').addEventListener('click', () => { state.limit += 80; renderMembers(); });
$('results').addEventListener('click', event => {
  const button = event.target.closest('[data-add]');
  if (!button || !state.loaded) return;
  const member = state.members.find(item => item.id === button.dataset.add);
  if (!member || state.present.some(item => item.id === member.id)) return;
  state.present.push({ id: member.id, admission_id: member.admission_id, full_name: member.full_name, endDate: member.endDate, markedAt: new Date().toISOString() });
  persist(); render(); toast(`${member.full_name} checked in on this browser`);
});
$('presentList').addEventListener('click', event => {
  const button = event.target.closest('[data-remove]');
  if (!button) return;
  state.present = state.present.filter(item => item.id !== button.dataset.remove);
  persist(); render(); toast('Removed from this check-in list');
});
$('sendAttendanceBtn').addEventListener('click', () => {
  if (!state.present.length) return;
  const lines = ['ZENITH FITNESS ATTENDANCE', `Date: ${displayDate($('attendanceDate').value)}`, `Present members: ${state.present.length}`, '', ...presentMembers().map((member, index) => `${index + 1}. ${member.full_name}\n   ID: ${member.admission_id}\n   End date: ${displayDate(member.endDate)}`)];
  const url = `https://wa.me/918999699811?text=${encodeURIComponent(lines.join('\n\n'))}`;
  if (url.length > 14000) { toast('This list is too long for WhatsApp. Share a smaller list.'); return; }
  window.open(url, '_blank', 'noopener,noreferrer');
});
window.addEventListener('storage', event => { if (state.staff && event.key === storageKey()) { loadPresent(); render(); } });
setInterval(() => { if (state.staff && !document.hidden) refresh(); }, 60000);
document.addEventListener('visibilitychange', () => { if (state.staff && !document.hidden) refresh(); });

function storageKey() { return `zenith-attendance-v2:${CONFIG.gymId}:${state.staff?.id}:${$('attendanceDate').value}`; }
function loadPresent() {
  try {
    const rows = JSON.parse(localStorage.getItem(storageKey()) || '[]');
    state.present = Array.isArray(rows) ? rows.filter(row => typeof row.id === 'string' && typeof row.full_name === 'string' && typeof row.admission_id === 'string') : [];
  } catch { state.present = []; toast('Saved check-ins could not be read on this browser.'); }
}
function persist() { try { localStorage.setItem(storageKey(), JSON.stringify(state.present)); } catch { toast('Browser storage is unavailable. Keep this tab open to retain check-ins.'); } }
function presentMembers() {
  const directory = new Map(state.members.map(member => [member.id, member]));
  return state.present.map(row => ({ ...row, ...directory.get(row.id), unavailable: state.loaded && !directory.has(row.id) }));
}
function project() { state.members = projectMembers(state.raw.members, state.raw.memberships, $('attendanceDate').value); }
async function openWorkspace() {
  try { state.staff = await staffAccess(); }
  catch (error) { await signOut(); throw error; }
  $('loginPanel').hidden = true; $('workspace').hidden = false; $('logout').hidden = false;
  $('staffGreeting').textContent = `Welcome, ${state.staff.full_name}. Let's get the day moving.`;
  loadPresent(); render(); await refresh();
}
async function closeWorkspace(message = '') {
  state.generation++;
  // Clear the visible directory immediately, before waiting for the network.
  state.staff = null; state.raw = { members: [], memberships: [] }; state.members = []; state.present = []; state.loaded = false; state.loading = false;
  $('workspace').hidden = true; $('loginPanel').hidden = false; $('logout').hidden = true;
  $('password').value = ''; $('loginError').textContent = message;
  $('results').replaceChildren(); $('presentList').replaceChildren();
  await signOut();
}
async function refresh() {
  if (state.loading || !state.staff) return;
  const generation = state.generation;
  state.loading = true; $('syncMembersBtn').disabled = true;
  $('syncStatus').textContent = 'Refreshing the latest members…';
  try {
    await staffAccess();
    const data = await loadMemberData();
    if (generation !== state.generation) return;
    state.raw = data; state.loaded = true; project(); render();
    $('syncStatus').textContent = `Members up to date · ${new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })} IST`;
    $('connectionIndicator').className = 'connection-dot connected';
  } catch (error) {
    if (generation !== state.generation) return;
    if ([400, 401, 403].includes(error.status)) { await closeWorkspace(error.message); return; }
    $('connectionIndicator').className = 'connection-dot error';
    $('syncStatus').textContent = state.loaded ? 'Refresh failed. Showing the last loaded members; memberships may have changed.' : error.message;
    if (!state.loaded) $('results').innerHTML = '<div class="empty"><strong>Members could not be loaded</strong>Check your connection, then choose Refresh members.</div>';
  } finally { if (generation === state.generation) { state.loading = false; $('syncMembersBtn').disabled = false; } }
}
function render() {
  $('totalCount').textContent = state.loaded ? state.members.length : '—';
  $('activeCount').textContent = state.loaded ? state.members.filter(member => ['active', 'ending'].includes(member.status)).length : '—';
  $('endingCount').textContent = state.loaded ? state.members.filter(member => member.status === 'ending').length : '—';
  $('checkedCount').textContent = state.present.length;
  renderMembers(); renderPresent();
}
function renderMembers() {
  const query = $('searchInput').value.trim().toLocaleLowerCase();
  const filtered = state.members.filter(member => `${member.full_name} ${member.admission_id}`.toLocaleLowerCase().includes(query) && (state.filter === 'all' || (state.filter === 'active' ? ['active', 'ending'].includes(member.status) : member.status === state.filter)));
  const visible = filtered.slice(0, state.limit);
  const present = new Set(state.present.map(row => row.id));
  $('memberCount').textContent = state.members.length;
  $('resultSummary').textContent = state.loaded ? `Showing ${visible.length} of ${filtered.length} members` : 'Loading members…';
  $('showMore').hidden = visible.length >= filtered.length;
  if (!visible.length) {
    $('results').innerHTML = `<div class="empty"><span class="empty-symbol" aria-hidden="true">⌕</span><strong>${!state.loaded ? 'Getting the latest members' : state.members.length ? 'No members match' : 'No members yet'}</strong>${!state.loaded ? 'Your directory will appear here.' : 'Refresh or try another search or filter.'}</div>`; return;
  }
  $('results').innerHTML = visible.map(member => `<div class="member-row"><div class="avatar" aria-hidden="true">${escape(initials(member.full_name))}</div><div class="member-main"><div class="member-name">${escape(member.full_name)}</div><div class="member-meta"><span>#${escape(member.admission_id)}</span><span>Ends ${escape(displayDate(member.endDate))}</span><span class="badge ${member.status}">${labels[member.status]}</span></div></div><button class="check-button" data-add="${escape(member.id)}" ${present.has(member.id) ? 'disabled' : ''} aria-label="${present.has(member.id) ? 'Already checked in: ' : 'Check in: '}${escape(member.full_name)}">${present.has(member.id) ? '✓' : '+'}</button></div>`).join('');
}
function renderPresent() {
  $('presentCount').textContent = state.present.length;
  $('shareCount').textContent = `${state.present.length} member${state.present.length === 1 ? '' : 's'}`;
  $('sendAttendanceBtn').disabled = !state.present.length;
  if (!state.present.length) { $('presentList').innerHTML = '<div class="empty"><span class="empty-symbol" aria-hidden="true">✓</span><strong>A fresh start</strong>Tap + beside a member to check them in.<br>Your list will build up right here.</div>'; return; }
  $('presentList').innerHTML = presentMembers().map((member, index) => `<div class="present-row"><span class="present-number">${String(index + 1).padStart(2, '0')}</span><div class="member-main"><div class="member-name">${escape(member.full_name)}</div><div class="member-meta"><span>#${escape(member.admission_id)}</span><span>Ends ${escape(displayDate(member.endDate))}</span>${member.status ? `<span class="badge ${member.status}">${labels[member.status]}</span>` : ''}</div>${member.unavailable ? '<span class="missing-note">No longer in the current member directory</span>' : ''}</div><button class="remove-button" data-remove="${escape(member.id)}" aria-label="Remove ${escape(member.full_name)} from check-in list">×</button></div>`).join('');
}
function toast(message) { $('toast').textContent = message; $('toast').classList.add('show'); clearTimeout(toast.timer); toast.timer = setTimeout(() => $('toast').classList.remove('show'), 4000); }
if (hasSession()) openWorkspace().catch(error => { $('loginError').textContent = error.message; });
