// IAFAS Intelligence Hub - Alertas centralizadas con sesion existente del Hub.
import {readSession} from '../_session.mjs';
import crypto from 'node:crypto';
const SUPABASE_URL=String(process.env.SUPABASE_URL||'').replace(/\/$/,'');
const PUBLIC_KEY=process.env.SUPABASE_PUBLISHABLE_KEY||'';
const SECRET_KEY=process.env.SUPABASE_SECRET_KEY||'';
const managerUsers=new Set(['ctejada','antuk','dcolan']);
const types=new Set(['Oportunidad de mejora','Observación en el Hub','Incidencia Operativa']);
const moduleNames={inicio:'Inicio',miniia:'Darbot',darbook:'Notebook',procesos:'Procesos de Gerencia',buscador:'Listas AB',exclusiones:'Exclusiones IAFAS',factores:'Factores IAFAS',manual:'Manual de Normas de Facturación',peas:'PEAS',cie10:'CIE-10 MINSA',capacitaciones:'Capacitaciones IAFAS',honorarios:'Calculadora de Honorarios',links_operativos:'Links Operativos',link_acredita:'Acredita Salud',link_validador:'Validador CG',link_kairos:'Kairos',alertas:'Alertas y observaciones'};
const areaByUser={cav:'Central de Atención Virtual',auditoria:'Auditoría Médica',cajas:'Cajas y Admisión',central:'Central de Autorizaciones'};
const allowedStatus=new Set(['Recibido','En revisión','En gestión','Resuelto','Descartado']);
const allowedPriority=new Set(['Baja','Media','Alta','Crítica']);
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const clean=(v,max=160)=>String(v??'').trim().slice(0,max);
async function sb(path,options={},secret=true){
  const key=secret?SECRET_KEY:PUBLIC_KEY;
  if(!SUPABASE_URL||!PUBLIC_KEY||!SECRET_KEY)throw fail('Falta configuracion de Supabase en Netlify.',503);
  // Supabase sb_secret_/sb_publishable_ API keys are not JWTs.
  // For service calls send modern keys only in apikey; legacy JWT keys still
  // require an Authorization bearer token. A user JWT provided by the caller
  // (for /auth/v1/user) is always preserved.
  const headers={apikey:key,'Content-Type':'application/json'};
  if(!/^sb_(?:secret|publishable)_/.test(key))headers.Authorization=`Bearer ${key}`;
  Object.assign(headers,options.headers||{});
  const r=await fetch(SUPABASE_URL+path,{...options,headers});
  const txt=await r.text();let data;try{data=JSON.parse(txt)}catch{data=txt}
  if(!r.ok){
    // Diagnostic only: never log credentials, tokens, request body, or user IDs.
    console.error('[Hub Alertas] Supabase rejected request', {endpoint: path.split('?')[0], httpStatus:r.status});
    // No filtrar detalles internos de Supabase a los usuarios finales.
    if(r.status===404||r.status===400&&/hub_alerts|relation|schema cache|does not exist/i.test(txt))throw fail('Falta crear la tabla hub_alerts en Supabase. Ejecuta el SQL incluido.',503);
    throw fail(r.status===401||r.status===403?'No se pudo validar la sesion o los permisos.':'No se pudo completar la operacion en Supabase.',r.status>=500?502:400);
  }
  return data;
}
async function identity(req){
  const token=(await readSession(req))?.token;
  if(!token)throw fail('Tu sesion ha vencido. Vuelve a ingresar al Hub.',401);
  const auth=await sb('/auth/v1/user',{method:'GET',headers:{apikey:PUBLIC_KEY,Authorization:`Bearer ${token}`}},false);
  if(!auth?.id)throw fail('Sesion no valida.',401);
  const profiles=await sb('/rest/v1/hub_users?auth_user_id=eq.'+encodeURIComponent(auth.id)+'&select=username,role,active,allowed_modules,display_name');
  const p=profiles?.[0];if(!p||p.active===false)throw fail('Usuario no autorizado.',403);
  const isAdmin=managerUsers.has(String(p.username||'').toLowerCase());
  const permitted=isAdmin||(Array.isArray(p.allowed_modules)&&(p.allowed_modules.includes('alertas')||p.allowed_modules.includes('*')));
  if(!permitted)throw fail('No tienes acceso a Alertas y observaciones.',403);
  return {id:auth.id,p,isAdmin};
}
async function readBody(req){try{return await req.json()}catch{throw fail('Solicitud invalida.')}}
const endpoint='/rest/v1/hub_alerts';
function format(row,{admin=false}={}){
  if(admin)return row;
  const {notes,...safe}=row;return {...safe,timeline:(Array.isArray(safe.timeline)?safe.timeline:[]).filter(e=>e.visibility!=='private')};
}
async function getById(id){const rows=await sb(endpoint+'?id=eq.'+encodeURIComponent(id)+'&select=*');return rows?.[0]||null}
export default async function(req){
 try{
  const actor=await identity(req);
  const url=new URL(req.url),action=url.searchParams.get('action')||'mine';
  const method=req.method.toUpperCase();
  if(action==='profile'&&method==='GET'){
    const all=actor.p.allowed_modules||[];const ids=all.includes('*')?Object.keys(moduleNames):all.filter(id=>Object.hasOwn(moduleNames,id));
    const modules=ids.filter(id=>!['inicio','miniia'].includes(id)).map(id=>({id,name:moduleNames[id]}));
    return json({ok:true,area:areaByUser[actor.p.username]||'',modules,manager:actor.isAdmin});
  }
  if(action==='mine'&&(method==='GET'||method==='POST')){
    const rows=await sb(endpoint+'?user_id=eq.'+encodeURIComponent(actor.id)+'&select=*&order=created_at.desc&limit=500');
    return json({ok:true,items:rows.map(r=>format(r))});
  }
  if(action==='create'&&method==='POST'){
    const b=await readBody(req);
    const title=clean(b.title,180),description=clean(b.description,4000);
    if(title.length<3||description.length<15)throw fail('Ingresa un asunto de al menos 3 caracteres y una descripcion de al menos 15.');
    if(!types.has(clean(b.kind,120)))throw fail('Tipo de reporte no autorizado.');
    const allowed=actor.p.allowed_modules||[];const requested=clean(b.module,120);
    if(!Object.hasOwn(moduleNames,requested)||!allowed.includes('*')&&!allowed.includes(requested))throw fail('No tienes acceso al modulo seleccionado.',403);
    const area=areaByUser[actor.p.username];if(!area)throw fail('El usuario no tiene un area de reporte definida. Solicita su configuracion al administrador.',403);
    const priority=clean(b.priority,20);if(!allowedPriority.has(priority))throw fail('Prioridad no valida.');
    const id='ALT-'+new Date().toISOString().slice(0,10).replace(/-/g,'')+'-'+crypto.randomUUID().slice(0,8).toUpperCase();
    const row={id,user_id:actor.id,user:actor.p.username,display_name:clean(actor.p.display_name||actor.p.username,120),area,kind:clean(b.kind,120),module:clean(b.module,120),iafa:clean(b.iafa,120),priority,final_priority:null,title,description,status:'Recibido',notes:'',timeline:[{actor:'system',status:'Recibido',message:'Observacion registrada.',visibility:'public',happened_at:new Date().toISOString()}]};
    for(const key of ['area','kind','module','iafa'])if(!row[key])throw fail('Completa todos los campos del formulario.');
    await sb(endpoint,{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify(row)});
    return json({ok:true,id,tracking_key:''},201);
  }
  if(action==='list'&&method==='GET'){
    if(!actor.isAdmin)throw fail('Operacion reservada a gestores de alertas.',403);
    const rows=await sb(endpoint+'?select=*&order=created_at.desc&limit=2000');
    return json({ok:true,items:rows});
  }
  if(action==='update'&&method==='POST'){
    if(!actor.isAdmin)throw fail('Operacion reservada a gestores de alertas.',403);
    const b=await readBody(req);const id=clean(b.id,60),status=clean(b.status,30);
    if(!id||!allowedStatus.has(status))throw fail('Codigo o estado invalido.');
    const row=await getById(id);if(!row)throw fail('Alerta no encontrada.',404);
    const now=new Date().toISOString(),reply=clean(b.reply,2000),notes=clean(b.notes,2000);
    const history=Array.isArray(row.timeline)?row.timeline:[];
    if(reply)history.push({actor:actor.p.username,status,message:reply,visibility:'public',happened_at:now});
    else if(row.status!==status)history.push({actor:actor.p.username,status,message:'Estado actualizado a '+status+'.',visibility:'public',happened_at:now});
    // La nota interna nunca se agrega a la cronologia publica.
    const final_priority=clean(b.final_priority,20);if(!allowedPriority.has(final_priority))throw fail('Prioridad definitiva invalida.');
    const patch={status,notes,final_priority,timeline:history,updated_at:now};
    const oldUpdated=row.updated_at;
    const where=endpoint+'?id=eq.'+encodeURIComponent(id)+'&updated_at=eq.'+encodeURIComponent(oldUpdated)+'&select=id';
    const changed=await sb(where,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(patch)});
    if(!Array.isArray(changed)||changed.length!==1)throw fail('La alerta fue modificada por otra sesion. Actualiza la lista y vuelve a guardar.',409);
    return json({ok:true});
  }
  return json({ok:false,error:'Operacion no disponible.'},404);
 }catch(e){return json({ok:false,error:e.message||'Error de servidor.'},e.status||500)}
}
