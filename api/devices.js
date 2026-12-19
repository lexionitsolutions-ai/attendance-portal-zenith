import {randomBytes} from 'node:crypto';
import {origin,cookie,device,service,registry,change,update,sameSite,statusOf,requestDevice} from '../lib/access.js';

function describe(ua='') {
  const os=/Android|iPhone|iPad|Windows|Macintosh|Linux/.exec(ua)?.[0] || 'Other';
  const browser=/Edg/.test(ua)?'Edge':/Chrome|CriOS/.test(ua)?'Chrome':/Firefox|FxiOS/.test(ua)?'Firefox':/Safari/.test(ua)?'Safari':'Browser';
  return browser+' / '+os;
}
function summary(code,rows) {
  const status=statusOf(rows.find(d=>d.code===code));
  return {code,status,approved:status==='approved'};
}
export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  const deny = status => res.status(status).json({success:false});
  if (!sameSite(req)) return deny(403);
  try {
    const code=device(req);
    if (req.method==='GET') {
      if (!code) {
        const pair=cookie+'='+randomBytes(32).toString('hex');
        res.setHeader('Set-Cookie',pair+'; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=7776000');
        return res.json(summary(device({headers:{cookie:pair}}),[]));
      }
      return res.json(summary(code,(await registry()).devices));
    }
    if (req.method!=='POST') return deny(405);
    const request=req.body?.action==='request';
    if (request ? (!code || req.headers.origin!==origin) : !service(req)) return deny(403);
    for (let attempt=0;attempt<3;attempt++) {
      const {devices,etag}=await registry();
      if (!request && req.body?.action==='list') return res.json({devices});
      const next=request ? requestDevice(devices,code,req.body.label,describe(req.headers['user-agent'])) : change(devices,req.body||{});
      if (!next) return deny(request?429:409);
      if (next!==devices) {
        try {await update(next,etag);}
        catch(error) {if(attempt<2 && /Precondition|AlreadyExists/.test(error.name))continue;throw error;}
      }
      return res.json(request?summary(code,next):{devices:next});
    }
  } catch { return deny(503); }
}
