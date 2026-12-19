import {createHash, timingSafeEqual} from 'node:crypto';
import {get, put} from '@vercel/blob';

export const origin = 'https://attendance-portal-zenith.vercel.app';
export const cookie = '__Host-zenithAttendance';
const path = 'attendance-devices-v1.json';
const hash = value => createHash('sha256').update(value).digest('hex');
export function device(req) {
  const token = req.headers?.cookie?.split(/;\s*/).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
  return /^[a-f0-9]{64}$/.test(token || '') ? hash(token).slice(0,24) : null;
}
export function service(req) {
  const expected = process.env.ATTENDANCE_SERVICE_HASH?.trim();
  const key = req.headers?.authorization?.match(/^Bearer ([\w-]{43})$/)?.[1];
  return !!(key && /^[a-f0-9]{64}$/.test(expected || '') &&
    timingSafeEqual(Buffer.from(hash(key)),Buffer.from(expected)));
}
export async function registry() {
  const result = await get(path,{access:'private',useCache:false});
  if (!result) return {devices:[]};
  const devices = await new Response(result.stream).json();
  if (!Array.isArray(devices)) throw Error('Invalid registry');
  return {devices,etag:result.blob.etag};
}
export const statusOf = row => row?.status || (row ? 'approved' : 'unknown');
export function change(devices,{action,code,by},now=Date.now()) {
  const current=devices.find(d=>d.code===code);
  if (!current || !['approve','revoke','reject'].includes(action)) return null;
  const status=statusOf(current);
  if (action==='approve' && devices.filter(d=>d!==current && statusOf(d)==='approved').length>=10) return null;
  if (action==='reject' && status!=='pending' || action==='revoke' && status!=='approved') return null;
  const next={approve:'approved',revoke:'revoked',reject:'rejected'}[action];
  return devices.map(d=>d!==current?d:{...d,status:next,changedBy:by,changedAt:new Date(now).toISOString()});
}
export function requestDevice(devices,code,label,browser,now=Date.now()) {
  if (!code || typeof label!=='string' || !label.trim() || label.length>50 || /[\x00-\x1f]/.test(label)) return null;
  if (devices.some(d=>d.code===code)) return devices;
  const keep=devices.filter(d=>!['pending','rejected'].includes(d.status) || Date.parse(d.changedAt||d.requested)>now-7*86400000);
  if (keep.filter(d=>d.status==='pending').length>=100) return null;
  return [...keep,{code,label:label.trim(),browser,status:'pending',requested:new Date(now).toISOString()}];
}
export async function update(devices,etag) {
  await put(path,JSON.stringify(devices),{access:'private',addRandomSuffix:false,
    ...(etag ? {ifMatch:etag,allowOverwrite:true} : {allowOverwrite:false})});
}
export function sameSite(req) {
  return (!req.headers?.origin || req.headers.origin===origin) &&
    (!req.headers?.['sec-fetch-site'] || req.headers['sec-fetch-site']==='same-origin');
}
export async function allowed(req,res) {
  try {
    const code=device(req);
    if (code && sameSite(req) && (req.method==='GET' || req.headers.origin===origin) &&
        (await registry()).devices.some(d=>d.code===code && statusOf(d)==='approved')) return true;
    res.status(403).json({success:false,message:'Device approval required.'});
  } catch { res.status(503).json({success:false,message:'Cannot verify device.'}); }
  return false;
}
