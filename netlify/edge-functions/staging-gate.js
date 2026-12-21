// Mandatory site-wide staging gate. Applies before serving public JS, PDFs, or app pages.
export default async function stagingGate(request, context) {
  const user=Netlify.env.get('HUB_GATE_USERNAME') || '';
  const password=Netlify.env.get('HUB_GATE_PASSWORD') || '';
  if (!user || password.length<16) return new Response('Staging access not configured.', {status:503,headers:{'cache-control':'no-store'}});
  let provided='';
  try { const header=request.headers.get('authorization') || ''; if(header.startsWith('Basic '))provided=atob(header.slice(6)); } catch {}
  const expected=`${user}:${password}`;
  // Length-independent loop over bytes (not a replacement for rate limiting).
  const e=new TextEncoder().encode(expected), p=new TextEncoder().encode(provided);
  let diff=e.length ^ p.length;
  for(let i=0;i<Math.max(e.length,p.length);i++) diff |= (e[i]||0) ^ (p[i]||0);
  if(diff!==0)return new Response('Acceso restringido a pruebas internas.',{status:401,headers:{'www-authenticate':'Basic realm="IAFAS Hub - pruebas internas", charset="UTF-8"','cache-control':'no-store'}});
  return context.next();
}
export const config={path:'/*'};
