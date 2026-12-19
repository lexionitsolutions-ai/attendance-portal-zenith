import test from 'node:test';
import assert from 'node:assert/strict';
import handler, { directory } from '../api/members.js';

test('directory is gym-scoped, paginated and returns only attendance fields with the latest expiry', async () => {
  const members = Array.from({length: 656}, (_, i) => ({ id: `m${i}`, admission_id: String(i), full_name: `Member ${i}`, phone: 'private-field' }));
  const queries = [];
  const result = await directory({ url: 'https://example.invalid', key: 'server-only', gymId: 'gym', fetchImpl: async (url, options) => {
    queries.push(url);
    assert.equal(options.headers.apikey, 'server-only');
    assert.equal(url.searchParams.get('gym_id'), 'eq.gym');
    const data = url.pathname.endsWith('/members') ? members : [{ id:'old',member_id:'m0',end_date:'2026-09-30' },{ id:'new',member_id:'m0',end_date:'2026-11-30' }];
    if (url.pathname.endsWith('/members')) assert.equal(url.searchParams.get('is_archived'), 'eq.false');
    else assert.equal(url.searchParams.get('status'), 'eq.confirmed');
    const offset = Number(url.searchParams.get('offset'));
    return { ok: true, json: async () => data.slice(offset, offset+500) };
  }});
  assert.equal(result.length,656);
  const first = result.find(row => row.admissionId === '0');
  assert.deepEqual(first,{ admissionId:'0',name:'Member 0',endDate:'30-11-2026' });
  assert.deepEqual(Object.keys(result[1]).sort(),['admissionId','endDate','name']);
  assert(queries.some(url=>url.searchParams.get('offset')==='500'));
});
test('database failures are not returned as partial member lists', async () => {
  await assert.rejects(directory({url:'https://example.invalid',key:'server-only',gymId:'gym',fetchImpl:async()=>({ok:false})}),/unavailable/);
});
test('endpoint refuses writes and does not leak configuration errors', async () => {
  const response = () => ({ headers:{}, setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(data){this.body=data;return this},end(){return this} });
  const denied=response();await handler({method:'POST'},denied);assert.equal(denied.code,405);
  const old=process.env.SUPABASE_URL;delete process.env.SUPABASE_URL;
  try { const failed=response();await handler({method:'GET'},failed);assert.equal(failed.code,403);assert.equal(failed.body.success,false);assert(!JSON.stringify(failed.body).includes('configured')); }
  finally { if(old)process.env.SUPABASE_URL=old; }
});
