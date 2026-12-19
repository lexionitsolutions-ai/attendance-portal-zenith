import test from 'node:test';
import assert from 'node:assert/strict';
import {device,change,sameSite,admin,origin} from '../lib/access.js';
import handler from '../api/devices.js';
test('pairing code does not authenticate, cookie is private',async()=>{
 const res={setHeader(k,v){this[k]=v},json(body){this.body=body}};
 await handler({method:'GET',headers:{}},res);
 assert.equal(res.body.approved,false);
 assert.match(res['Set-Cookie'],/Secure; HttpOnly; SameSite=Strict/);
 assert.equal(device({headers:{cookie:res['Set-Cookie']}}),res.body.code);
 assert.equal(device({headers:{cookie:'__Host-zenithAttendance='+res.body.code}}),null);
 assert.equal(admin({headers:{}}),false);
 assert.equal(sameSite({headers:{origin:'https://example.org'}}),false);
 assert.equal(sameSite({headers:{origin}}),true);
});
test('limit, revocation and validation',()=>{
 let devices=[];
 const approve=n=>change(devices,{action:'approve',code:String(n).repeat(24),label:'front desk'});
 for(let i=1;i<=3;i++) devices=approve(i);
 assert.equal(approve(4),null);
 devices=change(devices,{action:'revoke',code:'1'.repeat(24)});
 assert.equal(devices.length,2);
 assert.equal(approve(4).length,3);
 assert.equal(approve('!'),null);
});
