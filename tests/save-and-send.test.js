import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const script=fs.readFileSync(new URL('../public/portal.js',import.meta.url),'utf8').replace(/    document.getElementById\('ask'\).onclick[\s\S]*?    function init/,'    function init');
function page(fetchImpl){
 const elements=new Map(),events=[];
 const element=id=>{if(!elements.has(id))elements.set(id,{value:'2026-11-03',textContent:'',disabled:false,classList:{add(){},remove(){}}});return elements.get(id);};
 const popup={closed:false,location:{replace(url){events.push({type:'share',url});}},close(){this.closed=true;events.push({type:'close'});}};
 const context=vm.createContext({document:{getElementById:element},window:{clearTimeout(){},setTimeout(){},open(){events.push({type:'open'});return popup;},location:{assign(url){events.push({type:'share',url});}}},fetch:fetchImpl,AbortSignal,Intl,Date,Set,Map,localStorage:{setItem(){},getItem(){return null;}},setTimeout(){},clearTimeout(){}});
 vm.runInContext(script,context);
 vm.runInContext("state.present=[{admissionId:'HH-409',name:'Member',endDate:'30-11-2026'}];renderPresent=()=>{};renderMembers=()=>{};",context);
 return {context,elements,events,popup};
}
test('Save and Send waits for database confirmation, blocks repeated clicks, then shares the saved member list',async()=>{
 assert.match(html,/>Save and Send<\/button>/);

 let complete,calls=0;
 const app=page(async(url,options)=>{
  calls++;assert.match(url,/\/api\/attendance$/);assert.deepEqual(JSON.parse(options.body),{date:'2026-11-03',admissionIds:['HH-409','ZF-2']});
  return new Promise(resolve=>{complete=()=>resolve(Response.json({success:true,saved:2}));});
 });
 vm.runInContext("state.present.push({admissionId:'ZF-2',name:'A & B',endDate:'01-01-2027'})",app.context);
 const pending=vm.runInContext('sendAttendance()',app.context);
 assert.equal(app.elements.get('attendanceDate').disabled,true);assert.equal(app.events.filter(e=>e.type==='share').length,0);
 await vm.runInContext('sendAttendance()',app.context);assert.equal(calls,1);
 complete();await pending;
 const shared=app.events.find(e=>e.type==='share');assert.ok(shared);
 const text=new URL(shared.url).searchParams.get('text');
 assert.equal(text,`ZENITH FITNESS ATTENDANCE
-------------------------

Date: 03-11-2026
Day: Tuesday
Present Members: 2

MEMBER LIST
-----------
1. Member
   ID: HH-409
   End Date: 30-11-2026

2. A & B
   ID: ZF-2
   End Date: 01-01-2027`);
 assert.equal(app.elements.get('attendanceDate').disabled,false);
 assert.equal(app.elements.get('sendAttendanceBtn').textContent,'Save and Send');
});
test('failed saves retain the draft and close the reserved tab without sharing',async()=>{
 for(const fetchImpl of [async()=>Response.json({success:false,message:'Please retry'},{status:503}),async()=>{throw Error('Offline');}]){
  const app=page(fetchImpl);await vm.runInContext('sendAttendance()',app.context);
  assert.equal(app.events.some(e=>e.type==='share'),false);assert.equal(app.popup.closed,true);
  assert.equal(vm.runInContext('state.present.length',app.context),1);
  assert.equal(vm.runInContext('state.submitting',app.context),false);
 }
});
test('draft survives reload and failed save, stays date-specific and clears after success',async()=>{
 const data=new Map();
 const storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 function reload(success){
  const {context}=page(async()=>Response.json({success}));
  context.localStorage=storage;
  vm.runInContext("state.members=[{admissionId:'ZF-149',name:'Example'}]",context);
  return code=>vm.runInContext(code,context);
 }
 let run=reload(false);
 run("state.present=[];addAttendance({admissionId:'ZF-149',name:'Example'});addAttendance({admissionId:'ZF-414'});deleteAttendance('ZF-414')");
 assert.deepEqual([...data.values()],['["ZF-149"]']);
 run=reload(false);
 assert.equal(run("loadTodayAttendance();state.present[0].admissionId"),'ZF-149');
 run("els.attendanceDate.value='2026-11-04';loadTodayAttendance();addAttendance({admissionId:'ZF-2'})");
 run("els.attendanceDate.value='2026-11-03';loadTodayAttendance()");
 await run('sendAttendance()');
 run=reload(true);
 assert.equal(run("loadTodayAttendance();state.present[0].admissionId"),'ZF-149');
 await run('sendAttendance()');
 assert.equal(run('state.present.length'),0);
 run=reload(true);
 assert.equal(run('loadTodayAttendance();state.present.length'),0);
 assert.equal(run("els.attendanceDate.value='2026-11-04';loadTodayAttendance();state.present[0].admissionId"),'ZF-2');
});
