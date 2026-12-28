let data=window.LISTAS_AB_DATA||[];
const MODULES={
  inicio:{name:'Inicio',group:'Inicio'},
  miniia:{name:'Darbot',group:'Inicio'},
  darbook:{name:'Notebook',group:'Inteligencia'},
  procesos:{name:'Procesos de Gerencia',group:'Biblioteca inteligente'},
  buscador:{name:'Listas AB',group:'Coberturas'},
  exclusiones:{name:'Exclusiones IAFAS',group:'Coberturas'},
  factores:{name:'Factores IAFAS',group:'Coberturas'},
  manual:{name:'Manual de Normas de Facturación',group:'Biblioteca inteligente'},
  peas:{name:'PEAS',group:'Biblioteca inteligente'},
  cie10:{name:'CIE-10 MINSA',group:'Biblioteca inteligente'},
  capacitaciones:{name:'Capacitaciones IAFAS',group:'Capacitaciones'},
  honorarios:{name:'Calculadora de Honorarios',group:'Honorarios'},
  links_operativos:{name:'Links Operativos',group:'Links Operativos'},
  link_acredita:{name:'Acredita Salud',group:'Links Operativos'},
  link_validador:{name:'Validador CG',group:'Links Operativos'},
  link_kairos:{name:'Kairos',group:'Links Operativos'},
  alertas:{name:'Alertas y observaciones',group:'Mejora continua'},
  usuarios:{name:'Gestión de usuarios',group:'Administración'},
  fuentes:{name:'Gestión de fuentes',group:'Administración'}
};
const ALL_ACCESS_MODULES=Object.keys(MODULES);
const ADMIN_ONLY_MODULES=['usuarios','fuentes'];
const NON_ADMIN_ACCESS_MODULES=ALL_ACCESS_MODULES.filter(id=>!ADMIN_ONLY_MODULES.includes(id));
const DEFAULT_USERS=window.IAFAS_LOCAL_DEFAULT_USERS||{};

let USERS={};
let sessionUser=null;
let editingUser=null;
let activeFilter='ALL';
let activeCompanyFilter='ALL';
let listasAbHasSearched=false;
let current=[];
// Los anios de emision permanecen en el archivo/fuente; no son parte del nombre operativo de una consulta.
function capQuestionWithoutYear(text){
  return String(text||'')
    .replace(/\s*\(\s*(?:19|20)\d{2}\s*\)/g,'')
    .replace(/\s*[-–—,]?\s*\b(?:19|20)\d{2}\b(?=\s*(?:[?¿.,;:]|$))/g,'')
    .replace(/\s{2,}/g,' ').replace(/\s+([?.,;:])/g,'$1').trim();
}
function capPresentationRows(){
  const records=Array.isArray(window.CAPACITACIONES_MAESTRO)?window.CAPACITACIONES_MAESTRO:[];
  return records.map(r=>r&&typeof r==='object'&&r.pregunta?{...r,pregunta:capQuestionWithoutYear(r.pregunta)}:r);
}
let capData=capPresentationRows();
function refreshCapData(){capData=capPresentationRows();return capData;}
const THEME_STORAGE_KEY='iafas_hub_theme_v4275';
function normalizeUserName(value){return String(value||'').trim().toLowerCase();}
function userModulesForRole(role){return [];}
function isLocalAdministrator(){return normalizeUserName(sessionUser?.name)==='dcolan';}
function effectiveUserAccess(name,user){const key=normalizeUserName(name);return key==='dcolan'?{...user,name:key,role:'Superadmin',allowed:[...ALL_ACCESS_MODULES]}:{...user,name:key,allowed:Array.isArray(user?.allowed)?user.allowed.filter(id=>!ADMIN_ONLY_MODULES.includes(id)):[]};}
// Reconciliacion estricta v5.70: solo cuentas declaradas en el Excel.
const MATRIX_VERSION='perfiles-2026-11-25-v570-strict';
function loadUsers(){
 let saved={};try{saved=JSON.parse(localStorage.getItem('iafas_hub_users_v423')||'{}')||{};}catch(_e){}
 const migrating=localStorage.getItem('iafas_hub_perfiles_version')!==MATRIX_VERSION;
 const clean={};
 Object.entries(DEFAULT_USERS).forEach(([name,source])=>{
   const existing=!migrating?saved[name]:null;
   const allowed=name==='dcolan'?[...ALL_ACCESS_MODULES]:(Array.isArray(existing?.allowed)?existing.allowed:source.allowed).filter(id=>NON_ADMIN_ACCESS_MODULES.includes(id));
   clean[name]={...source,...(existing||{}),password:existing?.password||source.password,
     allowed,role:name==='dcolan'?'Superadmin':(existing?.role||source.role),
     active:name==='dcolan'?true:existing?.active!==false};
 });
 // Newly created accounts are allowed after the matrix has been initialized.
 // Old accounts outside the original matrix are not resurrected during migration.
 if(!migrating){
   Object.entries(saved).forEach(([rawName,user])=>{
     const name=normalizeUserName(rawName);
     if(Object.prototype.hasOwnProperty.call(clean,name)||!user||!user.localCreated||name==='dcolan')return;
     clean[name]={...user,name,role:user.role==='Superadmin'?'Admin':user.role,
       allowed:Array.isArray(user.allowed)?user.allowed.filter(id=>NON_ADMIN_ACCESS_MODULES.includes(id)):[],active:user.active!==false};
   });
 }
 USERS=clean;
 localStorage.setItem('iafas_hub_users_v423',JSON.stringify(USERS));
 if(migrating)localStorage.setItem('iafas_hub_perfiles_version',MATRIX_VERSION);
 return USERS;
}
function saveUsers(){
 if(USERS.dcolan){USERS.dcolan.role='Superadmin';USERS.dcolan.allowed=[...ALL_ACCESS_MODULES];USERS.dcolan.active=true;}
 // Never grant administrative privileges to newly created accounts.
 Object.entries(USERS).forEach(([name,user])=>{
   if(name==='dcolan')return;
   user.allowed=Array.isArray(user.allowed)?user.allowed.filter(id=>NON_ADMIN_ACCESS_MODULES.includes(id)):[];
   if(user.role==='Superadmin')user.role='Admin';
 });
 localStorage.setItem('iafas_hub_users_v423',JSON.stringify(USERS));
}
USERS=loadUsers();

