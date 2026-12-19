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
export function admin(req) {
  const expected = process.env.ATTENDANCE_ADMIN_HASH?.trim();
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
export function change(devices,{action,code,label}) {
  if (typeof code !== 'string' || !/^[a-f0-9]{24}$/.test(code)) return null;
  const rest = devices.filter(d=>d.code!==code);
  if (action==='revoke') return rest;
  if (action!=='approve' || typeof label!=='string' || !label.trim() || label.length>50 || rest.length>=3) return null;
  return [...rest,{code,label:label.trim(),approved:new Date().toISOString()}];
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
        (await registry()).devices.some(d=>d.code===code)) return true;
    res.status(403).json({success:false,message:'Device approval required.'});
  } catch { res.status(503).json({success:false,message:'Cannot verify device.'}); }
  return false;
}
