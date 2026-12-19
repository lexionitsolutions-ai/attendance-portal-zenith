const el = id=>document.getElementById(id);
let timer,version=0;
function lock(){
  version++;
  el('key').value='';
  el('manage').hidden=true;
  el('devices').replaceChildren();
  el('status').textContent='';
}
async function run(action,code){
  const request=++version;
  clearTimeout(timer);
  timer=setTimeout(lock,120000);
  try{
    const res=await fetch('/api/devices',{method:'POST',headers:{Authorization:'Bearer '+el('key').value.trim(),'Content-Type':'application/json'},
      body:JSON.stringify({action,code,label:el('label').value.trim()})});
    const data=await res.json();
    if(request!==version)return;
    if(!res.ok)throw Error(res.status===403?'Invalid admin key.':res.status===400?'Check the code, label and three-device limit.':'Cannot verify changes. Refresh the list.');
    el('status').textContent=data.devices.length+' of 3 browsers approved';
    el('manage').hidden=false;
    el('devices').replaceChildren();
    for(const d of data.devices){
      const item=document.createElement('article'),button=document.createElement('button');
      item.textContent=d.label+' / '+d.code;
      button.textContent='Revoke access';
      button.onclick=()=>{if(confirm('Revoke '+d.label+'?'))run('revoke',d.code);};
      item.append(document.createElement('br'),button);
      el('devices').append(item);
    }
    el('code').value=el('label').value='';
  }catch(e){if(request===version){el('manage').hidden=true;el('status').textContent=e.message;}}
}
el('list').onclick=()=>run('list');
el('approve').onclick=()=>run('approve',el('code').value.trim().toLowerCase());
el('lock').onclick=lock;
el('key').oninput=()=>{el('manage').hidden=true;};
window.addEventListener('pagehide',lock);