function $(id){return document.getElementById(id)}
let peasAssetsPromise=null;
function loadHubScript(src){
  return new Promise((resolve,reject)=>{
    if(document.querySelector(`script[data-lazy-src="${src}"]`)){resolve();return;}
    const sc=document.createElement('script');sc.src=src;sc.dataset.lazySrc=src;sc.onload=resolve;sc.onerror=()=>reject(new Error('No se pudo cargar '+src));document.head.appendChild(sc);
  });
}
function ensurePeasAssets(){
  if(Array.isArray(window.peasConditions)&&Array.isArray(window.peasProcedures)&&window.peasProcedures.length)return Promise.resolve();
  if(peasAssetsPromise)return peasAssetsPromise;
  const assets=['static/peas-bundle.js'];
  peasAssetsPromise=assets.reduce((chain,src)=>chain.then(()=>loadHubScript(src)),Promise.resolve()).catch(err=>{peasAssetsPromise=null;throw err});
  return peasAssetsPromise;
}
function hasExtendedExceptions(r){const exc=String(r['EXCEPCIONES']||'').trim();if(!exc||/^(no aplica|sin excepciones)\.?$/i.test(exc))return false;return exc.length>=300;}
function statusOf(r){const cov=(r['COBERTURA']||'').toLowerCase();const cg=String(r['REQUIERE CG']||'').toLowerCase();if(hasExtendedExceptions(r))return ['review','Revisar excepciones'];if(cg.startsWith('s'))return ['cg','Requiere Carta de Garantía'];if(/no cobert/.test(cov))return ['no','No cubierto'];if(cg.startsWith('n'))return ['ok','No requiere Carta de Garantía'];if(/restringida|condicionada|sujeta a|evaluaci[oó]n/i.test(cov))return ['rest','Validación requerida'];return ['rest','Validar información'];}
function esc(s){return String(s||'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));}
function hasAbValue(value,kind='generic'){const v=String(value||'').trim();if(!v)return false;const n=v.toLowerCase().replace(/\s+/g,' ').replace(/[.]$/,'');if(['no aplica','no aplica.','n/a','na','ninguna','ninguno','sin condición','sin condiciones','sin excepcion','sin excepción','sin excepciones'].includes(n))return false;if(kind==='cond'&&/^sin excepciones?$/.test(n))return false;return true;}
function abCgLabel(value){const v=String(value||'').trim().toLowerCase();if(v.startsWith('s'))return ['cg','Requiere Carta de Garantía'];if(v.startsWith('n'))return ['ok','No requiere Carta de Garantía'];return ['rest','No especificado en la fila'];}
function toggleAbDetail(id,btn,showLabel,hideLabel){const el=$(id);if(!el)return;const willShow=el.hidden;el.hidden=!willShow;if(btn)btn.innerText=willShow?hideLabel:showLabel;}
function resetAbExpandable(){['conditionsDetail','exceptionsDetail'].forEach(id=>{const el=$(id);if(el)el.hidden=true;});if($('conditionsBtn'))$('conditionsBtn').innerText='Ver condiciones';if($('exceptionsBtn'))$('exceptionsBtn').innerText='Ver excepciones';}
function menuBtn(id){return document.querySelector(`[data-module="${id}"]`);}
function act(b){document.querySelectorAll('.menu button').forEach(x=>x.classList.remove('active')); if(b)b.classList.add('active');}
function canPage(id){if(id==='alertas'||id==='miniia')return !!sessionUser;if(!sessionUser||!MODULES[id])return false;if(ADMIN_ONLY_MODULES.includes(id))return isLocalAdministrator();if(isLocalAdministrator())return true;return Array.isArray(sessionUser.allowed)&&sessionUser.allowed.includes(id);}
function go(id,b){if(!canPage(id))return;if(id==='miniia'&&typeof openDarwenChat==='function'){act(b||menuBtn(id));openDarwenChat();return;}const target=$(id);if(!target){alert('La sección solicitada todavía no está disponible.');return;}act(b||menuBtn(id));document.querySelectorAll('.page').forEach(x=>x.classList.remove('show'));target.classList.add('show'); if(id==='buscador') renderListasABIdle(); if(id==='exclusiones') renderExclusiones(); if(id==='factores') renderFactoresIdle(); if(id==='honorarios') honInit(); if(id==='capacitaciones') renderCapacitaciones(); if(id==='manual') renderManual(); if(id==='peas'){const a=$('peasAnswer');if(a)a.innerHTML='<div class="empty-state">Cargando PEAS…</div>';ensurePeasAssets().then(()=>renderPeas()).catch(err=>{if(a)a.innerHTML='<div class="empty-state">No se pudo cargar PEAS. '+esc(err.message||err)+'</div>';});} if(id==='alertas'&&typeof hub75OnOpen==='function')hub75OnOpen(); if(id==='usuarios')renderUsersAdmin(); if(id==='fuentes')loadSourceCenter();}

const FACTORES_IAFAS=window.FACTORES_IAFAS_DATA||[];
let factoresHasSearched=false;
function factorNorm(v){return String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();}
function factorDisplay(v){const s=String(v??'').trim();if(!s||s==='None')return 'No indicado';if(/por validar/i.test(s))return 'Por validar';return s;}
function factorIsNumeric(v){return /^\d+(?:\.\d+)?$/.test(String(v??'').trim());}
function factorSearchRows(query){
  const q=factorNorm(query);if(!q)return [];
  const aliases={pacifico:['pacifico'],rimac:['rimac'],mapfre:['mapfre'],sanitas:['sanitas'],'la positiva':['la positiva','positiva'],'garantia de salud':['garantia de salud','iafas garantia de salud']};
  let tokens=q.split(/\s+/).filter(Boolean);
  for(const [key,vals] of Object.entries(aliases)){if(vals.some(a=>q.includes(a))){tokens=factorNorm(key).split(/\s+/);break;}}
  return FACTORES_IAFAS.filter(r=>{
    const hay=factorNorm([r.IAFA,r.NOMBRE_REGLA,r.NOMBRE_CONVENIO,r.NOMBRE_PLAN_SALUD,r.TIPO_CONVENIO,r.ESTADO].join(' '));
    return tokens.every(tok=>hay.includes(tok));
  }).sort((a,b)=>{
    const aa=(String(a.CONVENIO_ACTIVO).toUpperCase()==='ACTIVO'?0:1)+(String(a.ESTADO).toUpperCase()==='ACTIVO'?0:2)+(factorIsNumeric(a['FACTOR HONORARIO'])?0:4);
    const bb=(String(b.CONVENIO_ACTIVO).toUpperCase()==='ACTIVO'?0:1)+(String(b.ESTADO).toUpperCase()==='ACTIVO'?0:2)+(factorIsNumeric(b['FACTOR HONORARIO'])?0:4);
    return aa-bb||String(a.IAFA).localeCompare(String(b.IAFA),'es');
  });
}
function factorSummary(rows,key){
  const active=rows.filter(r=>String(r.CONVENIO_ACTIVO).toUpperCase()==='ACTIVO'&&String(r.ESTADO).toUpperCase()==='ACTIVO');
  const pool=active.length?active:rows;
  const numeric=[...new Set(pool.map(r=>String(r[key]??'').trim()).filter(factorIsNumeric))];
  const validations=pool.filter(r=>/por validar/i.test(String(r[key]??''))).length;
  if(numeric.length===1)return {value:numeric[0],note:validations?`${validations} regla(s) adicional(es) por validar`:'Factor común en las reglas activas'};
  if(numeric.length>1)return {value:'Varía',note:`Valores encontrados: ${numeric.join(' · ')}`};
  if(validations)return {value:'Por validar',note:'Consultar con Convenios'};
  const vals=[...new Set(pool.map(r=>factorDisplay(r[key])).filter(v=>v&&v!=='No indicado'))];
  return {value:vals[0]||'No indicado',note:vals.length>1?'Revisar detalle por regla':'Según la información fuente'};
}
function renderFactoresIdle(){if(!factoresHasSearched){if($('factorEmpty'))$('factorEmpty').hidden=false;if($('factorResults'))$('factorResults').hidden=true;}}
function clearFactores(){factoresHasSearched=false;if($('factor_q'))$('factor_q').value='';renderFactoresIdle();if($('factorCount'))$('factorCount').innerText=FACTORES_IAFAS.length+' registros fuente';}
function setFactorQuery(q){if($('factor_q'))$('factor_q').value=q;renderFactores();}
function renderFactores(){
  const query=$('factor_q')?.value||'';factoresHasSearched=true;const rows=factorSearchRows(query);
  if($('factorCount'))$('factorCount').innerText=rows.length+' coincidencias';
  if(!rows.length){if($('factorEmpty')){$('factorEmpty').hidden=false;$('factorEmpty').innerHTML='<div class="empty-state"><b>No encontré factores para esa búsqueda.</b><span>Prueba con el nombre de la IAFA, convenio, plan o regla.</span></div>';}if($('factorResults'))$('factorResults').hidden=true;return;}
  if($('factorEmpty'))$('factorEmpty').hidden=true;if($('factorResults'))$('factorResults').hidden=false;
  const honor=factorSummary(rows,'FACTOR HONORARIO'),serv=factorSummary(rows,'FACTOR SERVICIO');
  $('factorHonorario').innerText=honor.value;$('factorHonorarioNote').innerText=honor.note;
  $('factorServicios').innerText=serv.value;$('factorServiciosNote').innerText=serv.note;
  const companies=[...new Set(rows.map(r=>r.IAFA).filter(Boolean))];
  $('factorCompany').innerText=companies.length===1?companies[0]:(companies.length+' compañías relacionadas');
  $('factorCompanyNote').innerText=companies.length===1?`${rows.length} regla(s) / plan(es) encontrados`:companies.slice(0,3).join(' · ')+(companies.length>3?' · …':'');
  $('factorMatchCount').innerText=rows.length+' coincidencias';
  $('factorResultHint').innerText=(honor.value==='Varía'||serv.value==='Varía'||honor.value==='Por validar'||serv.value==='Por validar')?'El factor depende de la regla o existe información pendiente de validación. Revisa el detalle antes de comunicarlo.':'Los registros coincidentes muestran un factor consistente; revisa el plan/regla si necesitas el sustento específico.';
  $('factorTableBody').innerHTML=rows.map(r=>{
    const active=String(r.ESTADO).toUpperCase()==='ACTIVO'&&String(r.CONVENIO_ACTIVO).toUpperCase()==='ACTIVO';
    const h=factorDisplay(r['FACTOR HONORARIO']),s=factorDisplay(r['FACTOR SERVICIO']);
    return `<tr class="${active?'factor-active':'factor-inactive'}"><td><b>${esc(r.IAFA)}</b><div class="sub">${esc(r.TIPO_CONVENIO||'')}</div></td><td><b>${esc(r.NOMBRE_REGLA||'-')}</b><div class="sub">${esc(r.NOMBRE_CONVENIO||'')}</div></td><td>${esc(r.NOMBRE_PLAN_SALUD||'-')}<div class="sub">Código ${esc(r.CODIGO_PLAN_SALUD||'-')}</div></td><td><span class="factor-state ${active?'is-active':'is-inactive'}">${active?'Activo':'Inactivo'}</span></td><td><span class="factor-value ${h==='Por validar'?'needs-check':''}">${esc(h)}</span></td><td><span class="factor-value ${s==='Por validar'?'needs-check':''}">${esc(s)}</span></td></tr>`;
  }).join('');if(window.v524AfterFactorRender)window.v524AfterFactorRender();
}

function setListasABEmpty(title='Sin búsqueda activa',hint='Busca una prestación para ver coincidencias y detalle sustentado.',state='Sin búsqueda'){setAbComparisonMode(false);$('cnt').innerText='0 registros';$('tb').innerHTML='<tr><td colspan="4"><div class="empty-state">Ingresa una búsqueda para mostrar las coincidencias de Listas AB.</div></td></tr>';$('tec').innerText=title;$('detailHint').innerText=hint;$('l').innerText='-';$('l').className='badgeA';$('c').innerText='-';if($('conditionsState'))$('conditionsState').innerText='-';if($('exceptionsState'))$('exceptionsState').innerText='-';if($('cond'))$('cond').innerText='-';if($('exc'))$('exc').innerText='-';if($('detalles'))$('detalles').innerText='-';$('p').innerHTML='';$('cg').innerText='-';if($('conditionsBtn'))$('conditionsBtn').hidden=true;if($('exceptionsBtn'))$('exceptionsBtn').hidden=true;if($('decisionCompany'))$('decisionCompany').innerText=activeCompanyFilter==='ALL'?'Todas':activeCompanyFilter;resetAbExpandable();if($('abMedsSection'))$('abMedsSection').hidden=true;if($('abMedsList'))$('abMedsList').innerHTML='';}
function renderListasABIdle(){if(!listasAbHasSearched)setListasABEmpty();else render(filtered());}
function clearListasABSearch(){listasAbHasSearched=false;activeFilter='ALL';if($('q'))$('q').value='';document.querySelectorAll('#buscador .filter button').forEach((x,i)=>x.classList.toggle('active',i===0));setListasABEmpty();}
function abNorm(v){return String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();}
function abMedicationList(r){return Array.isArray(r?.MEDICAMENTOS)?r.MEDICAMENTOS:[];}
function abSearchMeta(r,qRaw){
  const q=abNorm(qRaw); if(!q)return {type:'',matched:[],label:''};
  const meds=abMedicationList(r);
  const cq=q.replace(/[^a-z0-9]/g,'');const matched=meds.filter(m=>{const hay=abNorm([m.codigo,m.descripcion,m.display].join(' ')),compact=hay.replace(/[^a-z0-9]/g,'');return hay.includes(q)||(cq.length>=3&&compact.includes(cq));});
  if(matched.length)return {type:'medication',matched,label:`Coincidencia por medicamento: ${matched[0].display||matched[0].codigo}`};
  if(abNorm(r['TECNOLOGÍA']).includes(q))return {type:'technology',matched:[],label:'Coincidencia por tecnología'};
  if(abNorm(r['PALABRAS CLAVE']).includes(q))return {type:'keyword',matched:[],label:'Coincidencia por palabra clave'};
  if(abNorm(r.ID).includes(q))return {type:'id',matched:[],label:'Coincidencia por ID'};
  return {type:'other',matched:[],label:'Coincidencia en información de la tecnología'};
}
function abMedicationRows(r,qRaw){
  const meds=abMedicationList(r); if(!meds.length)return [];
  const meta=abSearchMeta(r,qRaw), matched=new Set(meta.matched.map(m=>`${m.codigo}||${m.descripcion}`));
  return meds.slice().sort((a,b)=>Number(matched.has(`${b.codigo}||${b.descripcion}`))-Number(matched.has(`${a.codigo}||${a.descripcion}`)));
}
function renderAbMedications(r){
  const section=$('abMedsSection'),list=$('abMedsList'),count=$('abMedsCount'),reason=$('abMatchReason');
  if(!section||!list)return;
  const q=($('q')?.value||'').trim(), meds=abMedicationRows(r,q), meta=abSearchMeta(r,q);
  section.hidden=!meds.length;
  if(!meds.length){list.innerHTML='';if(count)count.innerText='0';if(reason)reason.hidden=true;return;}
  if(count)count.innerText=String(meds.length);
  if(reason){reason.hidden=!(meta.type==='medication');reason.innerText=meta.type==='medication'?meta.label:'';}
  const matchKeys=new Set(meta.matched.map(m=>`${m.codigo}||${m.descripcion}`));
  list.innerHTML=meds.map(m=>{const hit=matchKeys.has(`${m.codigo}||${m.descripcion}`);return `<div class="ab-med-row ${hit?'is-match':''}"><span class="ab-med-code">${esc(m.codigo||'—')}</span><span class="ab-med-desc">${esc(m.descripcion||'Descripción no disponible')}</span>${hit?'<span class="ab-med-hit">Coincidencia</span>':''}</div>`}).join('');
}
const AB_SEARCH_INDEX=new WeakMap(),AB_SEARCH_COMPACT=new WeakMap();function abIndex(r){let x=AB_SEARCH_INDEX.get(r);if(x)return x;const parts=[r['COMPAÑÍA'],r['SUB CIA'],r.ID,r.LISTA,r['TECNOLOGÍA'],r['COBERTURA'],r['CONDICIONES'],r['EXCEPCIONES'],r['DETALLES'],r['PALABRAS CLAVE'],r['REQUIERE CG'],r['CÓDIGOS DE FARMACIA VINCULADOS'],r['Medicamento, presentación y concentración'],r['MEDICAMENTOS TEXTO']];x=abNorm(parts.filter(Boolean).join(' | '));AB_SEARCH_INDEX.set(r,x);AB_SEARCH_COMPACT.set(r,x.replace(/[^a-z0-9]/g,''));return x;}function abCompactIndex(r){let x=AB_SEARCH_COMPACT.get(r);if(x!==undefined)return x;abIndex(r);return AB_SEARCH_COMPACT.get(r)||'';}function filtered(){let arr=data;if(activeCompanyFilter!=='ALL')arr=arr.filter(r=>r['COMPAÑÍA']===activeCompanyFilter);if(!['ALL','CG','NO'].includes(activeFilter))arr=arr.filter(r=>r.LISTA===activeFilter);if(activeFilter==='CG')arr=arr.filter(r=>(r['REQUIERE CG']||'').toLowerCase().startsWith('s'));if(activeFilter==='NO')arr=arr.filter(r=>/no cobert/.test((r['COBERTURA']||'').toLowerCase()));const q=($('q')?.value||'').trim();if(q){const nq=abNorm(q),cq=nq.replace(/[^a-z0-9]/g,'');arr=arr.filter(r=>{const hay=abIndex(r);return hay.includes(nq)||(cq.length>=4&&abCompactIndex(r).includes(cq));});}return listasAbHasSearched?arr:[];}
function abResultScore(r,qRaw){
  const q=abNorm(qRaw),meta=abSearchMeta(r,qRaw);let sc=0;
  if(meta.type==='technology')sc+=100;if(meta.type==='medication')sc+=90;if(meta.type==='keyword')sc+=70;if(meta.type==='id')sc+=65;
  const tech=abNorm(r['TECNOLOGÍA']),cov=abNorm(r['COBERTURA']);if(q&&tech===q)sc+=80;if(q&&tech.startsWith(q))sc+=40;if(q&&cov.includes(q))sc+=10;
  return sc;
}
function setAbComparisonMode(on){
  const sum=$('abAllSummary'),single=$('abSingleDetail'),side=$('abSideNote'),layout=document.querySelector('#buscador .v5-result-layout');
  if(sum)sum.hidden=!on;if(single)single.hidden=!!on;if(side)side.hidden=!!on;if(layout)layout.classList.toggle('ab-all-mode',!!on);
}
function renderAbAllSummary(arr){
  const host=$('abAllSummary');if(!host)return;
  const q=($('q')?.value||'').trim();
  const companies=[...new Set(data.map(r=>r['COMPAÑÍA']).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'));
  const grouped=companies.map(company=>{
    const rows=arr.filter(r=>r['COMPAÑÍA']===company).sort((a,b)=>abResultScore(b,q)-abResultScore(a,q));
    return {company,rows,best:rows[0]||null};
  });
  host.innerHTML=`<div class="ab-all-head"><div><span>Comparativa simultánea</span><h3>${q?`Resultados para “${esc(q)}”`:'Todas las IAFAS'}</h3></div><small>${companies.length} IAFAS en paralelo · selecciona una para ver el detalle</small></div><div class="ab-all-grid">`+grouped.map(g=>{
    const r=g.best;if(!r)return `<button class="ab-mini-card is-empty" disabled><div class="ab-mini-top"><b>${esc(g.company)}</b><span>Sin coincidencia</span></div><p>No se encontró una relación directa para esta búsqueda.</p></button>`;
    const cg=abCgLabel(r['REQUIERE CG']);const cond=hasAbValue(r['CONDICIONES'],'cond'),exc=hasAbValue(r['EXCEPCIONES'],'exc');
    const cov=String(r['COBERTURA']||'No especificado').trim();
    return `<button class="ab-mini-card" onclick="abOpenCompany('${esc(g.company).replace(/'/g,"&#39;")}')"><div class="ab-mini-top"><b>${esc(g.company)}</b><span class="ab-mini-list">Lista ${esc(r.LISTA||'-')}</span></div><strong>${esc(r['TECNOLOGÍA']||'Tecnología relacionada')}</strong><p>${esc(cov)}</p><div class="ab-mini-flags"><span class="${cg[0]}">${esc(cg[1])}</span>${cond?'<span class="warn">Condiciones</span>':''}${exc?'<span class="warn">Excepciones</span>':''}</div><small>${g.rows.length} coincidencia${g.rows.length===1?'':'s'}</small></button>`;
  }).join('')+'</div>';
  setAbComparisonMode(true);
  if($('decisionCompany'))$('decisionCompany').innerText='Todas las IAFAS';
  if($('tec'))$('tec').innerText='Comparativa por IAFA';
  if($('detailHint'))$('detailHint').innerText='Vista resumida de todas las IAFAS para la búsqueda realizada.';
  if($('l')){$('l').innerText='Resumen';$('l').className='v5-badge';}
}
window.abOpenCompany=function(company){
  activeCompanyFilter=company;listasAbHasSearched=true;
  document.querySelectorAll('#abCompanyFilters button').forEach(x=>x.classList.toggle('active',x.dataset.company===company));
  render(filtered());
};
function render(arr){current=arr;$('cnt').innerText=arr.length+' registros';if(!listasAbHasSearched){setAbComparisonMode(false);setListasABEmpty();return;}if(!arr.length){setAbComparisonMode(false);window.__AB_VISIBLE_RESULTS=[];$('tb').innerHTML='';$('tec').innerText='Sin resultados';$('detailHint').innerText='Ajusta la búsqueda o cambia el filtro.';$('l').innerText='-';$('c').innerText='-';if($('conditionsState'))$('conditionsState').innerText='-';if($('exceptionsState'))$('exceptionsState').innerText='-';if($('cond'))$('cond').innerText='-';if($('exc'))$('exc').innerText='-';if($('detalles'))$('detalles').innerText='-';$('p').innerHTML='';$('cg').innerText='-';if($('conditionsBtn'))$('conditionsBtn').hidden=true;if($('exceptionsBtn'))$('exceptionsBtn').hidden=true;resetAbExpandable();if($('abMedsSection'))$('abMedsSection').hidden=true;if($('abMedsList'))$('abMedsList').innerHTML='';if(window.v524AfterAbRender)window.v524AfterAbRender();return;}window.__AB_VISIBLE_RESULTS=arr.slice(0,17);$('tb').innerHTML='';if(activeCompanyFilter==='ALL'){renderAbAllSummary(arr);}else{setAbComparisonMode(false);det(0,null);}if(window.v524AfterAbRender)window.v524AfterAbRender();if(window.syncABV5)window.syncABV5();}
function det(i,tr){
  setAbComparisonMode(false);
  document.querySelectorAll('#tb tr').forEach(x=>x.classList.remove('sel'));
  if(tr)tr.classList.add('sel');
  const r=current[i];
  if(!r)return;
  $('tec').innerText=r['TECNOLOGÍA']||'';
  $('l').innerText='Lista '+(r.LISTA||'');
  $('l').className=r.LISTA==='A'?'badgeA':r.LISTA==='B'?'badgeB':'badgeAB';
  $('c').innerText=r['COBERTURA']||'No especificado en la fila.';
  const hasCond=hasAbValue(r['CONDICIONES'],'cond');
  const hasExc=hasAbValue(r['EXCEPCIONES'],'exc');
  if($('conditionsState')){ $('conditionsState').innerText=hasCond?'Sí tiene condiciones':'No tiene condiciones'; $('conditionsState').className='ab-state-pill '+(hasCond?'has':'none'); }
  if($('exceptionsState')){ $('exceptionsState').innerText=hasExc?'Sí tiene excepciones':'No tiene excepciones'; $('exceptionsState').className='ab-state-pill '+(hasExc?'has':'none'); }
  if($('cond'))$('cond').innerText=hasCond?(r['CONDICIONES']||''):'No aplica.';
  if($('exc'))$('exc').innerText=hasExc?(r['EXCEPCIONES']||''):'No aplica.';
  if($('conditionsBtn'))$('conditionsBtn').hidden=!hasCond;
  if($('exceptionsBtn'))$('exceptionsBtn').hidden=!hasExc;
  resetAbExpandable();
  if($('detalles'))$('detalles').innerText=hasAbValue(r['DETALLES'])?r['DETALLES']:'Sin detalle adicional.';
  renderAbMedications(r);
  $('p').innerHTML=(r['PALABRAS CLAVE']||'').split(',').map(x=>x.trim()).filter(Boolean).map(x=>`<span class="chip">${esc(x)}</span>`).join('');
  const cg=abCgLabel(r['REQUIERE CG']);
  $('cg').innerHTML=`<span class="ab-cg-pill ${cg[0]}">${esc(cg[1])}</span>`;
  $('detailHint').innerText=[r.ID,[r['COMPAÑÍA'],r['SUB CIA']].filter(Boolean).join(' · ')].filter(Boolean).join(' · ')+' seleccionado';
  if($('decisionCompany'))$('decisionCompany').innerText=[r['COMPAÑÍA'],r['SUB CIA']].filter(Boolean).join(' · ')||'Pacífico';if(window.v524SyncDecision)window.v524SyncDecision();
}
function hubIaFaButtonLabel(raw){
 const v=String(raw||'').trim();
 const keys={mapfre:'Mapfre',rimac:'Rímac','rímac':'Rímac',pacifico:'Pacífico','pacífico':'Pacífico',positiva:'La Positiva','la positiva':'La Positiva',sanitas:'Sanitas',grandia:'Grandia',chubb:'Chubb',ggss:'GGSS'};
 return keys[v.toLocaleLowerCase('es-PE')]||v.charAt(0).toLocaleUpperCase('es-PE')+v.slice(1).toLocaleLowerCase('es-PE');
}
function hubIaFaBadge(raw){
 const label=hubIaFaButtonLabel(raw).normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Za-z0-9 ]/g,' ').trim();
 const tokens=label.split(/\s+/).filter(Boolean);
 const compact=(s='')=>String(s||'').toUpperCase();
 if(!tokens.length) return 'IA';
 if(tokens.length===1) return compact(tokens[0]).slice(0,2);
 if(compact(tokens[0])==='LA' && tokens[1]) return compact(tokens[1]).slice(0,2);
 return compact((tokens[0][0]||'') + (tokens[1]?.[0]||''));
}
function renderCompanyFilters(){const host=$('abCompanyFilters');if(!host)return;const companies=[...new Set(data.map(r=>r['COMPAÑÍA']).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'));host.innerHTML=['ALL',...companies].map(c=>`<button data-company="${esc(c)}" class="${c===activeCompanyFilter?'active':''}" onclick="companyFilter('${esc(c).replace(/'/g,'&#39;')}',this)">${c==='ALL'?'Todas las IAFAS':esc(hubIaFaButtonLabel(c))}</button>`).join('');renderListTypeFilters();}
function prepareAbSearchIndex(){for(let i=0;i<data.length;i++)abIndex(data[i]);}
function renderListTypeFilters(){const host=$('abTypeFilters');if(!host)return;const lists=[...new Set(data.map(r=>String(r.LISTA||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es',{numeric:true}));host.innerHTML=`<button class="${activeFilter==='ALL'?'active':''}" onclick="filtro('ALL',this)">Todo</button>`+lists.map(l=>`<button class="${activeFilter===l?'active':''}" onclick="filtro('${esc(l).replace(/'/g,'&#39;')}',this)">Lista ${esc(l)}</button>`).join('');}
function renderUpdateStatus(){const s=window.DATA_UPDATE_STATUS||{};if($('dataUpdateStatus'))$('dataUpdateStatus').innerText=`${s.registros||data.length} tecnologías · ${Object.keys(s.companias||{}).length||new Set(data.map(r=>r['COMPAÑÍA'])).size} IAFAS${s.tecnologias_con_medicamentos?` · ${s.tecnologias_con_medicamentos} con farmacia`:''}`;}
function init(){const total=data.length,a=data.filter(r=>r.LISTA==='A').length,b=data.filter(r=>r.LISTA==='B').length,ab=data.filter(r=>r.LISTA==='AB').length,cg=data.filter(r=>(r['REQUIERE CG']||'').toLowerCase().startsWith('s')).length;const medLinks=data.reduce((n,r)=>n+(Array.isArray(r.MEDICAMENTOS)?r.MEDICAMENTOS.length:0),0);if($('kMedLinks'))$('kMedLinks').innerText=medLinks.toLocaleString('es-PE');$('kTotal').innerText=total;$('kA').innerText=a;$('kB').innerText=b+ab;$('kCG').innerText=cg;$('mA').style.width=Math.round(a*100/total)+'%';$('mB').style.width=Math.round((b+ab)*100/total)+'%';$('mCG').style.width=Math.round(cg*100/total)+'%';if($('quickView'))$('quickView').innerHTML=bar('Lista A',a,total)+bar('Lista B / AB',b+ab,total,'teal')+bar('Requieren CG',cg,total,'amber')+data.slice(0,5).map(itemHtml).join('');prepareAbSearchIndex();renderCompanyFilters();renderUpdateStatus();renderListasABIdle();}
function buscar(){listasAbHasSearched=true;render(filtered());}
function filtro(t,b){
  activeFilter=t;
  listasAbHasSearched=true;
  document.querySelectorAll('#buscador .ab-type-filter button').forEach(x=>x.classList.remove('active'));
  if(b)b.classList.add('active');
  render(filtered());
}
function companyFilter(company,b){activeCompanyFilter=company;listasAbHasSearched=true;document.querySelectorAll('#abCompanyFilters button').forEach(x=>x.classList.remove('active'));if(b)b.classList.add('active');render(filtered());}
function decisionHint(kind){if(kind==='review')return 'La regla contiene excepciones extensas que deben revisarse antes de concluir.';if(kind==='no')return 'La prestación figura como no cubierta en el registro consultado.';if(kind==='cg')return 'Gestionar Carta de Garantía según la condición documentada.';if(kind==='rest')return 'La regla requiere validar condiciones específicas antes de concluir.';return 'El registro consultado no exige Carta de Garantía.';}
function csvValue(value){return `"${String(value ?? '').replaceAll('"','""')}"`;}
function exportarCSV(){const rows=listasAbHasSearched?(current.length?current:filtered()):[];if(!rows.length){alert('No hay registros para exportar.');return;}const cols=['COMPAÑÍA','SUB CIA','ID','LISTA','TECNOLOGÍA','COBERTURA','CONDICIONES','EXCEPCIONES','DETALLES','CONDICIONES / EXCEPCIONES','PALABRAS CLAVE','REQUIERE CG','CÓDIGOS DE FARMACIA VINCULADOS','Medicamento, presentación y concentración'];const csv=[cols.map(csvValue).join(',')].concat(rows.map(r=>cols.map(c=>csvValue(r[c])).join(','))).join('\n');const blob=new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='listas_ab_filtrado.csv';a.click();URL.revokeObjectURL(url);}
async function runLocalUpdate(){if(!isLocalAdministrator())return;const msg=$('localUpdateMessage');if(msg)msg.innerText='Validando archivos...';try{if(typeof window.hubApi!=='function')throw new Error('Abre el portal con abrir-portal-local.cmd para actualizar datos.');const result=await window.hubApi('/api/data/update',{method:'POST',body:'{}',headers:{'X-Local-Admin-Token':sessionStorage.getItem('iafas_hub_local_admin_token')||''}});if(msg)msg.innerText=`Actualización completada: ${result.registros} registros. Recargando...`;setTimeout(()=>location.reload(),1200);}catch(err){if(msg)msg.innerText=err.message||'No se pudo aplicar la actualización.';}}
let activeCapFilter='ALL';
let capCurrent=capData;
let capGuideCurrentId='QA-003';
const capGuideMeta={
  'QA-001':{icon:'⚡',label:'Emergencias',title:'Emergencia accidental',example:'Si el accidente ocurrió hoy y la atención inicial se realiza dentro de las 48 horas, la orientación debe distinguir entre atención inicial y continuaciones ambulatorias de hasta 90 días.'},
  'QA-003':{icon:'⏳',label:'Conceptos',title:'Carencia',example:'Si el afiliado recién ingresó al plan, no asumas cobertura integral. Primero revisa si sigue en carencia y si tiene continuidad que la exonere.'},
  'QA-011':{icon:'🔄',label:'Conceptos',title:'Continuidad',example:'Cuando el paciente viene de otro seguro o tiene continuidad registrada, puede quedar exonerado de carencia. Debe validarse en Observaciones de SITEDS.'},
  'QA-023':{icon:'⛔',label:'Conceptos',title:'Exclusión',example:'Si una prestación figura como excluida, no cierres la respuesta de inmediato. Primero confirma si existe una excepción o una condición que cambie la regla.'},
  'QA-024':{icon:'🧩',label:'Conceptos',title:'Excepción',example:'Una exclusión puede habilitarse si se cumple una condición específica. El paso clave es identificar esa condición y contrastarla con el documento aplicable.'},
  'QA-005':{icon:'🧾',label:'SITEDS',title:'SITEDS',example:'Antes de orientar cobertura, revisa plan, beneficio, observaciones, exclusiones, topes y mecanismo de pago. El nombre del plan por sí solo no basta.'},
  'QA-015':{icon:'📘',label:'PEAS',title:'PEAS',example:'El PEAS orienta la revisión de cobertura, pero no reemplaza el plan ni la póliza. Úsalo como referencia y luego contrasta con el documento vigente.'},
  'QA-012':{icon:'🛡️',label:'Conceptos',title:'Carta de Garantía',example:'Si el procedimiento requiere Carta de Garantía, valida su emisión y las condiciones aprobadas antes de comunicar cobertura al paciente.'}
};
// v4.2.68: microvideos retirados; el modulo de Capacitaciones sera redisenado desde cero.
const capTrainingVideos=[];
let capVideoIndex=0;
function capVideoRender(){return;}
function capVideoMove(){return;}
function capVideoTogglePlay(){return;}
function capVideoForGuide(){return;}
const capStop=new Set(['que','es','la','el','los','las','de','del','un','una','se','en','para','por','al','y','o','cuanto','cuantos','cuanta','cuantas','cubre','cubren','aplica','aplican','beneficio','asegurado','paciente']);
function capGuidePool(){return Object.keys(capGuideMeta).map(id=>capData.find(x=>x.id===id)).filter(Boolean);}
function capGuideChecksText(r){return String(r?.revisar||'').split(/,| y /).map(x=>x.trim()).filter(Boolean).slice(0,4);}
function capGuideInfo(r){const meta=capGuideMeta[r?.id]||{};return {icon:meta.icon||'📘',label:meta.label||r?.grupo||'Conceptos',title:meta.title||r?.pregunta||r?.tema||'Concepto',example:meta.example||r?.accion||'Aplicar la regla y contrastar con el documento vigente.'};}
function capGuideCard(r){const info=capGuideInfo(r);return `<button class="cap-guide-card${capGuideCurrentId===r.id?' sel':''}" onclick="capSelectGuide('${r.id}')"><div class="icon">${info.icon}</div><div class="mini"><span>${esc(info.label)}</span><span>p. ${esc(r.pagina)}</span></div><strong>${esc(info.title)}</strong><p>${esc(r.respuesta||r.resumen||'')}</p><div class="cta">Ver concepto →</div></button>`;}
function renderCapGuide(){if(!$('capGuideCards'))return;const pool=capGuidePool();if(!pool.length)return;if(!pool.some(x=>x.id===capGuideCurrentId))capGuideCurrentId=pool[0].id;$('capGuideCards').innerHTML=pool.map(capGuideCard).join('');const current=pool.find(x=>x.id===capGuideCurrentId)||pool[0];const info=capGuideInfo(current);if($('capMetricCount'))$('capMetricCount').innerText=capData.length;if($('capMetricTopics'))$('capMetricTopics').innerText=new Set(capData.map(x=>x.grupo)).size;if($('capGuideGroup'))$('capGuideGroup').innerText=info.label;if($('capGuidePage'))$('capGuidePage').innerText='p. '+current.pagina;if($('capGuideTitle'))$('capGuideTitle').innerText=info.title;if($('capGuideDefinition'))$('capGuideDefinition').innerText=current.respuesta||current.resumen||'-';if($('capGuideExample'))$('capGuideExample').innerText=info.example;const checks=capGuideChecksText(current);if($('capGuideChecks'))$('capGuideChecks').innerHTML=(checks.length?checks:['Revisar la fuente vigente aplicable.']).map(x=>`<li>${esc(x)}</li>`).join('');const gl=$('capGuideLink');if(gl){gl.hidden=true;gl.removeAttribute('href');}if(!$('capVideoDots')?.children.length)capVideoRender(0);}
function capSelectGuide(id){capGuideCurrentId=id;renderCapGuide();capVideoForGuide(id);}
function capUseGuideQuestion(){const pool=capGuidePool();const current=pool.find(x=>x.id===capGuideCurrentId)||pool[0];if(current)capSetQuery(current.pregunta||current.tema||'');}
function capNorm(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();}
function capTokens(q){return capNorm(q).split(/\s+/).filter(x=>x&& !capStop.has(x));}
function capFilter(t,b){activeCapFilter=t;document.querySelectorAll('#capacitaciones .cap-topic-filter button').forEach(x=>x.classList.remove('active'));if(b)b.classList.add('active');renderCapacitaciones();}
function capScore(x,q){const n=capNorm(q),tokens=capTokens(q);const question=capNorm(x.pregunta||x.tema);const aliases=capNorm(x.aliases);const keys=capNorm(x.keywords);const answer=capNorm(x.respuesta||x.resumen);const all=[question,aliases,keys,answer].join(' ');let score=0;if(!n)return 1;if(question===n)score+=500;if(question.includes(n)||aliases.includes(n))score+=180;tokens.forEach(tok=>{if(question.includes(tok))score+=35;if(aliases.includes(tok))score+=30;if(keys.includes(tok))score+=22;if(answer.includes(tok))score+=8;if(all.includes(tok))score+=3;});const must=tokens.filter(tok=>tok.length>=4);if(must.length&&must.every(tok=>all.includes(tok)))score+=80;return score;}
function capOncologyQuery(q){return /\b(oncol|cancer|tumor|neoplas|quimio|radioterap|pet\s*scan|anatomia\s*patologica)/i.test(capNorm(q));}
function filteredCaps(){let arr=capData;const q=($('cap_q')?.value||'').trim();if(q&&capOncologyQuery(q))return capData.filter(x=>x.id==='QA-009');if(activeCapFilter!=='ALL')arr=arr.filter(x=>x.grupo===activeCapFilter);if(q){arr=arr.map(x=>({...x,_score:capScore(x,q)})).filter(x=>x._score>=22).sort((a,b)=>b._score-a._score);}return arr;}
function capCard(r,i){const title=r.pregunta||r.tema;const answer=r.respuesta||r.resumen;return `<button class="cap-topic-card" data-i="${i}" onclick="capDetail(${i},this)"><div class="cap-topic-top"><span class="cap-topic-group">${esc(r.grupo)}</span><span class="cap-topic-page">p. ${esc(r.pagina)}</span></div><strong>${esc(title)}</strong><p>${esc(answer)}</p><span class="cap-topic-action">Ver respuesta →</span></button>`;}
function capSetQuery(q){const el=$('cap_q');if(!el)return;el.value=q;activeCapFilter='ALL';document.querySelectorAll('#capacitaciones .cap-topic-filter button').forEach((x,i)=>x.classList.toggle('active',i===0));renderCapacitaciones();el.focus();}
function renderCapacitaciones(){if(!$('capCards'))return;renderCapGuide();const q=($('cap_q')?.value||'').trim();capCurrent=filteredCaps();$('capCount').innerText=capCurrent.length+(q?' respuestas':' preguntas');if(!capCurrent.length){$('capCards').innerHTML='<div class="empty-state">No encontré una respuesta sustentada en esta capacitación.</div>';if($('capTitle'))$('capTitle').innerText='Respuesta no encontrada';if($('capResumen'))$('capResumen').innerText='Respuesta no encontrada en la capacitación cargada.';if($('capDecision'))$('capDecision').innerText='Revisar otra fuente vigente o escalar la consulta si se necesita resolver el caso.';if($('capReq'))$('capReq').innerText='-';if($('capAlertas'))$('capAlertas').innerText='No se mostrará una respuesta inferida sin sustento.';if($('capFuente'))$('capFuente').innerText='Fuente no encontrada';if($('capKeywords'))$('capKeywords').innerHTML='';return;}$('capCards').innerHTML=capCurrent.map(capCard).join('');capDetail(0,document.querySelector('#capCards .cap-topic-card'));}
function capDetail(i,tr){document.querySelectorAll('#capCards .cap-topic-card').forEach(x=>x.classList.remove('sel'));if(tr)tr.classList.add('sel');const r=capCurrent[i];if(!r)return;const title=r.pregunta||r.tema;const answer=r.respuesta||r.resumen;$('capIafas').innerText=r.estado==='no_identificado'?'No especificado':r.grupo;$('capTitle').innerText=title;$('capResumen').innerText=answer;$('capDecision').innerText=r.accion||r.decision||'Revisar la fuente antes de concluir.';$('capReq').innerText=r.revisar||'-';$('capAlertas').innerText=r.alerta||r.alertas||'-';$('capFuente').innerText=r.pagina?`${r.fuente} · p. ${r.pagina}`:r.fuente;$('capKeywords').innerHTML=(r.keywords||'').split(/[, ]+/).map(x=>x.trim()).filter(Boolean).slice(0,12).map(x=>`<span class="chip">${esc(x)}</span>`).join('');const l=$('capPageLink');if(l){l.hidden=true;l.removeAttribute('href');}if(capGuideMeta[r.id]){capGuideCurrentId=r.id;renderCapGuide();capVideoForGuide(r.id);}}
// v5.56 · Exclusions redesigned to mirror Listas AB: button filters, comparative cards first, clean detail on click.
let excCurrent=[],excSelected=-1,excLimit=10;
const EXC_COMPANIES=['Mapfre','Rímac','Sanitas','Pacífico','Positiva'];
const excFilters={iafa:'ALL',clas:'ALL',seg:'ALL'};
function excSafe(v){return esc(String(v??''));}
function excNormalized(s){return normText(s).replace(/\s+/g,' ').trim();}
function excShort(text,max=155){const clean=String(text||'').replace(/\s+/g,' ').trim();if(!clean)return '';return clean.length>max?clean.slice(0,max-1).trimEnd()+'…':clean;}
function excFilterOptions(){return {
  iafa:[{value:'ALL',label:'Todas las IAFAS'},...EXC_COMPANIES.map(v=>({value:v,label:hubIaFaButtonLabel(v)}))],
  clas:[{value:'ALL',label:'Todo'},{value:'Exclusión',label:'Exclusión'},{value:'Exclusión condicionada',label:'Exclusión condicionada'}],
  seg:[{value:'ALL',label:'Todo'},{value:'Farmacia',label:'Farmacia'},{value:'Laboratorio',label:'Laboratorio'},{value:'Procedimiento',label:'Procedimiento'},{value:'Otros',label:'Otros'}]
};}
function excFilterSetup(){const opts=excFilterOptions();const company=$('excCompanyFilters'),clas=$('excClassFilters'),seg=$('excSegmentFilters');if(company){company.innerHTML=opts.iafa.map(o=>`<button type="button" class="${excFilters.iafa===o.value?'active':''}" onclick="excSetFilter('iafa','${o.value}')">${excSafe(o.label)}</button>`).join('');}
if(clas){clas.innerHTML=opts.clas.map(o=>`<button type="button" class="${excFilters.clas===o.value?'active':''}" onclick="excSetFilter('clas','${o.value}')">${excSafe(o.label)}</button>`).join('');}
if(seg){seg.innerHTML=opts.seg.map(o=>`<button type="button" class="${excFilters.seg===o.value?'active':''}" onclick="excSetFilter('seg','${o.value}')">${excSafe(o.label)}</button>`).join('');}
}
function excSetFilter(kind,value){excFilters[kind]=value;excLimit=10;renderExclusiones();}
function excHasFilters(){return Boolean(($('exc_q')?.value||'').trim()||Object.values(excFilters).some(v=>v!=='ALL'));}
function filteredExclusiones(){const q=excNormalized($('exc_q')?.value||'');let arr=(window.EXCLUSIONES_IAFAS||[]).filter(r=>(excFilters.iafa==='ALL'||r.IAFA===excFilters.iafa)&&(excFilters.clas==='ALL'||r['Clasificación']===excFilters.clas)&&(excFilters.seg==='ALL'||r['Segmentación']===excFilters.seg));if(q){const words=q.split(' ').filter(Boolean);arr=arr.map(r=>{const concept=excNormalized(r.Concepto);const exception=excNormalized(r['Excepción de la Exclusión']);const text=excNormalized([r.IAFA,r.Concepto,r['Clasificación'],r['Segmentación'],r['Excepción de la Exclusión'],r['Salvedades y condiciones registradas'],r['Texto fuente o síntesis identificada'],r['PDF fuente']].join(' '));let score=0;if(concept===q)score+=240;if(concept.includes(q))score+=140;if(exception.includes(q))score+=90;if(text.includes(q))score+=60;words.forEach(w=>{if(concept.includes(w))score+=24;if(exception.includes(w))score+=18;if(text.includes(w))score+=8;});return {...r,_score:score};}).filter(r=>r._score>0).sort((a,b)=>b._score-a._score||String(a.IAFA).localeCompare(String(b.IAFA),'es')||String(a.Concepto).localeCompare(String(b.Concepto),'es'));}else{arr=arr.sort((a,b)=>String(a.IAFA).localeCompare(String(b.IAFA),'es')||String(a.Concepto).localeCompare(String(b.Concepto),'es'));}return arr;}
function excComparison(){const root=$('excCompareGrid');if(!root)return;const all=window.EXCLUSIONES_IAFAS||[];root.innerHTML=EXC_COMPANIES.map(name=>{const rows=all.filter(r=>r.IAFA===name);const ex=rows.filter(r=>r['Clasificación']==='Exclusión').length;const cond=rows.filter(r=>r['Clasificación']==='Exclusión condicionada').length;return `<button type="button" class="exc55-company-tile" onclick="excPickCompany('${name}')"><span>${excSafe(name)}</span><strong>${rows.length}</strong><small>${ex} exclusiones · ${cond} condicionadas</small></button>`;}).join('');}
function excPickCompany(name){excFilters.iafa=name;excLimit=10;renderExclusiones();}
function excResultCard(r,i){const exception=r['Excepción de la Exclusión']||'Sin excepción específica registrada en la fuente';return `<button type="button" class="exc55-result-card ${r['Clasificación']==='Exclusión condicionada'?'is-conditioned':'is-exclusion'}" onclick="exclusionDetail(${i})"><div class="exc55-card-top"><span class="exc55-card-iafa">${excSafe(r.IAFA)}</span><span class="exc55-card-tag">${excSafe(r['Clasificación'])}</span></div><h3>${excSafe(r.Concepto||'Sin nombre registrado')}</h3><p>${excSafe(excShort(exception,145))}</p><div class="exc55-card-bottom"><span>${excSafe(r['Segmentación']||'No especificado')}</span><b>Ver detalle ↗</b></div></button>`;}
function excRenderActiveFilters(){const host=$('excActiveFilters');if(!host)return;const items=[];const q=($('exc_q')?.value||'').trim();if(q)items.push('Búsqueda: “'+excSafe(q)+'”');if(excFilters.iafa!=='ALL')items.push('IAFA: '+excSafe(excFilters.iafa));if(excFilters.clas!=='ALL')items.push('Tipo: '+excSafe(excFilters.clas));if(excFilters.seg!=='ALL')items.push('Segmentación: '+excSafe(excFilters.seg));host.innerHTML=items.length?items.map(x=>`<span class="exc55-active-pill">${x}</span>`).join(''):'<span class="exc55-active-pill">Todas las IAFAS</span><span class="exc55-active-pill">Todas las exclusiones</span>';}
// v5.58: group equivalent display rules while preserving their EPS/Seguros/plan variants.
function excRuleKey(r){return ['IAFA','Concepto','Clasificación','Segmentación','Excepción de la Exclusión'].map(k=>excNormalized(r[k])).join('||');}
function excVariants(source, current){
 const groups=new Map();
 source.forEach((r,i)=>{const key=excRuleKey(r);if(!groups.has(key))groups.set(key,[]);groups.get(key).push({r,i});});
 return [...groups.entries()].map(([key,variants])=>({key,variants,first:variants[0],selected:variants.find(x=>x.i===current)||variants[0]}));
}
function excProductLabel(r){const label=String(r['EPS/Seguros/plan']||'').trim();return label||'Producto no especificado';}
function excProductSummary(r){const text=excProductLabel(r);return text.length>90?text.slice(0,89)+'…':text;}
// v5.57: one comparative card per IAFA (as Listas AB); never render a catalog of cards.
function excResultCards(){
 const target=$('excRows');if(!target)return;
 const companies=excFilters.iafa==='ALL'?EXC_COMPANIES:[excFilters.iafa];
 target.innerHTML=`<div class="exc57-comparison-grid">${companies.map(name=>{
  const candidates=excCurrent.map((r,i)=>({r,i})).filter(({r})=>r.IAFA===name);
  // The grouping above uses a local index; translate its first member back to the global search index.
  const unique=new Map();candidates.forEach(({r,i})=>{const key=excRuleKey(r);if(!unique.has(key))unique.set(key,{r,i});});
  const primary=unique.values().next().value;
  if(!primary)return `<article class="exc57-compare-card exc57-none"><div class="exc57-top"><strong>${excSafe(name)}</strong><span>0 coincidencias</span></div><div class="exc57-empty">No encontrado en esta fuente</div><small>La ausencia de coincidencias no confirma cobertura.</small></article>`;
  const r=primary.r;
  return `<button type="button" class="exc57-compare-card" onclick="exclusionDetail(${primary.i})"><div class="exc57-top"><strong>${excSafe(name)}</strong><span>${unique.size} concepto${unique.size===1?'':'s'}</span></div><h3>${excSafe(r.Concepto)}</h3><p>${excSafe(r['Clasificación'])}</p><div class="exc57-card-foot"><span>${excSafe(r['Segmentación']||'No especificado')}</span><b>Ver detalle ↗</b></div>${unique.size>1?`<small class="exc57-more-note">+ ${unique.size-1} concepto${unique.size===2?'':'s'} relacionado${unique.size===2?'':'s'}</small>`:''}</button>`;
 }).join('')}</div>`;
 const more=$('excMore');if(more)more.hidden=true;
}
function exclusionDetail(i){
 const r=excCurrent[i];if(!r)return;excSelected=i;
 const exception=r['Excepción de la Exclusión']||'No especificada en la fuente';
 const groupKey=excRuleKey(r);
 const sameRule=excCurrent.map((x,j)=>({x,j})).filter(({x})=>excRuleKey(x)===groupKey);
 const product=excProductLabel(r);
 const detail=$('excDecision');
 if(detail)detail.innerHTML=`<div class="v5-result-top"><div><div class="v5-result-meta"><span class="v5-badge cyan">${excSafe(r.IAFA)}</span><span class="v5-badge">${excSafe(r['Clasificación'])}</span><span class="v5-badge">${excSafe(r['Segmentación'])}</span></div><h2>${excSafe(r.Concepto)}</h2><div class="exc58-product-label"><small>PRODUCTO / PLAN</small><strong>${excSafe(product)}</strong></div></div></div><div class="exc55-verdict-line"><div><small>CLASIFICACIÓN EN LA FUENTE</small><strong>${excSafe(r['Clasificación'])}</strong></div><div><small>SEGMENTACIÓN</small><span>${excSafe(r['Segmentación']||'No especificado')}</span></div></div><div class="exc55-rule"><small>EXCEPCIÓN DE LA EXCLUSIÓN</small><p>${excSafe(exception)}</p></div>${sameRule.length>1?`<div class="exc58-variants"><div><small>OTROS PRODUCTOS / PLANES CON ESTA MISMA REGLA</small><p>Selecciona el producto para consultar su documento fuente.</p></div><div class="exc58-variant-choices">${sameRule.map(({x,j})=>`<button type="button" class="${j===i?'active':''}" aria-pressed="${j===i}" onclick="exclusionDetail(${j})">${excSafe(excProductLabel(x))}</button>`).join('')}</div></div>`:''}`;
 const note=$('excSideNote');
 if(note)note.innerHTML=`<div class="v5-kicker">REFERENCIA DOCUMENTAL</div><h3>${excSafe(r.IAFA)}</h3><div><span>Concepto</span><b>${excSafe(r.Concepto)}</b></div><div><span>Producto / plan</span><b>${excSafe(product)}</b></div><div><span>Clasificación</span><b>${excSafe(r['Clasificación'])}</b></div><div><span>Segmentación</span><b>${excSafe(r['Segmentación'])}</b></div><div><span>PDF fuente</span><b>${excSafe(r['PDF fuente']||'No especificado')}</b></div><p class="exc55-source-note">Nombre del documento declarado en el Excel. Valida el PDF y el plan aplicable antes de comunicar una decisión.</p>`;
 // Do not show the same concept/rule a second time in additional matches.
 const relatedMap=new Map();
 excCurrent.forEach((x,j)=>{if(x.IAFA!==r.IAFA)return;const key=excRuleKey(x);if(key===groupKey)return;if(!relatedMap.has(key))relatedMap.set(key,[]);relatedMap.get(key).push({x,j});});
 const related=[...relatedMap.values()].map(group=>group[0]);
 const section=$('excRelatedSection');if(section)section.hidden=related.length===0;
 const cnt=$('excRelatedCount');if(cnt)cnt.textContent=related.length+' concepto'+(related.length===1?'':'s')+' diferente'+(related.length===1?'':'s');
 const others=$('excRelatedRows');
 if(others)others.innerHTML=related.length?`<details class="exc57-related-disclosure"><summary>Ver ${related.length} concepto${related.length===1?'':'s'} adicional${related.length===1?'':'es'} de ${excSafe(r.IAFA)}</summary><div class="exc57-related-scroll">${related.map(({x,j})=>`<button type="button" class="exc55-match" onclick="exclusionDetail(${j})"><span class="exc55-match-content"><small>${excSafe(x['Clasificación'])} · ${excSafe(x['Segmentación'])}</small><strong>${excSafe(x.Concepto)}</strong><small>${excSafe(excProductSummary(x))}</small></span><span class="exc55-match-arrow">↗</span></button>`).join('')}</div></details>`:'';
 const pos=$('excDetailPosition');if(pos)pos.textContent='Concepto seleccionado · '+excCurrent.length+' registros encontrados';
 const list=$('excSearchArea'),view=$('excDetailArea');if(list)list.hidden=true;if(view)view.hidden=false;view?.scrollIntoView({behavior:'instant',block:'start'});
}
function excBackToResults(){const view=$('excDetailArea'),list=$('excSearchArea');if(view)view.hidden=true;if(list)list.hidden=false;list?.scrollIntoView({behavior:'instant',block:'start'});}
function renderExclusiones(){
 if(!$('excCompareGrid'))return;
 excFilterSetup();excCurrent=filteredExclusiones();
 const query=($('exc_q')?.value||'').trim();
 const total=(window.EXCLUSIONES_IAFAS||[]).length;
 const compare=$('excCompareArea'),list=$('excSearchArea'),detail=$('excDetailArea');
 if($('excCount'))$('excCount').textContent=query?new Set(excCurrent.map(excRuleKey)).size+' conceptos encontrados':'Fuente: '+total+' registros';
 if(compare)compare.hidden=Boolean(query);
 if(list)list.hidden=!query;
 if(detail)detail.hidden=true;
 excSelected=-1;
 if(!query){excComparison();return;}
 excRenderActiveFilters();
 if($('excMatchCount')){const unique=new Set(excCurrent.map(excRuleKey)).size;$('excMatchCount').textContent=unique+' concepto'+(unique===1?'':'s')+' encontrado'+(unique===1?'':'s');}
 excResultCards();
}
function showMoreExclusions(){/* v5.57: comparative cards never expand into a wall of results. */}
function clearExclusiones(){if($('exc_q'))$('exc_q').value='';excFilters.iafa='ALL';excFilters.clas='ALL';excFilters.seg='ALL';excLimit=10;renderExclusiones();}
let activeManualFilter='ALL';
let manualCurrent=(window.manualData&&window.manualData.length?window.manualData:manualData);
const manualRecords=(window.manualData&&window.manualData.length?window.manualData:manualData.map((x,i)=>({id:'MNF-FALLBACK-'+i,page:x.page||1,chapterId:x.categoria||'manual',chapter:x.categoria||'Manual',chapterPages:String(x.page||''),heading:x.tema||'Norma',text:[x.resumen,x.sustento,x.uso,x.alerta].filter(Boolean).join('\n'),keywords:x.keywords||''})));
const manualChapters=(window.manualChapters&&window.manualChapters.length?window.manualChapters:[...new Map(manualRecords.map(x=>[x.chapterId,{id:x.chapterId,title:x.chapter,pages:x.chapterPages,count:manualRecords.filter(r=>r.chapterId===x.chapterId).length}])).values()]);
const manualExcludedSearchSections=new Set(['indice','glosario','anexos']);
function manualAllowedForSearch(r){return !manualExcludedSearchSections.has(String(r.chapterId||'').toLowerCase());}
function manualTitle(r){return r.heading||r.tema||r.title||'Norma';}
function manualBody(r){return r.text||[r.resumen,r.sustento,r.uso,r.alerta].filter(Boolean).join('\n')||'';}
function manualKind(r){return r.chapter||r.categoria||'Manual';}
const manualStop=new Set(['como','cuando','donde','para','porque','sobre','segun','cual','cuales','tiene','debe','deben','esta','este','estos','estas','manual','norma','normas','factura','facturacion','medica','medico','auditoria','paciente','pacientes','hacer','puede','pueden','cuanto','cuantos']);
function normText(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();}
function manualTokens(q){return normText(q).match(/[a-z0-9]{3,}/g)?.filter(w=>!manualStop.has(w))||[];}
function manualFilter(t,b){activeManualFilter=t;document.querySelectorAll('#manualChapterList .manual-chapter').forEach(x=>x.classList.remove('active'));if(b)b.classList.add('active');renderManual();}
function clearManualSearch(){if($('manual_q'))$('manual_q').value='';activeManualFilter='ALL';renderManual();}
function manualScore(r,tokens,phrase){const base=normText([manualKind(r),manualTitle(r),manualBody(r),r.keywords].join(' '));let score=0;if(phrase&&base.includes(phrase))score+=80;tokens.forEach(tok=>{if(normText(manualTitle(r)).includes(tok))score+=18;if(normText(manualKind(r)).includes(tok))score+=8;if(normText(r.keywords).includes(tok))score+=8;const safe=tok.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');const hits=(base.match(new RegExp(safe,'g'))||[]).length;score+=Math.min(hits,8)*5;});return score;}
function filteredManual(){let arr=manualRecords;if(activeManualFilter!=='ALL')arr=arr.filter(x=>x.chapterId===activeManualFilter);const q=($('manual_q')?.value||'').trim();const phrase=normText(q);const tokens=manualTokens(q);if(!q)return [];arr=arr.filter(manualAllowedForSearch);return arr.map(r=>({...r,_score:manualScore(r,tokens,phrase)})).filter(r=>r._score>0).sort((a,b)=>b._score-a._score||a.page-b.page);}
function renderManualChapters(){if(!$('manualChapterList'))return;const total=manualRecords.length;const allActive=activeManualFilter==='ALL'?' active':'';$('manualChapterList').innerHTML=`<button class="manual-chapter${allActive}" onclick="manualFilter('ALL',this)"><b>Todos los capítulos</b><span>${total} bloques textuales</span></button>`+manualChapters.map(c=>`<button class="manual-chapter${activeManualFilter===c.id?' active':''}" onclick="manualFilter('${esc(c.id)}',this)"><b>${esc(c.title)}</b><span>p. ${esc(c.pages)} · ${c.count} bloques</span></button>`).join('');}
function linkPdf(page){return 'static/docs/manual-normas-facturacion.pdf#page='+page;}
function manualCitation(r){return `${esc(manualKind(r))} · p. ${r.page} · ${esc(r.id)}`;}
function manualCard(r,i){return `<article class="manual-result" onclick="manualDetail(${i})"><div class="manual-result-head"><span class="badgeA">p. ${r.page}</span><b>${esc(manualTitle(r))}</b></div><p>${esc(manualBody(r))}</p><div class="manual-result-foot"><span>${manualCitation(r)}</span><a href="${linkPdf(r.page)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">Ver PDF</a></div></article>`;}
function renderManual(){if(!$('manualResults'))return;const q=($('manual_q')?.value||'').trim();const listPanel=document.querySelector('#manual .manual-list-panel');manualCurrent=filteredManual();$('manualCount').innerText=manualCurrent.length+' resultados';if($('manualAnswer'))$('manualAnswer').style.display=q?'block':'none';if(listPanel)listPanel.style.display=q&&manualCurrent.length?'block':'none';if(!q){$('manualAnswer').innerHTML='';$('manualResults').innerHTML='';return;}if(!manualCurrent.length){$('manualAnswer').innerHTML='<div class="empty-state">No encontré una coincidencia textual. Prueba con menos palabras.</div>';$('manualResults').innerHTML='';return;}manualDetail(0);$('manualResults').innerHTML=manualCurrent.slice(0,24).map(manualCard).join('');}
function manualDetail(i){const r=manualCurrent[i];if(!r)return;const query=($('manual_q')?.value||'').trim();$('manualAnswer').innerHTML=`<div class="manual-answer-top"><div><span>Respuesta textual ${query?'para la búsqueda':'del capítulo'}</span><h3>${esc(manualTitle(r))}</h3></div><a class="source-link" href="${linkPdf(r.page)}" target="_blank" rel="noopener">Abrir página ${r.page}</a></div><blockquote>${esc(manualBody(r))}</blockquote><div class="manual-citation"><b>Cita:</b> ${manualCitation(r)}</div><div class="chips">${(r.keywords||'').split(',').map(x=>x.trim()).filter(Boolean).slice(0,10).map(x=>`<span class="chip">${esc(x)}</span>`).join('')}</div>`;document.querySelectorAll('.manual-result').forEach((x,idx)=>x.classList.toggle('sel',idx===i));}

let activePeasChapter='ALL';
let activePeasType='ALL';
let peasCurrent=[];
const peasStop=new Set(['como','cuando','donde','para','porque','sobre','segun','cual','cuales','tiene','debe','deben','esta','este','estos','estas','peas','plan','esencial','aseguramiento','salud','persona','paciente','pacientes','hacer','puede','pueden','esta','estan','incluye','cubierto','cobertura']);
function peasNorm(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();}
function peasTokens(q){return peasNorm(q).match(/[a-z0-9.]{2,}/g)?.filter(w=>!peasStop.has(w))||[];}
window.PEAS_DOCUMENT_URL="https://www.pacifico.com.pe/documents/28730/81920846/Plan%2BEsencial%2Bde%2BAseguramiento%2Ben%2BSalud%2B-%2BPEAS.pdf/2e559526-39ff-8898-5d02-fddcd59ca5ff?t=1679325659183";
function peasPdf(page){return window.PEAS_DOCUMENT_URL+'#page='+page;}
function peasCitation(r){return `${esc(r.chapter||'PEAS')} · p. ${r.page} · ${esc(r.id||'PEAS')}`;}
function peasChapterFilter(id,b){activePeasChapter=id;document.querySelectorAll('#peasChapterList .manual-chapter').forEach(x=>x.classList.remove('active'));if(b)b.classList.add('active');renderPeas();}
function peasTypeFilter(type,b){activePeasType=type;document.querySelectorAll('.peas-type-filter button').forEach(x=>x.classList.remove('active'));if(b)b.classList.add('active');renderPeas();}
function clearPeasSearch(){if($('peas_q'))$('peas_q').value='';activePeasChapter='ALL';activePeasType='ALL';document.querySelectorAll('.peas-type-filter button').forEach((x,i)=>x.classList.toggle('active',i===0));renderPeas();}
function peasScoreText(text,tokens,phrase){const base=peasNorm(text);let score=0;if(phrase&&base.includes(phrase))score+=120;tokens.forEach(tok=>{const safe=tok.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');const hits=(base.match(new RegExp(safe,'g'))||[]).length;score+=Math.min(hits,10)*6;});return score;}
function buildPeasPool(){const pool=[];const conds=window.peasConditions||[];const procs=window.peasProcedures||[];const pages=window.peasPages||[];conds.forEach(c=>pool.push({type:'COND',id:c.id,page:c.page,chapterId:c.chapterId,chapter:c.chapter,heading:c.title,text:[c.definition,(c.cie10||[]).join('\n')].filter(Boolean).join('\n'),condition:c.title,cie10:c.cie10||[],raw:c}));procs.forEach(p=>pool.push({type:'PROC',id:p.id,page:p.page,chapterId:p.chapterId,chapter:p.chapter,heading:p.code+' - '+p.denomination,text:p.context||p.denomination,condition:p.condition,code:p.code,denomination:p.denomination,raw:p}));pages.forEach(p=>pool.push({type:'TEXT',id:p.id,page:p.page,chapterId:p.chapterId,chapter:p.chapter,heading:p.heading,text:p.text,raw:p}));return pool;}
function peasConditionKey(name){return peasNorm(name).replace(/\s+/g,' ').trim();}
// Indexed search for PEAS: build once after lazy data assets load.
let peasIndexSource=null,peasIndexByCondition=new Map(),peasIndexEntries=[];
function ensurePeasSearchIndex(){
  const source=window.peasProcedures||[];
  if(peasIndexSource===source)return;
  peasIndexSource=source;
  peasIndexByCondition=new Map();
  peasIndexEntries=[];
  for(const p of source){
    const key=peasConditionKey(p.condition);
    let group=peasIndexByCondition.get(key);
    if(!group){group=[];peasIndexByCondition.set(key,group)}
    group.push(p);
    peasIndexEntries.push({p,key,search:peasNorm([p.condition,p.code,p.denomination,p.context,p.chapter].join(' ')),code:peasNorm(p.code)});
  }
}
function peasProceduresForCondition(name){ensurePeasSearchIndex();return peasIndexByCondition.get(peasConditionKey(name))||[];}
function peasConditionSearchText(c){return [c.title,c.definition,(c.cie10||[]).join(' '),c.chapter].join(' ');}
function peasRelatedProcedures(c,q){
  const all=peasProceduresForCondition(c.title);
  if(!q)return all.slice(0,50);
  const tokens=peasTokens(q),phrase=peasNorm(q),scores=[];
  for(const p of all){
    const txt=peasNorm([p.code,p.denomination,p.context,p.condition].join(' '));
    let score=peasScoreNormalized(txt,tokens,phrase);
    if(tokens.some(t=>peasNorm(p.code).includes(t)))score+=120;
    scores.push({p,score});
  }
  scores.sort((a,b)=>b.score-a.score||a.p.page-b.p.page);
  return scores.slice(0,80).map(({p,score})=>({...p,_score:score}));
}
function peasScoreNormalized(normalized,tokens,phrase){
  let score=phrase&&normalized.includes(phrase)?120:0;
  for(const t of tokens){let pos=0,hits=0;while(hits<10&&(pos=normalized.indexOf(t,pos))!==-1){hits++;pos+=t.length;}score+=hits*6;}
  return score;
}
function peasConditionMatchesFromProcedure(q){
  ensurePeasSearchIndex();
  const tokens=peasTokens(q),phrase=peasNorm(q),scores=new Map();
  for(const {key,search,code} of peasIndexEntries){
    let score=peasScoreNormalized(search,tokens,phrase);
    if(tokens.some(t=>code.includes(t)))score+=120;
    if(score>0)scores.set(key,(scores.get(key)||0)+score);
  }
  return scores;
}
function filteredPeas(){
  const q=($('peas_q')?.value||'').trim(),phrase=peasNorm(q),tokens=peasTokens(q);
  let conds=window.peasConditions||[];
  if(activePeasChapter!=='ALL')conds=conds.filter(c=>c.chapterId===activePeasChapter);
  // The initial PEAS view is a light landing state, not a query over all 9,542 rows.
  if(!q)return [];
  if(activePeasType==='PROC'){
    ensurePeasSearchIndex();
    const results=[];
    for(const {p,search,code} of peasIndexEntries){
      if(activePeasChapter!=='ALL'&&p.chapterId!==activePeasChapter)continue;
      let score=peasScoreNormalized(search,tokens,phrase);
      if(tokens.some(t=>code.includes(t)))score+=120;
      if(score>0)results.push({type:'PROC',id:p.id,page:p.page,chapterId:p.chapterId,chapter:p.chapter,heading:p.code+' - '+p.denomination,text:p.context||p.denomination,condition:p.condition,code:p.code,denomination:p.denomination,raw:p,_score:score});
    }
    return results.sort((a,b)=>b._score-a._score||a.page-b.page).slice(0,120);
  }
  if(activePeasType==='TEXT'){
    let pages=window.peasPages||[];
    if(activePeasChapter!=='ALL')pages=pages.filter(p=>p.chapterId===activePeasChapter);
    return pages.map(p=>({type:'TEXT',id:p.id,page:p.page,chapterId:p.chapterId,chapter:p.chapter,heading:p.heading,text:p.text,raw:p,_score:peasScoreText([p.heading,p.text,p.chapter].join(' '),tokens,phrase)})).filter(r=>r._score>0).sort((a,b)=>b._score-a._score||a.page-b.page).slice(0,100);
  }
  const procScores=peasConditionMatchesFromProcedure(q);
  // Important: related procedures are calculated only after the user selects one condition.
  return conds.map(c=>{
    const score=peasScoreText(peasConditionSearchText(c),tokens,phrase)+(procScores.get(peasConditionKey(c.title))||0);
    return {type:'COND',id:c.id,page:c.page,chapterId:c.chapterId,chapter:c.chapter,heading:c.title,text:c.definition||'',condition:c.title,cie10:c.cie10||[],raw:c,_score:score};
  }).filter(r=>r._score>0).sort((a,b)=>b._score-a._score||a.page-b.page).slice(0,100);
}
function renderPeasChapters(){if(!$('peasChapterList'))return;const chapters=window.peasChapters||[];const stats=window.peasStats||{};const allActive=activePeasChapter==='ALL'?' active':'';$('peasChapterList').innerHTML=`<button class="manual-chapter${allActive}" onclick="peasChapterFilter('ALL',this)"><b>Todos los capítulos</b><span>${stats.pages||922} páginas · ${stats.conditions||0} condiciones · ${stats.procedures||0} prestaciones</span></button>`+chapters.map(c=>`<button class="manual-chapter${activePeasChapter===c.id?' active':''}" onclick="peasChapterFilter('${esc(c.id)}',this)"><b>${esc(c.title)}</b><span>p. ${esc(c.pages)} · ${c.count||0} páginas</span></button>`).join('');}
function peasKindLabel(t){return t==='COND'?'Condición asegurable':t==='PROC'?'Prestación / tabla':'Texto fuente';}
function peasCard(r,i){let body='';if(r.type==='COND'){body=`<p>${esc(r.text||'Condición asegurable registrada en el PEAS.')}</p>${(r.cie10&&r.cie10.length)?`<div class="chips">${r.cie10.slice(0,6).map(x=>`<span class="chip">${esc(x)}</span>`).join('')}</div>`:''}<div class="sub">${(r.related||[]).length} prestaciones / filas relacionadas</div>`;}else if(r.type==='PROC'){body=`<div class="peas-table-row"><span>Código</span><b>${esc(r.code)}</b><span>Denominación</span><b>${esc(r.denomination)}</b><span>Condición</span><b>${esc(r.condition)}</b></div><p>${esc(r.text)}</p>`;}else{body=`<p>${esc(r.text)}</p>`;}return `<article class="manual-result peas-result" onclick="peasDetail(${i})"><div class="manual-result-head"><span class="badgeA">p. ${r.page}</span><span class="status rest">${peasKindLabel(r.type)}</span><b>${esc(r.heading)}</b></div>${body}<div class="manual-result-foot"><span>${peasCitation(r)}</span><a href="${peasPdf(r.page)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">Ver PDF</a></div></article>`;}
function renderPeas(){if(!$('peasResults'))return;const stats=window.peasStats||{};if($('peasPagesKpi'))$('peasPagesKpi').innerText=stats.pages||922;if($('peasCondKpi'))$('peasCondKpi').innerText=stats.conditions||0;if($('peasProcKpi'))$('peasProcKpi').innerText=stats.procedures||0;renderPeasChapters();peasCurrent=filteredPeas();$('peasCount').innerText=peasCurrent.length+' resultados';if($('peasChapterHint'))$('peasChapterHint').innerText=activePeasChapter==='ALL'?'Mostrando todos los capítulos.':'Filtrado por capítulo.';if(!peasCurrent.length){$('peasAnswer').innerHTML='<div class="empty-state">No encontré coincidencias. Prueba con CIE-10, nombre de diagnóstico, procedimiento o menos palabras.</div>';$('peasResults').innerHTML='';return;}peasDetail(0);$('peasResults').innerHTML=peasCurrent.map(peasCard).join('');}
function peasProcedureTable(rows){if(!rows||!rows.length)return '<div class="empty-state">No se encontraron prestaciones tabulares relacionadas para esta condición.</div>';return `<div class="peas-side-table"><table><thead><tr><th>Página</th><th>Código</th><th>Procedimiento / Prestación</th><th>Sustento / precisión</th></tr></thead><tbody>${rows.map(p=>`<tr><td><a href="${peasPdf(p.page)}" target="_blank" rel="noopener">p. ${p.page}</a></td><td><b>${esc(p.code||'')}</b></td><td>${esc(p.denomination||'')}</td><td>${esc((p.context||'').slice(0,260))}${(p.context||'').length>260?'...':''}</td></tr>`).join('')}</tbody></table></div>`;}
function peasDetail(i){const r=peasCurrent[i];if(!r)return;let detail='';if(r.type==='COND'){const rows=r.related||peasRelatedProcedures(r.raw, $('peas_q')?.value||'');detail=`<div class="peas-decision-layout"><div class="peas-general-card"><div class="field"><b>Diagnóstico / condición asegurable</b><p>${esc(r.heading)}</p></div><div class="field"><b>Información general del diagnóstico</b><blockquote>${esc(r.text||'El PEAS registra esta condición asegurable. Revisar las prestaciones y precisiones relacionadas en la tabla lateral.')}</blockquote></div>${(r.cie10&&r.cie10.length)?`<div class="field"><b>Diagnósticos CIE-10 relacionados</b><div class="peas-cie-list">${r.cie10.map(x=>`<span>${esc(x)}</span>`).join('')}</div></div>`:''}<div class="manual-citation"><b>Fuente:</b> ${peasCitation(r)}</div></div><div class="peas-related-card"><div class="manual-answer-top compact"><div><span>Tabla relacionada del PEAS</span><h3>Prestaciones asociadas</h3></div><span class="pill blue">${rows.length} filas</span></div>${peasProcedureTable(rows)}</div></div>`;}else if(r.type==='PROC'){const cond=(window.peasConditions||[]).find(c=>peasConditionKey(c.title)===peasConditionKey(r.condition));const rows=cond?peasRelatedProcedures(cond,$('peas_q')?.value||r.code):[];detail=`<div class="peas-decision-layout"><div class="peas-general-card"><div class="field"><b>Condición asegurable</b><p>${esc(r.condition)}</p></div><div class="peas-table-detail"><div><span>Código del procedimiento</span><b>${esc(r.code)}</b></div><div><span>Denominación</span><b>${esc(r.denomination)}</b></div></div><blockquote>${esc(r.text)}</blockquote><div class="manual-citation"><b>Fuente:</b> ${peasCitation(r)}</div></div><div class="peas-related-card"><div class="manual-answer-top compact"><div><span>Tabla relacionada del PEAS</span><h3>Prestaciones de la misma condición</h3></div><span class="pill blue">${rows.length} filas</span></div>${peasProcedureTable(rows)}</div></div>`;}else{detail=`<blockquote>${esc(r.text)}</blockquote><div class="manual-citation"><b>Fuente:</b> ${peasCitation(r)}</div>`;}$('peasAnswer').innerHTML=`<div class="manual-answer-top"><div><span>${peasKindLabel(r.type)}</span><h3>${esc(r.heading)}</h3></div><a class="source-link" href="${peasPdf(r.page)}" target="_blank" rel="noopener">Abrir página ${r.page}</a></div>${detail}`;document.querySelectorAll('.peas-result').forEach((x,idx)=>x.classList.toggle('sel',idx===i));}


function syncVersion(){const el=document.querySelector('.app-version');if(el)el.textContent='IAFAS HUB v4.2.129 · LOGIN RESPONSIVE · 09SEP2026';}
function initMenuHover(){document.querySelectorAll('.menu button').forEach(btn=>{if(btn.dataset.hoverReady)return;btn.dataset.hoverReady='1';btn.addEventListener('mouseenter',()=>btn.classList.add('menu-hover'));btn.addEventListener('mouseleave',()=>btn.classList.remove('menu-hover'));btn.addEventListener('focus',()=>btn.classList.add('menu-hover'));btn.addEventListener('blur',()=>btn.classList.remove('menu-hover'));});}
function applyTheme(){const mode=localStorage.getItem(THEME_STORAGE_KEY)||'light';document.body.classList.toggle('light-theme',mode==='light');initMenuHover();const btn=$('themeToggle');if(btn){const label=mode==='light'?'Cambiar a modo oscuro':'Cambiar a modo claro';btn.title=label;btn.setAttribute('aria-label',label);}}
function toggleTheme(){const next=document.body.classList.contains('light-theme')?'dark':'light';localStorage.setItem(THEME_STORAGE_KEY,next);applyTheme();}

let activeIntelSource='ALL';
function intelSourceFilter(src,b){activeIntelSource=src;document.querySelectorAll('.intelligence-source-filter button').forEach(x=>x.classList.remove('active'));if(b)b.classList.add('active');renderIntelligence();}
function clearIntelligenceSearch(){if($('intel_q'))$('intel_q').value='';activeIntelSource='ALL';document.querySelectorAll('.intelligence-source-filter button').forEach((x,i)=>x.classList.toggle('active',i===0));renderIntelligence();}
function intelTokens(q){return normText(q).match(/[a-z0-9.]{2,}/g)?.filter(w=>!manualStop.has(w)&&!peasStop.has(w))||[];}
function intelScore(text,tokens,phrase){const base=normText(text);let score=0;if(!tokens.length&&phrase)return 0;if(phrase&&base.includes(phrase))score+=140;tokens.forEach(tok=>{const safe=tok.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');const hits=(base.match(new RegExp(safe,'g'))||[]).length;score+=Math.min(hits,12)*8;});return score;}
function intelSourceAllowed(src){return activeIntelSource==='ALL'||activeIntelSource===src;}
function buildExclusionPoolForIntelligence(q){const tokens=intelTokens(q);const phrase=normText(q);return (window.EXCLUSIONES_IAFAS||[]).map(r=>{const text=[r.id,r.tipo,r.grupo,r.iafas,r.resumen,r.regla,r.keywords].join(' ');const score=intelScore(text,tokens,phrase);if(score>0)return {source:'Exclusiones IAFAS',kind:r.tipo,title:r.grupo,subtitle:r.iafas,text:[r.resumen,r.regla].filter(Boolean).join(' '),page:null,score};}).filter(Boolean).sort((a,b)=>b.score-a.score).slice(0,20);}
function buildIntelligencePool(q){const tokens=intelTokens(q);const phrase=normText(q);let out=[];
  if(intelSourceAllowed('LISTAS')) data.forEach(r=>{const text=[r['COMPAÑÍA'],r['SUB CIA'],r.ID,r.LISTA,r['TECNOLOGÍA'],r['COBERTURA'],r['CONDICIONES / EXCEPCIONES'],r['PALABRAS CLAVE'],r['REQUIERE CG'],r['MEDICAMENTOS TEXTO']].join(' ');const score=intelScore(text,tokens,phrase);if(score>0)out.push({source:'Listas AB',kind:'Cobertura',title:r['TECNOLOGÍA'],subtitle:`${r.ID} · Lista ${r.LISTA} · ${[r['COMPAÑÍA'],r['SUB CIA']].filter(Boolean).join(' · ')}`,text:`${r['COBERTURA']} ${r['CONDICIONES / EXCEPCIONES']}`,page:null,action:()=>{activeFilter='ALL';listasAbHasSearched=true;go('buscador',menuBtn('buscador'));$('q').value=r.ID;render(filtered());},score});});
  if(intelSourceAllowed('MANUAL')) manualRecords.filter(manualAllowedForSearch).forEach(r=>{const text=[manualKind(r),manualTitle(r),manualBody(r),r.keywords].join(' ');const score=intelScore(text,tokens,phrase);if(score>0)out.push({source:'Manual de Normas',kind:manualKind(r),title:manualTitle(r),subtitle:`${manualKind(r)} · p. ${r.page}`,text:manualBody(r),page:r.page,url:'static/docs/manual-normas-facturacion.pdf#page='+r.page,score});});
  if(intelSourceAllowed('PEAS')) filteredPeasForIntelligence(q).forEach(r=>{out.push(r);});
  if(intelSourceAllowed('EXC')) buildExclusionPoolForIntelligence(q).forEach(r=>out.push(r));
  if(intelSourceAllowed('CAP')) capData.forEach(r=>{const text=[r.grupo,r.pregunta,r.tema,r.respuesta,r.resumen,r.accion,r.decision,r.revisar,r.alerta,r.alertas,r.fuente,r.keywords,r.aliases].join(' ');const score=intelScore(text,tokens,phrase);if(score>0)out.push({source:'Capacitaciones IAFAS',kind:r.grupo||'Capacitación',title:r.pregunta||r.tema,subtitle:`${r.fuente||'Capacitación'} · p. ${r.pagina||''}`,text:[r.respuesta||r.resumen,r.accion||r.decision,r.revisar,r.alerta||r.alertas].filter(Boolean).join(' '),page:r.pagelink||r.pagina,score});});
  return out.sort((a,b)=>b.score-a.score).slice(0,60);
}
function filteredPeasForIntelligence(q){const oldType=activePeasType,oldChapter=activePeasChapter;activePeasType='ALL';activePeasChapter='ALL';const results=filteredPeas().slice(0,25).map(r=>({source:'PEAS',kind:peasKindLabel(r.type),title:r.heading,subtitle:`${r.chapter||'PEAS'} · p. ${r.page}`,text:r.type==='COND'?[r.text,(r.cie10||[]).join(' '),`Prestaciones relacionadas: ${(r.related||[]).slice(0,8).map(p=>p.code+' '+p.denomination).join('; ')}`].filter(Boolean).join('\n'):(r.text||''),page:r.page,url:peasPdf(r.page),score:r._score||1}));activePeasType=oldType;activePeasChapter=oldChapter;return results;}
function intelCard(r,i){const open=r.url?`<a href="${r.url}" target="_blank" rel="noopener" onclick="event.stopPropagation()">Abrir fuente</a>`:'';return `<article class="manual-result intelligence-card" onclick="intelDetail(${i})"><div class="manual-result-head"><span class="badgeA">${esc(r.source)}</span><span class="status rest">${esc(r.kind)}</span><b>${esc(r.title)}</b></div><p>${esc((r.text||'').slice(0,380))}${(r.text||'').length>380?'...':''}</p><div class="manual-result-foot"><span>${esc(r.subtitle||'Fuente documental')}</span>${open}</div></article>`;}
let intelCurrent=[];
function renderIntelligence(){if(!$('intelResults'))return;const q=($('intel_q')?.value||'').trim();if(!q){$('intelCount').innerText='0 resultados';$('intelAnswer').innerHTML='<div class="empty-state">Escribe una consulta para buscar en la biblioteca del Hub.</div>';$('intelResults').innerHTML='';return;}intelCurrent=buildIntelligencePool(q);$('intelCount').innerText=intelCurrent.length+' resultados';if(!intelCurrent.length){$('intelAnswer').innerHTML='<div class="empty-state">No encontré coincidencias. Prueba con menos palabras o con un código como K35, UCI, PEAS, apendicitis, carta de garantía.</div>';$('intelResults').innerHTML='';return;}intelDetail(0);$('intelResults').innerHTML=intelCurrent.map(intelCard).join('');}
function intelDetail(i){const r=intelCurrent[i];if(!r)return;const link=r.url?`<a class="source-link" href="${r.url}" target="_blank" rel="noopener">Abrir fuente</a>`:'';$('intelAnswer').innerHTML=`<div class="manual-answer-top"><div><span>${esc(r.source)} · ${esc(r.kind)}</span><h3>${esc(r.title)}</h3></div>${link}</div><blockquote>${esc(r.text||'')}</blockquote><div class="manual-citation"><b>Fuente:</b> ${esc(r.subtitle||r.source)}</div>`;document.querySelectorAll('.intelligence-card').forEach((x,idx)=>x.classList.toggle('sel',idx===i));}

let guideStep=0;
const GUIDE_SEEN_KEY='panel_ab_guide_seen_v429';
const GUIDE_STEPS=[
  {kicker:'Bienvenida',title:'Empecemos',text:'El Hub te muestra las herramientas disponibles para tu perfil.',module:'inicio',note:'Ruta recomendada',bullets:['Explora los accesos habilitados para tu cuenta.','Los resultados deben sustentarse en fuentes verificables.','Usa la navegación para llegar a la información que necesitas.'],nav:0,search:'Pregunta por PEAS, UCI, carta de garantía o una prestación.'},
  {kicker:'Chat virtual',title:'Darbot',text:'Chat conversacional para orientar consultas, ubicar fuentes probables, advertir riesgos y proponer validaciones mínimas.',module:'miniia',note:'Cómo leerlo',bullets:['Abre Darbot desde el botón flotante o desde el menú lateral.','Describe el caso con palabras simples: prestación, diagnóstico, cobro, IAFAS o regla.','Darbot descompone el caso, contrasta varias fuentes del Hub y muestra el sustento utilizado antes de concluir.'],nav:1,search:'Ejemplo: cobro de instrumentista según manual.'},
  {kicker:'Coberturas',title:'Listas AB',text:'Permite ubicar prestaciones, estado de cobertura, condiciones, excepciones y si requiere carta de garantía.',module:'buscador',note:'Lectura operativa',bullets:['Busca por ID, tecnología, palabra clave, cobertura o condición.','Selecciona una fila para ver la decisión rápida y las excepciones.','No cierres una respuesta solo con la lista: valida convenio, póliza y vigencia.'],nav:2,search:'Buscar tecnología, palabra clave o ID.'},
  {kicker:'Biblioteca inteligente',title:'Manual de Normas y PEAS',text:'El Manual responde reglas de facturación; PEAS responde condiciones asegurables, CIE-10 y prestaciones relacionadas.',module:'manual',note:'Diferencia clave',bullets:['Manual: cobros, honorarios, UCI, sala, farmacia, alta, auditoría y reglas administrativas.','PEAS: diagnósticos, condiciones asegurables, CIE-10 y prestaciones del plan esencial.','Usa el botón Ver documento o Abrir PDF para validar la página fuente.'],nav:3,search:'Manual: honorarios médicos. PEAS: K35 apendicitis.'},
  {kicker:'Operación',title:'Capacitaciones y operación',text:'Reúne fichas operativas por IAFAS, canales de consulta, emergencias y terminología para el equipo.',module:'capacitaciones',note:'Uso diario',bullets:['Capacitaciones resume requisitos, alertas y fuentes por aseguradora.','Las capacitaciones facilitan la consulta de reglas operativas y sus fuentes.','Glosario ayuda a alinear términos antes de escalar un caso.'],nav:4,search:'Buscar capacitación, contacto, requisito o alerta.'}
];
function guideVisual(step){
  const items=[['Inicio','inicio'],['Darbot','miniia'],['Listas','buscador'],['Manual/PEAS','manual'],['Operación','capacitaciones']].filter(item=>canPage(item[1])).map(item=>item[0]);
  return `<div class="guide-video"><div class="guide-video-top"><i></i><i></i><i></i></div><div class="guide-video-body"><div class="guide-video-nav">${items.map((x,i)=>`<span class="${i===step.nav?'active':''}" title="${esc(x)}"></span>`).join('')}</div><div class="guide-video-main"><span class="guide-video-line"></span><span class="guide-video-line short"></span><div class="guide-video-search">${esc(step.search)}<b></b></div><div class="guide-video-grid"><span class="guide-video-card"></span><span class="guide-video-card"></span><span class="guide-video-card"></span><span class="guide-video-card"></span></div></div></div><i class="guide-video-cursor"></i></div>`;
}
// El manual original solo recorre las herramientas autorizadas para la sesion.
function guideCanShow(step){
  if(!sessionUser||!step)return false;
  if(step.module==='inicio')return true;
  if(step.module==='manual')return canPage('manual')||canPage('peas');
  return canPage(step.module);
}
function setGuideStep(i){
  i=Math.max(0,Math.min(i,GUIDE_STEPS.length-1));
  if(!guideCanShow(GUIDE_STEPS[i])){
    const first=GUIDE_STEPS.findIndex(guideCanShow);
    if(first<0){closeGuide();return;}i=first;
  }
  const step=GUIDE_STEPS[Math.max(0,Math.min(i,GUIDE_STEPS.length-1))]; guideStep=GUIDE_STEPS.indexOf(step);
  if(!$('guideOverlay'))return;
  if($('guideShell'))$('guideShell').classList.remove('welcome-mode');
  const selective=!isLocalAdministrator()&&['manual','capacitaciones'].includes(step.module);
  $('guideKicker').innerText=step.kicker;$('guideTitle').innerText=selective?(MODULES[step.module]?.name||step.title):step.title;$('guideText').innerText=selective?'Consulta las fuentes y funcionalidades habilitadas para tu perfil.':step.text;$('guideNoteTitle').innerText=step.note;
  $('guideBullets').innerHTML=(selective?['Abre únicamente las opciones disponibles para tu cuenta.','Verifica la fuente y los criterios correspondientes.']:step.bullets).map(x=>`<li>${esc(x)}</li>`).join('');
  $('guideVisual').innerHTML=guideVisual(step);
  $('guidePrimary').innerText=step.module==='inicio'?'Ir al inicio':'Ir a '+step.title;
  const visibleGuideSteps=GUIDE_STEPS.filter(guideCanShow);$('guideProgress').style.width=Math.round(((visibleGuideSteps.findIndex(x=>x===step)+1)/Math.max(1,visibleGuideSteps.length))*100)+'%';
  document.querySelectorAll('[data-guide-step]').forEach((b,idx)=>{b.hidden=!guideCanShow(GUIDE_STEPS[Number(b.dataset.guideStep)]);b.classList.toggle('active',Number(b.dataset.guideStep)===guideStep);});
  document.querySelectorAll('.guide-filmstrip i').forEach((x,idx)=>x.classList.toggle('active',idx<=guideStep));
}
function showGuideWelcome(){if($('guideShell'))$('guideShell').classList.add('welcome-mode');}
function openGuide(step='welcome'){if(!$('guideOverlay')||!sessionUser)return;document.querySelectorAll('[data-guide-step]').forEach(b=>{const i=Number(b.dataset.guideStep);b.hidden=!guideCanShow(GUIDE_STEPS[i]);}); if(!isLocalAdministrator()){const notice=$('guideText');if(notice)notice.textContent='Accede únicamente a los módulos habilitados para tu cuenta.';}document.body.classList.add('guide-focus');$('guideOverlay').classList.remove('app-hidden');if(step==='welcome')showGuideWelcome();else setGuideStep(step);}
function startGuide(){setGuideStep(0);}
function closeGuide(markSeen=false){if($('guideOverlay'))$('guideOverlay').classList.add('app-hidden');document.body.classList.remove('guide-focus');if(markSeen)sessionStorage.setItem(GUIDE_SEEN_KEY,'1');}
function nextGuideStep(){const next=GUIDE_STEPS.findIndex((step,i)=>i>guideStep&&guideCanShow(step));if(next>=0)setGuideStep(next);else closeGuide(true);}
function guidePrimaryAction(){const step=GUIDE_STEPS[guideStep];closeGuide(true);if(step.module==='miniia'&&typeof openDarwenChat==='function'){openDarwenChat();return;}const target=step.module==='manual'&&!canPage('manual')&&canPage('peas')?'peas':step.module;if(canPage(target))go(target,menuBtn(target));}
function maybeOpenGuide(){if(sessionStorage.getItem(GUIDE_SEEN_KEY)==='1')return;setTimeout(()=>openGuide('welcome'),350);}

function userAllowedModules(user){return user.allowed?.includes('*')?['*']:(user.allowed||[]).filter(id=>MODULES[id]);}
function userDisplayName(name,user){return user?.displayName||sessionUser?.displayName||name;}
function permissionLabel(id){return MODULES[id]?.name||id;}
function renderPermissionEditor(selected=userModulesForRole($('adminRole')?.value||'Consulta rápida')){
  if(!$('adminPermissions'))return;
  const allSelected=selected.includes('*');
  const targetName=normalizeUserName($('adminUserName')?.value||editingUser||'');
  $('adminPermissions').innerHTML=Object.entries(MODULES).filter(([id])=>id!=='lista'&&id!=='retrospectiva').map(([id,mod])=>{
    const reserved=ADMIN_ONLY_MODULES.includes(id);
    const checked=reserved?targetName==='dcolan':(allSelected||selected.includes(id));
    const disabled=reserved?'disabled':'';
    const hint=reserved?'<small>Reservado para dcolan</small>':`<small>${esc(mod.group)}</small>`;
    return `<label class="permission-item"><input type="checkbox" value="${esc(id)}" ${checked?'checked':''} ${disabled}><span><b>${esc(mod.name)}</b>${hint}</span></label>`;
  }).join('');
}
function syncRolePermissions(){const role=$('adminRole')?.value||'Consulta rápida';renderPermissionEditor(userModulesForRole(role));}
function resetUserForm(){
  editingUser=null;
  if($('userFormTitle'))$('userFormTitle').innerText='Nuevo usuario';
  if($('adminSubmitBtn'))$('adminSubmitBtn').innerText='Crear usuario';
  if($('adminUserName')){$('adminUserName').value='';$('adminUserName').disabled=false;}
  if($('adminDisplayName'))$('adminDisplayName').value='';
  if($('adminPassword'))$('adminPassword').value='';
  if($('adminRole'))$('adminRole').value='Consulta rápida';
  if($('adminActive'))$('adminActive').checked=true;
  if($('userFormMessage'))$('userFormMessage').innerText='';
  renderPermissionEditor(userModulesForRole('Consulta rápida'));
}
function selectedPermissions(){
  return [...document.querySelectorAll('#adminPermissions input:checked')].map(x=>x.value);
}
function saveUserFromForm(event){
  event.preventDefault();
  if(!isLocalAdministrator())return;
  const name=normalizeUserName($('adminUserName')?.value);
  const pass=$('adminPassword')?.value||'';
  const wasEditing=!!editingUser;
  const message=$('userFormMessage');
  const fail=text=>{if(message)message.textContent=text;else alert(text);};
  if(!/^[a-z0-9._-]{3,40}$/.test(name)){fail('El usuario debe tener 3 a 40 caracteres: letras, números, punto, guion o guion bajo.');return;}
  if(wasEditing&&editingUser!==name){fail('No se permite cambiar el identificador de un usuario existente.');return;}
  if(!wasEditing&&USERS[name]){fail('Este usuario ya existe. Ingresa otro identificador.');return;}
  if(!wasEditing&&!pass){fail('Define una contraseña para el nuevo usuario.');return;}
  if(pass&&pass.length<8){fail('La contraseña debe tener al menos 8 caracteres.');return;}
  if(name==='dcolan'&&pass&&pass!==USERS.dcolan?.password){fail('Para cambiar la contraseña de dcolan, actualiza la matriz y el servidor local conjuntamente.');return;}
  const existing=USERS[name]||{};
  const allowed=name==='dcolan'?[...ALL_ACCESS_MODULES]:selectedPermissions().filter(id=>!ADMIN_ONLY_MODULES.includes(id));
  const role=name==='dcolan'?'Superadmin':($('adminRole').value==='Superadmin'?'Admin':$('adminRole').value);
  const active=name==='dcolan'?true:!!$('adminActive').checked;
  USERS[name]={...existing,password:pass||existing.password,role,allowed,active,
    localCreated:!Object.prototype.hasOwnProperty.call(DEFAULT_USERS,name),
    displayName:($('adminDisplayName').value||name).trim(),createdAt:existing.createdAt||new Date().toLocaleDateString('es-PE')};
  saveUsers();renderUsersAdmin();
  if(sessionUser?.name===name){
    sessionUser=effectiveUserAccess(name,{name,role:USERS[name].role,allowed:USERS[name].allowed,displayName:USERS[name].displayName});
    window.sessionUser=sessionUser;
    sessionStorage.setItem('panel_ab_user',JSON.stringify(sessionUser));
    if($('userName'))$('userName').innerText=USERS[name].displayName||name;
    setTimeout(()=>applyAccess(),0);
  }
  resetUserForm();admin64CloseUser();
  const msg=$('admin64StatusMessage');
  if(msg)msg.textContent=wasEditing?'Cambios guardados. Los permisos se aplican al iniciar sesión.':'Usuario creado. Puedes iniciar sesión desde este navegador.';
}
function editUser(name){
  if(!isLocalAdministrator())return;
  const user=USERS[name];if(!user)return;
  admin64OpenUser(false);
  editingUser=name;
  $('userFormTitle').innerText='Editar usuario';
  if($('adminSubmitBtn'))$('adminSubmitBtn').innerText='Actualizar usuario';
  $('adminUserName').value=name;$('adminUserName').disabled=true;
  $('adminDisplayName').value=user.displayName||name;
  $('adminPassword').value='';
  $('adminRole').value=user.role||'Consulta rápida';
  $('adminActive').checked=user.active!==false;
  renderPermissionEditor(user.allowed||userModulesForRole(user.role));
  if($('userFormMessage'))$('userFormMessage').innerText='Deja la contraseña vacía si no deseas cambiarla.';
}
function toggleUserActive(name){
  if(!isLocalAdministrator())return;
  if(DEFAULT_USERS[name]){alert('Los usuarios base deben permanecer activos.');return;}
  USERS[name].active=USERS[name].active===false;
  saveUsers();renderUsersAdmin();
}
function deleteUser(name){
  if(!isLocalAdministrator())return;
  if(DEFAULT_USERS[name]){alert('Los usuarios base no se eliminan.');return;}
  if(sessionUser?.name===name){alert('No puedes eliminar el usuario con el que estás conectado.');return;}
  if(confirm('¿Eliminar este usuario del portal?')){delete USERS[name];saveUsers();renderUsersAdmin();resetUserForm();}
}
let admin64SelectedUserFilter='ALL';
function admin64UserFilter(value,button){admin64SelectedUserFilter=value;document.querySelectorAll('[data-user-filter]').forEach(x=>x.classList.toggle('active',x===button));renderUsersAdmin();}
function admin64OpenUser(fresh=true){if(!isLocalAdministrator())return;if(fresh)resetUserForm();const el=$('admin64UserOverlay');if(el){el.hidden=false;document.body.classList.add('admin64-dialog-open');}if(fresh)$('adminUserName')?.focus();}
function admin64CloseUser(){const el=$('admin64UserOverlay');if(el)el.hidden=true;document.body.classList.remove('admin64-dialog-open');}
function admin64ShowSourceUpload(show){if(!isLocalAdministrator())return;const el=$('admin64UploadSection');if(!el)return;el.hidden=!show;if(show)el.scrollIntoView({behavior:'smooth',block:'start'});else cancelSourcePreview();}
function admin64FilterSources(){const q=String($('admin64SourceSearch')?.value||'').trim().toLocaleLowerCase('es');document.querySelectorAll('#sourceCards .source-status-card').forEach(card=>{card.hidden=!card.textContent.toLocaleLowerCase('es').includes(q)});}
function renderUsersAdmin(){
  if(!isLocalAdministrator()||!$('usersTable'))return;
  const names=Object.keys(USERS).sort((a,b)=>a.localeCompare(b));
  const active=names.filter(n=>USERS[n].active!==false).length;
  if($('userCount'))$('userCount').textContent=String(names.length);
  if($('admin64Active'))$('admin64Active').textContent=String(active);
  if($('admin64Inactive'))$('admin64Inactive').textContent=String(names.length-active);
  const query=String($('admin64Search')?.value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es').trim();
  const visible=names.filter(name=>{
    const u=USERS[name];
    const matches=!query||[name,u.displayName||'',u.role||''].join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es').includes(query);
    return matches&&(admin64SelectedUserFilter==='ALL'||(admin64SelectedUserFilter==='active'?u.active!==false:u.active===false));
  });
  $('usersTable').innerHTML=visible.length?visible.map(name=>{
    const u=USERS[name],perms=userAllowedModules(u);
    const count=perms.includes('*')?'Todos':(name==='dcolan'?'Todos':String(perms.length));
    const state=u.active===false?'Inactivo':'Activo';
    return `<tr><td><strong>${esc(userDisplayName(name,u))}</strong><small>${esc(name)}${name==='dcolan'?' · principal':''}</small></td><td>${esc(u.role||'Consulta rápida')}</td><td><span class="admin64-status ${u.active===false?'is-off':'is-on'}">${state}</span></td><td>${esc(count)} módulos</td><td class="admin64-actions"><button type="button" onclick="editUser('${esc(name)}')">Editar</button>${DEFAULT_USERS[name]?'':`<button type="button" onclick="toggleUserActive('${esc(name)}')">${u.active===false?'Activar':'Desactivar'}</button><button type="button" class="admin64-danger" onclick="deleteUser('${esc(name)}')">Eliminar</button>`}</td></tr>`;
  }).join(''):'<tr><td colspan="5" class="admin64-empty">No hay usuarios con esos criterios.</td></tr>';
  if(!$('adminPermissions')?.children.length)resetUserForm();
}
// v5.72: The top navigation is rebuilt from the authenticated user's allowlist.
// Unauthorized labels are never retained in the active navigation DOM.
const hubNavRoot=document.querySelector('.v516-nav');
const hubNavBlueprint=hubNavRoot?Array.from(hubNavRoot.children).map(node=>node.cloneNode(true)):[];
function renderAuthorizedNavigation(){
  if(!hubNavRoot||!sessionUser)return;
  const authorized=hubNavBlueprint.map(template=>{
    const item=template.cloneNode(true);
    if(item.dataset.module){return canPage(item.dataset.module)?item:null;}
    if(item.dataset.accessGroup){
      const allowed=item.dataset.accessGroup.split(',').map(x=>x.trim()).filter(Boolean).filter(canPage);
      if(!allowed.length)return null;
      item.querySelectorAll('.v5-pop [data-module]').forEach(link=>{
        if(!canPage(link.dataset.module))link.remove();
      });
      if(!item.querySelector('.v5-pop [data-module]'))return null;
      item.dataset.accessGroup=allowed.join(',');
      return item;
    }
    return null;
  }).filter(Boolean);
  hubNavRoot.replaceChildren(...authorized);
  hubNavRoot.querySelectorAll('.v5-pop').forEach(pop=>pop.classList.remove('open'));
  const activePage=document.querySelector('.page.show')?.id;
  if(typeof window.syncV5Nav==='function')syncV5Nav(activePage&&canPage(activePage)?activePage:'inicio');
}
function applyAccess(){
  const isAdmin=isLocalAdministrator();
  const isDcolan=String(sessionUser?.name||'').trim().toLowerCase()==='dcolan';
  document.body.classList.toggle('limited-role',!isAdmin);
  document.querySelectorAll('[data-admin-only]').forEach(el=>{el.hidden=!isAdmin;el.classList.toggle('v517-hidden',!isAdmin);});
  document.querySelectorAll('[data-dcolan-only]').forEach(el=>{el.hidden=!isDcolan;});
  if($('userName'))$('userName').innerText=userDisplayName(sessionUser.name,USERS[sessionUser.name]||sessionUser);
  document.querySelectorAll('[data-module]').forEach(el=>{const mod=el.getAttribute('data-module');el.hidden=!canPage(mod);});
  document.querySelectorAll('.v5-pop a[data-module],.v5-pop button[data-module]').forEach(el=>{el.hidden=!canPage(el.dataset.module);});
  document.querySelectorAll('[data-hub-route]').forEach(el=>{const list=el.dataset.hubRoute.split(',');el.hidden=!list.some(canPage);});
  document.querySelectorAll('.page').forEach(el=>{if(el.id&&MODULES[el.id])el.hidden=!canPage(el.id);});
  document.querySelectorAll('#central,#glosario,[data-module="central"],[data-module="glosario"]').forEach(el=>{el.hidden=true;el.classList?.remove('show');});
  document.querySelectorAll('#usuarios,#fuentes').forEach(el=>{el.hidden=!isAdmin;el.classList.toggle('v517-hidden',!isAdmin);});
  document.querySelectorAll('.menu-group-label').forEach(label=>{let n=label.nextElementSibling,visible=false;while(n&&!n.classList?.contains('menu-group-label')){if(n.matches?.('[data-module]')&&!n.hidden)visible=true;n=n.nextElementSibling;}label.hidden=!visible;});
  if(typeof window.applyV517Access==='function')window.applyV517Access();if(typeof window.hubV568Apply==='function')window.hubV568Apply();
  const adminSlot=document.querySelector('[data-v516-group="usuarios"]');if(adminSlot){adminSlot.hidden=!isAdmin;adminSlot.classList.toggle('v517-hidden',!isAdmin);}
  document.querySelectorAll('.menu button').forEach(x=>x.classList.remove('active'));
  const first=(canPage('inicio')&&menuBtn('inicio'))||document.querySelector('.menu button[data-module]:not([hidden])');
  if(first)first.classList.add('active');
  document.querySelectorAll('.page').forEach(x=>x.classList.remove('show'));
  const start=canPage('inicio')?$('inicio'):document.querySelector('.page:not([hidden])');
  if(start)start.classList.add('show');
  renderAuthorizedNavigation();
  renderUsersAdmin();
  if(typeof window.syncDarbotLauncher==='function')window.syncDarbotLauncher();
}
const HUB_RECENT_KEY='iafas_hub_recent_searches_v1';
function hubReadRecent(){try{const r=JSON.parse(localStorage.getItem(HUB_RECENT_KEY)||'[]');return Array.isArray(r)?r:[]}catch(_){return []}}
function hubTrackSearch(module,query){
 const q=String(query||'').trim().slice(0,240);
 const owner=normalizeUserName(sessionUser?.name);
 if(!owner||!q||!canPage(module))return;
 const items=hubReadRecent();items.unshift({user:owner,module,query:q,at:new Date().toISOString()});
 localStorage.setItem(HUB_RECENT_KEY,JSON.stringify(items.slice(0,400)));
 if($('hubRecentResults'))hubRenderRecent();
}
function hubRenderRecent(){
 const view=$('hubRecentResults');if(!view||!sessionUser)return;
 const admin=isLocalAdministrator(),select=$('hubRecentUser');
 const items=hubReadRecent();
 if(select){select.hidden=!admin;if(admin){const names=[...new Set(items.map(x=>x.user))].sort();const old=select.value;select.innerHTML='<option value="ALL">Todos los usuarios</option>'+names.map(n=>'<option value="'+esc(n)+'">'+esc(n)+'</option>').join('');if(names.includes(old))select.value=old;}}
 const shown=items.filter(x=>(admin?(!select||select.value==='ALL'||x.user===select.value):x.user===sessionUser.name)).filter(x=>admin||canPage(x.module)).slice(0,40);
 view.innerHTML=shown.length?shown.map(x=>{const action=canPage(x.module)?`<button type="button" data-recent-module="${esc(x.module)}" data-recent-query="${encodeURIComponent(x.query)}">Consultar ↗</button>`:'';return `<article class="hub-recent-item"><div><small>${esc((admin?x.user+' · ':'')+(MODULES[x.module]?.name||x.module))}</small><strong>${esc(x.query)}</strong><span>${esc(new Date(x.at).toLocaleString('es-PE'))}</span></div>${action}</article>`;}).join(''):'<p class="hub-recent-empty">Aún no hay búsquedas registradas para este perfil.</p>';
 view.querySelectorAll('[data-recent-module]').forEach(button=>button.addEventListener('click',()=>hubOpenRecent(button.dataset.recentModule,button.dataset.recentQuery)));

}
function hubOpenRecent(module,encoded){
 if(!canPage(module))return;
 const q=decodeURIComponent(encoded);
 go(module,menuBtn(module));
 setTimeout(()=>{
  const id=({inicio:'homeSearchV5',buscador:'q',exclusiones:'exc_q',factores:'factor_q',capacitaciones:'cap136Query',manual:'manual_q',peas:'peas_q',cie10:'cie10_q'})[module];
  if(id&&$(id)){$(id).value=q;}
  const run={buscador:()=>typeof buscar==='function'&&buscar(),exclusiones:()=>renderExclusiones(),factores:()=>renderFactores(),capacitaciones:()=>typeof cap136Search==='function'&&cap136Search(true),manual:()=>renderManual(),peas:()=>renderPeas(),cie10:()=>renderCIE10()};
  if(run[module])run[module]();
 },60);
}
function hubRecentShow(){if(!sessionUser)return;const p=$('hubRecentPanel');if(!p)return;p.hidden=false;hubRenderRecent();p.scrollIntoView({behavior:'smooth',block:'start'});}
function hubRecentHide(){if($('hubRecentPanel'))$('hubRecentPanel').hidden=true;}
document.addEventListener('click',event=>{if(!sessionUser)return;const b=event.target.closest('button');if(!b||!/^buscar$/i.test(b.textContent.trim()))return;
 const module=document.querySelector('.page.show')?.id;const id=({buscador:'q',exclusiones:'exc_q',factores:'factor_q',capacitaciones:'cap136Query',manual:'manual_q',peas:'peas_q',cie10:'cie10_q'})[module];if(module&&id&&$(id))hubTrackSearch(module,$(id).value);else if(module==='inicio'&&$('homeSearchV5'))hubTrackSearch('inicio',$('homeSearchV5').value);},true);
document.addEventListener('keydown',event=>{if(event.key!=='Enter'||!sessionUser)return;const map={q:'buscador',exc_q:'exclusiones',factor_q:'factores',cap136Query:'capacitaciones',manual_q:'manual',peas_q:'peas',cie10_q:'cie10'};const module=map[event.target.id]||(event.target.id==='homeSearchV5'?'inicio':null);if(module)hubTrackSearch(module,event.target.value);},true);

async function login(event){event.preventDefault();if(hubIsNetlifyCloud())return alert('Inicia sesión con la base central; el modo local no está disponible en internet.');const name=normalizeUserName($('loginUser').value);const pass=$('loginPass').value;USERS=loadUsers();let user=USERS[name];/* Los usuarios base conservan los permisos editados por dcolan; nunca restablecer su plantilla en login. */if(!user||user.password!==pass){alert('Usuario o contraseña incorrectos.');return;}if(user.active===false){alert('Este usuario está inactivo. Solicita activación al administrador del portal.');return;}if(name==='dcolan'&&['localhost','127.0.0.1'].includes(location.hostname)){try{const r=await fetch('/api/local-admin/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:name,password:pass})});const j=await r.json();if(!r.ok||!j.ok)throw new Error('La contraseña administrativa no coincide con la configurada en el servidor local. Verifica HUB_DCOLAN_PASSWORD o reinicia con abrir-portal-local.cmd.');sessionStorage.setItem('iafas_hub_local_admin_token',j.token);}catch(err){alert('No se pudo iniciar la sesión administrativa: '+err.message);return;}}sessionUser=effectiveUserAccess(name,{name,role:user.role,allowed:user.allowed,displayName:user.displayName||name});window.sessionUser=sessionUser;sessionStorage.setItem('panel_ab_user',JSON.stringify(sessionUser));sessionStorage.removeItem(GUIDE_SEEN_KEY);$('loginScreen').classList.add('app-hidden');$('appLayout').classList.remove('app-hidden');
 const remembered=!!$('loginRemember')?.checked;
 if(remembered){localStorage.setItem('iafas_hub_remembered_username',name);if(name!=='dcolan')localStorage.setItem('iafas_hub_remembered_session',JSON.stringify({name,expires:Date.now()+7*86400000}));else localStorage.removeItem('iafas_hub_remembered_session');}
 else{localStorage.removeItem('iafas_hub_remembered_username');localStorage.removeItem('iafas_hub_remembered_session');}
 applyAccess();init();setTimeout(()=>openGuide('welcome'),120);}
function logout(){if(hubIsNetlifyCloud())fetch('/.netlify/functions/users?route=logout',{method:'POST',credentials:'same-origin'}).finally(()=>location.replace('/access.html'));sessionStorage.removeItem('iafas_hub_local_admin_token');sessionStorage.removeItem('panel_ab_user');localStorage.removeItem('iafas_hub_remembered_session');sessionUser=null;window.sessionUser=null;document.body.classList.remove('limited-role');$('appLayout').classList.add('app-hidden');$('loginScreen').classList.remove('app-hidden');$('loginPass').value='';if(typeof window.syncDarbotLauncher==='function')window.syncDarbotLauncher();}
function refreshCurrentUserPermissions(){
  if(hubIsNetlifyCloud())return; // Hosted identity is validated only by Supabase.
  if(!sessionUser)return;
  const latest=loadUsers();
  const name=normalizeUserName(sessionUser.name);
  const record=latest[name];
  if(!record||record.active===false){logout();return;}
  const next=effectiveUserAccess(name,{name,role:record.role,allowed:record.allowed,displayName:record.displayName||name});
  const different=JSON.stringify(sessionUser.allowed)!==JSON.stringify(next.allowed)||sessionUser.displayName!==next.displayName||sessionUser.role!==next.role;
  if(!different)return;
  sessionUser=next;window.sessionUser=next;
  sessionStorage.setItem('panel_ab_user',JSON.stringify(next));
  applyAccess();
}
window.addEventListener('storage',e=>{if(e.key==='iafas_hub_users_v423')refreshCurrentUserPermissions();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshCurrentUserPermissions();});
window.addEventListener('focus',refreshCurrentUserPermissions);
function restoreSession(){
 if(hubIsNetlifyCloud())return;
 const rememberedName=localStorage.getItem('iafas_hub_remembered_username');
 if(rememberedName&&$('loginUser')){$('loginUser').value=rememberedName;if($('loginRemember'))$('loginRemember').checked=true;}
 let raw=sessionStorage.getItem('panel_ab_user');
 if(!raw){try{const remembered=JSON.parse(localStorage.getItem('iafas_hub_remembered_session')||'null');if(remembered&&remembered.expires>Date.now()&&remembered.name!=='dcolan')raw=JSON.stringify({name:remembered.name});}catch(_){} }
 if(!raw)return;try{USERS=loadUsers();const saved=JSON.parse(raw);const user=USERS[saved.name];if(user&&user.active!==false&&(saved.name!=='dcolan'||sessionStorage.getItem('iafas_hub_local_admin_token'))){sessionUser=effectiveUserAccess(saved.name,{name:saved.name,role:user.role,allowed:user.allowed,displayName:user.displayName||saved.displayName||saved.name});window.sessionUser=sessionUser;$('loginScreen').classList.add('app-hidden');$('appLayout').classList.remove('app-hidden');
 applyAccess();init();setTimeout(()=>openGuide('welcome'),120);}else sessionStorage.removeItem('panel_ab_user');}catch(_e){sessionStorage.removeItem('panel_ab_user');}}
if(!hubIsNetlifyCloud())$('loginForm').addEventListener('submit',login);
applyTheme();
restoreSession();
syncVersion();
syncCloudPublishedSources();


/* v4.2.66 · Administración modular · API local independiente */
function hubIsNetlifyCloud(){return location.protocol.startsWith('http')&&!['localhost','127.0.0.1'].includes(location.hostname);}
function cloudSourceAction(path){return ({'/api/sources':'sources','/api/source/preview':'preview','/api/source/publish':'publish','/api/source/restore':'restore'})[path]||'';}
async function sourceHubApi(path, options={}){
  if(!isLocalAdministrator())throw new Error('Esta función está reservada para dcolan.');
  if(!hubIsNetlifyCloud()&&typeof window.hubApi==='function')return window.hubApi(path,{...options,headers:{...(options.headers||{}),'X-Local-Admin-Token':sessionStorage.getItem('iafas_hub_local_admin_token')||''}});
  const headers={'Content-Type':'application/json', ...(options.headers||{})};
  const adminToken=sessionStorage.getItem('iafas_hub_local_admin_token');
  if(adminToken)headers['X-Local-Admin-Token']=adminToken;
  const token=sessionStorage.getItem('iafas_hub_api_token_v1');
  if(token)headers['X-Session-Token']=token;
  let target=path;
  if(hubIsNetlifyCloud()){
    const action=cloudSourceAction(path);
    if(!action)throw new Error('Esta operación no está habilitada en la publicación web.');
    target='/.netlify/functions/source-center?action='+encodeURIComponent(action);
  }
  let res;
  try{res=await fetch(target,{...options,headers,cache:'no-store'});}catch(_err){throw new Error(hubIsNetlifyCloud()?'No se pudo conectar con el Centro de Fuentes publicado en Netlify. La base LISTAS AB del despliegue sigue disponible.':'No se pudo conectar con el servidor local del Hub. Mantén abierta la ventana CMD e intenta nuevamente.');}
  const raw=await res.text();
  let payload=null;
  try{payload=raw?JSON.parse(raw):{};}catch(_e){payload={ok:false,error:`Respuesta no válida del servidor (HTTP ${res.status}). ${raw.slice(0,180)}`};}
  if(!res.ok||payload.ok===false){if(res.status===401||res.status===403)throw new Error('La sesión de administrador no está disponible. Cierra sesión, vuelve a ingresar y repite la carga.');throw new Error(payload.error||`No se pudo completar la operación (HTTP ${res.status}).`);}
  return payload;
}
async function syncCloudPublishedSources(){
  if(!hubIsNetlifyCloud())return;
  const sessionToken=sessionStorage.getItem('iafas_hub_api_token_v1');
  if(!sessionToken)return;
  const cloudFetchOptions={cache:'no-store',headers:{'X-Session-Token':sessionToken}};
  try{
    const r=await fetch('/.netlify/functions/source-center?action=data&type=listas_ab',cloudFetchOptions);
    const j=await r.json();
    if(j?.ok&&j.payload?.records?.length){data=j.payload.records;window.LISTAS_AB_DATA=data;window.DATA_UPDATE_STATUS={...(window.DATA_UPDATE_STATUS||{}),fecha:j.payload.published_at||'',archivo:j.payload.filename||'LISTAS AB',registros:data.length,companias:Object.fromEntries([...new Set(data.map(x=>x['COMPAÑÍA']).filter(Boolean))].map(c=>[c,data.filter(x=>x['COMPAÑÍA']===c).length]))};if(sessionUser)init();}
  }catch(_e){}
  try{
    const r=await fetch('/.netlify/functions/source-center?action=data&type=honorarios_master',cloudFetchOptions);
    const j=await r.json();
    if(j?.ok&&j.payload?.records?.length){
      // La base local certificada es la referencia: la nube no puede reintroducir otros grupos.
      const validCodes=new Set((window.HONORARIOS_PROCEDIMIENTOS||[]).filter(p=>['13','57','58'].includes(String(p.grupo))).map(p=>String(p.profat||p.codigo||'').trim()));
      const onlyFees=j.payload.records.filter(p=>validCodes.has(String(p.profat||p.codigo||'').trim()) && (!p.grupo || ['13','57','58'].includes(String(p.grupo))));
      if(onlyFees.length){
        window.HONORARIOS_PROCEDIMIENTOS=onlyFees;
        // Usar factores recalculados exclusivamente con el grupo 13, no los heredados de una base remota antigua.
        window.HONORARIOS_FACTORES_BASE=window.HONORARIOS_FACTORES_BASE||{};
        window.HONORARIOS_CATALOGO_META={...(j.payload.meta||{}),count:onlyFees.length,source:'Honorarios · Grupos 13, 57 y 58'};
        HON_PROCS=[...onlyFees,...(window.HONORARIOS_CONSULTAS||[]).filter(p=>!onlyFees.some(x=>String(x.profat)===String(p.profat)))];HON_FACTOR_BASE=window.HONORARIOS_FACTORES_BASE;HON_META={...window.HONORARIOS_CATALOGO_META,count:HON_PROCS.length};
        honInitialized=false;if(sessionUser)honInit();
      }
    }
  }catch(_e){}
  try{
    const r=await fetch('/.netlify/functions/source-center?action=data&type=capacitaciones_master',cloudFetchOptions);
    const j=await r.json();
    if(j?.ok&&j.payload?.records?.length){window.CAPACITACIONES_MAESTRO=j.payload.records;refreshCapData();if(sessionUser)renderCapacitaciones();}
  }catch(_e){}
}

/* v4.2.64 · Centro de Fuentes */
let sourcePendingPreview=null;
function sourceFmtBytes(n){n=Number(n||0);if(n<1024)return n+' B';if(n<1024*1024)return (n/1024).toFixed(1)+' KB';return (n/1024/1024).toFixed(1)+' MB';}
function sourceFmtDate(v){if(!v)return '-';try{return new Date(v).toLocaleString('es-PE',{dateStyle:'short',timeStyle:'short'});}catch(_){return String(v);}}
function sourceDrag(e,on){e.preventDefault();e.stopPropagation();document.getElementById('sourceDropzone')?.classList.toggle('dragging',!!on);}
function sourceDrop(e){sourceDrag(e,false);const file=e.dataTransfer?.files?.[0];if(file)sourceFileSelected(file);}
function sourceReadBase64(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result||'').split(',')[1]||'');r.onerror=()=>reject(new Error('No se pudo leer el archivo.'));r.readAsDataURL(file);});}
function sourceTypeLabel(t){return ({listas_ab:'LISTAS AB',capacitaciones_master:'Maestro de Capacitaciones IAFAS',peas:'PEAS',manual:'Manual de Normas',honorarios_master:'Maestro de Honorarios Médicos'})[t]||t;}
async function sourceFileSelected(file){
  if(!file)return;
  const msg=$('sourceUploadMessage'),preview=$('sourcePreview');
  if(preview)preview.classList.add('app-hidden');sourcePendingPreview=null;
  if(msg)msg.innerText=`Procesando ${file.name}... El nombre del archivo no necesita ser AB-UNIFICADO.xlsx.`;
  try{
    const content=await sourceReadBase64(file);
    const result=await sourceHubApi('/api/source/preview',{method:'POST',body:JSON.stringify({filename:file.name,type:$('sourceType')?.value||'auto',content})});
    sourcePendingPreview=result.preview;
    renderSourcePreview(result.preview);
    if(msg)msg.innerText='Vista previa lista. Revisa antes de publicar.';
  }catch(err){if(msg)msg.innerText=err.message||'No se pudo procesar el archivo.';}
}
function renderSourcePreview(p){
  const host=$('sourcePreview');if(!host||!p)return;
  const d=p.detail||{},cur=p.current||{};
  const currentText=p.type==='capacitaciones_master'?`${cur.records||0} contenidos · ${cur.companies||0} entidades`:p.type==='honorarios_master'?`${cur.records||0} honorarios · ${(Number(cur.zero_units||0)+Number(cur.blank_units||0))} con unidad 0/vacía`:(cur.name?`${cur.name} · ${sourceFmtBytes(cur.bytes)}`:'Sin fuente vigente registrada');
  let detail='';
  if(p.type==='listas_ab'){
    detail=`<div><span>Registros válidos</span><b>${d.records||0}</b></div><div><span>IAFAS detectadas</span><b>${Object.keys(d.companies||{}).length}</b></div>`;
  }else if(p.type==='honorarios_master'){
    detail=`<div><span>Honorarios válidos</span><b>${d.records||0}</b></div><div><span>UNIDAD 0</span><b>${d.zero_units||0}</b></div><div><span>UNIDAD vacía</span><b>${d.blank_units||0}</b></div><div><span>PROFAT duplicados</span><b>${d.duplicates||0}</b></div>`;
  }else if(p.type==='capacitaciones_master'){
    detail=`<div><span>Contenidos publicables</span><b>${d.records||0}</b></div><div><span>IAFAS / entidades</span><b>${Object.keys(d.companies||{}).length}</b></div><div><span>Detalle documental</span><b>${d.detail_rows||0}</b></div><div><span>Registros curados</span><b>${d.curated_rows||0}</b></div><div><span>Omitidos por estado/acción</span><b>${d.skipped||0}</b></div>`;
  }else{
    detail=`<div><span>Páginas</span><b>${d.pages||0}</b></div><div><span>Texto extraíble</span><b>${d.text_extractable?'Sí':'No'}</b></div><div><span>Índice / marcadores</span><b>${d.outline_items||0}</b></div>`;
  }
  const warning=d.warning?`<div class="source-warning">⚠ ${esc(d.warning)}</div>`:'';
  host.innerHTML=`<div class="source-preview-head"><div><span>VISTA PREVIA · NO PUBLICADO</span><h3>${esc(p.label)}</h3><p>${esc(p.filename)} · ${sourceFmtBytes(p.bytes)}</p></div><span class="status rest">Pendiente de aprobación</span></div><div class="source-preview-grid"><div><span>Fuente actual</span><b>${esc(currentText)}</b></div>${detail}</div>${warning}<div class="source-safety-note">La versión vigente no se modificará hasta que presiones <b>Publicar actualización</b>. Si el proceso falla, se conserva la fuente anterior.</div><div class="source-preview-actions"><button class="pill action-pill" onclick="cancelSourcePreview()">Cancelar</button><button class="pill blue action-pill" onclick="publishSourcePreview()">Publicar actualización</button></div>`;
  host.classList.remove('app-hidden');
}
function cancelSourcePreview(){sourcePendingPreview=null;if($('sourcePreview')){$('sourcePreview').classList.add('app-hidden');$('sourcePreview').innerHTML='';}if($('sourceFileInput'))$('sourceFileInput').value='';if($('sourceUploadMessage'))$('sourceUploadMessage').innerText='Selecciona un archivo para generar la vista previa.';}
async function publishSourcePreview(){
  const p=sourcePendingPreview;if(!p)return;
  const msg=$('sourceUploadMessage');
  if(!confirm(`¿Publicar ${sourceTypeLabel(p.type)} usando ${p.filename}?\n\nSe creará respaldo de la versión vigente antes del cambio.`))return;
  if(msg)msg.innerText='Publicando y reconstruyendo el índice...';
  try{
    const result=await sourceHubApi('/api/source/publish',{method:'POST',body:JSON.stringify({upload_id:p.upload_id,type:p.type,title:$('sourceTitle')?.value||'',company:$('sourceCompany')?.value||'',version:$('sourceVersion')?.value||'',valid_from:$('sourceValidFrom')?.value||'',notes:$('sourceNotes')?.value||''})});
    if(msg)msg.innerText='Publicación completada. Recargando el Hub con la nueva fuente...';
    sourcePendingPreview=null;
    setTimeout(()=>location.reload(),1100);
  }catch(err){if(msg)msg.innerText=err.message||'No se pudo publicar. La fuente vigente se conservó.';}
}
function sourceCard(s){
  const c=s.current||{};let main='Sin publicación desde el Centro';let sub='Disponible para recibir una fuente';
  if(s.type==='honorarios_master'){main=`${c.records||0} honorarios · ${(Number(c.zero_units||0)+Number(c.blank_units||0))} con unidad 0/vacía`;sub=c.modified?`Actualizado: ${sourceFmtDate(c.modified)}`:'Sube el Excel maestro para publicar';}
  else if(s.type==='capacitaciones_master'){main=`${c.records||0} contenidos activos · ${c.companies||0} entidades`;sub=c.modified?`Actualizado: ${sourceFmtDate(c.modified)}`:'Sube el Excel maestro para publicar';}
  else if(c.name||c.filename){main=c.title||c.filename||c.name;sub=[c.version,c.published_at?sourceFmtDate(c.published_at):c.modified?sourceFmtDate(c.modified):''].filter(Boolean).join(' · ');}
  return `<article class="source-status-card"><div class="source-status-top"><span>${esc(s.label)}</span><i class="source-dot"></i></div><b>${esc(main)}</b><p>${esc(sub||'Fuente vigente')}</p><button onclick="sourcePrepareType('${esc(s.type)}')">Actualizar</button></article>`;
}
function sourcePrepareType(type){if($('sourceType'))$('sourceType').value=type;admin64ShowSourceUpload(true);setTimeout(()=>$('sourceFileInput')?.click(),220);}
async function loadSourceCenter(){
  if(!$('sourceCards'))return;
  try{
    const result=await sourceHubApi('/api/sources');
    $('sourceCards').innerHTML=(result.sources||[]).map(sourceCard).join('');admin64FilterSources();
    const history=result.history||[];
    $('sourceHistory').innerHTML=history.length?history.map(h=>`<tr><td>${esc(sourceFmtDate(h.published_at))}</td><td><b>${esc(h.label||sourceTypeLabel(h.type))}</b></td><td>${esc(h.filename||'-')}</td><td>${esc(h.version||'-')}</td><td><div class="source-history-action"><span class="status ${h.status==='restored'?'rest':'ok'}">${h.status==='restored'?'Restaurado':'Publicado'}</span>${h.backup?`<button onclick="restoreSourceVersion('${esc(h.id)}','${esc(h.label||sourceTypeLabel(h.type))}')">Restaurar anterior</button>`:''}</div></td></tr>`).join(''):'<tr><td colspan="5"><div class="empty-state">Aún no hay publicaciones realizadas desde el Centro de Fuentes.</div></td></tr>';
    if($('sourceSyncState'))$('sourceSyncState').innerText='Fuentes listas · '+(result.sources||[]).length;
  }catch(err){
    if($('sourceSyncState'))$('sourceSyncState').innerText='Base publicada disponible';
    if($('sourceCards'))$('sourceCards').innerHTML=`<article class="source-status-card"><div class="source-status-top"><span>LISTAS AB</span><i class="source-dot"></i></div><b>${data.length||0} registros cargados</b><p>Fuente base: AB-UNIFICADO.xlsx. Para una actualización global, reemplaza ese archivo en GitHub; Netlify reconstruirá los datos automáticamente.</p><button onclick="sourcePrepareType('listas_ab')">Probar carga manual</button></article><div class="empty-state">Centro de publicación avanzada no disponible: ${esc(err.message||'sin respuesta')}. Esto no afecta la base LISTAS AB publicada.</div>`;
  }
}


async function restoreSourceVersion(eventId,label){
  if(!confirm(`¿Restaurar la versión anterior de ${label}?\n\nEl estado actual se respaldará antes de restaurar.`))return;
  try{
    if($('sourceUploadMessage'))$('sourceUploadMessage').innerText='Restaurando versión anterior...';
    await sourceHubApi('/api/source/restore',{method:'POST',body:JSON.stringify({event_id:eventId})});
    if($('sourceUploadMessage'))$('sourceUploadMessage').innerText='Versión restaurada. Recargando...';
    setTimeout(()=>location.reload(),900);
  }catch(err){alert(err.message||'No se pudo restaurar la versión.');}
}

// Include newly uploaded training-document pages in the shared source pool without forcing a Q&A schema.
const _buildIntelligencePool=buildIntelligencePool;
buildIntelligencePool=function(q){
  const base=_buildIntelligencePool(q);const tokens=intelTokens(q),phrase=normText(q);let extra=[];
  if(intelSourceAllowed('CAP'))(window.CAPACITACIONES_DOCUMENTOS||[]).forEach(doc=>{(doc.pages||[]).forEach(pg=>{const text=[doc.title,doc.company,doc.version,doc.notes,pg.heading,pg.text].join(' ');const score=intelScore(text,tokens,phrase);if(score>0)extra.push({source:'Capacitaciones IAFAS',kind:doc.company||'Documento',title:pg.heading||doc.title,subtitle:`${doc.title||'Documento'} · p. ${pg.page}`,text:pg.text,page:pg.page,url:(doc.pdf||'')+'#page='+pg.page,score});});});
  return base.concat(extra).sort((a,b)=>b.score-a.score).slice(0,60);
};

// v4.2.69 - Capacitaciones redisenadas: Por IAFA / Conceptos / Casos
let cap69Mode='';
let cap69Filter='ALL';
let cap69Rows=[];
const cap69ConceptIds=['QA-001','QA-002','QA-003','QA-005','QA-012','QA-015'];
const cap69CaseIds=['QA-001','QA-004','QA-005','QA-009','QA-012'];
function cap69Pdf(r){ return ''; }
function cap69Iafa(r){
  const t=capNorm([r?.grupo,r?.pregunta,r?.fuente,r?.keywords].join(' '));
  if(t.includes('rimac')) return 'Rímac';
  if(t.includes('pacifico')) return 'Pacífico';
  if(t.includes('mapfre')) return 'Mapfre';
  if(t.includes('sanitas')) return 'Sanitas';
  if(t.includes('positiva')) return 'La Positiva';
  return 'General';
}
function cap69Open(mode){
  cap69Mode=mode;cap69Filter='ALL';
  $('cap69Home').hidden=true;$('cap69Workspace').hidden=false;
  const map={
    iafa:['Por IAFA','Capacitaciones por IAFA','Solo se muestran aseguradoras con información realmente cargada en el Hub.'],
    conceptos:['Conceptos clave','Conceptos clave','Definiciones esenciales y qué validar antes de responder.'],
    casos:['Casos prácticos','Casos prácticos','Situaciones frecuentes para practicar la decisión operativa.']
  };
  const m=map[mode];$('cap69Eyebrow').innerText=m[0];$('cap69WorkspaceTitle').innerText=m[1];$('cap69WorkspaceDesc').innerText=m[2];
  cap69Render();
}
function cap69Back(){$('cap69Workspace').hidden=true;$('cap69Home').hidden=false;cap69Mode='';}
function cap69BaseRows(){
  if(cap69Mode==='conceptos') return cap69ConceptIds.map(id=>capData.find(x=>x.id===id)).filter(Boolean);
  if(cap69Mode==='casos') return cap69CaseIds.map(id=>capData.find(x=>x.id===id)).filter(Boolean);
  return capData.slice();
}
function cap69Render(){
  const rows=cap69BaseRows();
  if($('cap69SourceStatus')) $('cap69SourceStatus').innerText=`${capData.length} contenidos disponibles`;
  let filters=[];
  if(cap69Mode==='iafa') filters=['ALL',...new Set(rows.map(cap69Iafa))];
  else if(cap69Mode==='conceptos') filters=['ALL',...new Set(rows.map(r=>r.grupo))];
  else filters=['ALL',...new Set(rows.map(r=>r.grupo))];
  $('cap69Filters').innerHTML=filters.map(f=>`<button class="cap69-filter${cap69Filter===f?' active':''}" onclick="cap69SetFilter('${String(f).replace(/'/g,"\\'")}')">${f==='ALL'?'Todo':esc(f)}</button>`).join('');
  cap69Rows=rows.filter(r=>cap69Filter==='ALL'||(cap69Mode==='iafa'?cap69Iafa(r)===cap69Filter:r.grupo===cap69Filter));
  if(!cap69Rows.length){$('cap69List').innerHTML='<div class="cap69-placeholder">Todavía no hay contenido cargado para esta selección. Cuando se incorpore una nueva fuente desde Gestión de fuentes, aparecerá aquí.</div>';$('cap69Detail').innerHTML='<div class="cap69-empty-detail"><span>Sin contenido disponible</span><p>No se mostrará información inventada o no sustentada.</p></div>';return;}
  $('cap69List').innerHTML=cap69Rows.map((r,i)=>`<button class="cap69-item" onclick="cap69Detail(${i},this)"><div><small>${esc(cap69Mode==='iafa'?cap69Iafa(r):r.grupo)}</small><strong>${esc(r.pregunta||r.tema||'Contenido de capacitación')}</strong></div><span class="meta">p. ${esc(r.pagina||'-')} →</span></button>`).join('');
  cap69Detail(0,$('cap69List').querySelector('.cap69-item'));
}
function cap69SetFilter(f){cap69Filter=f;cap69Render();}
function cap69Detail(i,btn){
  document.querySelectorAll('#cap69List .cap69-item').forEach(x=>x.classList.remove('active'));if(btn)btn.classList.add('active');
  const r=cap69Rows[i];if(!r)return;
  const pdf=cap69Pdf(r);const page=r.pagelink||String(r.pagina||'').split(' ')[0];
  const source=[r.fuente,r.pagina?`p. ${r.pagina}`:''].filter(Boolean).join(' · ');
  const mainLabel=cap69Mode==='casos'?'Caso':'Definición';
  $('cap69Detail').innerHTML=`<div class="cap69-detail-head"><small>${esc(cap69Mode==='iafa'?cap69Iafa(r):r.grupo)}</small><h4>${esc(r.pregunta||r.tema||'Capacitación')}</h4><span class="cap69-badge">${esc(cap69Mode==='casos'?'Práctica guiada':'Fuente sustentada')}</span></div><div class="cap69-detail-body"><div class="cap69-block"><b>${mainLabel}</b><p>${esc(r.respuesta||r.resumen||'-')}</p></div><div class="cap69-block"><b>Qué hacer</b><p>${esc(r.accion||r.decision||'Revisar la fuente vigente antes de concluir.')}</p></div><div class="cap69-block"><b>Qué validar</b><p>${esc(r.revisar||'-')}</p></div><div class="cap69-block"><b>Atención</b><p>${esc(r.alerta||r.alertas||'-')}</p></div><div class="cap69-block cap69-source-row"><div><b>Fuente</b><p>${esc(source||'Fuente no identificada')}</p></div>${pdf?`<a class="cap69-source-link" href="${esc(pdf)}#page=${esc(page)}" target="_blank" rel="noopener">Abrir PDF</a>`:''}</div></div>`;
}
// Override de la antigua renderizacion: la nueva vista usa navegación progresiva.
renderCapacitaciones=function(){if($('cap69Home')&&$('cap69Workspace')&&cap69Mode)cap69Render();if($('cap69SourceStatus'))$('cap69SourceStatus').innerText=`${capData.length} contenidos disponibles`;};


// v4.2.70 - Capacitaciones: búsqueda unificada por pregunta o palabra clave
let cap70Iafa='ALL';
let cap70Topic='ALL';
let cap70Rows=[];
function cap70Norm(v){return capNorm(String(v||''));}
function cap70IafaName(r){
  const explicit=(r?.iafas||r?.iafa||'').trim();
  if(explicit && !/^institucional$/i.test(explicit)) return explicit.replace(/^rimac$/i,'Rímac').replace(/^pacifico$/i,'Pacífico');
  const t=cap70Norm([r?.grupo,r?.pregunta,r?.tema,r?.fuente,r?.keywords,r?.aliases].join(' '));
  if(t.includes('rimac')) return 'Rímac'; if(t.includes('pacifico')) return 'Pacífico'; if(t.includes('mapfre')) return 'Mapfre'; if(t.includes('sanitas')) return 'Sanitas'; if(t.includes('positiva')) return 'La Positiva';
  return 'General';
}
function cap70TopicName(r){return r?.grupo||r?.categoria||'General';}
function cap70SearchText(r){return [r?.pregunta,r?.tema,r?.respuesta,r?.resumen,r?.accion,r?.decision,r?.revisar,r?.alerta,r?.alertas,r?.keywords,r?.aliases,r?.fuente,r?.grupo,r?.categoria,r?.iafas,r?.iafa].filter(Boolean).join(' ');}
function cap70Score(r,q){
  const nq=cap70Norm(q); if(!nq) return 1;
  const text=cap70Norm(cap70SearchText(r)); const title=cap70Norm(r?.pregunta||r?.tema||''); const kw=cap70Norm([r?.keywords,r?.aliases].join(' '));
  let score=0; if(title.includes(nq))score+=80; if(kw.includes(nq))score+=45; if(text.includes(nq))score+=30;
  const toks=nq.split(/\s+/).filter(x=>x.length>1); toks.forEach(t=>{if(title.includes(t))score+=9;if(kw.includes(t))score+=6;if(text.includes(t))score+=3;});
  return score;
}
function cap70BuildFilters(){
  const iafas=['ALL',...new Set(capData.map(cap70IafaName))];
  const topics=['ALL',...new Set(capData.map(cap70TopicName))].slice(0,9);
  if($('cap70IafaFilters')) $('cap70IafaFilters').innerHTML=iafas.map(x=>`<button class="${cap70Iafa===x?'active':''}" onclick="cap70SetIafa('${String(x).replace(/'/g,"\\'")}')">${x==='ALL'?'Todas las IAFAS':esc(hubIaFaButtonLabel(x))}</button>`).join('');
  if($('cap70TopicFilters')) $('cap70TopicFilters').innerHTML=topics.map(x=>`<button class="${cap70Topic===x?'active':''}" onclick="cap70SetTopic('${String(x).replace(/'/g,"\\'")}')">${x==='ALL'?'Todos los temas':esc(x)}</button>`).join('');
}
function cap70BuildQuick(){
  const preferred=['emergencia accidental','SITEDS','carencia','carta de garantía','tiempo de espera','postoperatorio'];
  if($('cap70Quick')) $('cap70Quick').innerHTML=preferred.map(q=>`<button onclick="cap70QuickQuery('${q}')">${esc(q.replace(/\b\w/g,m=>m.toUpperCase()))}</button>`).join('');
}
function cap70QuickQuery(q){if($('cap70Query'))$('cap70Query').value=q;cap70Search(true);}
function cap70SetIafa(v){cap70Iafa=v;cap70BuildFilters();cap70Search();}
function cap70SetTopic(v){cap70Topic=v;cap70BuildFilters();cap70Search();}
function cap70Clear(){if($('cap70Query'))$('cap70Query').value='';cap70Iafa='ALL';cap70Topic='ALL';cap70BuildFilters();cap70Rows=[];if($('cap70Results'))$('cap70Results').innerHTML='<div class="cap70-empty"><b>Todo en una sola consulta</b><p>Escribe una pregunta o usa una consulta frecuente para encontrar la respuesta y su sustento.</p></div>';if($('cap70Count'))$('cap70Count').innerText='0 resultados';if($('cap70Hint'))$('cap70Hint').innerText='Empieza escribiendo una pregunta o usa una consulta frecuente.';if($('cap70Detail'))$('cap70Detail').innerHTML='<div class="cap70-empty-detail"><span>Selecciona un resultado</span><p>La respuesta completa aparecerá aquí, con sus validaciones y fuente.</p></div>';}
function cap70Search(force){
  if(!$('cap70Results'))return;
  const q=($('cap70Query')?.value||'').trim();
  let rows=capData.map(r=>({r,score:cap70Score(r,q)})).filter(x=>x.score>0);
  if(cap70Iafa!=='ALL') rows=rows.filter(x=>cap70IafaName(x.r)===cap70Iafa);
  if(cap70Topic!=='ALL') rows=rows.filter(x=>cap70TopicName(x.r)===cap70Topic);
  rows.sort((a,b)=>b.score-a.score); cap70Rows=rows.slice(0,40).map(x=>x.r);
  if($('cap70SourceStatus'))$('cap70SourceStatus').innerText=`${capData.length} contenidos disponibles`;
  if($('cap70Count'))$('cap70Count').innerText=`${cap70Rows.length} resultado${cap70Rows.length===1?'':'s'}`;
  if($('cap70Hint'))$('cap70Hint').innerText=q?`Coincidencias para “${q}”. Selecciona una para ver todo el detalle.`:'Filtra por IAFA o tema, o escribe una consulta.';
  if(!q && cap70Iafa==='ALL' && cap70Topic==='ALL'){cap70Clear();return;}
  if(!cap70Rows.length){$('cap70Results').innerHTML='<div class="cap70-empty"><b>No encontré coincidencias</b><p>Prueba con otra palabra, una pregunta más corta o elimina algún filtro.</p></div>';$('cap70Detail').innerHTML='<div class="cap70-empty-detail"><span>Sin coincidencias</span><p>No se mostrará contenido no sustentado.</p></div>';return;}
  $('cap70Results').innerHTML=cap70Rows.map((r,i)=>`<button class="cap70-result" onclick="cap70Show(${i},this)"><div><div class="cap70-result-top"><span class="cap70-result-tag">${esc(cap70IafaName(r))}</span><span class="cap70-result-tag">${esc(cap70TopicName(r))}</span></div><strong>${esc(r.pregunta||r.tema||'Contenido de capacitación')}</strong><p>${esc(r.respuesta||r.resumen||r.decision||'')}</p></div><span class="cap70-page">p. ${esc(r.pagelink||r.pagina||'-')} →</span></button>`).join('');
  cap70Show(0,$('cap70Results').querySelector('.cap70-result'));
}
function cap70Show(i,btn){
  document.querySelectorAll('#cap70Results .cap70-result').forEach(x=>x.classList.remove('active'));if(btn)btn.classList.add('active');
  const r=cap70Rows[i];if(!r)return;
  const pdf=(typeof cap69Pdf==='function'?cap69Pdf(r):(r.pdf||'')); const page=r.pagelink||String(r.pagina||'').split(' ')[0]||1;
  const source=[r.fuente,r.pagina?`p. ${r.pagina}`:''].filter(Boolean).join(' · ');
  $('cap70Detail').innerHTML=`<div class="cap70-detail-head"><div class="cap70-detail-meta"><span>${esc(cap70IafaName(r))}</span><span>${esc(cap70TopicName(r))}</span></div><h3>${esc(r.pregunta||r.tema||'Capacitación')}</h3></div><div class="cap70-block"><b>Respuesta</b><p>${esc(r.respuesta||r.resumen||'-')}</p></div><div class="cap70-block"><b>Qué hacer</b><p>${esc(r.accion||r.decision||'Revisar la fuente vigente antes de concluir.')}</p></div><div class="cap70-block"><b>Qué validar</b><p>${esc(r.revisar||'-')}</p></div><div class="cap70-block cap70-attention"><b>Atención</b><p>${esc(r.alerta||r.alertas||'-')}</p></div><div class="cap70-block cap70-source"><div><b>Fuente</b><p>${esc(source||'Fuente no identificada')}</p></div>${pdf?`<a href="${esc(pdf)}#page=${esc(page)}" target="_blank" rel="noopener">Abrir fuente</a>`:''}</div>`;
}
renderCapacitaciones=function(){if(!$('cap70Query'))return;if($('cap70SourceStatus'))$('cap70SourceStatus').innerText=`${capData.length} contenidos disponibles`;cap70BuildQuick();cap70BuildFilters();};

/* v4.2.71 - Guía animada de Capacitaciones IAFAS */
let cap71Index=0;
let cap71Timer=null;
let cap71Playing=true;
let cap71AutoPrompted=false;
const cap71Duration=5600;
function cap71Slides(){return Array.from(document.querySelectorAll('#cap71Guide .cap71-slide'));}
function cap71DotsBuild(){
  const wrap=$('cap71Dots'); if(!wrap)return;
  wrap.innerHTML=cap71Slides().map((_,i)=>`<button class="${i===cap71Index?'active':''}" onclick="cap71Go(${i})" aria-label="Ir a lámina ${i+1}"><span>${i+1}</span></button>`).join('');
}
function cap71Render(){
  const slides=cap71Slides(); if(!slides.length)return;
  cap71Index=(cap71Index+slides.length)%slides.length;
  slides.forEach((s,i)=>{s.classList.toggle('active',i===cap71Index);s.classList.toggle('before',i<cap71Index);});
  document.querySelectorAll('#cap71Dots button').forEach((d,i)=>d.classList.toggle('active',i===cap71Index));
  const p=$('cap71Progress'); if(p){p.style.transition='none';p.style.width='0%';requestAnimationFrame(()=>requestAnimationFrame(()=>{if(cap71Playing){p.style.transition=`width ${cap71Duration}ms linear`;p.style.width='100%';}}));}
  const btn=$('cap71PlayBtn');if(btn)btn.textContent=cap71Playing?'❚❚':'▶';
}
function cap71Schedule(){clearTimeout(cap71Timer);if(!cap71Playing)return;cap71Timer=setTimeout(()=>{cap71Index=(cap71Index+1)%Math.max(1,cap71Slides().length);cap71Render();cap71Schedule();},cap71Duration);}
function cap71Go(i){cap71Index=Number(i)||0;cap71Render();cap71Schedule();}
function cap71Next(){cap71Index++;cap71Render();cap71Schedule();}
function cap71Prev(){cap71Index--;cap71Render();cap71Schedule();}
function cap71TogglePlay(){cap71Playing=!cap71Playing;cap71Render();cap71Schedule();}
function cap71OpenGuide(auto=false){
  const g=$('cap71Guide');if(!g)return;
  g.hidden=false;g.setAttribute('aria-hidden','false');document.body.classList.add('cap71-guide-open');
  cap71Index=0;cap71Playing=true;cap71DotsBuild();cap71Render();cap71Schedule();
  if(auto)cap71AutoPrompted=true;
}
function cap71CloseGuide(){
  const g=$('cap71Guide');if(!g)return;clearTimeout(cap71Timer);g.hidden=true;g.setAttribute('aria-hidden','true');document.body.classList.remove('cap71-guide-open');
  const no=$('cap71DontShow');if(no?.checked){try{localStorage.setItem('iafas_cap71_guide_hide','1')}catch(e){}}
}
function cap71Finish(){try{localStorage.setItem('iafas_cap71_guide_hide','1')}catch(e){} cap71CloseGuide();}
function cap71MaybeAutoGuide(){
  if(cap71AutoPrompted)return;
  let hide=false;try{hide=localStorage.getItem('iafas_cap71_guide_hide')==='1'}catch(e){}
  if(!hide){cap71AutoPrompted=true;setTimeout(()=>{const page=$('capacitaciones');if(page?.classList.contains('show'))cap71OpenGuide(true);},450);}
}
document.addEventListener('keydown',e=>{const g=$('cap71Guide');if(!g||g.hidden)return;if(e.key==='Escape')cap71CloseGuide();if(e.key==='ArrowRight')cap71Next();if(e.key==='ArrowLeft')cap71Prev();});
const cap71RenderCapBase=renderCapacitaciones;
renderCapacitaciones=function(){cap71RenderCapBase();cap71MaybeAutoGuide();};


/* =========================================================
   v4.2.99 - Calculadora Profesional de Honorarios
   ========================================================= */
let HON_PROCS=[...(window.HONORARIOS_PROCEDIMIENTOS||[]),...(window.HONORARIOS_CONSULTAS||[])];
let HON_META={...(window.HONORARIOS_CATALOGO_META||{}),count:HON_PROCS.length,source:'PROFAT · honorarios, consultas e interconsultas'};
let HON_RULES=window.HONORARIOS_REGLAS||{};
let HON_FACTOR_BASE=window.HONORARIOS_FACTORES_BASE||{};
let honUnitManual=false;
let honInitialized=false;
function honMoney(v){const n=Number(v||0);return 'S/ '+n.toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2});}
function honNorm(v){return String(v||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();}
function honSetText(id,value){if($(id))$(id).innerText=value;}
function honHideProcedureResults(){setTimeout(()=>{if($('honProcedureResults'))$('honProcedureResults').hidden=true;},160);}
function honRenderProcedureResults(query=''){
  const box=$('honProcedureResults'); if(!box) return;
  const q=honNorm(query).trim();
  if(!q){box.hidden=true;box.innerHTML='';return;}
  const matches=HON_PROCS.filter(p=>honNorm(p.nombre).includes(q)||honNorm(p.profat||p.codigo).includes(q)||['codigoN','codigoS'].some(key=>honNorm(window.HONORARIOS_COMPARADOR?.[p.profat]?.[key]).includes(q))).slice(0,12);
  if(!matches.length){box.hidden=false;box.innerHTML='<div class="hon-procedure-empty">No se encontraron procedimientos con esa búsqueda.</div>';return;}
  box.hidden=false;
  box.innerHTML=matches.map(p=>`<div class="hon-procedure-option" onclick="honSelectProcedure(${JSON.stringify(p.nombre).replace(/"/g,'&quot;')},${JSON.stringify(String(p.profat||p.codigo)).replace(/"/g,'&quot;')})"><b>${esc(p.nombre)}</b><small>PROFAT ${esc(String(p.profat||p.codigo||'-'))} · ${esc(String(p.unidades||0))} unidades</small></div>`).join('');
}
let honSelectedProfat='';
function honSelectProcedure(name,profat){
  if($('honProcedimiento'))$('honProcedimiento').value=name||'';honSelectedProfat=String(profat||'');
  if($('honProcedureResults'))$('honProcedureResults').hidden=true;
  honProcedureChanged();
}
function honInit(){
  if(honInitialized){honCalculate();return;} 
  honInitialized=true;
  if($('honCatalogoMeta'))$('honCatalogoMeta').innerText=HON_META.count?`${HON_META.count} procedimientos · fuente: ${HON_META.source||'tarifario de unidades'}`:`${HON_PROCS.length} procedimientos cargados`;
  honSetText('honProcCountTag', `${HON_META.count||HON_PROCS.length||0} procedimientos cargados`);
  document.addEventListener('click',ev=>{
    const shell=document.querySelector('.hon-search-shell');
    if(shell && !shell.contains(ev.target) && $('honProcedureResults')) $('honProcedureResults').hidden=true;
  });
  honCalculate();
  honCompareUpdate();
}
function honFindProcedure(value){
  const q=honNorm(value); if(!q)return null;
  if(honSelectedProfat){const selected=HON_PROCS.find(p=>String(p.profat||p.codigo)===honSelectedProfat);if(selected&&honNorm(selected.nombre)===q)return selected;}
  return HON_PROCS.find(p=>honNorm(p.nombre)===q||honNorm(p.profat||p.codigo)===q)||HON_PROCS.find(p=>honNorm(p.nombre).includes(q))||null;
}
function honIsCardiacProcedure(proc){
  const t=honNorm(proc?.nombre||proc?.descripcion||'');
  return /(cardiac|cardio|coron|valv|miocard|bypass|cabg|aort|revascular|circulacion extracorp|cec)/.test(t);
}
function honProcedureChanged(){
  const val=$('honProcedimiento')?.value||'';
  if(honSelectedProfat&&!HON_PROCS.some(x=>String(x.profat)===honSelectedProfat&&honNorm(x.nombre)===honNorm(val)))honSelectedProfat='';
  const p=honFindProcedure(val);
  const cardiac=honIsCardiacProcedure(p);
  if($('honPerfusionistaWrap')) $('honPerfusionistaWrap').hidden=!cardiac;
  if(!cardiac && $('honPerfusionista')) $('honPerfusionista').checked=false;
  if(val && (!p || honNorm(p.nombre)!==honNorm(val))) honRenderProcedureResults(val); else if($('honProcedureResults')) $('honProcedureResults').hidden=true;
  honUnitManual=false;
  if(p){
    if($('honUnidades'))$('honUnidades').value=Number(p.unidades||0)||'';
    const missing=!(Number(p.unidades||0)>0);
    if($('honManualUnitWrap')){$('honManualUnitWrap').hidden=!missing;$('honManualUnitWrap').querySelector('span').innerText=missing?'El maestro tiene UNIDAD 0 o vacía para este honorario. Ingresa las unidades manualmente para calcular.':'Puedes ajustar las unidades manualmente para una simulación puntual.';}
    honSetText('honUnitSource',missing?'Unidad no registrada en maestro · ingreso manual requerido':'Unidad cargada desde maestro · editable');
    honSetText('honProcedureMeta',`${p.nombre} · PROFAT ${p.profat||p.codigo||'-'} · ${Number(p.unidades||0)||0} unidades`);
  } else {
    if($('honUnidades'))$('honUnidades').value='';
    if($('honManualUnitWrap'))$('honManualUnitWrap').hidden=!val;
    honSetText('honUnitSource','Unidad manual');
    honSetText('honProcedureMeta', val ? 'Procedimiento no identificado en el maestro. Puedes ingresar unidades manuales.' : 'Selecciona un procedimiento para calcular.');
  }
  honCalculate();
}
function honUnitsEdited(){honUnitManual=true;honSetText('honUnitSource','Unidad ingresada manualmente');honCalculate();}
function honCompanyRows(name){return factorSearchRows(name).filter(r=>String(r.CONVENIO_ACTIVO).toUpperCase()==='ACTIVO'&&String(r.ESTADO).toUpperCase()==='ACTIVO');}
function honTariffFor(proc,iafa){const n=Number(proc?.tarifas?.[iafa]||0);return n>1?n:0;}
function honProcedureFactor(proc,iafa){
  const masterUnits=Number(proc?.unidades||0),tariff=honTariffFor(proc,iafa);
  if(masterUnits>0&&tariff>1)return {ok:true,value:tariff/masterUnits,source:'Tarifa específica del maestro ÷ UNIDAD',tariff};
  const base=Number(HON_FACTOR_BASE?.[iafa]||0);if(base>0)return {ok:true,value:base,source:'Factor base detectado en el maestro vigente',tariff};
  const rows=honCompanyRows(iafa);const nums=[...new Set(rows.map(r=>String(r['FACTOR HONORARIO']??'').trim()).filter(factorIsNumeric))];
  if(nums.length===1)return {ok:true,value:Number(nums[0]),source:'Factor honorario vigente del módulo Factores IAFAS',tariff};
  if(nums.length>1)return {ok:false,value:null,source:'El factor honorario varía según plan; revisar Factores IAFAS.',tariff};
  return {ok:false,value:null,source:'No se encontró factor honorario vigente.',tariff};
}
function honCompanyFactor(name,key){
  const proc=honFindProcedure($('honProcedimiento')?.value||'');
  if(key==='FACTOR HONORARIO')return honProcedureFactor(proc,name);
  return {ok:false,value:null,note:'El MNF no establece una fórmula monetaria para Sala de Operaciones.'};
}
function honFactorChanged(){honCalculate();}
function honGetUnits(){
  const proc=honFindProcedure($('honProcedimiento')?.value||'');
  const direct=Number($('honUnidades')?.value||0);
  if(direct>0)return {units:direct,proc,manual:honUnitManual||!(Number(proc?.unidades||0)>0)};
  return {units:0,proc,manual:false};
}
// Motor unico: las tres fuentes solo aportan UNIDADES; factor, recargos y desglose son comunes.
function honComputeBreakdown(units, factor, proc){
  const isConsult=!!proc&&['57','58'].includes(String(proc.grupo));
  if(!(Number(units)>0 && Number(factor)>0))return null;
  const base=Number(units)*Number(factor);
  if(isConsult)return {base,surgeon:base,sala:0,first:0,second:0,third:0,anest:0,instr:0,perf:0,total:base,consulta:true,rules:[],surchargePct:0,reint:1};
  const reint=Number($('honReintervencion')?.value ?? 1);
  let surchargePct=0;const rules=[];
  if($('honNocturno')?.checked && $('honEmergencia')?.checked){surchargePct+=Number(HON_RULES.nocturnoFeriado??20);rules.push('Nocturno / feriado');}
  else if($('honNocturno')?.checked)rules.push('Nocturno no aplicado: falta emergencia comprobada');
  if($('honLaparoscopia')?.checked){surchargePct+=Number(HON_RULES.laparoscopica??50);rules.push('Laparoscopía');}
  if($('honLuxo')?.checked){surchargePct+=Number(HON_RULES.luxofractura??30);rules.push('Luxo-fractura');}
  if($('honInjerto')?.checked){surchargePct+=Number(HON_RULES.injertoOseo??50);rules.push('Injerto óseo');}
  const complexity=Number($('honComplejidad')?.value||0);
  if(complexity){surchargePct+=Math.min(complexity,Number(HON_RULES.complejidadMax??25));rules.push('Complejidad');}
  if(reint!==1)rules.push('Reintervención '+(reint*100)+'%');
  const surgeon=base*reint*(1+surchargePct/100), sala=surgeon*0.30;
  const helpers=Number($('honAyudantes')?.value||0);
  const first=helpers>=1?surgeon*Number(HON_RULES.ayudante1??25)/100:0;
  const second=helpers>=2?surgeon*Number(HON_RULES.ayudanteOtros??15)/100:0;
  const third=helpers>=3?surgeon*Number(HON_RULES.ayudanteOtros??15)/100:0;
  const anest=Math.max(surgeon*Number(HON_RULES.anestesiologo??30)/100,Number(HON_RULES.anestesiaMinUnidades??15)*Number(factor));
  const instr=surgeon*Number(HON_RULES.instrumentista??6)/100;
  const perf=(honIsCardiacProcedure(proc)&&$('honPerfusionista')?.checked)?surgeon*Number(HON_RULES.perfusionista??15)/100:0;
  return {base,surgeon,sala,first,second,third,anest,instr,perf,total:surgeon+sala+first+second+third+anest+instr+perf,consulta:false,rules,surchargePct,reint,helpers};
}

function honCalculate(){
  if(!$('honorarios'))return;
  const iafa=$('honIaFA')?.value||'';
  const {units,proc,manual}=honGetUnits();
  const hf=iafa?honProcedureFactor(proc,iafa):{ok:false,source:'Selecciona una IAFA'};
  honSetText('honFactor',hf.ok?Number(hf.value).toFixed(2).replace(/\.00$/,''):'-');
  honSetText('honFactorServicios','No aplica');
  honSetText('honIntroFactorTag',`Factor honorario: ${hf.ok?Number(hf.value).toFixed(2).replace(/\.00$/,''):'-'}`);
  honSetText('honIntroServTag','Sala SOP: 30% del cirujano principal');
  honSetText('honContextIaFA',`IAFA: ${iafa||'-'}`);
  honSetText('honContextFactorH',`Factor honorario: ${hf.ok?Number(hf.value).toFixed(2).replace(/\.00$/,''):'-'}`);
  honSetText('honContextFactorS','Sala SOP: 30% del cirujano principal');
  if($('honFactorNote'))$('honFactorNote').innerText=hf.ok?`${hf.source}`:'Selecciona IAFA';

  if(proc) honSetText('honProcedureMeta',`${proc.nombre} · PROFAT ${proc.profat||proc.codigo||'-'} · ${units||0} unidades${manual?' · manual':''}`);
  else if($('honProcedimiento')?.value) honSetText('honProcedureMeta',`Cálculo manual · ${units||0} unidades`);
  else honSetText('honProcedureMeta','Selecciona un procedimiento para calcular.');
  honSetText('honContextUnits',`Unidades: ${units||'-'}${manual?' (manual)':''}`);

  const result=hf.ok?honComputeBreakdown(units,hf.value,proc):null;
  const validHonorarios=!!result;
  const {surgeon=0,sala=0,first=0,second=0,third=0,anest=0,instr=0,perf=0,total=0}=result||{};
  const rules=result?.rules||[];
  if(result){
    honSetText('honFormula',`${units} unidades × ${Number(hf.value).toFixed(2)} = ${honMoney(result.base)}${result.reint!==1?` · reintervención ${result.reint*100}%`:''}${result.surchargePct?` · recargos +${result.surchargePct}%`:''}`);
    if($('honAyudante2Wrap'))$('honAyudante2Wrap').hidden=!(result.helpers>=2&&!result.consulta);
    if($('honAyudante3Wrap'))$('honAyudante3Wrap').hidden=!(result.helpers>=3&&!result.consulta);
    if($('honPerfusionistaCard'))$('honPerfusionistaCard').hidden=!result.perf;
    honSetText('honOtherHelpText',result.consulta?'Consulta o interconsulta: sin componentes quirúrgicos.':'Incluye cirujano, sala, ayudantía, anestesia, instrumentista y perfusionista cuando corresponde.');
  }else{
    honSetText('honFormula',!units?'Ingresa unidades válidas para calcular.':'No se encontró factor honorario aplicable.');
    ['honAyudante2Wrap','honAyudante3Wrap','honPerfusionistaCard'].forEach(id=>{if($(id))$(id).hidden=true;});
    honSetText('honOtherHelpText','Requiere unidades y factor PROFAT verificables.');
  }
  const consultaDirecta=proc&&['57','58'].includes(String(proc.grupo));
  const directValue=consultaDirecta&&iafa?honTariffFor(proc,iafa):0;
  if($('honorarios')) $('honorarios').classList.toggle('hon-es-consulta',!!consultaDirecta);
  if($('honConsultaNotice')){ $('honConsultaNotice').hidden=!consultaDirecta;honSetText('honConsultaNotice',consultaDirecta?'Para consultas e interconsultas se calculan unidades × factor PROFAT. Si el registro no contiene unidades, no se inventa el resultado. No se aplica desglose quirúrgico.':'');}
  honSetText('honSalaHero',honMoney(sala));honSetText('honSalaDecision',validHonorarios?honMoney(sala):'S/ 0.00');honSetText('honSalaFormula','30% del honorario final del cirujano principal.');
  honSetText('honCirujano',honMoney(surgeon));honSetText('honSalaOperacion',honMoney(sala));honSetText('honAyudante1',honMoney(first));honSetText('honAyudante2',honMoney(second));honSetText('honAyudante3',honMoney(third));honSetText('honAnestesia',honMoney(anest));honSetText('honInstrumentista',honMoney(instr));honSetText('honPerfusionistaValue',honMoney(perf));honSetText('honTotalEquipo',honMoney(total));honSetText('honTotalGeneral',validHonorarios?honMoney(total):'—');
  honCompareUpdate();
  const chips=['Sala de Operaciones: 30% del cirujano principal'];if(validHonorarios&&rules.length)chips.push(...rules);else if(validHonorarios)chips.push('Cálculo base según maestro + MNF');if(manual)chips.push('Unidades ingresadas manualmente');if(!hf.ok&&iafa)chips.push('Factor honorario no disponible');if($('honAppliedRules'))$('honAppliedRules').innerHTML=chips.map(x=>`<span>${esc(x)}</span>`).join('');
}
function honReset(){
  ['honNocturno','honEmergencia','honLaparoscopia','honLuxo','honInjerto','honPerfusionista'].forEach(id=>{if($(id))$(id).checked=false;});
  ['honPerfusionistaWrap','honPerfusionistaCard','honAyudante2Wrap','honAyudante3Wrap'].forEach(id=>{if($(id))$(id).hidden=true;});
  if($('honProcedimiento'))$('honProcedimiento').value='';honSelectedProfat='';
  if($('honIaFA'))$('honIaFA').value='';
  if($('honComplejidad'))$('honComplejidad').value='0';
  if($('honReintervencion'))$('honReintervencion').value='1';
  if($('honAyudantes'))$('honAyudantes').value='1';
  if($('honUnidades'))$('honUnidades').value='';honUnitManual=false;honSetText('honUnitSource','Unidad del maestro');
  if($('honManualUnitWrap'))$('honManualUnitWrap').hidden=true;
  if($('honProcedureResults')){$('honProcedureResults').hidden=true;$('honProcedureResults').innerHTML='';}
  honSetText('honIntroFactorTag','Factor honorario: -');
  honSetText('honIntroServTag','Sala SOP: según tarifario/convenio');
  honCalculate();
}


/* v4.2.134 - Capacitaciones: centro de consulta operativo por Excel maestro simple */
let cap134Rows=[];
function cap134N(v){return capNorm(String(v||''));}
function cap134Knowledge(){return capData.filter(r=>String(r.tipo_registro||'CAPACITACION').toUpperCase()!=='FUENTE');}
function cap134Sources(){return capData.filter(r=>String(r.tipo_registro||'').toUpperCase()==='FUENTE');}
function cap134Unique(rows,key){return [...new Set(rows.map(key).filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b),'es'));}
function cap134IafaName(r){return (r.iafas||r.iafa||'General').trim()||'General';}
function cap134Product(r){return (r.producto||'General').trim()||'General';}
function cap134Topic(r){return (r.grupo||r.tema||r.categoria||'General').trim()||'General';}
function cap134Text(r){return [r.iafas,r.producto,r.grupo,r.tema,r.pregunta,r.respuesta,r.accion,r.fuente,r.pagina,r.keywords,r.archivo_fuente].filter(Boolean).join(' ');}
function cap134Score(r,q){
  if(!q)return 1;
  const nq=cap134N(q), title=cap134N([r.pregunta,r.tema].join(' ')), body=cap134N(cap134Text(r)); let s=0;
  if(title.includes(nq))s+=120;if(body.includes(nq))s+=55;
  const toks=nq.split(/\s+/).filter(x=>x.length>1);for(const t of toks){if(title.includes(t))s+=13;if(body.includes(t))s+=4;}
  if(String(r.tipo_registro||'').toUpperCase()!=='FUENTE')s+=12;
  return s;
}
function cap134SetView(v,btn){
  document.querySelectorAll('#capacitaciones .cap134-view').forEach(x=>x.classList.remove('active'));
  const el=$('cap134View'+v.charAt(0).toUpperCase()+v.slice(1));if(el)el.classList.add('active');
  document.querySelectorAll('#capacitaciones .cap135-tabs button').forEach(x=>x.classList.toggle('active',x===btn||x.dataset.capview===v));
  if(v==='documentos')cap134RenderDocs();
}
function cap134FillSelect(id,values,label){const el=$(id);if(!el)return;const old=el.value;el.innerHTML=`<option value="ALL">${label}</option>`+values.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('');if(values.includes(old))el.value=old;}
function cap134Init(){
  const knowledge=cap134Knowledge(), sources=cap134Sources();
  cap134FillSelect('cap134Iafa',cap134Unique(capData,cap134IafaName),'Todas las IAFAS');
  cap134FillSelect('cap134Producto',cap134Unique(knowledge,cap134Product),'Todos los productos');
  cap134FillSelect('cap134Tema',cap134Unique(knowledge,cap134Topic),'Todos los temas');
  const docs=new Set(sources.map(r=>`${r.fuente||''}|${r.archivo_fuente||''}`).filter(x=>x!=='|'));
  if($('cap134KpiKnowledge'))$('cap134KpiKnowledge').innerText=knowledge.length;
  if($('cap134KpiSources'))$('cap134KpiSources').innerText=sources.length;
  if($('cap134KpiIafas'))$('cap134KpiIafas').innerText=new Set(capData.map(cap134IafaName)).size;
  if($('cap134KpiDocs'))$('cap134KpiDocs').innerText=docs.size;
  if($('cap134SourceStatus'))$('cap134SourceStatus').innerText=`${knowledge.length} contenidos · ${sources.length} fuentes`;
  const quick=['Carta de garantía','SITEDS','Emergencia accidental','Carencia','Maternidad','Control Niño Sano','SCTR','Oncología'];
  if($('cap134Quick'))$('cap134Quick').innerHTML=quick.map(q=>`<button onclick="cap134Quick('${q.replace(/'/g,"\\'")}')">${esc(q)}</button>`).join('');
  cap134RenderIafas();cap134RenderDocs();
  if($('cap135AnswerArea'))$('cap135AnswerArea').hidden=true;
  if($('cap135Browse'))$('cap135Browse').hidden=false;
  if($('cap134IafaCards'))$('cap134IafaCards').style.display='grid';
}
function cap134Quick(q){if($('cap134Query'))$('cap134Query').value=q;cap134SetView('consulta',document.querySelector('[data-capview="consulta"]'));cap134Search(true);}
function cap134Clear(){
  if($('cap134Query'))$('cap134Query').value='';
  ['cap134Iafa','cap134Producto','cap134Tema'].forEach(id=>{if($(id))$(id).value='ALL'});
  cap134Rows=[];
  if($('cap134Results'))$('cap134Results').innerHTML='';
  if($('cap134Count'))$('cap134Count').innerText='0';
  if($('cap134Detail'))$('cap134Detail').innerHTML='<div class="cap134-empty-detail"><b>Selecciona un resultado</b><p>Aquí verás qué aplica, qué debes hacer y la fuente.</p></div>';
  if($('cap135AnswerArea'))$('cap135AnswerArea').hidden=true;
  if($('cap135Browse'))$('cap135Browse').hidden=false;
}
function cap134Show(i,btn){
  document.querySelectorAll('#cap134Results .cap134-result').forEach(x=>x.classList.remove('active'));if(btn)btn.classList.add('active');const r=cap134Rows[i];if(!r)return;
  const isSource=String(r.tipo_registro||'').toUpperCase()==='FUENTE';const source=[r.fuente,r.pagina?`p. ${r.pagina}`:''].filter(Boolean).join(' · ');const action=(r.accion||r.decision||'').trim();
  $('cap134Detail').innerHTML=`<div class="cap134-detail-head"><div><span>${esc(cap134IafaName(r))}</span><span>${esc(cap134Product(r))}</span><span>${esc(cap134Topic(r))}</span></div><h3>${esc(r.pregunta||r.tema||'Capacitación')}</h3>${isSource?'<small>Contenido textual de la fuente</small>':'<small>Conocimiento operativo publicado</small>'}</div><div class="cap134-detail-body"><section><b>Respuesta / regla</b><p>${esc(r.respuesta||'-')}</p></section>${action?`<section class="action"><b>Qué hacer</b><p>${esc(action)}</p></section>`:''}<section class="meta"><b>Fuente</b><p>${esc(source||'Fuente no identificada')}</p>${r.archivo_fuente?`<small>Archivo: ${esc(r.archivo_fuente)}</small>`:''}</section></div>`;
}
function cap134RenderIafas(){const root=$('cap134IafaCards');if(!root)return;const rows=cap134Knowledge();const names=cap134Unique(rows,cap134IafaName);root.innerHTML=names.map(n=>{const rr=rows.filter(r=>cap134IafaName(r)===n);const products=cap134Unique(rr,cap134Product).slice(0,5);const topics=cap134Unique(rr,cap134Topic).slice(0,6);return `<article class="cap134-iafa-card"><span>${esc(n)}</span><strong>${rr.length} contenidos</strong><p>${products.map(esc).join(' · ')||'General'}</p><div>${topics.map(t=>`<i>${esc(t)}</i>`).join('')}</div><button onclick="cap134OpenIafa('${String(n).replace(/'/g,"\\'")}')">Consultar ${esc(hubIaFaButtonLabel(n))}</button></article>`}).join('');}
function cap134OpenIafa(n){cap134SetView('consulta',document.querySelector('[data-capview="consulta"]'));if($('cap134Iafa'))$('cap134Iafa').value=n;cap134Search();}

function cap135SelectIafa(n){
  if($('cap134Iafa'))$('cap134Iafa').value=n;
  const rows=cap134Knowledge().filter(r=>cap134IafaName(r)===n);
  const topics=cap134Unique(rows,cap134Topic);
  if($('cap135TopicKicker'))$('cap135TopicKicker').innerText=n;
  if($('cap135TopicTitle'))$('cap135TopicTitle').innerText='¿Qué quieres consultar?';
  if($('cap135TopicChips'))$('cap135TopicChips').innerHTML=topics.map(t=>`<button onclick="cap135OpenTopic('${String(n).replace(/'/g,"\\'")}','${String(t).replace(/'/g,"\\'")}')">${esc(t)}</button>`).join('');
  if($('cap135TopicPanel'))$('cap135TopicPanel').hidden=false;
  if($('cap134IafaCards'))$('cap134IafaCards').style.display='none';
  document.getElementById('cap135TopicPanel')?.scrollIntoView({behavior:'smooth',block:'center'});
}
function cap135ResetIafa(){
  if($('cap134Iafa'))$('cap134Iafa').value='ALL';
  if($('cap134Tema'))$('cap134Tema').value='ALL';
  if($('cap135TopicPanel'))$('cap135TopicPanel').hidden=true;
  if($('cap134IafaCards'))$('cap134IafaCards').style.display='grid';
}
function cap135OpenTopic(n,t){
  if($('cap134Iafa'))$('cap134Iafa').value=n;
  if($('cap134Tema'))$('cap134Tema').value=t;
  if($('cap134Query'))$('cap134Query').value='';
  cap134Search(true);
}
function honMasterIsDcolan(){return String(sessionUser?.name||'').trim().toLowerCase()==='dcolan';}
function honMasterDownloadGuard(ev){if(honMasterIsDcolan())return true;ev?.preventDefault?.();alert('Esta opción está reservada para el usuario dcolan.');return false;}
function honMasterGoUpdate(){if(!honMasterIsDcolan()){alert('Esta opción está reservada para el usuario dcolan.');return;}go('fuentes',menuBtn('fuentes'));setTimeout(()=>{const s=$('sourceType');if(s){s.value='honorarios_master';s.dispatchEvent(new Event('change',{bubbles:true}));}$('sourceDropzone')?.scrollIntoView({behavior:'smooth',block:'center'});setTimeout(()=>$('sourceFileInput')?.click(),300);},180);}
function capMasterIsDcolan(){return String(sessionUser?.name||'').trim().toLowerCase()==='dcolan';}
function capMasterDownloadGuard(event){
  if(capMasterIsDcolan()) return true;
  if(event) event.preventDefault();
  alert('Esta opción está reservada para el usuario dcolan.');
  return false;
}
function cap135GoUpdate(){
  if(!capMasterIsDcolan()){alert('Esta opción está reservada para el usuario dcolan.');return;}
  const b=menuBtn('fuentes');go('fuentes',b);
  setTimeout(()=>{const s=$('sourceType');if(s){s.value='capacitaciones_master';s.dispatchEvent(new Event('change',{bubbles:true}));}},150);
}
function cap134RenderDecisions(){const root=$('cap134DecisionCards');if(!root)return;const keys=['carta de garantia','siteds','carencia','emergencia','hospitaliz','maternidad','nino sano','sctr','soat','oncolog'];const rows=cap134Knowledge().filter(r=>keys.some(k=>cap134N(cap134Text(r)).includes(k))).slice(0,36);root.innerHTML=rows.map(r=>`<button class="cap134-decision-card" onclick="cap134OpenRecord('${String(r.id||'').replace(/'/g,"\\'")}')"><span>${esc(cap134IafaName(r))} · ${esc(cap134Product(r))}</span><strong>${esc(r.pregunta||r.tema)}</strong><p>${esc(String(r.respuesta||'').slice(0,180))}${String(r.respuesta||'').length>180?'…':''}</p></button>`).join('');}
function cap134OpenRecord(id){const r=capData.find(x=>String(x.id)===String(id));if(!r)return;cap134SetView('consulta',document.querySelector('[data-capview="consulta"]'));if($('cap134Query'))$('cap134Query').value=r.pregunta||r.tema||'';cap134Search(true);}
function cap134RenderFaq(){const root=$('cap134FaqList');if(!root)return;let rows=cap134Knowledge().filter(r=>/[?¿]/.test(r.pregunta||'')||/^(que|como|cuando|donde|quien|cual|qué|cómo|cuándo|dónde|quién|cuál)\b/i.test((r.pregunta||'').trim())).slice(0,50);if(!rows.length)rows=cap134Knowledge().slice(0,30);root.innerHTML=rows.map(r=>`<button onclick="cap134OpenRecord('${String(r.id||'').replace(/'/g,"\\'")}')"><span>${esc(cap134IafaName(r))}</span><strong>${esc(r.pregunta||r.tema)}</strong><small>${esc(r.fuente||'')}</small></button>`).join('');}
function cap134RenderDocs(){const root=$('cap134Docs');if(!root)return;const map=new Map();for(const r of cap134Sources()){const k=[r.iafas||'',r.fuente||'',r.archivo_fuente||''].join('|');if(!map.has(k))map.set(k,{iafa:cap134IafaName(r),name:r.fuente||r.archivo_fuente||'Documento',file:r.archivo_fuente||'',year:r.anio||'',pages:new Set(),topics:new Set()});const d=map.get(k);d.pages.add(String(r.pagina||''));d.topics.add(cap134Topic(r));}root.innerHTML=[...map.values()].sort((a,b)=>a.iafa.localeCompare(b.iafa,'es')||a.name.localeCompare(b.name,'es')).map(d=>`<article class="cap134-doc-card"><span>${esc(d.iafa)}</span><strong>${esc(d.name)}</strong><p>${d.pages.size} página${d.pages.size===1?'':'s'}/lámina${d.pages.size===1?'':'s'} indexada${d.pages.size===1?'':'s'}</p><div>${[...d.topics].slice(0,5).map(t=>`<i>${esc(t)}</i>`).join('')}</div>${d.file?`<small>${esc(d.file)}</small>`:''}</article>`).join('');}
renderCapacitaciones=function(){if(!$('cap134Query'))return;cap134Init();};


/* =========================================================
   v4.2.136 - Capacitaciones IAFAS: centro de consulta práctico
   ========================================================= */
const CAP136_ROUTES=[
  {"key": "1. Terminología", "label": "1. Terminología", "desc": "Definiciones, condiciones y conceptos operativos", "icon": "TE"},
  {"key": "2. Emergencia Accidental", "label": "2. Emergencia Accidental", "desc": "Atención inicial y reglas de accidente", "icon": "EA"},
  {"key": "3. Control Niño Sano", "label": "3. Control Niño Sano", "desc": "Controles pediátricos, edades y prestaciones", "icon": "NS"},
  {"key": "4. Maternidad", "label": "4. Maternidad", "desc": "Control prenatal, parto y posparto", "icon": "MA"},
  {"key": "5. Emergencia Médica", "label": "5. Emergencia Médica", "desc": "Emergencias médicas y condiciones de atención", "icon": "EM"},
  {"key": "6. Hospitalario", "label": "6. Hospitalario", "desc": "Internamiento, controles y coberturas", "icon": "HO"},
  {"key": "7. Oncológico", "label": "7. Oncológico", "desc": "Atención y procedimientos oncológicos", "icon": "ON"},
  {"key": "8. Carta de Garantía", "label": "8. Carta de Garantía", "desc": "Requisitos, autorizaciones y ampliaciones", "icon": "CG"},
  {"key": "9. SOAT", "label": "9. SOAT", "desc": "Atención y documentación SOAT", "icon": "SO"},
  {"key": "10. SCTR", "label": "10. SCTR", "desc": "Accidentes de trabajo y autorizaciones", "icon": "SC"},
  {"key": "11. SITEDS", "label": "11. SITEDS", "desc": "Acreditación y validación de beneficios", "icon": "SI"},
  {"key": "12. Accidentes Personales", "label": "12. Accidentes Personales", "desc": "Siniestros y documentos del asegurado", "icon": "AP"},
  {"key": "13. Facturación", "label": "13. Facturación", "desc": "Presentación y gestión de comprobantes", "icon": "FA"},
  {"key": "14. Otros", "label": "14. Otros", "desc": "Otros criterios operativos y excepciones", "icon": "OT"}
];
let cap136Rows=[];
let cap136State={iafa:'ALL',producto:'ALL',tema:'ALL',route:'ALL',query:''};
function cap136Norm(v){return capNorm(String(v||''));}
function cap136OncologyAllowed(r){
  const id=String(r?.id||'').toUpperCase();
  if(id==='FAQ-003'||id==='SRC-0332'||id==='F-0332')return true;
  const title=cap136Norm(r?.pregunta||r?.tema||'');
  return title==='que necesita un asegurado para empezar sus atenciones oncologicas?'||title==='atenciones oncologicas';
}
function cap136ModuleVisible(r){return true;} // 2026: conservar todos los contenidos, incluidos los oncológicos; se muestra aviso clínico en detalle.
function cap136Knowledge(){return capData.filter(r=>String(r.tipo_registro||'CAPACITACION').toUpperCase()!=='FUENTE'&&cap136ModuleVisible(r));}
function cap136Sources(){return capData.filter(r=>String(r.tipo_registro||'').toUpperCase()==='FUENTE'&&cap136ModuleVisible(r));}
function cap136Iafa(r){return (r.iafas||r.iafa||'General').trim()||'General';}
function cap136Product(r){return (r.producto||'General').trim()||'General';}
function cap136Topic(r){return (r.tema||r.grupo||r.categoria||'General').trim()||'General';}
function cap136Unique(rows,fn){return [...new Set(rows.map(fn).filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b),'es'))}
function cap136Text(r){return [r.iafas,r.iafa,r.producto,r.grupo,r.categoria,r.tema,r.pregunta,r.respuesta,r.resumen,r.accion,r.decision,r.revisar,r.alerta,r.alertas,r.fuente,r.pagina,r.keywords,r.aliases,r.archivo_fuente].filter(Boolean).join(' ')}
function cap136IsOncology(r){const t=cap136Norm(cap136Text(r));return /oncolog|cancer|tumor|neoplas|carcinom|metast|melanom|leucemi|linfom|quimio|radioterap|inmunoterap|terapia dirigida|pet scan|pet-ct|anatomia patolog|biopsia oncolog|diagnostico oncolog|tratamiento oncolog|hematolog.*oncolog/.test(t);}
function cap136RouteMatch(r,key){if(!key||key==='ALL')return true;return cap136Norm(cap136Topic(r))===cap136Norm(key);}
function cap136Score(r,q){
  const nq=cap136Norm(q); if(!nq)return 1;
  const title=cap136Norm([r.pregunta,r.tema,r.grupo].join(' '));
  const answer=cap136Norm([r.respuesta,r.resumen,r.accion,r.decision,r.revisar,r.alerta,r.alertas].join(' '));
  const meta=cap136Norm([r.iafas,r.producto,r.sub_iafa,r.fuente,r.keywords,r.aliases].join(' '));
  let s=0;if(title.includes(nq))s+=120;if(answer.includes(nq))s+=70;if(meta.includes(nq))s+=45;
  const toks=nq.split(/\s+/).filter(x=>x.length>1);
  for(const t of toks){if(title.includes(t))s+=15;if(answer.includes(t))s+=8;if(meta.includes(t))s+=5;}
  return s;
}
function cap136SetView(v,btn){
  document.querySelectorAll('#capacitaciones .cap136-view').forEach(x=>x.classList.remove('active'));
  const el=$('cap136View'+v.charAt(0).toUpperCase()+v.slice(1));if(el)el.classList.add('active');
  document.querySelectorAll('#capacitaciones .cap136-tabs button').forEach(x=>x.classList.toggle('active',x===btn||x.dataset.cap136View===v));
  if(v==='documentos')cap136RenderDocs();
}
function cap136RenderRoutes(){
  const root=$('cap136Routes');if(!root)return;
  root.innerHTML=CAP136_ROUTES.map(r=>{const n=cap136Knowledge().filter(x=>cap136RouteMatch(x,r.key)).length;return `<button class="cap136-route" onclick="cap136OpenRoute('${r.key}')"><span class="cap136-route-icon">${r.icon}</span><div><strong>${esc(r.label)}</strong><p>${esc(r.desc)}</p><small>${n} contenidos disponibles</small></div><i>→</i></button>`}).join('');
}
function cap136RenderIafas(){
  const root=$('cap136Iafas');if(!root)return;const rows=cap136Knowledge();
  const preferred=['bcrp','chubb','fesalud','ggss','positiva','mapfre','pacifico','rimac','sanitas','todas las iafas'];
  const names=cap136Unique(rows,cap136Iafa).filter(n=>n && n!=='General').sort((a,b)=>{
    const aa=String(a||'').trim().toLocaleLowerCase('es-PE');
    const bb=String(b||'').trim().toLocaleLowerCase('es-PE');
    const ia=preferred.indexOf(aa), ib=preferred.indexOf(bb);
    if(ia!==-1 && ib!==-1) return ia-ib;
    if(ia!==-1) return -1;
    if(ib!==-1) return 1;
    return hubIaFaButtonLabel(a).localeCompare(hubIaFaButtonLabel(b),'es-PE');
  });
  root.innerHTML=names.map(n=>{
    const rr=rows.filter(r=>cap136Iafa(r)===n);
    const topics=cap136Unique(rr,cap136Topic);
    const products=cap136Unique(rr,cap136Product).filter(p=>p && p!=='General');
    const desc=products.length?products.slice(0,2).join(' · '):'Explora temas, productos y respuestas';
    return `<button class="cap136-route cap136-iafa-card" onclick="cap136OpenIafa('${String(n).replace(/'/g,"\\'")}')"><span class="cap136-route-icon">${esc(hubIaFaBadge(n))}</span><div><strong>${esc(hubIaFaButtonLabel(n))}</strong><p>${esc(desc)}</p><small>${topics.length} temas · ${rr.length} contenidos</small></div><i>→</i></button>`;
  }).join('');
}
function cap136RenderSearchIafas(){
  const sel=$('cap136IafaFilter');if(!sel)return;
  const current=cap136State.iafa&&cap136State.iafa!=='ALL'?cap136State.iafa:'ALL';
  const rows=cap136Knowledge();
  const names=cap136Unique(rows,cap136Iafa).filter(n=>n&&n!=='General');
  sel.innerHTML=`<option value="ALL">Todas las IAFAS</option>`+names.map(n=>`<option value="${String(n).replace(/"/g,'&quot;')}">${esc(hubIaFaButtonLabel(n))}</option>`).join('');
  const values=['ALL',...names];
  sel.value=values.includes(current)?current:'ALL';
}
function cap136SyncSearchIafa(){
  const sel=$('cap136IafaFilter');if(sel)sel.value=cap136State.iafa&&cap136State.iafa!=='ALL'?cap136State.iafa:'ALL';
}
function cap136ApplyIafaFilter(value){
  const next=value&&value!=='ALL'?value:'ALL';
  cap136State.iafa=next;
  if(next==='ALL') cap136State.producto='ALL';
  cap136SyncSearchIafa();
  cap136RenderActiveFilters();
  const q=($('cap136Query')?.value||'').trim();
  if(cap136State.tema!=='ALL'||cap136State.route!=='ALL'||q){cap136Search(true);return;}
  if(next!=='ALL'){cap136OpenIafa(next);return;}
  cap136Reset();
}
function cap136OpenRoute(key){cap136State={iafa:'ALL',producto:'ALL',tema:'ALL',route:key,query:''};if($('cap136Query'))$('cap136Query').value='';cap136SyncSearchIafa();cap136Search(true);}
function cap136RenderTopicChoices(){
  const root=$('cap136Topics');if(!root)return;
  const rows=cap136Knowledge().filter(r=>cap136Iafa(r)===cap136State.iafa && (cap136State.producto==='ALL'||cap136Product(r)===cap136State.producto));
  root.innerHTML=CAP136_ROUTES.map(route=>{
    const n=rows.filter(r=>cap136RouteMatch(r,route.key)).length;
    const unavailable=n===0;
    return `<button type="button" class="capv5-topic-option${unavailable?' is-empty':''}" ${unavailable?'disabled aria-disabled="true" title="Sin registros publicados para esta selección"':`onclick="cap136OpenTopic('${route.key.replace(/'/g,"\\'")}')"` }><span class="capv5-topic-code">${route.icon}</span><span class="capv5-topic-copy"><strong>${esc(route.label)}</strong><small>${n===1?'1 contenido':`${n} contenidos`}</small></span><span class="capv5-topic-arrow">${unavailable?'—':'→'}</span></button>`;
  }).join('');
}
function cap136RenderProducts(){
  const root=$('cap136Products');if(!root)return;
  const rows=cap136Knowledge().filter(r=>cap136Iafa(r)===cap136State.iafa);
  const products=cap136Unique(rows,cap136Product);
  root.innerHTML=`<span class="capv5-product-label">Producto</span><button type="button" class="${cap136State.producto==='ALL'?'active':''}" onclick="cap136SelectProduct('ALL')">Todos · ${rows.length}</button>`+products.map(p=>{const n=rows.filter(r=>cap136Product(r)===p).length;return `<button type="button" class="${cap136State.producto===p?'active':''}" onclick="cap136SelectProduct('${String(p).replace(/'/g,"\\'")}')">${esc(p)} · ${n}</button>`}).join('');
}
function cap136OpenIafa(name){
  cap136State={iafa:name,producto:'ALL',tema:'ALL',route:'ALL',query:''};
  if($('cap136Query'))$('cap136Query').value='';
  cap136SyncSearchIafa();
  if($('cap136Home'))$('cap136Home').hidden=true;
  if($('cap136ResultsArea'))$('cap136ResultsArea').hidden=true;
  if($('cap136Explore'))$('cap136Explore').hidden=false;
  if($('cap136ExploreKicker'))$('cap136ExploreKicker').innerText=name;
  if($('cap136ExploreTitle'))$('cap136ExploreTitle').innerText=`Capacitaciones de ${name}`;
  if($('cap136ExploreDesc'))$('cap136ExploreDesc').innerText='Selecciona el producto y luego el tema. Los 14 temas siempre mantienen el mismo orden.';
  cap136RenderProducts();cap136RenderTopicChoices();cap136RenderActiveFilters();
}
function cap136SelectProduct(product){
  cap136State.producto=product;
  cap136State.tema='ALL';
  cap136RenderProducts();cap136RenderTopicChoices();cap136RenderActiveFilters();
}
function cap136BackToIafa(){
  if(cap136State.iafa==='ALL'){cap136Reset();return;}
  const name=cap136State.iafa,product=cap136State.producto;
  cap136OpenIafa(name);
  if(product!=='ALL')cap136SelectProduct(product);
  window.scrollTo({top:0,behavior:'smooth'});
}
function cap136OpenTopic(topic){cap136State.tema=topic;cap136Search(true);}
function cap136RenderActiveFilters(){const root=$('cap136ActiveFilters');if(!root)return;const chips=[];if(cap136State.iafa!=='ALL')chips.push(cap136State.iafa);if(cap136State.producto!=='ALL')chips.push(cap136State.producto);if(cap136State.tema!=='ALL')chips.push(cap136State.tema);if(cap136State.route!=='ALL'){const r=CAP136_ROUTES.find(x=>x.key===cap136State.route);if(r)chips.push(r.label)};root.innerHTML=chips.length?`<span>Consulta activa:</span>${chips.map(x=>`<b>${esc(x)}</b>`).join('')}`:'';}
function cap136Reset(){cap136State={iafa:'ALL',producto:'ALL',tema:'ALL',route:'ALL',query:''};cap136Rows=[];if($('cap136Query'))$('cap136Query').value='';cap136SyncSearchIafa();if($('cap136Home'))$('cap136Home').hidden=false;if($('cap136Explore'))$('cap136Explore').hidden=true;if($('cap136ResultsArea'))$('cap136ResultsArea').hidden=true;cap136RenderActiveFilters();window.scrollTo({top:0,behavior:'smooth'});}
function cap136Search(force){
  const q=($('cap136Query')?.value||'').trim();cap136State.query=q;
  let scored=cap136Knowledge().map(r=>({r,score:cap136Score(r,q)})).filter(x=>x.score>0);
  if(cap136State.iafa!=='ALL')scored=scored.filter(x=>cap136Iafa(x.r)===cap136State.iafa);
  if(cap136State.producto!=='ALL')scored=scored.filter(x=>cap136Product(x.r)===cap136State.producto);
  if(cap136State.tema!=='ALL')scored=scored.filter(x=>cap136Topic(x.r)===cap136State.tema);
  if(cap136State.route!=='ALL')scored=scored.filter(x=>cap136RouteMatch(x.r,cap136State.route));
  scored.sort((a,b)=>b.score-a.score||String(a.r.pregunta||'').localeCompare(String(b.r.pregunta||''),'es'));
  cap136Rows=scored.slice(0,200).map(x=>x.r);
  if(!q && cap136State.iafa==='ALL'&&cap136State.tema==='ALL'&&cap136State.route==='ALL'){cap136Reset();return;}
  if($('cap136Home'))$('cap136Home').hidden=true;if($('cap136Explore'))$('cap136Explore').hidden=true;if($('cap136ResultsArea'))$('cap136ResultsArea').hidden=false;
  if($('cap136BackIafa'))$('cap136BackIafa').hidden=cap136State.iafa==='ALL';
  const route=CAP136_ROUTES.find(x=>x.key===cap136State.route);const title=q?`Resultados para “${q}”`:cap136State.tema!=='ALL'?cap136State.tema:route?route.label:cap136State.iafa!=='ALL'?cap136State.iafa:'Información encontrada';
  if($('cap136ResultsTitle'))$('cap136ResultsTitle').innerText=title;
  if($('cap136Count'))$('cap136Count').innerText=`${scored.length} coincidencias${scored.length>200?' · primeras 200 visibles':''}`;
  if($('cap136ResultsHint'))$('cap136ResultsHint').innerText=cap136Rows.length?'Abre una coincidencia para revisar la respuesta completa y su respaldo.':'No hay información publicada para esa combinación.';
  cap136RenderActiveFilters();cap136RenderResults();
}
function cap136RenderResults(){
  const root=$('cap136Results');if(!root)return;
  if(!cap136Rows.length){root.innerHTML='<div class="cap136-empty"><b>No encontré información sustentada</b><p>Prueba con una búsqueda más corta o cambia la IAFA. Solo se muestran registros activos del maestro.</p></div>';if($('cap136Detail'))$('cap136Detail').innerHTML='<div class="cap136-empty-detail"><b>Sin respuesta publicada</b><p>El Hub no completará una regla que no esté cargada en la base.</p></div>';return;}
  root.innerHTML=cap136Rows.map((r,i)=>`<button class="cap136-result${cap136IsOncology(r)?' oncology':''}" onclick="cap136Show(${i},this)"><div class="cap136-result-meta"><span>${esc(cap136Iafa(r))}</span><em>${esc(cap136Product(r))}</em>${cap136IsOncology(r)?'<b class="cap136-oncology-badge">Auditoría</b>':''}</div><strong>${esc(r.pregunta||r.tema||'Contenido de capacitación')}</strong><p>${esc(String(r.respuesta||r.resumen||'').slice(0,170))}${String(r.respuesta||r.resumen||'').length>170?'…':''}</p><small>${esc(cap136Topic(r))}${r.pagina?` · p. ${esc(r.pagina)}`:''}</small></button>`).join('');
  cap136Show(0,root.querySelector('.cap136-result'));
}
function cap136LinkifyText(value){
  const text=String(value||'');
  const re=/(?:https?:\/\/|www\.)[^\s<>\"']+/gi;
  let out='',last=0,m;
  while((m=re.exec(text))){
    out+=esc(text.slice(last,m.index));
    let shown=m[0],trail='';
    while(/[.,;:!?)}\]]$/.test(shown)){trail=shown.slice(-1)+trail;shown=shown.slice(0,-1);}
    const href=/^www\./i.test(shown)?`https://${shown}`:shown;
    out+=`<a class="cap136-live-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer" title="Abrir enlace externo">${esc(shown)}</a>${esc(trail)}`;
    last=m.index+m[0].length;
  }
  out+=esc(text.slice(last));
  return out;
}
function cap136SentenceChunks(text){
  const clean=String(text||'').replace(/\s+/g,' ').trim();
  return clean?[clean]:[];
}
function cap136MaybeList(text){
  const clean=String(text||'').replace(/\s+/g,' ').trim();
  const colon=clean.indexOf(':');
  if(colon<0)return null;
  const lead=clean.slice(0,colon+1).trim();
  const rest=clean.slice(colon+1).trim();
  if(!rest)return null;
  let items=[];
  if(/[•·▪◦]/.test(rest)) items=rest.split(/[•·▪◦]+/);
  else if((rest.match(/;/g)||[]).length>=2) items=rest.split(/\s*;\s*/);
  // Comas solo se transforman en lista cuando la introducción anuncia claramente una enumeración.
  else if(/(?:son|incluye|incluyen|comprende|comprenden|diagn[oó]sticos|requisitos|coberturas|exclusiones|consideraciones)\s*:?$/i.test(lead.replace(/:$/,'')) && (rest.match(/,/g)||[]).length>=3 && rest.length<420) items=rest.split(/\s*,\s*/);
  items=items.map(x=>x.replace(/^[-–—]\s*/,'').trim()).filter(x=>x.length>1);
  if(items.length<3 || items.some(x=>x.length>150))return null;
  return {lead,items};
}
function cap136RenderPlain(text){
  const clean=String(text||'').replace(/\s+/g,' ').trim();
  if(!clean)return '';
  const maybe=cap136MaybeList(clean);
  if(maybe){
    return `<div class="cap136-structured-block"><p class="cap136-list-intro">${cap136LinkifyText(maybe.lead)}</p><ul>${maybe.items.map(x=>`<li>${cap136LinkifyText(x)}</li>`).join('')}</ul></div>`;
  }
  return `<p>${cap136LinkifyText(clean)}</p>`;
}
function cap136ReadableText(value){
  let raw=String(value||'').replace(/\r/g,'').trim();
  if(!raw)return '';

  // Corrige encabezados que suelen salir partidos por el PDF.
  raw=raw.replace(/COBERTURA\s*\n\s*DE\s*\n\s*EMERGENCIA/gi,'COBERTURA DE EMERGENCIA');
  // Asegura que viñetas embebidas sigan siendo detectables sin convertir cada salto PDF en un párrafo.
  raw=raw.replace(/\s*[•·▪◦]\s*/g,'\n• ');

  const headerRe=/^(IMPORTANTE|RECUERDA|CONTINUACIONES|REQUISITOS PARA LA ATENCI[ÓO]N|COBERTURAS?|COBERTURA DE EMERGENCIA|EXCLUSIONES?|CONSIDERACIONES?|URGENCIA|EMERGENCIA|HOSPITALIZACI[ÓO]N|AMBULATORI[OA]|PROCEDIMIENTO DE ATENCI[ÓO]N)\s*:?$/i;
  const lines=raw.split(/\n+/)
    .map(x=>x.replace(/[\t ]+/g,' ').replace(/\s+([,.;:!?])/g,'$1').trim())
    .filter(Boolean)
    .filter(x=>!/^\d+[.)]?$/i.test(x));

  const blocks=[];
  let current=null;
  const flush=()=>{if(current){current.text=(current.text||'').replace(/\s+/g,' ').trim();if(current.text||current.type==='qa')blocks.push(current);current=null;}};
  const append=(txt)=>{if(!current)current={type:'p',text:txt};else current.text=((current.text||'')+' '+txt).trim();};

  for(const original of lines){
    let line=original;
    if(headerRe.test(line)){
      flush();
      blocks.push({type:'header',text:line.replace(/:$/,'')});
      continue;
    }
    if(/^[•·▪◦-]\s+/.test(line)){
      const txt=line.replace(/^[•·▪◦-]\s+/,'').trim();
      // Una nueva viñeta cierra la anterior. Sus líneas de continuación se unirán después.
      flush();
      current={type:'bullet',text:txt};
      continue;
    }
    const qm=line.match(/^(¿[^?]+\?)(.*)$/);
    if(qm){
      flush();
      current={type:'qa',q:qm[1].trim(),text:qm[2].trim()};
      continue;
    }
    // Los saltos de línea ordinarios del PDF son blandos: se unen al bloque actual.
    // Si una viñeta ya cerró una oración, el siguiente renglón vuelve a ser texto normal.
    if(current?.type==='bullet' && /[.!?]$/.test(current.text||'')){
      flush();
      current={type:'p',text:line};
    }else{
      append(line);
    }
  }
  flush();

  const html=[];
  let bullets=[];
  const flushBullets=()=>{if(bullets.length){html.push(`<ul class="cap136-smart-list">${bullets.map(x=>`<li>${cap136LinkifyText(x)}</li>`).join('')}</ul>`);bullets=[];}};
  for(const b of blocks){
    if(b.type==='bullet'){bullets.push(b.text);continue;}
    flushBullets();
    if(b.type==='header'){
      html.push(`<h4 class="cap136-subhead">${cap136LinkifyText(b.text)}</h4>`);
    }else if(b.type==='qa'){
      html.push(`<div class="cap136-qa"><h4>${cap136LinkifyText(b.q)}</h4>${b.text?cap136RenderPlain(b.text):''}</div>`);
    }else{
      html.push(cap136RenderPlain(b.text));
    }
  }
  flushBullets();
  return html.join('');
}
function cap136Show(i,btn){
  document.querySelectorAll('#cap136Results .cap136-result').forEach(x=>x.classList.remove('active'));if(btn)btn.classList.add('active');const r=cap136Rows[i];if(!r)return;
  const answer=(r.respuesta||r.resumen||'').trim();const action=(r.accion||r.decision||'').trim();const review=(r.revisar||'').trim();const alert=(r.alerta||r.alertas||'').trim();const source=[r.fuente,r.pagina?`p. ${r.pagina}`:''].filter(Boolean).join(' · ');const pdf=(r.pdf||'').trim();const externalLink=(r.link||'').trim();const page=r.pagelink||String(r.pagina||'').split(' ')[0]||1;
  const sections=[];
  if(cap136IsOncology(r))sections.push(`<section class="cap136-oncology-alert"><div><b>Validación con Auditoría Médica</b><p>Este contenido está relacionado con oncología. Úsalo como sustento orientativo, pero la decisión final de cobertura, autorización, exclusión, Carta de Garantía o facturación debe validarse con Auditoría Médica.</p></div></section>`);
  if(answer)sections.push(`<section class="cap136-section cap136-answer"><div class="cap136-section-label"><span>1</span><b>Respuesta</b></div><div class="cap136-readable">${cap136ReadableText(answer)}</div></section>`);
  if(action)sections.push(`<section class="cap136-section cap136-action"><div class="cap136-section-label"><span>2</span><b>Qué debe hacer el personal</b></div><div class="cap136-readable">${cap136ReadableText(action)}</div></section>`);
  if(review)sections.push(`<section class="cap136-section"><div class="cap136-section-label"><span>3</span><b>Qué debe validar</b></div><div class="cap136-readable">${cap136ReadableText(review)}</div></section>`);
  if(alert)sections.push(`<section class="cap136-section cap136-alert"><div class="cap136-section-label"><span>!</span><b>Atención / excepción</b></div><div class="cap136-readable">${cap136ReadableText(alert)}</div></section>`);
  $('cap136Detail').innerHTML=`<header class="cap136-detail-head"><div class="cap136-detail-tags"><span>${esc(cap136Iafa(r))}</span><span>${esc(cap136Product(r))}</span><span>${esc(cap136Topic(r))}</span></div><h3>${esc(r.pregunta||r.tema||'Capacitación')}</h3><small>Información publicada desde el Maestro de Capacitaciones</small></header><div class="cap136-detail-body">${sections.join('')}<section class="cap136-source cap136-source-reference"><div><b>Referencia informativa</b><p>${esc(source||'Fuente no identificada')}</p></div>${externalLink?`<a href="${esc(/^https?:\/\//i.test(externalLink)?externalLink:'https://'+externalLink)}" target="_blank" rel="noopener noreferrer">Abrir enlace</a>`:''}</section></div>`;
}
function cap136RenderDocs(){
  const root=$('cap136Docs');if(!root)return;const q=cap136Norm($('cap136DocQuery')?.value||'');const map=new Map();
  for(const r of cap136Sources()){const key=[cap136Iafa(r),r.fuente||'',r.archivo_fuente||''].join('|');if(!map.has(key))map.set(key,{iafa:cap136Iafa(r),name:r.fuente||r.archivo_fuente||'Documento',file:r.archivo_fuente||'',year:r.anio||'',pages:new Set(),topics:new Set()});const d=map.get(key);if(r.pagina)d.pages.add(String(r.pagina));if(cap136Topic(r))d.topics.add(cap136Topic(r));}
  let docs=[...map.values()];if(q)docs=docs.filter(d=>cap136Norm([d.iafa,d.name,d.file,d.year,[...d.topics].join(' ')].join(' ')).includes(q));
  docs.sort((a,b)=>a.iafa.localeCompare(b.iafa,'es')||a.name.localeCompare(b.name,'es'));
  root.innerHTML=docs.length?docs.map(d=>`<article class="cap136-doc-card"><div><span>${esc(d.iafa)}</span><strong>${esc(d.name)}</strong><p>${d.pages.size} página${d.pages.size===1?'':'s'}/lámina${d.pages.size===1?'':'s'} indexada${d.pages.size===1?'':'s'}</p></div><div class="cap136-doc-topics">${[...d.topics].slice(0,6).map(t=>`<i>${esc(t)}</i>`).join('')}</div>${d.file?`<small>${esc(d.file)}</small>`:''}</article>`).join(''):'<div class="cap136-empty"><b>No se encontraron documentos</b><p>Prueba con otro nombre o IAFA.</p></div>';
}
function cap136Init(){refreshCapData();cap136RenderRoutes();cap136RenderIafas();cap136RenderSearchIafas();cap136RenderActiveFilters();if($('cap136Home'))$('cap136Home').hidden=false;if($('cap136Explore'))$('cap136Explore').hidden=true;if($('cap136ResultsArea'))$('cap136ResultsArea').hidden=true;}
renderCapacitaciones=function(){if(!$('cap136Query'))return;cap136Init();};

/* v4.2.138 · LISTAS AB: Excel final 22SEP2026 + build automático GitHub/Netlify */

/* Honorarios: PROFAT (desglose original), NOMENCLADOR y SEGUS (desgloses diferenciados). */
function honSourceBreakdown(units, factor, proc, kind){
  const r=honComputeBreakdown(units,factor,proc);
  if(!r)return {html:'<div class="hon-source-placeholder">Sin unidades o factor PROFAT verificables: no se genera un importe.</div>',total:null};
  if(r.consulta)return {html:`<div class="hon-source-line"><span>Consulta / interconsulta · unidades × factor</span><small>100%</small><strong>${honMoney(r.base)}</strong></div><p class="hon-source-explain">Cálculo directo, sin componentes quirúrgicos.</p>`,total:r.total};
  const rows=[['Cirujano principal',r.reint===1&&!r.surchargePct?'100%':`Reint. ${r.reint*100}% · recargos +${r.surchargePct}%`,r.surgeon],['Sala de operaciones','30%',r.sala],['Anestesiólogo','30% · mínimo 15 unidades',r.anest]];
  if(r.helpers>=1)rows.push(['Ayudante 1',`${Number(HON_RULES.ayudante1??25)}%`,r.first]);
  if(r.helpers>=2)rows.push(['Ayudante 2',`${Number(HON_RULES.ayudanteOtros??15)}%`,r.second]);
  if(r.helpers>=3)rows.push(['Ayudante 3',`${Number(HON_RULES.ayudanteOtros??15)}%`,r.third]);
  rows.push(['Instrumentista',`${Number(HON_RULES.instrumentista??6)}%`,r.instr]);
  if(r.perf)rows.push(['Perfusionista',`${Number(HON_RULES.perfusionista??15)}%`,r.perf]);
  const html=rows.map(x=>`<div class="hon-source-line"><span>${x[0]}</span><small>${x[1]}</small><strong>${honMoney(x[2])}</strong></div>`).join('')+`<p class="hon-source-explain">${kind}: ${units} unidades × factor PROFAT ${Number(factor).toLocaleString('es-PE')} = ${honMoney(r.base)} de base. Reglas del mismo calculador PROFAT. ${r.rules.length?'Condiciones: '+r.rules.join(', ')+'.':''}</p>`;
  return {html,total:r.total};
}
function honCompareUpdate(){
  if(!$('honNomBreakdown'))return;
  const value=$('honProcedimiento')?.value||'';
  const p=honFindProcedure(value);
  const iafa=$('honIaFA')?.value||'';
  const d=p?(window.HONORARIOS_COMPARADOR||{})[String(p.profat||p.codigo)]:null;
  const set=honSetText;
  const nomBox=$('honNomBreakdown'),segBox=$('honSegBreakdown');
  const empty=(box,text)=>{box.innerHTML=`<div class="hon-source-placeholder">${text}</div>`;};
  if(!p||!d){
    set('honCompareState',value?'Prestación sin vinculación':'Selecciona una prestación');
    ['honCmpNomValue','honCmpSegValue','honNomTotal','honSegTotal'].forEach(id=>set(id,'—'));
    set('honCmpNomDetail','Selecciona una prestación de PROFAT.');
    set('honCmpSegDetail','Selecciona una prestación de PROFAT.');
    set('honCmpNomSub','Unidades NOMENCLADOR × factor PROFAT');
    set('honCmpSegSub','Unidades SEGUS × factor PROFAT');
    empty(nomBox,'Sin cálculo disponible.');empty(segBox,'Sin cálculo disponible.');
    set('honCmpWarnings','Solo se vinculan fuentes mediante códigos registrados, no por similitud de nombres.');set('honCmpDeltas','');return;
  }
  const fmt=n=>Number(n).toLocaleString('es-PE',{maximumFractionDigits:2});
  const factor=iafa?honProcedureFactor(p,iafa):{ok:false};
  const n=d.nomenclador,s=d.segus,warnings=[];
  if(d.alertaCodigo)warnings.push(d.alertaCodigo);
  if(n?.coincidencia==='revisar')warnings.push('NOMENCLADOR: denominación por revisar.');
  if(s?.coincidencia==='revisar')warnings.push('SEGUS: denominación por revisar.');
  if(!n||!s)warnings.push('Faltan datos de una o más fuentes.');
  // Se bloquea la comparación si hay contradicción en el código SEGUS registrado.
  const codeConflict=!!d.alertaCodigo;
  const show=(kind,obj,unitId,valueId,subId,detailId,box,totalId,code)=>{
    const raw=obj?.unidades;
    const units=raw===null||raw===undefined||raw===''?null:Number(raw);
    const valid=Number.isFinite(units)&&units>0&&factor.ok&&!codeConflict;
    const b=valid?units*factor.value:null;
    const docHelpers=Number(obj?.ayudantes);
    const configHelpers=Number($('honAyudantes')?.value||0);
    const assistantsNote=obj&&obj.ayudantes!==undefined&&obj.ayudantes!==null&&Number.isFinite(docHelpers)
      ?` · Ayudantes indicados en fuente: ${docHelpers}; configurados: ${configHelpers}${docHelpers!==configHelpers?' (revisar caso)':''}`:'';
    set(detailId,obj?`Código ${kind}: ${obj.codigo||'—'} · ${obj.descripcion||'—'} · ${units===null?'sin unidades documentadas':fmt(units)+' unidades'}${assistantsNote}`:`Código ${code||'—'} no encontrado en ${kind}.`);
    set(valueId,b===null?'—':honMoney(b));
    set(subId,b===null?(codeConflict?'Códigos contradictorios: requiere verificación.':!obj?'Sin equivalencia documental.':units===null||!(units>0)?'El archivo no registra unidades; no se calcula un importe.':'Selecciona IAFA con factor PROFAT válido.'):`${fmt(units)} unidades × factor PROFAT ${fmt(factor.value)} (${iafa}).`);
    if(b===null){empty(box,'Sin cálculo verificable con las unidades de esta fuente.');set(totalId,'—');return;}
    const detail=honSourceBreakdown(units,factor.value,p,kind);
    box.innerHTML=detail.html;set(totalId,detail.total===null?'—':honMoney(detail.total));
  };
  show('NOMENCLADOR',n,'honNomUnits','honCmpNomValue','honCmpNomSub','honCmpNomDetail',nomBox,'honNomTotal',d.codigoN);
  show('SEGUS',s,'honSegUnits','honCmpSegValue','honCmpSegSub','honCmpSegDetail',segBox,'honSegTotal',d.codigoS);
  set('honCompareState',warnings.length?'Verificar equivalencias':'Fuentes vinculadas');
  set('honCmpWarnings',warnings.length?warnings.join(' '):'Las tres fuentes usan unidades propias y el mismo factor y las mismas reglas PROFAT.');
  set('honCmpDeltas','Los importes de fuentes diferentes son escenarios alternativos: no se suman.');
}

