const SUPABASE_URL=String(process.env.SUPABASE_URL||'').replace(/\/$/,'');
const PUBLIC_KEY=process.env.SUPABASE_PUBLISHABLE_KEY||'';
const SECRET=process.env.SUPABASE_SECRET_KEY||'';
const fail=(message,status)=>Object.assign(new Error(message),{status});
async function get(path,key,authorization){
  if(!SUPABASE_URL||!PUBLIC_KEY||!SECRET)throw fail('Configuración de autenticación incompleta.',503);
  const res=await fetch(SUPABASE_URL+path,{headers:{apikey:key,Authorization:authorization}});
  if(!res.ok)throw fail('No se pudo verificar la sesión.',res.status===401?401:503);
  return res.json();
}
export async function sourceCaller(req){
  const token=req.headers.get('x-session-token')||'';
  if(!token)throw fail('Inicia sesión para consultar las fuentes.',401);
  const auth=await get('/auth/v1/user',PUBLIC_KEY,`Bearer ${token}`);
  if(!auth?.id)throw fail('Sesión no válida.',401);
  const p=await get(`/rest/v1/hub_users?auth_user_id=eq.${encodeURIComponent(auth.id)}&select=*`,SECRET,`Bearer ${SECRET}`);
  const user=Array.isArray(p)?p[0]:null;
  if(!user||user.active===false)throw fail('Cuenta inactiva o sin acceso.',403);
  return user;
}
export function sourceIsAdmin(user){const allowed=Array.isArray(user.allowed_modules)?user.allowed_modules:[];return user.username==='dcolan'&&user.role==='Superadmin'&&(allowed.includes('*')||allowed.includes('fuentes'));}
export function sourceCanRead(user,type){
  if(sourceIsAdmin(user))return true;
  const perms=Array.isArray(user.allowed_modules)?user.allowed_modules:[];
  const permission={listas_ab:'buscador',capacitaciones_master:'capacitaciones',honorarios_master:'honorarios'}[type];
  return !!permission&&(perms.includes('*')||perms.includes(permission));
}
