// Login-free attendance directory. Keep server credentials in Vercel settings.
// Only admission ID, member name and latest confirmed membership expiry are public.
export async function directory({ url, key, gymId, fetchImpl = fetch }) {
  if (!url || !key || !gymId) throw new Error('Member directory is not configured.');
  async function rows(table, query) {
    const all = [];
    for (let offset = 0; offset < 50000; offset += 500) {
      const response = await fetchImpl(new URL(`/rest/v1/${table}?${query}&gym_id=eq.${encodeURIComponent(gymId)}&order=id.asc&limit=500&offset=${offset}`, url), {
        headers: { apikey: key, ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}) }, signal: AbortSignal.timeout(15000)
      });
      if (!response.ok) throw new Error('Member database unavailable.');
      const page = await response.json();
      if (!Array.isArray(page)) throw new Error('Invalid member response.');
      all.push(...page);
      if (page.length < 500) return all;
    }
    throw new Error('Member directory exceeds the supported size.');
  }
  const [members, periods] = await Promise.all([
    rows('members', 'select=id,admission_id,full_name&is_archived=eq.false'),
    rows('memberships', 'select=id,member_id,end_date&status=eq.confirmed')
  ]);
  const expiry = new Map();
  for (const period of periods) {
    if (period.end_date && (!expiry.has(period.member_id) || period.end_date > expiry.get(period.member_id))) expiry.set(period.member_id, period.end_date);
  }
  return members.map(member => {
    const date = expiry.get(member.id);
    return { admissionId: member.admission_id, name: member.full_name, endDate: date ? date.split('-').reverse().join('-') : '' };
  }).sort((a, b) => a.name.localeCompare(b.name) || a.admissionId.localeCompare(b.admissionId, undefined, { numeric: true }));
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET, OPTIONS'); return res.status(405).json({ success: false, message: 'Method not allowed.' }); }
  try {
    const members = await directory({ url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY, gymId: process.env.OPEN_OPERATIONS_GYM_ID });
    return res.status(200).json({ success: true, members });
  } catch {
    return res.status(503).json({ success: false, message: 'Could not load members. Please try Sync Members again.' });
  }
}
