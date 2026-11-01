export function indiaDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const get = type => parts.find(part => part.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function membershipStatus(period, date) {
  if (!period) return 'none';
  if (period.start_date > date) return 'upcoming';
  const days = Math.round((Date.parse(period.end_date) - Date.parse(date)) / 86400000);
  return days < 0 ? 'expired' : days <= 5 ? 'ending' : 'active';
}

export function projectMembers(members, memberships, date) {
  const byMember = new Map();
  for (const period of memberships) {
    if (period.status !== 'confirmed') continue;
    if (!byMember.has(period.member_id)) byMember.set(period.member_id, []);
    byMember.get(period.member_id).push(period);
  }
  return members.filter(member => !member.is_archived).map(member => {
    const periods = byMember.get(member.id) || [];
    const started = periods.filter(period => period.start_date <= date).sort((a, b) => b.end_date.localeCompare(a.end_date));
    const period = started[0] || periods.sort((a, b) => a.start_date.localeCompare(b.start_date))[0];
    return { ...member, endDate: period?.end_date || '', startDate: period?.start_date || '', status: membershipStatus(period, date) };
  }).sort((a, b) => a.full_name.localeCompare(b.full_name) || a.admission_id.localeCompare(b.admission_id, undefined, { numeric: true }));
}

export async function readPages(request, table, query) {
  const rows = [];
  for (let offset = 0; offset < 100000; offset += 500) {
    const page = await request(`/rest/v1/${table}?${query}&limit=500&offset=${offset}`);
    if (!Array.isArray(page)) throw new Error('Unexpected member data. Please refresh.');
    rows.push(...page);
    if (page.length < 500) return rows;
  }
  throw new Error('Member list exceeds the supported size. Contact your administrator.');
}
