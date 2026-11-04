// Server-only write path for the login-free afternoon attendance portal.
const indiaDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });

export async function saveAttendance({ url, key, gymId, body, fetchImpl = fetch, now = new Date() }) {
  if (!url || !key || !gymId) throw new Error('Attendance saving is not configured.');
  const invalid = message => Object.assign(new Error(message), { status: 400 });
  const day = body?.date;
  const parsed = new Date(`${day}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day || '') || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== day || day < '2020-01-01' || day > indiaDay.format(now)) {
    throw invalid('Choose a valid attendance date, today or earlier.');
  }
  if (!Array.isArray(body.admissionIds) || !body.admissionIds.length || body.admissionIds.length > 1000 || body.admissionIds.some(id => typeof id !== 'string' || !/^[a-z0-9-]{1,40}$/i.test(id))) {
    throw invalid('Select between 1 and 1000 valid members.');
  }
  const ids = [...new Set(body.admissionIds)];
  const headers = { apikey: key, ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}) };
  const members = [];
  // Small batches keep URLs below proxy limits; no client-supplied gym or member UUIDs.
  for (let offset = 0; offset < ids.length; offset += 100) {
    const query = new URLSearchParams({ select: 'id,admission_id,device_user_id', gym_id: `eq.${gymId}`, is_archived: 'eq.false', admission_id: `in.(${ids.slice(offset, offset + 100).map(id => JSON.stringify(id)).join(',')})`, limit: '100' });
    const response = await fetchImpl(new URL(`/rest/v1/members?${query}`, url), { headers, signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error('Could not verify attendance members.');
    const rows = await response.json();
    if (!Array.isArray(rows)) throw new Error('Invalid member response.');
    members.push(...rows);
  }
  const byId = new Map(members.map(member => [member.admission_id, member]));
  if (ids.some(id => !byId.has(id))) throw invalid('Some members are no longer available. Sync Members and try again.');
  const punchedAt = day === indiaDay.format(now) ? now.toISOString() : new Date(`${day}T12:00:00+05:30`).toISOString();
  const rows = ids.map(id => {
    const member = byId.get(id);
    return { gym_id: gymId, member_id: member.id, device_user_id: String(member.device_user_id ?? member.admission_id), device_identifier: 'afternoon-portal', punched_at: punchedAt, access_result: 'unknown', source_key: `afternoon:${day}:${member.id}` };
  });
  const response = await fetchImpl(new URL('/rest/v1/attendance?on_conflict=gym_id,source_key', url), {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=minimal' },
    body: JSON.stringify(rows), signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error('Attendance was not saved. Please try again.');
  return { success: true, saved: rows.length, date: day };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST, OPTIONS'); return res.status(405).json({ success: false, message: 'Method not allowed.' }); }
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const result = await saveAttendance({ url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY, gymId: process.env.OPEN_OPERATIONS_GYM_ID, body });
    return res.status(200).json(result);
  } catch (error) {
    const status = error instanceof SyntaxError ? 400 : error.status || 503;
    return res.status(status).json({ success: false, message: status === 400 ? (error instanceof SyntaxError ? 'Invalid attendance request.' : error.message) : 'Attendance could not be saved. Your local list is kept. Please try again.' });
  }
}
