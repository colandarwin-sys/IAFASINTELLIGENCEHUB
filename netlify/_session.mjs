// Signed, HttpOnly session shared by Netlify Functions and Edge Functions.
export const COOKIE_NAME='iafas_hub_session';
export const MAX_AGE=60*50; // Shorter than the default Supabase access-token lifetime.
const encoder=new TextEncoder();
function secret(){
  const s=globalThis.Netlify?.env?.get?.('SUPABASE_SECRET_KEY') || (typeof process!=='undefined'?process.env.SUPABASE_SECRET_KEY:'');
  if(!s || s.length<20) throw new Error('Missing session signing secret');
  return s;
}
function base64url(bytes){
  let str=''; for(const b of bytes)str+=String.fromCharCode(b);
  return btoa(str).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function decode64(str){const s=str.replace(/-/g,'+').replace(/_/g,'/');return Uint8Array.from(atob(s+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));}
function safeText(bytes){return new TextDecoder().decode(bytes);}
async function mac(value){const key=await crypto.subtle.importKey('raw',encoder.encode(secret()),{name:'HMAC',hash:'SHA-256'},false,['sign']);return new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode(value)));}
export async function makeSession(token){
 const payload=base64url(encoder.encode(JSON.stringify({token,expires:Math.floor(Date.now()/1000)+MAX_AGE})));
 return payload+'.'+base64url(await mac(payload));
}
export async function readSession(req){
 const raw=req.headers.get('cookie')||'';
 const encoded=raw.split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE_NAME+'='))?.slice(COOKIE_NAME.length+1);
 if(!encoded)return null;
 try{
 const [payload,signature,extra]=encoded.split('.');if(!payload||!signature||extra)return null;
 const expected=await mac(payload),actual=decode64(signature);
 if(expected.length!==actual.length)return null;
 let diff=0;for(let i=0;i<expected.length;i++)diff|=expected[i]^actual[i];if(diff)return null;
 const v=JSON.parse(safeText(decode64(payload)));
 if(!v.token||!Number.isFinite(v.expires)||v.expires<=Math.floor(Date.now()/1000))return null;
 return v;
 }catch{return null;}
}
export const sessionCookie=(value)=>`${COOKIE_NAME}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${MAX_AGE}`;
export const clearCookie=()=>`${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
