import test from 'node:test';
import assert from 'node:assert/strict';
import handler, { saveAttendance } from '../api/attendance.js';

const options={url:'https://example.invalid',key:'server-only',gymId:'gym',now:new Date('2026-11-04T10:00:00Z')};
const member={id:'member-uuid',admission_id:'HH-409',device_user_id:409};
test('saves validated members with a separate source and stable per-day keys, ignoring forged fields',async()=>{
 const requests=[];
 const fetchImpl=async(url,init)=>{
  requests.push({url,init});assert.equal(init.headers.apikey,'server-only');
  if(init.method==='POST')return {ok:true};
  assert.equal(url.searchParams.get('gym_id'),'eq.gym');
  assert.equal(url.searchParams.get('is_archived'),'eq.false');
  return Response.json([member]);
 };
 const body={date:'2026-11-03',admissionIds:['HH-409','HH-409'],gym_id:'forged',member_id:'forged',name:'forged'};
 const result=await saveAttendance({...options,body,fetchImpl});assert.equal(result.saved,1);
 const first=JSON.parse(requests.at(-1).init.body)[0];
 assert.equal(first.gym_id,'gym');assert.equal(first.member_id,member.id);
 assert.equal(first.device_identifier,'afternoon-portal');assert.equal(first.source_key,'afternoon:2026-11-03:member-uuid');
 assert.equal(first.punched_at,'2026-11-03T06:30:00.000Z');assert.equal(first.access_result,'unknown');
 assert.equal(requests.at(-1).url.searchParams.get('on_conflict'),'gym_id,source_key');
 assert.match(requests.at(-1).init.headers.Prefer,/ignore-duplicates/);
 await saveAttendance({...options,now:new Date('2026-11-04T11:00:00Z'),body,fetchImpl});
 assert.equal(JSON.parse(requests.at(-1).init.body)[0].source_key,first.source_key);
});
test('uses India date at midnight and supports members without fingerprint mapping',async()=>{
 const result=await saveAttendance({...options,now:new Date('2026-11-03T20:00:00Z'),body:{date:'2026-11-04',admissionIds:['HH-409']},fetchImpl:async(url,init)=>{
  if(init.method!=='POST')return Response.json([{...member,device_user_id:null}]);
  const row=JSON.parse(init.body)[0];assert.equal(row.device_user_id,'HH-409');assert.equal(row.punched_at,'2026-11-03T20:00:00.000Z');return {ok:true};
 }});
 assert.equal(result.success,true);
});
test('invalid/future dates, oversized lists and malformed IDs never write',async()=>{
 for(const body of [{date:'2026-02-30',admissionIds:['HH-409']},{date:'2026-11-05',admissionIds:['HH-409']},{date:'2026-11-04',admissionIds:[]},{date:'2026-11-04',admissionIds:Array(1001).fill('HH-409')},{date:'2026-11-04',admissionIds:['x),gym_id.eq.other']},null]){
  await assert.rejects(saveAttendance({...options,body,fetchImpl:async()=>{throw Error('Must not access database');}}),error=>error.status===400);
 }
});
test('unknown members or failed reads never write and failed saves do not report success',async()=>{
 const body={date:'2026-11-04',admissionIds:['HH-409']};
 await assert.rejects(saveAttendance({...options,body,fetchImpl:async(url,init)=>{assert.notEqual(init.method,'POST');return Response.json([]);}}),/no longer available/);
 await assert.rejects(saveAttendance({...options,body,fetchImpl:async()=>({ok:false})}),/verify/);
 await assert.rejects(saveAttendance({...options,body,fetchImpl:async(url,init)=>init.method==='POST'?{ok:false}:Response.json([member])}),/not saved/);
});
test('endpoint handles CORS and methods and keeps server configuration private',async()=>{
 const response=()=>({headers:{},setHeader(k,v){this.headers[k]=v;},status(code){this.code=code;return this;},json(body){this.body=body;return this;},end(){return this;}});
 const preflight=response();await handler({method:'OPTIONS'},preflight);assert.equal(preflight.code,204);assert.equal(preflight.headers['Access-Control-Allow-Headers'],'Content-Type');
 const denied=response();await handler({method:'GET'},denied);assert.equal(denied.code,405);
 const invalid=response();await handler({method:'POST',body:'{'},invalid);assert.equal(invalid.code,400);
 const old=process.env.SUPABASE_URL;delete process.env.SUPABASE_URL;
 try{const unavailable=response();await handler({method:'POST',body:{}},unavailable);assert.equal(unavailable.code,503);assert.ok(!JSON.stringify(unavailable.body).includes('configured'));}
 finally{if(old)process.env.SUPABASE_URL=old;}
});
