(function(){
  const LOCAL_KEY='iafas_darbook_v1';
  const $=id=>document.getElementById(id);
  let state={notebooks:[],activeNotebook:'',sources:[],evidence:[]};
  const isDcolan=()=>String(window.sessionUser?.name||'').trim().toLowerCase()==='dcolan';
  const token=()=>sessionStorage.getItem('iafas_hub_api_token_v1')||'';
  const esc=s=>String(s||'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
  function cloud(){return location.protocol.startsWith('http')&&!['localhost','127.0.0.1'].includes(location.hostname)}
  function serverBacked(){return location.protocol.startsWith('http')}
  async function api(action,opts={}){const headers={'Content-Type':'application/json','X-Hub-User':String(window.sessionUser?.name||''),'X-Local-Admin-Token':sessionStorage.getItem('iafas_hub_local_admin_token')||'',...(opts.headers||{})};if(token())headers['X-Session-Token']=token();const base=cloud()?'/.netlify/functions/darbook':'/api/darbook';const r=await fetch(`${base}?action=${encodeURIComponent(action)}`,{...opts,headers});const j=await r.json().catch(()=>({}));if(!r.ok||j.ok===false)throw new Error(j.error||'Notebook no disponible');return j}
  function localLoad(){try{return JSON.parse(localStorage.getItem(LOCAL_KEY)||'null')||{notebooks:[{id:'general',title:'Conocimiento IAFAS',description:'Fuentes y consultas del Hub',created_at:new Date().toISOString()}],sources:[]}}catch{return {notebooks:[],sources:[]}}}
  function localSave(v){localStorage.setItem(LOCAL_KEY,JSON.stringify(v))}
  async function load(){
    let payload=null;
    if(serverBacked()){try{payload=await api('list')}catch(e){console.warn('Darbook server fallback',e)}}
    if(!payload){const l=localLoad();payload={ok:true,notebooks:l.notebooks,sources:l.sources}}
    state.notebooks=payload.notebooks||[];state.sources=payload.sources||[];
    if(!state.notebooks.length&&isDcolan()){await createNotebook('Conocimiento IAFAS','Fuentes y consultas del Hub');return}
    if(!state.activeNotebook||!state.notebooks.some(n=>n.id===state.activeNotebook))state.activeNotebook=state.notebooks[0]?.id||'';
    render();
  }
  function active(){return state.notebooks.find(n=>n.id===state.activeNotebook)}
  function render(){
    const sel=$('dbNotebook');if(sel){sel.innerHTML=state.notebooks.map(n=>`<option value="${esc(n.id)}" ${n.id===state.activeNotebook?'selected':''}>${esc(n.title)}</option>`).join('');}
    const title=$('dbChatNotebook');if(title)title.textContent=active()?.title||'Notebook';
    const list=$('dbSources');const src=state.sources.filter(s=>s.notebook_id===state.activeNotebook);
    if(list)list.innerHTML=src.length?src.map(s=>`<div class="db-source" data-source-id="${esc(s.id)}" onclick="darbookSelectSource('${esc(s.id)}')"><b>${esc(s.name)}</b><small>${esc(s.added_by||'Fuente')} · ${esc(s.added_at?new Date(s.added_at).toLocaleDateString('es-PE'):'')}</small><span class="db-source-type">${esc(s.type||'fuente')}</span></div>`).join(''):'<div class="db-empty">Todavía no hay fuentes en este Notebook.</div>';
    if($('dbSourceCount'))$('dbSourceCount').textContent=`${src.length} fuente${src.length===1?'':'s'}`;
    document.querySelectorAll('[data-darbook-admin]').forEach(el=>el.hidden=!isDcolan());
  }
  async function createNotebook(title,description=''){
    if(!isDcolan())return alert('Solo dcolan puede crear o administrar Notebooks.');
    if(serverBacked()){try{const j=await api('create_notebook',{method:'POST',body:JSON.stringify({title,description})});state.activeNotebook=j.notebook.id;await load();return}catch(e){console.warn(e)}}
    const l=localLoad();const n={id:'db_'+Date.now(),title,description,created_at:new Date().toISOString()};l.notebooks.push(n);localSave(l);state.activeNotebook=n.id;await load();
  }
  async function uploadFile(file){
    if(!isDcolan())return alert('Solo dcolan puede cargar fuentes en Notebook.');if(!file||!state.activeNotebook)return;
    const status=$('dbUploadStatus');if(status)status.textContent='Procesando '+file.name+'...';
    if(serverBacked()){
      try{const b64=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(',')[1]||'');r.onerror=rej;r.readAsDataURL(file)});await api('upload',{method:'POST',body:JSON.stringify({notebook_id:state.activeNotebook,name:file.name,mime:file.type||'',content:b64})});if(status)status.textContent='Fuente cargada.';await load();return}catch(e){if(status)status.textContent=e.message;alert(e.message);return}
    }
    const ext=(file.name.split('.').pop()||'').toLowerCase();if(!['txt','md','csv','json'].includes(ext)){alert('En modo local, Notebook puede leer TXT, MD, CSV y JSON. PDF, Word y Excel se procesan al publicar el Hub en Netlify.');if(status)status.textContent='Formato disponible en entorno publicado.';return}
    const text=await file.text();const l=localLoad();l.sources.push({id:'src_'+Date.now(),notebook_id:state.activeNotebook,name:file.name,type:ext,text,added_by:window.sessionUser?.name||'dcolan',added_at:new Date().toISOString()});localSave(l);if(status)status.textContent='Fuente cargada.';await load();
  }
  function scoreText(text,q){const words=[...new Set(String(q).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').match(/[a-z0-9]{3,}/g)||[])];const t=String(text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');let score=0;for(const w of words){const n=(t.match(new RegExp('\\b'+w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\b','g'))||[]).length;score+=Math.min(n,6)}return score}
  function chunks(source){const text=String(source.text||'').replace(/\r/g,'').trim();if(!text)return[];const paras=text.split(/\n{2,}|(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ])/).map(x=>x.trim()).filter(x=>x.length>40);const out=[];for(let i=0;i<paras.length;i+=3)out.push(paras.slice(i,i+3).join(' ').slice(0,1600));return out}
  function localQuery(q){const all=[];for(const s of state.sources.filter(x=>x.notebook_id===state.activeNotebook)){for(const ch of chunks(s)){const sc=scoreText(ch,q);if(sc>0)all.push({source:s,excerpt:ch,score:sc})}}return all.sort((a,b)=>b.score-a.score).slice(0,8)}
  async function ask(q){
    q=String(q||'').trim();if(!q)return;appendMsg('user',q);$('dbQuestion').value='';setBusy(true);
    try{
      let result=null;if(serverBacked()){try{result=await api('query',{method:'POST',body:JSON.stringify({notebook_id:state.activeNotebook,question:q})})}catch(e){console.warn(e)}}
      if(!result){const hits=localQuery(q);const ev=hits.map((h,i)=>({id:i+1,source_id:h.source.id,name:h.source.name,excerpt:h.excerpt,score:h.score}));let answer='No encontré sustento suficiente en las fuentes cargadas para responder esta consulta.';if(hits.length){const lines=hits.slice(0,4).map((h,i)=>{let x=String(h.excerpt||'').replace(/\s+/g,' ').trim();if(x.length>360)x=x.slice(0,357)+'…';return `${i+1}. ${x} [${h.source.name}]`});answer='Según las fuentes cargadas, la evidencia más directa que encontré es:\n\n'+lines.join('\n\n')+'\n\nNotebook no completará datos que no estén presentes en las fuentes.'}result={answer,evidence:ev}}
      state.evidence=result.evidence||[];appendMsg('ai',result.answer||'No encontré sustento suficiente.',state.evidence);renderEvidence();
    }catch(e){appendMsg('ai','No pude completar la consulta: '+e.message,[])}finally{setBusy(false)}
  }
  function appendMsg(role,text,evidence=[]){const box=$('dbMessages');if(!box)return;const welcome=box.querySelector('.db-welcome');if(welcome)welcome.remove();const cites=evidence.length?`<div class="db-cites">${evidence.map((x,i)=>`<button class="db-cite" onclick="darbookFocusEvidence(${i})">${esc(x.name||'Fuente')} · ${i+1}</button>`).join('')}</div>`:'';box.insertAdjacentHTML('beforeend',`<div class="db-msg ${role}">${role==='ai'?'<b>Notebook</b><br>':''}${esc(text).replace(/\n/g,'<br>')}${cites}</div>`);box.scrollTop=box.scrollHeight}
  function renderEvidence(){const box=$('dbEvidence');if(!box)return;box.innerHTML=state.evidence.length?state.evidence.map((x,i)=>`<article class="db-evidence-card" id="dbEv${i}"><span class="db-evidence-score">${Math.round(Number(x.score||0))}</span><b>${esc(x.name||'Fuente')}</b><p>${esc(x.excerpt||'')}</p><small>Evidencia ${i+1}</small></article>`).join(''):'<div class="db-empty">Las citas y fragmentos usados aparecerán aquí.</div>'}
  function setBusy(v){const b=$('dbSend');if(b){b.disabled=v;b.textContent=v?'…':'↑'}}
  window.initDarbook=load;
  window.darbookChangeNotebook=function(){state.activeNotebook=$('dbNotebook')?.value||'';state.evidence=[];render();renderEvidence();const m=$('dbMessages');if(m)m.innerHTML='<div class="db-welcome"><div class="db-welcome-mark">D</div><h2>Pregunta sobre tus fuentes</h2><p>Notebook trabaja en modo fuente estricta: si no encuentra sustento, te lo dirá.</p><div class="db-prompts"><button onclick="darbookPrompt(\'Resume los puntos principales de estas fuentes\')">Resume los puntos principales</button><button onclick="darbookPrompt(\'Compara las fuentes y señala diferencias o contradicciones\')">Compara y encuentra diferencias</button><button onclick="darbookPrompt(\'¿Qué plazos o fechas importantes aparecen?\')">Identifica plazos y fechas</button><button onclick="darbookPrompt(\'¿Qué riesgos o excepciones debo revisar?\')">Identifica riesgos y excepciones</button></div></div>'};
  window.darbookAsk=()=>ask($('dbQuestion')?.value);
  window.darbookPrompt=q=>{if($('dbQuestion'))$('dbQuestion').value=q;ask(q)};
  window.darbookCreateOpen=()=>{if(!isDcolan())return; $('dbCreateModal').hidden=false};
  window.darbookCreateClose=()=>{$('dbCreateModal').hidden=true};
  window.darbookCreateSubmit=async()=>{const t=$('dbNewTitle').value.trim();if(!t)return;await createNotebook(t,$('dbNewDescription').value.trim());$('dbNewTitle').value='';$('dbNewDescription').value='';darbookCreateClose()};
  window.darbookUploadOpen=()=>{if(isDcolan())$('dbFileInput').click()};
  window.darbookFileSelected=f=>uploadFile(f);
  window.darbookSelectSource=id=>{document.querySelectorAll('.db-source').forEach(x=>x.classList.toggle('active',x.dataset.sourceId===id));const s=state.sources.find(x=>x.id===id);state.evidence=s?[{name:s.name,excerpt:String(s.text||'Fuente cargada. Usa una consulta para localizar evidencia específica.').slice(0,1200),score:100}]:[];renderEvidence()};
  window.darbookFocusEvidence=i=>{$('dbEv'+i)?.scrollIntoView({behavior:'smooth',block:'center'})};
  document.addEventListener('keydown',e=>{if(e.target?.id==='dbQuestion'&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();darbookAsk()}});
})();
