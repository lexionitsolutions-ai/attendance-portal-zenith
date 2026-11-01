import test from 'node:test';
import assert from 'node:assert/strict';
import { indiaDate, projectMembers, readPages } from '../data.js';

test('India date crosses midnight independently of browser timezone', () => {
  assert.equal(indiaDate(new Date('2026-10-31T19:00:00Z')), '2026-11-01');
});
test('new renewals, cancellations, archived members and future periods are handled', () => {
  const members = [{id:'a',admission_id:'1',full_name:'Arjun'},{id:'b',admission_id:'2',full_name:'Bina'},{id:'c',admission_id:'3',full_name:'Chetan',is_archived:true},{id:'d',admission_id:'4',full_name:'Dev'}];
  const memberships = [
    {member_id:'a',start_date:'2026-09-01',end_date:'2026-09-30',status:'confirmed'},
    {member_id:'a',start_date:'2026-11-01',end_date:'2026-11-30',status:'confirmed'},
    {member_id:'a',start_date:'2026-11-01',end_date:'2027-11-30',status:'cancelled'},
    {member_id:'a',start_date:'2026-12-01',end_date:'2026-12-31',status:'confirmed'},
    {member_id:'b',start_date:'2026-12-01',end_date:'2026-12-31',status:'confirmed'}
  ];
  const result = projectMembers(members,memberships,'2026-11-01');
  assert.equal(result.length,3);
  assert.equal(result[0].endDate,'2026-11-30');
  assert.equal(result[0].status,'active');
  assert.equal(result[1].status,'upcoming');
  assert.equal(result[2].status,'none');
  assert.equal(projectMembers(members,memberships,'2026-09-26')[0].status,'ending');
  assert.equal(projectMembers(members,memberships,'2026-10-01')[0].status,'expired');
});
test('pagination reads past the default 1000-row limit', async () => {
  const rows = Array.from({length:1201},(_,id)=>({id}));
  const result = await readPages(async path => {const u = new URL(path,'https://test.invalid');const offset=Number(u.searchParams.get('offset'));return rows.slice(offset,offset+500);},'members','order=id.asc');
  assert.equal(result.length,1201);
});
test('a page failure rejects rather than presenting a partial successful sync', async () => {
  await assert.rejects(readPages(async path => { if(path.includes('offset=500'))throw Error('offline');return Array(500).fill({}); },'members','order=id.asc'), /offline/);
});
