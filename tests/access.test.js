import test from 'node:test';
import assert from 'node:assert/strict';
import {device,change,sameSite,service,origin,requestDevice,statusOf} from '../lib/access.js';
import handler from '../api/devices.js';
test('pairing code does not authenticate, cookie is private',async()=>{
 const res={setHeader(k,v){this[k]=v},json(body){this.body=body}};
 await handler({method:'GET',headers:{}},res);
 assert.equal(res.body.approved,false);
 assert.match(res['Set-Cookie'],/Secure; HttpOnly; SameSite=Strict/);
 assert.equal(device({headers:{cookie:res['Set-Cookie']}}),res.body.code);
 assert.equal(device({headers:{cookie:'__Host-zenithAttendance='+res.body.code}}),null);
 assert.equal(service({headers:{}}),false);
 assert.equal(sameSite({headers:{origin:'https://example.org'}}),false);
 assert.equal(sameSite({headers:{origin}}),true);
});
test('only pending requests can enter the approval process, with ten active slots',()=>{
 let devices=[];
 const code=n=>String(n).padStart(24,'0');
 const set=(n,action)=>change(devices,{action,code:code(n),by:'Manager'});
 assert.equal(set(1,'approve'),null);
 for(let i=1;i<=11;i++)devices=requestDevice(devices,code(i),'Front desk','Chrome');
 for(let i=1;i<=10;i++)devices=set(i,'approve');
 assert.equal(set(11,'approve'),null);
 devices=set(1,'revoke');
 assert.equal(statusOf(devices[0]),'revoked');
 assert.equal(requestDevice(devices,code(1),'New','Other'),devices);
 devices=set(1,'approve');
 assert.equal(statusOf(devices[0]),'approved');
 devices=set(11,'reject');
 assert.equal(statusOf(devices[10]),'rejected');
});
test('public visitors cannot list or change approvals',async()=>{
 for(const action of ['list','approve','revoke','reject']){
  const res={setHeader(){},status(n){this.code=n;return this},json(){}};
  await handler({headers:{origin},method:'POST',body:{action}},res);
  assert.equal(res.code,403);
 }
});
