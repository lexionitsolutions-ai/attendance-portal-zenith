import {randomBytes} from 'node:crypto';
import {origin,cookie,device,admin,registry,change,update,sameSite} from '../lib/access.js';

export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  const deny = status => res.status(status).json({success:false});
  if (!sameSite(req)) return deny(403);
  try {
    if (req.method==='GET') {
      let code=device(req);
      if (!code) {
        const pair=cookie+'='+randomBytes(32).toString('hex');
        res.setHeader('Set-Cookie',pair+'; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=7776000');
        code=device({headers:{cookie:pair}});
        return res.json({code,approved:false});
      }
      const {devices}=await registry();
      return res.json({code,approved:devices.some(d=>d.code===code)});
    }
    if (req.method!=='POST') return deny(405);
    if (req.headers.origin!==origin || !admin(req)) return deny(403);
    const {devices,etag}=await registry();
    if (req.body?.action==='list') return res.json({devices});
    const next=change(devices,req.body || {});
    if (!next) return deny(400);
    await update(next,etag);
    return res.json({devices:next});
  } catch { return deny(503); }
}
