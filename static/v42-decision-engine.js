/* IAFAS Intelligence Hub v4.2 - Decision Engine overrides */
(function(){
  const $id = (id)=>document.getElementById(id);
  const clean = (s)=>String(s||'').replace(/\s+/g,' ').trim();
  const esc2 = (s)=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[m]));
  const norm = (s)=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const stop = new Set(['como','cuando','donde','para','porque','sobre','segun','cual','cuales','tiene','debe','deben','esta','este','estos','estas','peas','plan','esencial','aseguramiento','salud','persona','paciente','pacientes','hacer','puede','pueden','incluye','cubierto','cobertura','cubre','diagnostico','diagnosticos','procedimiento','procedimientos','atencion','medico','medicos','medica','medicas','manual','manuales','dicen','acerca','relacionado','relacionados','relacionada','relacionadas','vinculado','vinculados','asociado','asociados','esta','estan','una','uno','los','las','del','con','sin','por','que','es','en','al','el','la']);
  const tokens = (q)=>norm(q).match(/[a-z0-9.]{2,}/g)?.filter(w=>!stop.has(w))||[];
  const pdf = (page)=>window.PEAS_DOCUMENT_URL+'#page='+(page||1);
  const manualPdf = (page)=>'static/docs/manual-normas-facturacion.pdf#page='+(page||1);

  function textScore(text, q){
    const base = norm(text); const phrase = norm(q); const tk = tokens(q); let score = 0;
    if(phrase && base.includes(phrase)) score += 180;
    tk.forEach(t=>{ const re = new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'g'); const hits=(base.match(re)||[]).length; score += Math.min(hits,12)*18; if(base.startsWith(t)) score+=20; });
    return score;
  }
  function specificTermBoost(text,q){
    const base=norm(text), nq=norm(q);
    let score=0;
    tokens(q).forEach(t=>{ if(t.length>=8 && base.includes(t)) score+=240; else if(t.length>=6 && base.includes(t)) score+=80; });
    ['instrumentista','anestesiolog','ayudante','cirujano','honorario','honorarios','quirurg','factur','cobro','cobrara','recargo','nocturn','feriad','turno','paga','pago','porcentaje','adicional','tarifa'].forEach(t=>{ if(nq.includes(t) && base.includes(t)) score+=220; });
    return score;
  }
  function titleTermBoost(title,q){
    const base=norm(title);
    let score=0;
    tokens(q).forEach(t=>{ if(t.length>=6 && base.includes(t)) score+=520; });
    return score;
  }
  function conditionKey(s){return norm(s).replace(/\s+/g,' ').trim();}
  function proceduresForCondition(title){
    const k=conditionKey(title);
    return (window.peasProcedures||[]).filter(p=>conditionKey(p.condition)===k);
  }
  function conditionSearchText(c){
    const procs=proceduresForCondition(c.title).slice(0,260);
    return [c.title,c.definition,(c.cie10||[]).join(' '),c.chapter,procs.map(p=>[p.code,p.denomination,p.context].join(' ')).join(' ')].join(' ');
  }
  function conditionMatches(q, limit=8){
    const conds=(window.peasConditions||[]);
    if(!q) return [];
    const procBoost=new Map();
    (window.peasProcedures||[]).forEach(p=>{
      const sc=textScore([p.condition,p.code,p.denomination,p.context].join(' '),q);
      if(sc>0){ const k=conditionKey(p.condition); procBoost.set(k,(procBoost.get(k)||0)+Math.min(sc,140)); }
    });
    return conds.map(c=>{
      let sc=textScore(conditionSearchText(c),q)+(procBoost.get(conditionKey(c.title))||0);
      const nq=norm(q), nt=norm(c.title);
      if(nq && nt.includes(nq)) sc+=350;
      (c.cie10||[]).forEach(dx=>{ const nd=norm(dx); tokens(q).forEach(t=>{ if(nd.startsWith(t)||nd.includes(' '+t)) sc+=150; }); });
      return {...c,_score:sc};
    }).filter(c=>c._score>0).sort((a,b)=>b._score-a._score||a.page-b.page).slice(0,limit);
  }
  function classifyProc(p){
    const lines=String(p.context||'').split(/\n+/).map(clean).filter(Boolean);
    const hdr=new Set(['Código del','procedimiento','Denominación de','Procedimientos','Código del procedimiento','Denominación de Procedimientos','Procedimientos médicos y sanitarios']);
    const idx=lines.findIndex(l=>l===String(p.code));
    let pre=idx>0?lines.slice(Math.max(0,idx-8),idx).filter(l=>!hdr.has(l)):[];
    const interventions=['Promoción','Prevención','Diagnóstico','Tratamiento','Recuperación','Rehabilitación','Paliativo'];
    let inter='No especificado'; let prest='Prestación PEAS';
    for(let i=pre.length-1;i>=0;i--){ if(interventions.some(x=>norm(pre[i])===norm(x))){ inter=pre[i]; prest=pre.slice(i+1).join(' ')||prest; break; } }
    if(inter==='No especificado' && pre.length){ prest=pre.join(' '); }
    let details=clean(p.context||'');
    const den=clean(p.denomination||'');
    if(den && details.includes(den)) details=clean(details.slice(details.indexOf(den)+den.length));
    details=details.replace(/^[-\s]+/,'');
    return {intervention:inter, prestation:prest, support:details||'Revisar sustento y precisiones en la página fuente del PEAS.'};
  }
  function groupProcedures(rows){
    const map=new Map();
    rows.forEach(p=>{const c=classifyProc(p); const k=c.intervention||'No especificado'; if(!map.has(k)) map.set(k,[]); map.get(k).push({...p,_class:c});});
    return Array.from(map.entries()).map(([inter,items])=>({inter,items}));
  }
  function quickCategories(rows){
    const cats=[
      ['Consulta / evaluación',/consulta|evaluaci[oó]n|manejo|interconsulta/i],
      ['Laboratorio',/hemograma|glucosa|orina|dosaje|prueba|perfil|laboratorio|recuento|an[aá]lisis|anticuerpo|ant[ií]geno/i],
      ['Imágenes',/ecograf|radiolog|radiograf|tomograf|resonancia|rayos|t[oó]rax|imagen/i],
      ['Procedimiento / cirugía',/quir[uú]rg|cirug|lapar|apendic|procedimiento|drenaje|extracci[oó]n|sutura/i],
      ['Medicamentos / tratamiento',/administraci[oó]n|tratamiento|vacuna|inmunoglobulina|terapia|medicamento/i],
      ['Telemedicina',/teleconsulta|teleorientaci[oó]n|telemonitoreo|teleinterconsulta|telemedicina/i]
    ];
    return cats.map(([name,re])=>({name,count:rows.filter(p=>re.test([p.denomination,p.context].join(' '))).length})).filter(x=>x.count>0);
  }
  function shortDefinition(c){return clean(c.definition||'El PEAS registra esta condición asegurable. Revisar diagnósticos CIE-10 y prestaciones asociadas para la decisión operativa.');}
  function renderCie(c){
    const cie=(c.cie10||[]);
    if(!cie.length) return '<div class="muted-note">No se identificaron diagnósticos CIE-10 en la extracción automática. Validar página fuente.</div>';
    return `<div class="cie-grid">${cie.map(dx=>{const parts=clean(dx).split(' '); const code=parts.shift()||''; return `<div class="cie-chip"><b>${esc2(code)}</b><span>${esc2(parts.join(' '))}</span></div>`;}).join('')}</div>`;
  }
  function procTable(rows){
    if(!rows.length) return '<div class="empty-state">No se encontraron filas tabulares relacionadas. Abrir la página fuente para validar el contenido completo.</div>';
    const groups=groupProcedures(rows);
    return `<div class="decision-table-wrap">${groups.map(g=>`<details class="proc-group" open><summary><span>${esc2(g.inter)}</span><b>${g.items.length} prestaciones</b></summary><div class="proc-table-scroll"><table class="decision-table"><thead><tr><th>Prestación</th><th>Código</th><th>Procedimiento médico / sanitario</th><th>Sustento técnico / precisiones</th><th>Fuente</th></tr></thead><tbody>${g.items.map(p=>`<tr><td>${esc2(p._class.prestation)}</td><td><b>${esc2(p.code)}</b></td><td>${esc2(p.denomination)}</td><td>${esc2(p._class.support.slice(0,360))}${p._class.support.length>360?'...':''}</td><td><a href="${pdf(p.page)}" target="_blank" rel="noopener">p. ${p.page}</a></td></tr>`).join('')}</tbody></table></div></details>`).join('')}</div>`;
  }
  function ensurePeasShell(){
    const sec=$id('peas'); if(!sec || sec.dataset.v42==='1') return; sec.dataset.v42='1';
    sec.innerHTML=`
      <div class="topbar search-topbar"><div class="titleblock"><div class="section-label">BIBLIOTECA</div><h2>PEAS <span class="v59-peas-sub">(Plan Esencial de Aseguramiento en Salud)</span></h2><p>Busca por diagnóstico, CIE-10, procedimiento o pregunta. El resultado prioriza definición, diagnósticos relacionados y prestaciones del Capítulo 3 del PEAS.</p></div><div class="toolbar"><span id="peasCount" class="pill blue">0 resultados</span><a class="pill action-pill" href="${window.PEAS_DOCUMENT_URL}" target="_blank" rel="noopener">Abrir PDF completo</a></div></div>
      <div class="panel decision-search"><div><span>Consulta clínica-administrativa</span><div class="manual-query-row"><input id="peas_q" class="search main-search" placeholder="Ejemplo: apendicitis, K35, diabetes, recién nacido sano, ¿está cubierto parto normal?" onkeydown="if(event.key==='Enter')renderPeas()"><button class="pill blue action-pill" onclick="renderPeas()">Buscar</button></div></div><button class="pill action-pill" onclick="clearPeasSearch()">Limpiar</button></div>
      <div id="peasAnswer" class="peas-decision-output"><div class="empty-state">Escribe un diagnóstico, CIE-10 o pregunta para obtener una decisión rápida sustentada en el PEAS.</div></div>
      <div id="peasAlternatives" class="peas-alternatives"></div>`;
  }
  window.clearPeasSearch=function(){ensurePeasShell(); const q=$id('peas_q'); if(q)q.value=''; const a=$id('peasAnswer'); const alt=$id('peasAlternatives'); if($id('peasCount'))$id('peasCount').innerText='0 resultados'; if(a)a.innerHTML='<div class="empty-state">Escribe un diagnóstico, CIE-10 o pregunta para obtener una decisión rápida sustentada en el PEAS.</div>'; if(alt)alt.innerHTML='';};
  window.renderPeas=function(){
    ensurePeasShell(); const q=clean($id('peas_q')?.value||''); const ans=$id('peasAnswer'), alt=$id('peasAlternatives');
    if(!q){window.clearPeasSearch(); return;}
    const matches=conditionMatches(q,8); if($id('peasCount'))$id('peasCount').innerText=matches.length+' condiciones';
    if(!matches.length){ans.innerHTML='<div class="empty-state">No se encontró una condición asegurable vinculada. Prueba con un diagnóstico más específico, un CIE-10 o menos palabras.</div>'; alt.innerHTML=''; return;}
    const c=matches[0]; const rows=proceduresForCondition(c.title); const cats=quickCategories(rows);
    ans.innerHTML=`<div class="decision-header-card panel"><div><span class="section-label">Condición asegurable encontrada</span><h3>${esc2(c.title)}</h3><p>${esc2(c.chapter)} · páginas ${esc2(c.page)}${c.endPage?' - '+esc2(c.endPage):''}</p></div><div class="coverage-verdict"><span>Decisión rápida</span><strong>Incluida en PEAS</strong><small>Validar precisiones y sustento técnico.</small></div></div>
    <div class="peas-decision-grid"><section class="panel decision-main"><div class="decision-block blue"><b>1. Definición oficial</b><p>${esc2(shortDefinition(c))}</p></div><div class="decision-block slate"><b>2. Diagnósticos CIE-10 relacionados</b>${renderCie(c)}</div><div class="decision-block green"><b>3. Lectura rápida de prestaciones</b><div class="category-strip">${cats.length?cats.map(x=>`<span><b>${x.count}</b>${esc2(x.name)}</span>`).join(''):'<span><b>'+rows.length+'</b>Prestaciones registradas</span>'}</div><p class="muted-note">La tabla inferior reorganiza el contenido del literal c) Contenido de las condiciones asegurables para facilitar la decisión operativa.</p></div><div class="manual-citation"><b>Fuente:</b> PEAS · Capítulo 3 · ${esc2(c.chapter)} · p. ${esc2(c.page)} <a href="${pdf(c.page)}" target="_blank" rel="noopener">Abrir página</a></div></section><aside class="panel decision-side"><h3>Resumen ejecutivo</h3><div class="mini-metric"><span>Condición</span><b>${esc2(c.title)}</b></div><div class="mini-metric"><span>CIE-10</span><b>${(c.cie10||[]).length||'No extraído'}</b></div><div class="mini-metric"><span>Prestaciones</span><b>${rows.length}</b></div><div class="mini-metric"><span>Página inicial</span><b>${esc2(c.page)}</b></div></aside></div>
    <section class="panel peas-table-panel"><div class="panel-head"><div><h3>Tabla de intervención, prestaciones y procedimientos</h3><p>Información relacionada al literal c) Contenido de las condiciones asegurables.</p></div><span class="pill blue">${rows.length} filas</span></div>${procTable(rows)}</section>`;
    alt.innerHTML=matches.length>1?`<div class="panel alternatives-panel"><div class="panel-head"><div><h3>Otras condiciones posibles</h3><p>Úsalas si la búsqueda no corresponde al primer resultado.</p></div></div><div class="alt-list">${matches.slice(1).map((m,idx)=>`<button onclick="document.getElementById('peas_q').value='${esc2(m.title).replace(/'/g,'&#039;')}';renderPeas();"><b>${esc2(m.title)}</b><span>${esc2(m.chapter)} · p. ${esc2(m.page)}</span></button>`).join('')}</div></div>`:'';
  };

  function ensureIntelShell(){
    const ans=$id('intelAnswer'), res=$id('intelResults'); if(!ans||!res) return;
  }
  function buildManualHits(q,limit=5){
    try{ return (window.manualRecords||manualRecords||[]).filter(r=>typeof manualAllowedForSearch==='function'?manualAllowedForSearch(r):true).map(r=>{const body=typeof manualBody==='function'?manualBody(r):(r.text||r.body||''); const title=typeof manualTitle==='function'?manualTitle(r):(r.title||r.heading||'Manual'); const kind=typeof manualKind==='function'?manualKind(r):(r.kind||'Manual'); const searchText=[title,kind,body,r.keywords].join(' '); const sc=textScore(searchText,q)+specificTermBoost(searchText,q)+titleTermBoost(title,q); return {...r,_title:title,_kind:kind,_body:body,_score:sc};}).filter(r=>r._score>0).sort((a,b)=>b._score-a._score).slice(0,limit); }catch(e){return [];} }
  function buildListaHits(q,limit=5){
    try{
      const iafa=darbotDetectedIaFA(q);
      return (window.data||data||[])
        .filter(r=>!iafa || darbotIaFATextMatches([r['COMPAÑÍA'],r['SUB CIA']].join(' '),iafa))
        .map(r=>{const sc=textScore([r['COMPAÑÍA'],r['SUB CIA'],r.ID,r.LISTA,r['TECNOLOGÍA'],r['COBERTURA'],r['CONDICIONES / EXCEPCIONES'],r['PALABRAS CLAVE'],r['MEDICAMENTOS TEXTO']].join(' '),q)+titleTermBoost(r['TECNOLOGÍA']||'',q); return {...r,_score:sc};})
        .filter(r=>r._score>0).sort((a,b)=>b._score-a._score).slice(0,Math.max(limit,12));
    }catch(e){return [];}
  }
  function oncologyIntent(q){
    const n=norm(q);
    return /\b(oncol|oncologic|cancer|canceroso|tumor|neoplas|carcinom|metast|melanom|leucemi|linfom|quimio|radioterap|inmunoterap|terapia\s*dirigida|pet\s*scan|pet-?ct|anatomia\s*patologica|diagnostico\s*oncologic|tratamiento\s*oncologic|hematolog.*oncolog)/.test(n);
  }
  function oncologyGuardHtml(){
    return `<div class="answer-verdict oncology-guard-compact"><span>Validación obligatoria</span><h3>Validar con Auditoría Médica</h3><p>Consulta relacionada con oncología o diagnóstico oncológico. Darbot puede ubicar sustento, pero la decisión de cobertura, autorización, exclusión, Carta de Garantía o facturación debe validarse con Auditoría Médica.</p></div>`;
  }
  function capRecordUrl(r){ return ''; }
  // v5.81: motor de consulta sobre las preguntas y reglas reales del Maestro 2026.
  // Evita coincidencias accidentales por palabras como "cobertura", "EPS" o la IAFA.
  const trainingStop = new Set(['cual','cuales','que','quien','quienes','cuando','como','donde','cuanto','cuantos','hay','tiene','tienen','tengo','tener','cubre','cubren','cobertura','cubierto','cubierta','corresponde','aplica','aplican','aplicable','para','sobre','desde','hasta','ante','durante','esta','estan','este','estos','las','los','una','uno','unos','unas','por','con','sin','del','los','debe','deben','debo','puede','pueden','quiero','saber','necesito','favor','de','el','la','al','en','un','es','son','ser','sea','lo','se','le','me','mi','su','sus','hace','hacer','paciente','asegurado','asegurada','atencion','atenciones','eps','seguros','seguro','iafa','rimac','pacifico','mapfre','positiva','sanitas','ggss','garantia','salud','fesalud','chubb','bcrp','prestacion','procedimiento','hospital','clinica','qué']);
  function trainingWords(text){
    return [...new Set(norm(text).replace(/[^a-z0-9\s]/g,' ').split(/\s+/).filter(w=>w.length>=3&&!trainingStop.has(w)).map(w=>{
      const endings=['amientos','amiento','aciones','acion','encias','encia','ales','icos','icas','icos','mente','ados','adas','ado','ada','iones','ion','cion','es','as','os','s'];
      const synonyms={tiempo:'periodo',esperar:'espera',esperando:'espera',consult:'atencion',consultas:'atencion',consultar:'atencion',atenciones:'atencion',cubrir:'cobertura',cubren:'cobertura',cubre:'cobertura'};
      if(synonyms[w])return synonyms[w];
      for(const x of endings){if(w.length>x.length+4&&w.endsWith(x))return w.slice(0,-x.length);}
      return w;
    }))];
  }
  function trainingCompany(r){return clean([r.iafas||r.iafa,r.producto,r.sub_iafa].filter(Boolean).join(' '));}
  function trainingProductMatch(r,q){
    const n=norm(q), p=norm([r.producto,r.sub_iafa].join(' '));
    const eps=/\beps\b/.test(n), seguros=/\bseguros?\b|\bamf\b/.test(n);
    if(eps&&!seguros && /\bseguros?\b|\bamf\b/.test(p) && !/\beps\b/.test(p))return false;
    if(seguros&&!eps && /\beps\b/.test(p) && !/\bseguros?\b|\bamf\b/.test(p))return false;
    return true;
  }
  function trainingCandidateScore(r,q){
    const question=clean(r.pregunta||'');
    const nq=norm(q).replace(/[¿?¡!.,;:]+/g,' ').replace(/\s+/g,' ').trim();
    const ntitle=norm(question).replace(/[¿?¡!.,;:]+/g,' ').replace(/\s+/g,' ').trim();
    if(!question||!nq)return 0;
    const qa=trainingWords(q), title=trainingWords([question,r.tema,r.aliases].join(' '));
    const hits=qa.filter(t=>title.some(a=>a===t||a.startsWith(t)||t.startsWith(a)));
    if(!qa.length||!hits.length)return 0;
    // Evitar falsos positivos: exige compartir el núcleo de la pregunta y no solo un término genérico.
    if(qa.length>=3 && hits.length<2)return 0;
    if(qa.length>=2 && hits.length/qa.length<0.50)return 0;
    const qaSet=qa.length, tSet=Math.max(1,title.length);
    let score=Math.round((hits.length/qaSet)*180+(hits.length/tSet)*90+hits.length*22);
    if(nq===ntitle)score+=8000;
    else if(nq.length>18&&(ntitle.includes(nq)||nq.includes(ntitle)))score+=3000;
    const qn=norm(q), tn=norm([r.pregunta,r.tema,r.aliases].join(' '));
    if(/\burgenc/.test(qn)&&!/\burgenc/.test(tn))return 0;
    if(/emergenc.*medic/.test(qn) && /emergenc.*accident/.test(tn) && !/emergenc.*medic/.test(tn))return 0;
    if(/emergenc.*accident/.test(qn) && /emergenc.*medic/.test(tn) && !/emergenc.*accident/.test(tn))return 0;
    if(/continuaci|continuidad/.test(qn)&&!/continuaci|continuidad/.test(tn))return 0;
    if(/\bplazo\b|\btiempo\b|\bcuanto\b|\bduraci/.test(qn) && !/plazo|tiempo|cuando|cuanto|dias|meses|duraci|vigencia/.test(tn))score-=120;
    if(/\bfactur/.test(qn)!==/\bfactur/.test(tn))score-=130;
    for(const [key,re] of [['emergencia accidental',/emergenc.*accident/],['emergencia medica',/emergenc.*medic/],['carta de garantia',/carta.*garantia/],['continuidad',/continuaci|continuidad/],['niño sano',/nino sano/],['facturacion',/factur/],['sctr',/\bsctr\b/],['siteds',/\bsiteds\b/]]){
      if(re.test(qn)){if(re.test(tn))score+=190;else if(key.startsWith('emergencia')&&/emergenc/.test(tn))score-=350;}
    }
    if(/\beps\b/.test(qn)&&/\beps\b/.test(norm([r.producto,r.sub_iafa].join(' '))))score+=110;
    if(/\bseguros?\b|\bamf\b/.test(qn)&&/\bseguros?\b|\bamf\b/.test(norm([r.producto,r.sub_iafa].join(' '))))score+=110;
    return score;
  }
  function buildCapHits(q,limit=4){
    try{
      const base=Array.isArray(window.CAPACITACIONES_MAESTRO)?window.CAPACITACIONES_MAESTRO:[];
      const iafa=darbotDetectedIaFA(q);
      return base.filter(r=>String(r.tipo_registro||'CAPACITACION').toUpperCase()!=='FUENTE')
        .filter(r=>!iafa||darbotIaFATextMatches(trainingCompany(r),iafa))
        .filter(r=>trainingProductMatch(r,q))
        .map(r=>({...r,_score:trainingCandidateScore(r,q)}))
        .filter(r=>r._score>=110)
        .sort((a,b)=>b._score-a._score||String(a.pregunta||'').localeCompare(String(b.pregunta||''),'es'))
        .slice(0,limit);
    }catch(e){return [];}
  }
  // v5.50: El maestro de Exclusiones utiliza solo los seis encabezados vigentes.
  // Nunca interpretar ausencia de coincidencia como cobertura.
  function buildExclusionHits(q,limit=6){
    try{
      const iafa=darbotDetectedIaFA(q);
      const terms=darbotSubjectTerms(q);
      if(!terms.length) return [];
      return (window.EXCLUSIONES_IAFAS||[])
        .filter(r=>!iafa || darbotIaFATextMatches(r.IAFA||'',iafa))
        .map(r=>{
          const subject=[r.Concepto,r['Excepción de la Exclusión']].join(' ');
          const all=[r.IAFA,r.Concepto,r['Clasificación'],r['Segmentación'],r['Excepción de la Exclusión'],r['PDF fuente']].join(' ');
          const matched=terms.filter(t=>norm(subject).includes(t));
          const titleMatches=terms.filter(t=>norm(r.Concepto||'').includes(t));
          const sc=matched.length?textScore(all,q)+specificTermBoost(subject,q)+titleTermBoost(r.Concepto,q)+matched.length*700+titleMatches.length*10000:0;
          return {...r,grupo:r.Concepto,iafas:r.IAFA,tipo:r['Clasificación'],resumen:r['Excepción de la Exclusión']||'No especificada en la fuente',regla:r['Segmentación'],_score:sc};
        }).filter(r=>r._score>0).sort((a,b)=>b._score-a._score).slice(0,limit);
    }catch(e){return []}
  }
  function buildProcessHits(q,limit=5){
    if(!moduleAllowed('procesos'))return [];
    const n=norm(q), subject=darbotSubjectTerms(q);
    if(!/proceso|procedimiento|auditori|convenio|gerencia|documental/.test(n) || !subject.length)return [];
    const items=[];
    for(const [area,buckets] of Object.entries(window.PROCESS_DOCS||{})){
      for(const [type,docs] of Object.entries(buckets||{})){
        if(!Array.isArray(docs))continue;
        docs.forEach(d=>{
          const title=clean(d.name),body=clean(d.excerpt||''),hay=norm([area,title,body].join(' '));
          const hits=subject.filter(t=>hay.includes(t));
          if(!hits.length)return;
          const score=hits.length*550+titleTermBoost(title,q)+textScore([title,area].join(' '),q);
          items.push({type:'PROCESOS',label:'Procesos de Gerencia',title,doc:`${area} · ${type}`,text:body.slice(0,1800)||'Revisar documento de origen.',url:d.url||'',score});
        });
      }
    }
    return items.sort((a,b)=>b.score-a.score).slice(0,limit);
  }
  function buildCie10Hits(q,limit=5){
    if(!moduleAllowed('cie10'))return [];
    const rows=window.CIE10_MINSA_DATA||[];
    const raw=clean(q), nq=norm(q);
    const code=(raw.match(/\b[A-Z][0-9]{2}(?:\.?[0-9A-Z]{1,2})?\b/i)||[])[0];
    if(!code && !/cie.?10|diagnostico|codigo minsa|dx\b/.test(nq))return [];
    const needle=code?code.toUpperCase().replace('.',''):norm(raw.replace(/cie.?10|diagnostico|codigo minsa|dx/gi,'')).trim();
    if(!needle)return [];
    return rows.filter(r=>code?String(r.code||'').toUpperCase().replace('.','').startsWith(needle):norm([r.description,r.code].join(' ')).includes(needle))
      .slice(0,limit).map(r=>({type:'CIE10',label:'CIE-10 MINSA',title:`${r.code} · ${r.description}`,text:[r.level,r.chapter,r.group,r.category].filter(Boolean).join(' · '),doc:'Catálogo CIE-10 MINSA cargado en el Hub',score:2500}));
  }
  function activeSource(){
    return btn?.dataset?.intelSource||'ALL';
  }
  function moduleAllowed(id){
    try{return typeof window.canPage==='function'?window.canPage(id):true;}catch(_e){return true;}
  }
  function sourceModule(src){return ({PEAS:'peas',MANUAL:'manual',LISTAS:'buscador',EXC:'exclusiones',CAP:'capacitaciones',FACTORES:'factores',HONORARIOS:'honorarios'})[src]||'';}
  function sourceAllowed(src){
    const mod=sourceModule(src);
    if(mod&&!moduleAllowed(mod))return false;
    const active=activeSource();
    return active==='ALL'||active===src;
  }
  function operationalTrainingIntent(q){
    const n=norm(q);
    return /emergencia accidental|continuacion(?:es)? de emergencia accidental|continuidad de emergencia accidental|accidentes? de estudiantes?|accidentes? personales?|sctr|siteds|carencia|latencia|post hospital|postoperator|post operator|niño sano|nino sano|copago|deducible|coaseguro|tiempo de espera|maternidad|prenatal|postnatal/.test(n);
  }
  function explicitManualIntent(q){
    const n=norm(q);
    return /manual|norma(?:s)? de factur|factur|cobro|cobr|honorari|tarifa|recargo|porcentaje|instrumentista|ayudante|anestesiolog|cirujano|obstetriz|fallec|ingreso|egreso|estancia|injerto|epicrisis/.test(n);
  }
  function manualIntent(q){
    const n=norm(q);
    if(operationalTrainingIntent(n) && !explicitManualIntent(n)) return false;
    return /honorari|factur|manual|manuales|norma|cobro|cobr|instrumentista|ayudante|anestesiolog|quirurg|cirujano|obstetriz|obstetra|habitaci|interconsulta|farmacia|sala|reposo|clinica|cl[ií]nica|gasto|tarifa|recargo|nocturn|feriad|turno|paga|pago|porcentaje|adicional|adicion|fallec|ingreso|egreso|estancia|hora|horas|injerto|oseo|cardiolog|intervencionista|\buci\b|cuidados intensivos|unidad de cuidados intensivos|quemad|epicrisis/.test(n);
  }
  function peasIntent(q){
    const n=norm(q);
    return /\bpeas\b|\bcie(?:-10)?\b|\bdx\b|diagnost|apendic|diabetes|hipertension|recien nacido|condicion asegurable|tamizaje|\bparto\b|embarazo|neonato|cancer|\bvih\b|\bsida\b|malaria|tuberculosis/.test(n);
  }
  function sourceQuote(m){
    if(!m) return '';
    if(m._body) return clean(m._body);
    if(m.ID) return clean([m['COBERTURA'],m['CONDICIONES / EXCEPCIONES']].filter(Boolean).join(' '));
    if(m.resumen) return clean([m.resumen,m.requisitos,m.alertas].filter(Boolean).join(' '));
    return 'Fuente relacionada disponible en el Hub.';
  }
  function sourceDoc(m){
    if(!m) return 'Fuente documental';
    if(m._title) return `Manual de Normas · p. ${esc2(m.page||'-')}`;
    if(m.ID) return `Listas AB · ${esc2(m.ID)} · Lista ${esc2(m.LISTA)}`;
    return `Capacitaciones IAFAS · ${esc2(m.iafas||'')}`;
  }
  function sourceCards(peas,manual,listas,caps,exclusiones,q){
    const manualMode=manualIntent(q);
    const manualBoost=manualMode?900:0;
    const cards=[];
    if(sourceAllowed('PEAS') && (!manualMode || !manual.length)) peas.forEach(c=>cards.push({type:'PEAS',label:'PEAS',title:c.title,text:shortDefinition(c),doc:`PEAS · p. ${c.page} · ${(c.cie10||[]).length} CIE-10`,url:pdf(c.page),score:c._score}));
    if(sourceAllowed('MANUAL')) manual.forEach(r=>cards.push({type:'MANUAL',label:'Manual',title:r._title,text:clean(r._body),doc:`Manual de Normas · p. ${r.page||'-'}`,url:manualPdf(r.page),score:r._score+manualBoost}));
    if(sourceAllowed('LISTAS')) listas.forEach(r=>cards.push({type:'LISTAS',label:'Listas AB',title:r['TECNOLOGÍA'],text:clean([r['COBERTURA'],r['CONDICIONES / EXCEPCIONES']].filter(Boolean).join(' ')),doc:`${r.ID} · Lista ${r.LISTA}`,score:r._score}));
    if(sourceAllowed('EXC')) exclusiones.forEach(r=>cards.push({type:'EXC',label:'Exclusiones IAFAS',title:r.grupo,text:clean([r.resumen,r.regla].filter(Boolean).join(' ')),doc:`${r.tipo} · ${r.iafas}`,score:r._score+700}));
    if(sourceAllowed('CAP')) caps.forEach(r=>cards.push({type:'CAP',label:'Capacitación',title:r.pregunta||r.tema||'Capacitación',text:clean(r.respuesta||r.resumen||''),doc:r.fuente?`${r.fuente}${r.pagina?' · p. '+r.pagina:''}`:`${r.iafas||'Capacitación'} · ${r.categoria||r.grupo||''}`,url:capRecordUrl(r),score:r._score}));
    return cards.sort((a,b)=>b.score-a.score).slice(0,12);
  }
  function cardHtml(card){
    const button=card.url?`<a class="doc-button" href="${card.url}" target="_blank" rel="noopener">Ver documento</a>`:'';
    const text=clean(card.text||'');
    return `<article class="source-card"><span>${esc2(card.label)}</span><h4>${esc2(card.title)}</h4><p>${esc2(text.slice(0,260))}${text.length>260?'...':''}</p><div class="source-card-foot"><small>Documento: ${esc2(card.doc)}</small>${button}</div></article>`;
  }
  window.renderIntelligence=function(){
    ensureIntelShell(); const q=clean($id('intel_q')?.value||''); const ans=$id('intelAnswer'), res=$id('intelResults'); if(!ans||!res) return;
    if(!q){ if($id('intelCount'))$id('intelCount').innerText='0 fuentes'; ans.innerHTML='<div class="empty-state">Escribe una pregunta. Ejemplo: ¿La apendicitis está cubierta por PEAS?</div>'; res.innerHTML=''; return; }
    if(oncologyIntent(q)){if($id('intelCount'))$id('intelCount').innerText='1 orientación';ans.innerHTML='<div class="answer-verdict"><span>Orientación operativa</span><h3>Para temas oncológicos consultar con Auditoría Médica.</h3></div>';res.innerHTML='';return;}
    const peas=sourceAllowed('PEAS')?conditionMatches(q,5):[]; const manual=sourceAllowed('MANUAL')?buildManualHits(q,6):[]; const listas=sourceAllowed('LISTAS')?buildListaHits(q,5):[]; const caps=sourceAllowed('CAP')?buildCapHits(q,4):[]; const exclusiones=sourceAllowed('EXC')?buildExclusionHits(q,7):[]; const cards=sourceCards(peas,manual,listas,caps,exclusiones,q); if($id('intelCount'))$id('intelCount').innerText=cards.length+' coincidencias';
    if(!cards.length){ ans.innerHTML='<div class="empty-state">No encontré sustento en las fuentes cargadas. Prueba con un diagnóstico, CIE-10, prestación o término más específico.</div>'; res.innerHTML=''; return; }
    const best=cards[0];
    if(best.type==='PEAS'){ const c=peas.find(x=>x.title===best.title)||peas[0], rows=proceduresForCondition(c.title); ans.innerHTML=`<div class="answer-verdict"><span>Respuesta priorizada</span><h3>La mejor coincidencia está en PEAS.</h3><p><b>${esc2(c.title)}</b> figura como condición asegurable. Revisa la definición, diagnósticos CIE-10 y prestaciones asociadas antes de cerrar la decisión.</p><div class="source-pills"><span>PEAS · p. ${esc2(c.page)}</span><span>${(c.cie10||[]).length} CIE-10</span><span>${rows.length} prestaciones</span></div><button class="pill blue action-pill" onclick="go('peas', menuBtn('peas')); setTimeout(()=>{document.getElementById('peas_q').value='${esc2(c.title).replace(/'/g,'&#039;')}'; renderPeas();},50)">Ver decisión PEAS</button></div>`; }
    else if(best.type==='MANUAL'){ ans.innerHTML=`<div class="answer-verdict"><span>Respuesta priorizada</span><h3>La mejor coincidencia está en el Manual de Normas.</h3><p>La consulta se relaciona principalmente con criterios de facturación o revisión administrativa. Revisa los recuadros del Manual y abre el documento fuente para validar la página exacta.</p><div class="source-pills"><span>${esc2(best.doc)}</span></div></div>`; }
    else if(best.type==='EXC'){ ans.innerHTML=`<div class="answer-verdict"><span>Alerta de exclusión</span><h3>Encontré una posible exclusión o regla particular IAFAS.</h3><p>${esc2(best.text)}</p><div class="source-pills"><span>${esc2(best.label)}</span><span>${esc2(best.doc)}</span></div><p class="darwen-note">No declares exclusión definitiva sin validar plan, producto, PEAS, póliza, vigencia y excepciones documentadas.</p></div>`; }
    else { ans.innerHTML=`<div class="answer-verdict"><span>Respuesta priorizada</span><h3>Encontré coincidencias documentales para revisar.</h3><p>Revisa los recuadros de resultados y abre el documento o registro fuente según corresponda.</p><div class="source-pills"><span>${esc2(best.label)}</span><span>${esc2(best.doc)}</span></div></div>`; }
    res.innerHTML=`<div class="source-results-grid">${cards.map(cardHtml).join('')}</div>`;
  };
  window.clearIntelligenceSearch=function(){ const q=$id('intel_q'); if(q) q.value=''; window.renderIntelligence(); };
  function miniIntent(q){
    const n=norm(q);
    if(oncologyIntent(q)) return {key:'cap',label:'Auditoría Médica'};
    if(/factor(?:es)?|factor honorario|factor servicio|plan salud|regla convenio/.test(n)) return {key:'factores',label:'Factores IAFAS'};
    if(/honorari|instrumentista|anestesiolog|ayudante|unidades|tarifario maestro/.test(n)) return {key:'honorarios',label:'Honorarios / tarifario'};
    if(manualIntent(q)) return {key:'manual',label:'Manual de Normas'};
    if(peasIntent(q)) return {key:'peas',label:'PEAS'};
    if(/exclusion|excluido|no cubierto|no cobertura|preexist|estetica|experimental|infertil|robotica|ortesis|protesis|cpap|sctr|autolesion|extranjero|off label|digemid|fda|ema/.test(n)) return {key:'exclusion',label:'Exclusiones IAFAS'};
    if(/cobertura|cubiert|lista|carta de garantia|requiere cg|pacifico|tecnologia|prestacion/.test(n)) return {key:'cobertura',label:'Listas AB / cobertura'};
    if(/rimac|capacitacion|central|contacto|siteds|accidente|carencia|latencia|continuidad|copago|deducible|coaseguro|niño sano|nino sano|post hospital|postoperator|post operator|oncolog|maternidad|prenatal|postnatal|tiempo de espera/.test(n)) return {key:'cap',label:'Capacitaciones / operación'};
    return {key:'general',label:'Consulta general'};
  }
  function darbotCaseFacets(q){
    const n=norm(q);
    const facets=[];
    const add=(key,label,query,priority)=>{ if(!facets.some(f=>f.key===key)) facets.push({key,label,query,priority}); };
    if(/emergenc|accidente|accidental|urgencia/.test(n)) add('emergencia','Emergencia / accidente','emergencia accidental urgencia accidente',95);
    if(/hospital|internam|ingreso|estancia|alta/.test(n)) add('hospitalizacion','Hospitalización','hospitalización ingreso internamiento alta estancia',92);
    if(/carta de garantia|carta garantia|\bcg\b|autoriz/.test(n)) add('cg','Carta de garantía / autorización','carta de garantía autorización hospitalización',100);
    if(/carencia|latencia|tiempo de espera|espera/.test(n)) add('carencia','Carencia / latencia','carencia latencia tiempo de espera',98);
    if(/siteds/.test(n)) add('siteds','SITEDS','SITEDS elegibilidad cobertura',96);
    if(/copago|deducible|coaseguro/.test(n)) add('copago','Copago / deducible','copago deducible coaseguro',90);
    if(/\bpeas\b|\bcie(?:-10)?\b|\bdiagnost|\bapendic|\bdiabetes\b|\bhipertension\b|\bparto\b|\bembarazo\b|\bneonato\b|\bcancer\b|\bvih\b|\btuberculosis\b/.test(n)) add('peas','PEAS / condición asegurable',q,93);
    if(/factur|cobro|tarifa|recargo|uci|habitaci|farmacia|epicrisis/.test(n)) add('manual','Facturación / norma',q,94);
    if(/factor(?:es)?|factor honorario|factor servicio|plan salud|regla convenio/.test(n)) add('factores','Factores IAFAS',q,99);
    if(/honorari|instrumentista|anestesiolog|ayudante|unidades|unidad(?:es)? tarifaria|tarifario maestro|pago (?:del )?cirujano|factor honorario/.test(n)) add('honorarios','Honorarios / tarifario',q,98);
    if(/exclusion|excluid|no cubiert|preexist|experimental|estetica|infertil|robotica|off label|sctr/.test(n)) add('exclusion','Exclusión / restricción',q,97);
    if(/rimac|pacifico|mapfre|sanitas|positiva|garantia de salud|ggss/.test(n)) add('iafa','IAFA / producto',q,88);
    if(/cobertura|cubiert|prestacion|tecnologia|lista/.test(n)) add('cobertura','Cobertura / prestación',q,91);
    // Búsqueda por un concepto sin escribir necesariamente «exclusión».
    if(!facets.some(f=>f.key==='exclusion') && moduleAllowed('exclusiones')){
      const subjectTokens=darbotSubjectTerms(q).filter(t=>t.length>=4);
      if(subjectTokens.length && (window.EXCLUSIONES_IAFAS||[]).some(r=>subjectTokens.some(t=>norm(r.Concepto||'').includes(t))))
        add('exclusion','Exclusiones IAFAS',q,85);
    }
    if(!facets.length) add('general','Consulta general',q,70);
    return facets.sort((a,b)=>b.priority-a.priority);
  }
  function darbotQueryVariants(q,facets){
    const variants=[q];
    facets.forEach(f=>{ if(f.query && norm(f.query)!==norm(q)) variants.push(f.query); });
    const n=norm(q);
    const iafa=(n.match(/\b(rimac|pacifico|mapfre|sanitas|positiva|ggss)\b/)||[])[1];
    if(iafa){
      facets.slice(0,5).forEach(f=>variants.push(`${iafa} ${f.query||f.label}`));
    }
    return [...new Set(variants.map(clean).filter(Boolean))].slice(0,10);
  }
  // v5.89: reconocimiento de IAFA basado en el maestro, sin lista parcial de compañías.
  // Los alias institucionales son equivalencias de nombres, no reglas de cobertura.
  let darbotIaFADictCache=null;
  let darbotIaFADictSource=null;
  function darbotIaFADictionary(){
    const rows=Array.isArray(window.CAPACITACIONES_MAESTRO)?window.CAPACITACIONES_MAESTRO:[];
    if(darbotIaFADictCache && darbotIaFADictSource===rows)return darbotIaFADictCache;
    const aliases={
      rimac:['rimac','rimac eps','rimac seguros'],
      pacifico:['pacifico','pacifico eps','pacifico seguros'],
      mapfre:['mapfre','mapfre eps','mapfre seguros'],
      'la positiva':['la positiva','positiva','la positiva eps','la positiva seguros'],
      sanitas:['sanitas','sanitas eps'],
      'garantia de salud':['garantia de salud','ggss','family hope','edad dorada'],
      fesalud:['fesalud'],
      chubb:['chubb'],
      bcrp:['bcrp','fe bcrp','fondo de empleados bcrp','fondo de empleados del bcrp']
    };
    const companies=[...new Set(rows.map(r=>clean(r.iafas||r.iafa||'')).filter(Boolean))]
      .filter(x=>norm(x)!=='todas las iafas');
    darbotIaFADictSource=rows;
    darbotIaFADictCache=companies.map(name=>{
      const key=norm(name);
      const all=[name,...(aliases[key]||[])];
      return {key,label:name,aliases:[...new Set(all.map(x=>norm(x).trim()).filter(Boolean))]};
    }).sort((a,b)=>Math.max(...b.aliases.map(x=>x.length))-Math.max(...a.aliases.map(x=>x.length)));
    return darbotIaFADictCache;
  }
  function darbotDetectedIaFA(q){
    const n=norm(q||'');
    const dictionary=darbotIaFADictionary();
    let found=null;
    for(const item of dictionary){
      const aliases=[...item.aliases].sort((a,b)=>b.length-a.length);
      for(const alias of aliases){
        const escaped=alias.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
        const regex=new RegExp('(^|[^a-z0-9])'+escaped+'(?=$|[^a-z0-9])','gi');
        let match;
        while((match=regex.exec(n))){
          const position=match.index+(match[1]||'').length;
          // La IAFA mencionada al final prevalece ante vocabulario clínico incidental
          // (por ejemplo, «AP positiva ... Rímac»).
          if(!found||position>found.position||(position===found.position&&alias.length>found.alias.length))
            found={item,alias,position};
        }
      }
    }
    if(!found)return null;
    return {key:found.item.key,label:found.item.label};
  }
  function darbotIaFATextMatches(text,iafa){
    if(!iafa)return true;
    const n=norm(text||'');
    const item=darbotIaFADictionary().find(x=>x.key===iafa.key);
    if(!item)return false;
    // Comparar el nombre institucional completo, no menciones incidentales de otra IAFA.
    return item.aliases.some(alias=>{
      const escaped=alias.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
      return new RegExp('(^|[^a-z0-9])'+escaped+'(?=$|[^a-z0-9])','i').test(n);
    });
  }
  function darbotSubjectTerms(q){
    const stop=new Set(['paciente','requiere','necesita','necesito','cubierta','cubierto','cubre','cobertura','excluida','excluido','exclusion','exclusiones','excepcion','excepciones','hay','incluida','incluido','peas','antes','decirle','decir','revisar','debo','debe','puede','podria','podría','esta','este','esto','para','pero','como','carta','garantia','autorizacion','iafa','eps','seguro','seguros','rimac','pacifico','mapfre','sanitas','positiva','prestacion','prestaciones','procedimiento','procedimientos','plan','producto','vigencia','programada','programado','cirugia','cirugía','atencion','atención']);
    const arr=tokens(q).map(t=>norm(t).replace(/[^a-z0-9-]/g,'')).filter(t=>t.length>=4&&!stop.has(t));
    const alias=[];
    const n=norm(q);
    if(/resonancia|\brmn\b/.test(n))alias.push('resonancia','magnetica','rmn');
    if(/tomograf|\btac\b/.test(n))alias.push('tomografia','tomografia','tac');
    return [...new Set([...arr,...alias])];
  }
  function darbotCardHasSubject(card,q){
    const terms=darbotSubjectTerms(q);
    if(!terms.length)return false;
    const h=norm([card.title,card.text,card.doc,card.company,card.iafa].join(' '));
    return terms.some(t=>h.includes(t));
  }
  function darbotGenericPeasQuestion(q){
    const n=norm(q);
    if(!/\bpeas\b/.test(n))return false;
    if(/\b[a-z]\d{2}(?:\.\d+)?\b/i.test(q))return false;
    if(/(que|qué) debo revisar|antes de decir|antes de informar|una prestacion|una prestación/.test(n))return true;
    return darbotSubjectTerms(q).length===0;
  }
  function darbotOperationalGuardrail(q,analysis){
    const n=norm(q), cards=analysis?.cards||[];
    const iafa=darbotDetectedIaFA(q);
    const asksCoverage=/cubre|cubiert|cobertura|requiere carta|carta de garantia|\bcg\b/.test(n);
    const asksReview=/(que|qué) debo revisar|antes de decir|antes de informar|que revisar/.test(n);
    const mentionsExclusion=/exclusion|excluid|no cubiert/.test(n);
    const mentionsPeas=/\bpeas\b/.test(n);
    if(asksReview && mentionsExclusion && mentionsPeas){
      const who=iafa?` para ${iafa.label}`:'';
      return `<p><b>No corresponde concluir “sin cobertura” todavía${esc2(who)}.</b></p><p>Antes de comunicarlo al paciente, valida en este orden:</p><ol><li>Identifica la <b>prestación/procedimiento exacto</b>, diagnóstico o CIE-10 y tipo de atención.</li><li>Confirma que la exclusión encontrada corresponda a la <b>misma IAFA, producto/plan y vigencia</b>.</li><li>Revisa si el caso está comprendido en <b>PEAS</b> y si existe una precisión, intervención o prestación aplicable.</li><li>Busca <b>excepciones</b>: continuidad, SCTR, beneficio específico, programa, póliza o condición contractual.</li><li>Contrasta finalmente con el documento específico vigente antes de responder.</li></ol><p class="darwen-note">Darbot no mostrará una condición PEAS aleatoria cuando no se haya indicado diagnóstico, CIE-10 o prestación concreta.</p>`;
    }
    if(mentionsExclusion && darbotSubjectTerms(q).length){
      const exactExc=cards.find(c=>c.type==='EXC' && darbotCardHasSubject(c,q) && (!iafa || darbotIaFATextMatches([c.iafa,c.doc,c.text].join(' '),iafa)));
      if(exactExc){
        return `<p><b>Encontré una alerta de exclusión relacionada${iafa?` para ${esc2(iafa.label)}`:''}:</b> ${esc2(exactExc.title)}.</p><p>${esc2(clean(exactExc.text).slice(0,520))}</p><p class="darwen-note"><b>Fuente:</b> ${esc2(exactExc.doc)}. No la conviertas en rechazo definitivo sin validar producto/plan, vigencia y excepciones aplicables.</p>`;
      }
    }
    if(!asksCoverage)return '';
    const subjects=darbotSubjectTerms(q);
    if(!subjects.length){
      return `<p><b>No puedo confirmar la cobertura con esa descripción todavía.</b></p><p>${iafa?`Identifiqué <b>${esc2(iafa.label)}</b>, pero `:''}falta el <b>nombre exacto del procedimiento/prestación</b> y el <b>plan o producto</b>. “Cirugía programada” por sí sola puede corresponder a reglas distintas.</p><p class="darwen-note">Prefiero pedir el dato faltante antes que usar una coincidencia de otra prestación como respuesta.</p>`;
    }
    const iafaCards=cards.filter(c=>['LISTAS','EXC','CAP'].includes(c.type) && (!iafa || darbotIaFATextMatches([c.company,c.iafa,c.doc,c.text].join(' '),iafa)) && darbotCardHasSubject(c,q));
    const listCandidates=iafaCards.filter(c=>c.type==='LISTAS');
    let list=null;
    if(listCandidates.length){
      const nq=norm(q), genericRmn=/resonancia|\brmn\b/.test(nq) && !/cardiac|mama|prostat|cerebr|rodilla|columna|pelvis|hombro|cadera|abdomen|torax|tórax/.test(nq);
      if(genericRmn) list=listCandidates.find(c=>/resonancias? y tomografias|resonancias?\s*\/?\s*tomografias/i.test(norm(c.title||'')))||null;
      if(!list){
        const st=darbotSubjectTerms(q);
        list=[...listCandidates].sort((a,b)=>st.filter(t=>norm([b.title,b.text].join(' ')).includes(t)).length-st.filter(t=>norm([a.title,a.text].join(' ')).includes(t)).length)[0];
      }
    }
    if(list){
      const parts=[];
      if(list.coverage)parts.push(`<b>Cobertura registrada:</b> ${esc2(list.coverage)}`);
      if(list.requiresCg)parts.push(`<b>Carta de Garantía:</b> ${esc2(list.requiresCg)}`);
      if(list.conditions)parts.push(`<b>Condiciones/excepciones:</b> ${esc2(list.conditions)}`);
      return `<p><b>${esc2(list.title)}</b>${iafa?` · ${esc2(iafa.label)}`:''}</p><p>${parts.join('<br>')||esc2(list.text)}</p><p class="darwen-note"><b>Fuente:</b> ${esc2(list.doc)}. Validar además plan/producto y vigencia antes de comunicar una conclusión definitiva.</p>`;
    }
    const manual=cards.find(c=>c.type==='MANUAL' && darbotCardHasSubject(c,q));
    return `<p><b>No encontré una fuente específica de cobertura${iafa?` para ${esc2(iafa.label)}`:''} que coincida suficientemente con “${esc2(subjects.slice(0,3).join(' / '))}”.</b></p>${manual?`<p>Sí encontré una regla operativa relacionada en el Manual: ${esc2(clean(manual.text).slice(0,300))}</p><p class="darwen-note"><b>Fuente complementaria:</b> ${esc2(manual.doc)}. Esta regla no confirma por sí sola la cobertura contractual.</p>`:''}<p>Para cerrar la respuesta necesito el <b>plan/producto</b> y, si aplica, la denominación exacta del procedimiento o código.</p>`;
  }
  function darbotSourcePriority(type,facets){
    const keys=new Set(facets.map(f=>f.key));
    let boost=0;
    if(type==='CAP' && (keys.has('emergencia')||keys.has('carencia')||keys.has('siteds')||keys.has('cg')||keys.has('iafa'))) boost+=2100;
    if(type==='MANUAL' && (keys.has('manual')||keys.has('hospitalizacion'))) boost+=2200;
    if(type==='PEAS' && keys.has('peas')) boost+=2400;
    if(type==='EXC' && keys.has('exclusion')) boost+=2500;
    if(type==='LISTAS' && (keys.has('cobertura')||keys.has('cg'))) boost+=1800;
    if(type==='FACTORES' && keys.has('factores')) boost+=2700;
    if(type==='HONORARIOS' && keys.has('honorarios')) boost+=2600;
    return boost;
  }
  function darbotCardRelevance(card,q,facets){
    const keys=new Set(facets.map(f=>f.key));
    const haystack=norm([card.title,card.text,card.doc].join(' '));
    const nq=norm(q);
    const important=tokens(q).filter(t=>t.length>=4);
    const hitTerms=important.filter(t=>haystack.includes(t));
    let relevance=hitTerms.length*520;
    const phrases=['emergencia accidental','carta de garantia','tiempo de espera','control post hospitalario','control postoperatorio','hospitalizacion','preexistencia','carencia','siteds'];
    phrases.forEach(ph=>{if(nq.includes(ph)&&haystack.includes(ph))relevance+=1400;});
    if(card.type==='PROCESOS') return 1800;
    if(card.type==='CIE10') return 3200;
    if(card.type==='PEAS' && !keys.has('peas')) return -1;
    if(card.type==='MANUAL' && !keys.has('manual')) return -1;
    if(card.type==='EXC' && !keys.has('exclusion')) return -1;
    if(card.type==='EXC' && keys.has('exclusion')){ const st=darbotSubjectTerms(q); if(st.length && !darbotCardHasSubject(card,q)) return -1; }
    if(card.type==='LISTAS' && !(keys.has('cobertura')||keys.has('cg'))) return -1;
    if(card.type==='LISTAS' && (keys.has('cobertura')||keys.has('cg'))){ const st=darbotSubjectTerms(q); if(!st.length || !darbotCardHasSubject(card,q)) return -1; }
    if(card.type==='FACTORES' && !keys.has('factores')) return -1;
    if(card.type==='HONORARIOS' && !keys.has('honorarios')) return -1;
    if(card.type==='CAP'){
      const diafa=darbotDetectedIaFA(q);
      if(diafa && card.iafa && !/institucional|general/i.test(card.iafa) && !darbotIaFATextMatches(card.iafa,diafa)) return -1;
      if((keys.has('cobertura')||keys.has('cg')) && !keys.has('hospitalizacion') && !keys.has('emergencia')){ const st=darbotSubjectTerms(q); if(!st.length || !darbotCardHasSubject(card,q)) return -1; }
      const operational=keys.has('emergencia')||keys.has('hospitalizacion')||keys.has('cg')||keys.has('carencia')||keys.has('siteds')||keys.has('copago')||keys.has('iafa');
      if(operational && hitTerms.length===0 && relevance<1200)return -1;
    }
    const detectedIaFA=darbotDetectedIaFA(q);
    if(detectedIaFA && ['LISTAS','EXC','FACTORES'].includes(card.type) && !darbotIaFATextMatches([card.company,card.iafa,card.doc,card.text].join(' '),detectedIaFA)) return -1;
    if(card.type==='PEAS' && darbotGenericPeasQuestion(q)) return -1;
    const iafa=(nq.match(/\b(rimac|pacifico|mapfre|sanitas|positiva|ggss)\b/)||[])[1];
    if(iafa){
      if(haystack.includes(iafa)) relevance+=2600;
      else if(card.type==='CAP' && !/lineamientos de convenios|institucional/.test(haystack)) relevance-=1800;
    }
    if(clean(q).length>80 && hitTerms.length<2 && relevance<1800)return -1;
    if(important.length<=2 && hitTerms.length>=1)relevance+=900;
    return relevance;
  }

  function darbotFactorHits(q,limit=8){
    const rows=window.FACTORES_IAFAS_DATA||[];
    const nq=norm(q), terms=tokens(q).filter(t=>t.length>=3);
    return rows.map(r=>{
      const text=[r.IAFA,r.NOMBRE_REGLA,r.NOMBRE_CONVENIO,r.TIPO_CONVENIO,r.NOMBRE_PLAN_SALUD,r.ESTADO,r['FACTOR HONORARIO'],r['FACTOR SERVICIO']].join(' ');
      const nt=norm(text); let score=0;
      terms.forEach(t=>{if(nt.includes(t))score+=220;});
      if(nq.includes(norm(r.IAFA||'')) && norm(r.IAFA||'').length>3)score+=1800;
      if(/factor honorario/.test(nq))score+=String(r['FACTOR HONORARIO']??'').trim()?700:0;
      if(/factor servicio/.test(nq))score+=String(r['FACTOR SERVICIO']??'').trim()?700:0;
      if(String(r.CONVENIO_ACTIVO||'').toUpperCase()==='ACTIVO')score+=180;
      if(String(r.ESTADO||'').toUpperCase()==='ACTIVO')score+=160;
      return {...r,_score:score};
    }).filter(r=>r._score>0).sort((a,b)=>b._score-a._score).slice(0,limit);
  }
  function darbotHonorarioHits(q,limit=8){
    const rows=window.HONORARIOS_PROCEDIMIENTOS||[];
    const nq=norm(q), terms=tokens(q).filter(t=>t.length>=3);
    const code=(String(q||'').match(/\b\d{4,6}\b/)||[])[0]||'';
    return rows.map(r=>{
      const text=[r.codigo,r.nombre,r.especialidad].join(' '), nt=norm(text); let score=0;
      if(code && String(r.codigo)===code)score+=6000;
      terms.forEach(t=>{if(nt.includes(t))score+=300;});
      if(nq.includes(norm(r.nombre||'')) && norm(r.nombre||'').length>8)score+=2500;
      return {...r,_score:score};
    }).filter(r=>r._score>0).sort((a,b)=>b._score-a._score).slice(0,limit);
  }
  function darbotAmbiguity(q,cards,facets){
    const n=norm(q); const top=(cards||[]).slice(0,4);
    if(!top.length)return '';
    const iafas=['rimac','pacifico','mapfre','sanitas','positiva'];
    const mentions=iafas.filter(x=>n.includes(x));
    const sourceKinds=[...new Set(top.map(c=>c.type))];
    const short=clean(q).split(/\s+/).length<=3;
    if(short && sourceKinds.length>=2 && !mentions.length){
      return 'La pregunta puede referirse a más de una fuente del Hub. Precisa, si aplica, la IAFA, el plan/producto o si buscas cobertura, facturación, PEAS, factores u honorarios.';
    }
    return '';
  }
  function darbotAnalyticalLocalAnswer(q,analysis){
    const guard=darbotOperationalGuardrail(q,analysis); if(guard)return guard;
    const cards=(analysis?.cards||[]); if(!cards.length)return '';
    const ambiguity=darbotAmbiguity(q,cards,analysis.facets||[]);
    if(ambiguity)return `<p><b>Necesito precisar el alcance.</b> ${esc2(ambiguity)}</p><p class="darwen-note">Mientras tanto, no asumiré una respuesta única para evitar mezclar fuentes o productos distintos.</p>`;
    const top=cards.slice(0,5);
    const best=top[0];
    if(best.type==='FACTORES'){
      return `<p><b>${esc2(best.title)}</b></p><p>${esc2(best.text)}</p><p class="darwen-note"><b>Fuente:</b> ${esc2(best.doc)}</p>`;
    }
    if(best.type==='HONORARIOS'){
      return `<p><b>${esc2(best.title)}</b>: ${esc2(best.text)}</p><p class="darwen-note"><b>Fuente:</b> ${esc2(best.doc)}</p>`;
    }
    if(top.length>=2){
      const bullets=top.slice(0,4).map(c=>`<li><b>${esc2(c.label)}:</b> ${esc2(c.title)} — ${esc2(clean(c.text||'').slice(0,260))}</li>`).join('');
      const src=[...new Set(top.slice(0,4).map(c=>c.doc))].map(x=>esc2(x)).join('<br>');
      return `<p><b>Análisis de la consulta:</b> contrasté las coincidencias más relevantes antes de responder.</p><ul>${bullets}</ul><p class="darwen-note"><b>Fuentes revisadas:</b><br>${src}</p><p class="darwen-note">Si dos fuentes parecen diferir, prevalece la fuente específica vigente para la IAFA, plan/producto y tipo de atención; Darbot no debe convertir una coincidencia general en una conclusión definitiva.</p>`;
    }
    return '';
  }
  function darbotCollectEvidence(q){
    const intent=miniIntent(q);
    const facets=darbotCaseFacets(q);
    const variants=darbotQueryVariants(q,facets);
    const pool=[];
    const push=(card,variantIndex)=>{
      const relevance=darbotCardRelevance(card,q,facets);
      if(relevance<0)return;
      const key=[card.type,card.title,card.doc].map(x=>norm(x)).join('|');
      const existing=pool.find(x=>x._key===key);
      const variantBoost=Math.max(0,500-(variantIndex*60));
      const score=Number(card.score||0)+darbotSourcePriority(card.type,facets)+variantBoost+relevance;
      if(existing){ if(score>existing.score){Object.assign(existing,card,{score,_key:key,_relevance:relevance});} return; }
      pool.push({...card,score,_key:key,_relevance:relevance});
    };
    variants.forEach((query,vi)=>{
      const keys=new Set(facets.map(f=>f.key));
      if(moduleAllowed('manual')&&keys.has('manual')) buildManualHits(query,8).forEach(r=>push({type:'MANUAL',label:'Manual de Normas',title:r._title,text:clean(r._body),doc:`Manual de Normas · p. ${r.page||'-'}`,url:manualPdf(r.page),score:r._score},vi));
      if(moduleAllowed('peas')&&keys.has('peas')) conditionMatches(query,8).forEach(c=>push({type:'PEAS',label:'PEAS',title:c.title,text:clean([shortDefinition(c),(c.cie10||[]).join('; '),`Prestaciones: ${proceduresForCondition(c.title).slice(0,14).map(p=>`${p.code} ${p.denomination}`).join('; ')}`].join(' | ')),condition:c,doc:`PEAS · p. ${c.page} · ${(c.cie10||[]).length} CIE-10`,url:pdf(c.page),score:c._score},vi));
      if(moduleAllowed('buscador')&&(keys.has('cobertura')||keys.has('cg'))) buildListaHits(query,7).forEach(r=>push({type:'LISTAS',label:'Listas AB',title:r['TECNOLOGÍA'],text:clean([r['COBERTURA'],r['CONDICIONES / EXCEPCIONES']].filter(Boolean).join(' ')),doc:`Listas AB · ${r['COMPAÑÍA']||''} · ${r.ID} · Lista ${r.LISTA}`,company:r['COMPAÑÍA']||'',iafa:r['COMPAÑÍA']||'',coverage:r['COBERTURA']||'',requiresCg:r['REQUIERE CG']||'',conditions:r['CONDICIONES / EXCEPCIONES']||'',score:r._score},vi));
      if(moduleAllowed('exclusiones')&&keys.has('exclusion')) buildExclusionHits(query,7).forEach(r=>push({type:'EXC',label:'Exclusiones IAFAS',title:r.Concepto,text:clean(`IAFA: ${r.IAFA} | Clasificación: ${r['Clasificación']} | Segmentación: ${r['Segmentación']} | Excepción de la exclusión: ${r['Excepción de la Exclusión']||'No especificada en la fuente'}`),doc:r['PDF fuente']||'PDF fuente no especificado',iafa:r.IAFA||'',score:r._score},vi));
      if(moduleAllowed('factores')&&keys.has('factores')) darbotFactorHits(query,8).forEach(r=>push({type:'FACTORES',label:'Factores IAFAS',title:`${r.IAFA} · ${r.NOMBRE_PLAN_SALUD||r.NOMBRE_REGLA}`,text:clean(`Factor Honorario: ${r['FACTOR HONORARIO']||'No indicado'} | Factor Servicio: ${r['FACTOR SERVICIO']||'No indicado'} | Regla: ${r.NOMBRE_REGLA||'-'} | Estado: ${r.ESTADO||'-'}`),doc:'Factores IAFAS · base cargada en el Hub',score:r._score},vi));
      if(moduleAllowed('honorarios')&&keys.has('honorarios')) darbotHonorarioHits(query,8).forEach(r=>push({type:'HONORARIOS',label:'Calculadora de Honorarios',title:`${r.codigo} · ${r.nombre}`,text:clean(`Unidades: ${r.unidades}. ${r.especialidad?`Especialidad: ${r.especialidad}. `:''}`),doc:r.fuente||'Tarifario Maestro 2026',score:r._score},vi));
      if(moduleAllowed('capacitaciones')) buildCapHits(query,10).forEach(r=>push({type:'CAP',label:'Capacitación IAFAS',title:r.pregunta||r.tema||'Capacitación',text:clean([r.respuesta,r.accion,r.revisar,r.alerta,r.resumen,r.requisitos].filter(Boolean).join(' | ')),doc:r.fuente?`${r.fuente}${r.pagina?' · p. '+r.pagina:''}`:`${r.iafas||'Capacitación'} · ${r.categoria||r.grupo||''}`,iafa:r.iafas||r.iafa||'',product:r.producto||'',url:capRecordUrl(r),score:r._score},vi));
    });
    // CIE-10: consulta específica por código o denominación, sin inventar cobertura.
    if(moduleAllowed('procesos')) buildProcessHits(q,4).forEach(r=>push(r,0));
    if(moduleAllowed('cie10')) buildCie10Hits(q,5).forEach(r=>push(r,0));
    const sorted=pool.filter(c=>c.score>0 && c._relevance>=0).sort((a,b)=>b.score-a.score);
    const selected=[]; const seen=new Set();
    sorted.forEach(c=>{if(selected.length<12&&!seen.has(c._key)){selected.push(c);seen.add(c._key);}});
    return {intent,facets,variants,cards:selected};
  }
  function miniSourceCards(q){
    const analysis=darbotCollectEvidence(q);
    return {intent:analysis.intent,cards:analysis.cards,facets:analysis.facets,variants:analysis.variants};
  }
  function miniChecklist(intent){
    const base=['Confirmar financiador/IAFAS, plan o producto aplicable.','Validar vigencia del convenio, póliza, tarifario o documento fuente.','No concluir cobertura solo porque aparece en una lista o catálogo.','Registrar la fuente revisada y escalar si hay conflicto documental.'];
    if(intent.key==='manual') return ['Abrir página del Manual y revisar la regla completa.', 'Confirmar si aplica a ambulatorio, emergencia, hospitalización o quirúrgico.', 'Verificar requisitos documentarios: solicitud, informe, historia, autorización o carta.', ...base.slice(0,2)];
    if(intent.key==='peas') return ['Validar condición asegurable y CIE-10 asociado.', 'Revisar prestaciones relacionadas y precisiones del capítulo.', 'Distinguir PEAS de cobertura contractual específica de la IAFAS.', ...base.slice(0,2)];
    if(intent.key==='cobertura') return ['Revisar Lista A/B, estado de cobertura y si requiere Carta de Garantía.', 'Contrastar con póliza/convenio antes de comunicar respuesta al área usuaria.', 'Confirmar excepciones o beneficios expresos si el registro indica no cubierto/restringido.', ...base.slice(0,2)];
    if(intent.key==='exclusion') return ['Confirmar IAFA, producto, plan y vigencia antes de declarar exclusión.', 'Revisar si existe excepción PEAS, continuidad legal, SCTR, programa o beneficio específico.', 'Contrastar la matriz de exclusiones con contrato, póliza, tarifario o documento operativo aplicable.', ...base.slice(0,2)];
    return base;
  }
  function miniSummary(intent,best,q){
    if(oncologyIntent(q))return ['Auditoría Médica','Para temas oncológicos consultar con Auditoría Médica.'];
    if(!best) return ['Sin fuente suficiente','No encontré sustento en las fuentes cargadas. Prueba con menos palabras o una prestación, diagnóstico, regla o código específico.'];
    if(intent.key==='manual' && best.type!=='MANUAL') return ['Sin regla clara en el Manual','La consulta parece de cobro, facturación o norma administrativa, pero no encontré una regla textual suficientemente fuerte en el Manual. Conviene revisar el PDF completo o usar términos más específicos.'];
    if(intent.key==='peas' && best.type!=='PEAS') return ['Sin coincidencia PEAS clara','La consulta parece clínica o PEAS, pero no encontré una condición asegurable suficientemente clara. Revisa con diagnóstico, CIE-10 o nombre de condición más específico.'];
    if(best.type==='MANUAL') return ['Orientación: revisar Manual de Normas',`La consulta parece administrativa o de facturación. La mejor fuente encontrada es "${best.title}". Abre el documento para revisar la página y validar la regla completa.`];
    if(best.type==='PEAS') return ['Orientación: revisar PEAS',`La consulta parece vinculada a condición asegurable o prestación PEAS. La mejor coincidencia es "${best.title}". Revisa CIE-10, prestaciones asociadas y página fuente.`];
    if(best.type==='LISTAS') return ['Orientación: revisar cobertura/Listas AB',`La consulta parece de cobertura o exclusión. La mejor coincidencia es "${best.title}". Revisa cobertura, condiciones/excepciones y si requiere Carta de Garantía.`];
    if(best.type==='EXC') return ['Alerta: posible exclusión IAFAS',`Encontré una coincidencia en la matriz de exclusiones: "${best.title}". Úsala como alerta, no como conclusión final, y valida plan, producto, PEAS, póliza y excepciones.`];
    return ['Orientación: revisar fuente operativa',`La mejor coincidencia está en ${best.label}. Úsala como guía operativa y valida el documento completo antes de responder.`];
  }
  window.miniAiUse=function(text){const q=$id('mini_ai_q'); if(q){q.value=text; q.focus();} renderMiniAI();};
  window.clearMiniAI=function(){const q=$id('mini_ai_q'); if(q)q.value=''; if($id('miniAiCount'))$id('miniAiCount').innerText='0 fuentes'; if($id('miniAiAnswer'))$id('miniAiAnswer').innerHTML='<div class="empty-state">Escribe una consulta para que el asistente priorice fuentes, riesgos y próximos pasos.</div>'; if($id('miniAiChecklist'))$id('miniAiChecklist').innerHTML='<div class="panel-head"><div><h3>Checklist operativo</h3><p>Validaciones mínimas antes de responder.</p></div></div><div class="empty-state">Pendiente de análisis.</div>'; if($id('miniAiSources'))$id('miniAiSources').innerHTML='';};
  window.renderMiniAI=function(){
    const q=clean($id('mini_ai_q')?.value||''); const ans=$id('miniAiAnswer'), list=$id('miniAiChecklist'), src=$id('miniAiSources'); if(!ans||!list||!src)return;
    if(!q){clearMiniAI();return;}
    if(oncologyIntent(q)){
      if($id('miniAiCount'))$id('miniAiCount').innerText='Validación Auditoría';
      ans.innerHTML=oncologyGuardHtml();
      list.innerHTML='<div class="panel-head"><div><h3>Checklist operativo</h3><p>Validación obligatoria antes de responder.</p></div></div><ul><li>Confirmar diagnóstico, prestación o tratamiento oncológico exacto.</li><li>Confirmar IAFA, producto/plan y vigencia.</li><li>Revisar fuentes disponibles solo como antecedente.</li><li><b>Derivar o validar con Auditoría Médica antes de cerrar la respuesta.</b></li></ul>';
      src.innerHTML='<div class="empty-state">Darbot no cerrará decisiones oncológicas sin validación de Auditoría Médica.</div>';
      return;
    }
    const {intent,cards}=miniSourceCards(q); const best=cards[0]; const summary=miniSummary(intent,best,q); if($id('miniAiCount'))$id('miniAiCount').innerText=cards.length+' fuentes';
    ans.innerHTML=`<div class="mini-ai-verdict"><span class="mini-ai-label">Mini IA local · ${esc2(intent.label)}</span><h3>${esc2(summary[0])}</h3><p>${esc2(summary[1])}</p><div class="mini-ai-badges"><span>${esc2(intent.label)}</span>${best?`<span>${esc2(best.doc)}</span>`:''}</div><p><b>Nota:</b> esta orientación se genera solo con fuentes cargadas en el Hub. La respuesta final debe validarse contra convenio, póliza, tarifario y vigencia aplicable.</p></div>`;
    list.innerHTML=`<div class="panel-head"><div><h3>Checklist operativo</h3><p>Validaciones mínimas antes de responder.</p></div></div><ul>${miniChecklist(intent).map(x=>`<li>${esc2(x)}</li>`).join('')}</ul>`;
    src.innerHTML=cards.length?cards.map(cardHtml).join(''):'<div class="empty-state">No se encontraron fuentes relacionadas.</div>';
  };
  function darwenUserFirstName(){
    let display='';
    try{
      const saved=JSON.parse(sessionStorage.getItem('panel_ab_user')||'null');
      display=saved?.displayName||saved?.name||sessionUser?.displayName||sessionUser?.name||'';
    }catch(_e){
      try{display=sessionUser?.displayName||sessionUser?.name||'';}catch(__e){}
    }
    return clean(display).replace(/\./g,' ').split(/\s+/)[0]||'';
  }
  function darwenGreeting(){
    return '<p><b>Hola, soy Darbot. ¿En qué puedo ayudarte hoy?</b></p>';
  }
  function darwenEnsureVoiceStage(){
    const chat=$id('darwenChat'); if(!chat)return null;
    let stage=$id('darwenVoiceStage');
    if(stage)return stage;
    stage=document.createElement('div');
    stage.id='darwenVoiceStage';
    stage.className='darwen-voice-stage darbot-voice-compact';
    stage.innerHTML=`
      <div class="darbot-voice-indicator" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/></svg>
      </div>
      <div class="darbot-voice-copy">
        <strong>Darbot por voz</strong>
        <p id="darwenVoiceStatus">Toca el micrófono y empieza a hablar.</p>
      </div>`;
    const head=chat.querySelector('.darwen-head');
    if(head)head.insertAdjacentElement('afterend',stage);
    darwenLoadVoices();
    return stage;
  }
  function darwenVoiceStatus(text){
    darwenEnsureVoiceStage();
    const el=$id('darwenVoiceStatus');
    if(el)el.textContent=text;
  }
  function darwenEnsureGreeting(){
    const box=$id('darwenMessages'); if(!box)return;
    if(!box.children.length) darwenAddMessage('bot',darwenGreeting());
  }
  function darwenAddMessage(role,html){
    const box=$id('darwenMessages'); if(!box)return;
    const row=document.createElement('div'); row.className='darwen-msg '+role;
    row.innerHTML=`<div>${html}</div>`;
    box.appendChild(row); box.scrollTop=box.scrollHeight;
    return row;
  }
  function darwenTyping(){
    return darwenAddMessage('bot typing','<span></span><span></span><span></span>');
  }
  function darwenRemoveTyping(node){
    if(node&&node.parentNode)node.parentNode.removeChild(node);
  }
  function darwenPlainText(html){
    const div=document.createElement('div'); div.innerHTML=html; return clean(div.textContent||div.innerText||'');
  }
  let darwenSpeechEnabled=false;
  let darwenVoiceGreetingDone=false;
  let darwenMouthTimer=null;
  let darwenAudio=null;
  function darwenVisemeForWord(word){
    const w=norm(word);
    if(!w)return {shape:'rest',open:0};
    if(/[mbp]$/.test(w)||/^[mbp]/.test(w))return {shape:'closed',open:.01};
    if(/[ou]/.test(w))return {shape:'round',open:.34};
    if(/[a]/.test(w))return {shape:'open',open:.42};
    if(/[e]/.test(w))return {shape:'wide',open:.3};
    if(/[i]/.test(w))return {shape:'smile',open:.2};
    return {shape:'neutral',open:.18};
  }
  function darwenSetMouth(open,shape='neutral'){
    document.documentElement.style.setProperty('--darwen-mouth-open',String(open));
    document.documentElement.style.setProperty('--darwen-jaw-open',String(Math.min(1,Number(open)||0)));
    document.body.dataset.darwenViseme=shape;
  }
  function darwenStopTalking(){
    clearInterval(darwenMouthTimer);
    darwenMouthTimer=null;
    if(darwenAudio){
      try{darwenAudio.pause();darwenAudio.currentTime=0;}catch(_e){}
      darwenAudio=null;
    }
    darwenSetMouth(0,'rest');
    document.body.classList.remove('darwen-speaking');
  }
  function darwenStartTalking(text){
    document.body.classList.add('darwen-speaking');
    clearInterval(darwenMouthTimer);
    const words=clean(text).split(/\s+/).filter(Boolean);
    let index=0;
    darwenMouthTimer=setInterval(()=>{
      const word=words[index%Math.max(words.length,1)]||'';
      const v=darwenVisemeForWord(word);
      darwenSetMouth(v.open,v.shape);
      index+=1;
      setTimeout(()=>{ if(document.body.classList.contains('darwen-speaking'))darwenSetMouth(.01,'closed'); },105);
    },210);
  }
  function darwenVoiceScore(v){
    const name=(v.name||'').toLowerCase();
    const lang=(v.lang||'').toLowerCase();
    let score=0;
    if(lang==='es-pe')score+=80;
    else if(lang.startsWith('es-'))score+=50;
    if(/microsoft|google|natural|online|neural/.test(name))score+=35;
    if(/pablo|jorge|diego|carlos|miguel|raul|juan|pedro|luis|alvaro|antonio|male|hombre|masculin|gonzalo|andres|martin/.test(name))score+=34;
    if(/dalia|elvira|helena|sabina|paulina|maria|monica|lucia|laura|female|mujer|femenina/.test(name))score-=35;
    if(/local|compact/.test(name))score-=8;
    return score;
  }
  function darwenBestVoice(){
    if(!('speechSynthesis'in window))return null;
    const voices=window.speechSynthesis.getVoices?.()||[];
    return voices
      .filter(v=>/^es[-_]/i.test(v.lang||''))
      .sort((a,b)=>darwenVoiceScore(b)-darwenVoiceScore(a))[0]||null;
  }
  function darwenLoadVoices(){
    if(!('speechSynthesis'in window))return;
    window.speechSynthesis.getVoices?.();
  }
  if('speechSynthesis'in window){
    window.speechSynthesis.onvoiceschanged=darwenLoadVoices;
    setTimeout(darwenLoadVoices,250);
  }
  async function darwenSpeakOpenAITts(text){
    const token=sessionStorage.getItem('iafas_hub_api_token_v1')||'';
    const res=await fetch('/api/darwen-tts',{method:'POST',headers:{'Content-Type':'application/json','X-Session-Token':token},body:JSON.stringify({text})});
    const payload=await res.json().catch(()=>({ok:false}));
    if(!res.ok||payload.ok===false||!payload.audio)throw new Error(payload.error||'TTS no disponible');
    if(darwenAudio){try{darwenAudio.pause();}catch(_e){}}
    const audio=new Audio(`data:audio/${payload.format||'mp3'};base64,${payload.audio}`);
    darwenAudio=audio;
    audio.onplay=()=>{darwenStartTalking(text);darwenVoiceStatus('Darbot está respondiendo.');};
    audio.onended=()=>{darwenStopTalking();darwenVoiceStatus('Toca el micrófono y empieza a hablar.');};
    audio.onerror=()=>darwenStopTalking();
    await audio.play();
  }
  function darwenVoiceReadableText(html){
    const div=document.createElement('div');
    div.innerHTML=html;
    div.querySelectorAll('p,div,li,span').forEach(el=>{
      const txt=clean(el.textContent||'');
      if(/^fuente\s*:/i.test(txt)) el.remove();
    });
    return clean(div.textContent||div.innerText||'');
  }
  async function darwenSpeak(html){
    if(!darwenSpeechEnabled)return;
    const text=darwenVoiceReadableText(html).slice(0,900); if(!text)return;
    try{await darwenSpeakOpenAITts(text);return;}catch(_e){}
    if(!('speechSynthesis'in window))return;
    window.speechSynthesis.cancel();
    darwenLoadVoices();
    const voice=darwenBestVoice();
    const u=new SpeechSynthesisUtterance(text);
    u.lang=voice?.lang||'es-PE';
    u.rate=.92;
    u.pitch=.82;
    u.volume=1;
    if(voice)u.voice=voice;
    u.onstart=()=>{darwenStartTalking(text);darwenVoiceStatus('Darbot está respondiendo.');};
    u.onboundary=e=>{
      if(typeof e.charIndex!=='number')return;
      const next=text.slice(e.charIndex).match(/^[\s.,;:¿?¡!]*([^\s.,;:¿?¡!]+)/);
      const v=darwenVisemeForWord(next?.[1]||'');
      darwenSetMouth(v.open,v.shape);
    };
    u.onend=()=>{darwenStopTalking();darwenVoiceStatus('Toca el micrófono y empieza a hablar.');};
    u.onerror=()=>darwenStopTalking();
    window.speechSynthesis.speak(u);
  }
  function darwenQuestionTopic(q){
    const raw=norm(q)
      .replace(/\b(que|cuales|cual|diagnostico|diagnosticos|cie|cie-10|procedimiento|procedimientos|prestacion|prestaciones|relacionado|relacionados|relacionada|relacionadas|asociado|asociados|vinculado|vinculados|esta|estan|figura|aparece|incluido|incluida|en|el|la|los|las|un|una|peas|plan|esencial|aseguramiento|salud)\b/g,' ')
      .replace(/[^a-z0-9.\s-]/g,' ')
      .replace(/\s+/g,' ')
      .trim();
    return raw;
  }
  function darwenExtractCieCodes(q){
    const seen=new Set();
    const hits=String(q||'').toUpperCase().match(/\b[A-Z]\d{2}(?:\.\d{1,2})?\b/g)||[];
    return hits.filter(code=>{if(seen.has(code))return false;seen.add(code);return true;});
  }
  function darwenExactCieMatches(q,limit=10){
    const codes=darwenExtractCieCodes(q);
    if(!codes.length)return [];
    const all=(window.peasConditions||[]);
    const rows=[];
    all.forEach(c=>{
      const cieRows=(c.cie10||[]);
      let exact=0, family=0;
      codes.forEach(code=>{
        const codeNorm=code.toUpperCase();
        cieRows.forEach(dx=>{
          const dxCode=(String(dx||'').toUpperCase().match(/^\s*([A-Z]\d{2}(?:\.\d{1,2})?)/)||[])[1]||'';
          if(dxCode===codeNorm)exact+=1;
          else if(!codeNorm.includes('.') && dxCode.startsWith(codeNorm+'.'))family+=1;
        });
      });
      if(exact||family)rows.push({...c,_topicScore:exact*100000+family*10000,_cieExact:exact,_cieFamily:family});
    });
    return rows.sort((a,b)=>b._topicScore-a._topicScore||a.page-b.page).slice(0,limit);
  }
  function darwenPeasTopicMatches(q,limit=10){
    const exactCie=darwenExactCieMatches(q,limit);
    if(exactCie.length)return exactCie;
    const topic=darwenQuestionTopic(q);
    const all=(window.peasConditions||[]);
    if(!topic)return conditionMatches(q,limit);
    const ttk=tokens(topic).filter(t=>t.length>=3 && !/^(dentro|fuera|parte|sobre|acerca)$/.test(t));
    let rows=all.map(c=>{
      const title=norm(c.title), def=norm(c.definition||''), cie=norm((c.cie10||[]).join(' '));
      let score=0;
      if(title.includes(topic))score+=1200;
      ttk.forEach(t=>{if(title.includes(t))score+=500;if(cie.includes(t))score+=240;if(def.includes(t))score+=80;});
      return {...c,_topicScore:score};
    }).filter(c=>c._topicScore>0).sort((a,b)=>b._topicScore-a._topicScore||a.page-b.page);
    if(!rows.length)rows=conditionMatches(topic||q,limit);
    return rows.slice(0,limit);
  }
  function darwenDirectPeasAnswer(q){
    if(!moduleAllowed('peas'))return '';
    const n=norm(q);
    const asksExistence=/\b(esta|figura|aparece|incluido|incluida|pertenece)\b.*\bpeas\b|\bpeas\b.*\b(esta|figura|aparece|incluido|incluida)\b/.test(n);
    const asksDx=/(diagnostico|diagnosticos|cie|cie-10)/.test(n) && /(relacion|asoci|vincul|cuales|que)/.test(n);
    const asksProc=/(procedimiento|procedimientos|prestacion|prestaciones)/.test(n) && /(relacion|asoci|vincul|cuales|que)/.test(n);
    if(!asksExistence && !asksDx && !asksProc)return '';
    const matches=darwenPeasTopicMatches(q,10);
    if(!matches.length){
      const topic=darwenQuestionTopic(q)||clean(q);
      return `<p>No encontré “${esc2(topic)}” como condición asegurable en la información PEAS cargada.</p><p class="darwen-note">Esto no demuestra por sí solo que esté excluido: puede requerir otra denominación o validación en la fuente completa.</p>`;
    }
    if(asksExistence){
      const c=matches[0], requested=darwenExtractCieCodes(q);
      let cie=(c.cie10||[]);
      if(requested.length){
        cie=cie.filter(dx=>{const code=((String(dx||'').toUpperCase().match(/^\s*([A-Z]\d{2}(?:\.\d{1,2})?)/)||[])[1]||''); return requested.includes(code);});
      }
      cie=cie.slice(0,4);
      return `<p>Sí. <b>${esc2(c.title)}</b> figura en PEAS.</p>${cie.length?`<p><b>Diagnóstico/CIE-10:</b> ${cie.map(esc2).join('; ')}</p>`:''}<p class="darwen-note"><b>Fuente:</b> PEAS · p. ${esc2(c.page)}. PEAS confirma la condición asegurable; la cobertura contractual específica debe validarse aparte.</p>`;
    }
    if(asksDx){
      const withDx=matches.filter(c=>(c.cie10||[]).length).slice(0,6);
      if(!withDx.length)return `<p>Encontré la condición en PEAS, pero no diagnósticos CIE-10 extraídos para esta consulta. Conviene abrir la página fuente.</p>`;
      const groups=withDx.map(c=>`<li><b>${esc2(c.title)}</b> (p. ${esc2(c.page)}):<br>${(c.cie10||[]).map(dx=>esc2(dx)).join('<br>')}</li>`).join('');
      return `<p>En PEAS encontré estos diagnósticos relacionados:</p><ul>${groups}</ul><p class="darwen-note"><b>Fuente:</b> PEAS. La relación mostrada corresponde a las condiciones y CIE-10 cargados en el Hub.</p>`;
    }
    if(asksProc){
      const c=matches[0], rows=proceduresForCondition(c.title).slice(0,12);
      if(!rows.length)return `<p><b>${esc2(c.title)}</b> figura en PEAS, pero no encontré procedimientos tabulados asociados en la extracción cargada. Revisa PEAS · p. ${esc2(c.page)}.</p>`;
      return `<p>Para <b>${esc2(c.title)}</b>, PEAS relaciona entre otros:</p><ul>${rows.map(p=>`<li><b>${esc2(p.code)}</b> · ${esc2(p.denomination)}</li>`).join('')}</ul><p class="darwen-note"><b>Fuente:</b> PEAS · condición p. ${esc2(c.page)}. Se muestran hasta 12 coincidencias.</p>`;
    }
    return '';
  }
  function darwenActionLine(intent,best){
    if(!best) return 'No encuentro evidencia suficiente en las fuentes cargadas. Te recomiendo reformular con nombre de prestación, diagnóstico, CIE-10, regla de cobro, IAFAS o palabra clave exacta.';
    if(intent.key==='manual') return 'La ruta más sólida es revisar el Manual de Normas de Facturación y confirmar la regla completa antes de responder.';
    if(intent.key==='peas') return 'La ruta más sólida es validar condición PEAS, CIE-10 y prestaciones asociadas, separándolo de la cobertura contractual de la IAFAS.';
    if(intent.key==='cobertura') return 'La ruta más sólida es contrastar Listas AB, condiciones/excepciones y si requiere Carta de Garantía.';
    if(intent.key==='cap') return 'La ruta más sólida es revisar la fuente operativa o capacitación relacionada antes de escalar la respuesta.';
    return 'Puedo orientarte con las fuentes cargadas y ordenar qué revisar primero.';
  }
  const darbotConversation={turns:[],lastSocial:'',lastUser:''};
  function darbotRemember(role,text){
    const value=clean(text||''); if(!value)return;
    darbotConversation.turns.push({role,text:value,at:Date.now()});
    if(darbotConversation.turns.length>12)darbotConversation.turns.splice(0,darbotConversation.turns.length-12);
    if(role==='user')darbotConversation.lastUser=value;
  }
  function darbotRecentHistory(limit=6){
    return darbotConversation.turns.slice(-limit).map(x=>({role:x.role,content:x.text}));
  }
  function darwenSmallTalk(q){
    const n=norm(q).replace(/[,;:]+/g,' ').replace(/\s+/g,' ').trim();
    // Conversación social básica y continuidad. Se resuelve ANTES de consultar fuentes del Hub.
    const saludo='(?:hola|holaa+|buenas|buenos dias|buenas tardes|buenas noches|hey|ola|que tal)';
    const bienestar='(?:como estas|como te encuentras|como vas|como te va|que tal estas|que tal te va|como ha ido|como te ha ido|como estuvo tu dia|como va tu dia|como amaneciste)';
    const today='(?:hoy|el dia de hoy)?';
    if(new RegExp('^(?:'+saludo+'\\s+)?'+bienestar+'(?:\\s+'+today+')?(?:[\\s\\?\\!\\.]*)$').test(n)){
      darbotConversation.lastSocial='bienestar';
      return '<p>¡Hola! Va muy bien por aquí 😄. Estoy listo para conversar contigo o meternos de frente a revisar un caso del Hub. ¿Cómo va tu día?</p>';
    }
    if(new RegExp('^'+saludo+'(?:[\\s\\?\\!\\.]*)$').test(n)){
      darbotConversation.lastSocial='saludo';
      return '<p>¡Holaaa! 😄 Qué gusto verte por aquí. ¿Cómo estás? Podemos conversar un rato o revisar cualquier consulta de IAFAS que tengas.</p>';
    }
    if(/^(?:bien|muy bien|todo bien|genial|excelente|tranquilo|tranquila|ahi vamos|más o menos|mas o menos|cansado|cansada|estresado|estresada)[\s?.!]*$/.test(n) && darbotConversation.lastSocial){
      return /cansad|estresad|mas o menos|más o menos/.test(n)
        ? '<p>Te entiendo. Si quieres, hacemos esto simple: dime qué necesitas resolver primero y lo ordenamos sin recargarte.</p>'
        : '<p>¡Me alegra! 😄 Entonces estamos listos. ¿Qué quieres revisar hoy?</p>';
    }
    if(/que haces|que estas haciendo|en que andas/.test(n)) return '<p>Aquí, pendiente del Hub 😄. Puedo conversar contigo y ayudarte usando únicamente los módulos habilitados para tu usuario.</p>';
    if(/quien eres|como te llamas|que eres|tu nombre/.test(n)) return '<p>Soy Darbot, el asistente del IAFAS Intelligence Hub. Puedo conversar contigo con naturalidad y, cuando el tema es operativo, buscar sustento en las fuentes cargadas antes de responder.</p>';
    if(/^(?:que puedes hacer|ayuda|ayudame|como funcionas|para que sirves)[\s?.!]*$/.test(n)) return '<p>Puedo conversar contigo, entender consultas escritas de forma natural, revisar varias fuentes del Hub, comparar evidencias y decirte qué está sustentado, qué falta validar y dónde revisarlo.</p>';
    if(/gracias|muchas gracias|thank/.test(n)) return '<p>¡Con gusto! 😄 Aquí me quedo. Si quieres seguimos con otro caso o con cualquier duda que tengas.</p>';
    if(/^(?:ok|okay|perfecto|perfecta|listo|lista|dale|de acuerdo|ya)[\s?.!]*$/.test(n)) return '<p>Perfecto 😄. Te sigo. Dime qué hacemos ahora.</p>';
    if(/hasta luego|nos vemos|chau|chao|adios|adiós/.test(n)) return '<p>¡Nos vemos! Que te vaya muy bien. Cuando vuelvas, seguimos desde donde lo dejamos.</p>';
    return '';
  }
  function relevantSourceLines(text,q){
    const tk=tokens(q).filter(t=>t.length>=3);
    const lines=clean(text).split(/(?<=[.;:])\s+|\n+/).map(clean).filter(Boolean);
    return lines.map(line=>{
      const nl=norm(line);
      let score=0;
      tk.forEach(t=>{ if(nl.includes(t))score+=1; });
      if(/(\d+\s*%|\d{1,2}:\d{2}|tarifa|recargo|adicional|carta de garantia|requiere|no requiere|cubierto|excluido)/i.test(line))score+=2;
      return {line,score};
    }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,3).map(x=>x.line);
  }
  function directFactAnswer(q,cards){
    const best=cards?.[0]; if(!best)return '';
    const nq=norm(q);
    const asksFact=/cuanto|cu[aá]nto|paga|pago|porcentaje|recargo|adicional|horario|hora|horas|honorari|fallec|ingreso|egreso|estancia|turno|requiere|carta de garantia|cg|cubre|cubierto|excluido|condicion|excepcion|aplica/.test(nq);
    if(!asksFact || (best.score||0)<120)return '';
    const lines=relevantSourceLines(best.text||'',q);
    if(!lines.length)return '';
    let answer=lines[0];
    if(/nocturn/.test(nq) && /20\s*%/.test((best.text||'')+answer)){
      answer='Para horario nocturno, corresponde un recargo del 20% sobre la tarifa diurna. El horario nocturno es entre las 20:00 y las 08:00 del día siguiente.';
    }
    if(/fallec/.test(nq) && /fallecimiento despues de las 12:00 horas/i.test(norm(best.text||''))){
      answer='En el día de egreso, el Manual establece como excepción de facturación el fallecimiento después de las 12:00 horas.';
    }
    if(/instrumentista/.test(nq) && /6\s*%/.test(best.text||'')){
      answer='El honorario rutinario del Instrumentista se factura a razón del 6 % del Honorario del Cirujano.';
    }
    return `<p>${esc2(answer)}</p><p class="darwen-note"><b>Fuente:</b> ${esc2(best.doc)} · ${esc2(best.title)}</p><p class="darwen-note">Validar que el caso corresponda al mismo concepto, horario y regla de facturación antes de cerrar la respuesta.</p>`;
  }
  function darwenManualTopic(q){
    return norm(q)
      .replace(/\b(cuanto|cuanta|cuantos|cuantas|que|cual|cuales|como|donde|cuando|dice|indica|establece|corresponde|se|le|les|el|la|los|las|un|una|en|de|del|para|por|sobre|manual|norma|normas|facturacion|facturar|factura|honorario|honorarios)\b/g,' ')
      .replace(/[^a-z0-9%\s-]/g,' ')
      .replace(/\s+/g,' ')
      .trim();
  }
  function darwenDirectManualAnswer(q){
    if(!moduleAllowed('manual'))return '';
    if(!manualIntent(q))return '';
    const records=(window.manualRecords||((typeof manualRecords!=='undefined')?manualRecords:[])||[]);
    const nq=norm(q);
    const topic=darwenManualTopic(q);
    const qtk=tokens(q).filter(t=>t.length>=3);

    // Consultas del Manual con una regla/segmento específico: resolver antes de la búsqueda difusa.
    // Esto evita devolver índices, encabezados vecinos o reglas generales cuando existe un dato exacto.
    if(/unidad\s+de\s+quemados|quemados/.test(nq)){
      const r=records.find(x=>/C\.\s*Unidad de Quemados/i.test(String(x.heading||x.title||'')) && /atenci[oó]n exclusiva y especializada/i.test(String(x.text||x.body||'')));
      if(r){
        const answer='La Unidad de Quemados es el servicio de atención exclusiva y especializada del paciente quemado, que no puede ser brindada en otro servicio de hospitalización. Incluye cama hospitalaria, cama especializada Striker, ropa de cama y del paciente, atención del médico residente, equipos de monitoreo, mantenimiento, higiene y limpieza, alimentación completa —incluidas dietas especiales indicadas por el médico—, servicios auxiliares de apoyo permanente y termómetro. No incluye materiales, insumos ni aditamentos de uso único o desechable utilizados por el paciente.';
        return `<p>${esc2(answer)}</p><p class="darwen-note"><b>Fuente:</b> Manual de Normas · p. ${esc2(r.page||8)} · C. Unidad de Quemados</p>`;
      }
    }
    if(/epicrisis/.test(nq)){
      const r=records.find(x=>/Epicrisis:/i.test(String(x.text||x.body||'')) && /adjuntar[aá] a toda factura/i.test(String(x.text||x.body||'')));
      if(r){
        const answer='La epicrisis debe adjuntarse rutinariamente a toda factura: una copia de la epicrisis de la Historia Clínica y de las interconsultas. Además, el Manual señala que la Historia Clínica debe incluir epicrisis en los casos de hospitalización.';
        return `<p>${esc2(answer)}</p><p class="darwen-note"><b>Fuente:</b> Manual de Normas · p. ${esc2(r.page||32)} · VII. Auditoría Médica y Procesos de Atención</p>`;
      }
    }
    if(/sala\s+de\s+recuperacion|recuperacion\s+post\s*anestesi/i.test(nq)){
      const r=records.find(x=>/E\.\s*Sala de Recuperaci[oó]n/i.test(String(x.text||x.body||'')));
      if(r){
        const answer='La Sala de Recuperación incluye atención médica y de enfermería integral, permanente y especializada, además del uso de equipos de monitoreo general. Pulsoxímetro, capnógrafo y desfibrilador son opcionales sin costo adicional. No incluye materiales, insumos ni aditamentos de uso único o desechables. Aplica a pacientes sometidos a anestesia general o regional, no a anestesia local.';
        return `<p>${esc2(answer)}</p><p class="darwen-note"><b>Fuente:</b> Manual de Normas · p. ${esc2(r.page||9)} · E. Sala de Recuperación</p>`;
      }
    }
    if(/apendicectom/.test(nq) && /estancia|dias|d[ií]as|hospital/.test(nq)){
      const r=records.find(x=>/Apendicectom[ií]a:\s*Hasta dos/i.test(String(x.text||x.body||'')));
      if(r){
        const answer='Para apendicectomía, el Anexo 3 señala una estancia de hasta dos (02) días, en ausencia de complicaciones. El propio anexo indica que estos promedios son referenciales, están sujetos a consenso entre Financiador y Proveedor y pueden modificarse según la revisión del Tarifario.';
        return `<p>${esc2(answer)}</p><p class="darwen-note"><b>Fuente:</b> Manual de Normas · p. ${esc2(r.page||44)} · Anexo 3: Días de Estancia Hospitalaria</p>`;
      }
    }

    let rows=records.map(r=>{
      const body=clean(typeof manualBody==='function'?manualBody(r):(r.text||r.body||''));
      const title=clean(typeof manualTitle==='function'?manualTitle(r):(r.title||r.heading||'Manual'));
      const nt=norm(title), nb=norm(body);
      let score=0;
      if(topic && nt.includes(topic))score+=9000;
      if(topic && nb.includes(topic))score+=3000;
      if(nq.includes(nt) && nt.length>=5)score+=6500;
      qtk.forEach(t=>{
        if(nt.includes(t))score+=900;
        if(nb.includes(t))score+=(t.length>=6?1200:180);
      });
      if(/cuanto|cu[aá]nto|porcentaje|adicion|recargo|honorari|paga|pago/.test(nq) && /\d+\s*%/.test(body))score+=1800;
      if(/hora|horas|horario|feriad|nocturn|fallec/.test(nq) && /(\d{1,2}:\d{2}|\d+\s*horas|feriad|nocturn|fallec)/i.test(body))score+=1200;
      if(body.length>title.length+18)score+=500;
      if(/indice|índice/i.test(title)||((r.page||0)<=6 && body.length>500))score-=3500;
      return {...r,_title:title,_body:body,_scoreDirect:score};
    }).filter(r=>r._scoreDirect>0).sort((a,b)=>b._scoreDirect-a._scoreDirect||((a.page||999)-(b.page||999)));
    if(!rows.length)return '';
    const best=rows[0];
    if(best._scoreDirect<1200)return '';
    let answer=best._body;
    const t=clean(best._title);
    if(t && norm(answer).startsWith(norm(t))){
      answer=clean(answer.slice(t.length).replace(/^[:.\-\s]+/,''));
    }
    if(!answer)answer=t;
    // Reglas puntuales conocidas del Manual: devolver el dato esencial sin checklist.
    // Definiciones y conceptos exactos deben ganar antes que la búsqueda difusa.
    if(/\buci\b|unidad de cuidados intensivos|cuidados intensivos/.test(nq) && /que es|qué es|definicion|definición|significa|concepto/.test(nq)){
      const uci=records.find(r=>/3\.2 UNIDAD DE CUIDADOS INTENSIVOS \(UCI\)/i.test(String(r.heading||r.title||'')) && /unidad de internamiento/i.test(String(r.text||r.body||'')));
      if(uci){
        answer='La Unidad de Cuidados Intensivos (UCI) es la unidad de internamiento para pacientes, de cualquier edad, que se encuentran en estado crítico, con posibilidad de recuperación parcial o total, y que requieren para su supervivencia atención médica y de enfermería permanente, además de equipos e instrumental para el control adecuado de su tratamiento.';
        best.page=uci.page; best._title=uci.heading||uci.title||'3.2 Unidad de Cuidados Intensivos (UCI)';
      }
    } else if(/obstetriz/.test(nq)){
      const vag=records.find(r=>/10\. Obstetriz/i.test(String(r.heading||r.title||'')) && /8\s*%/i.test(String(r.text||r.body||'')));
      const ces=records.find(r=>/10\.2/i.test(String(r.heading||r.title||'')) && /Obstetriz/i.test(String(r.text||r.body||'')) && /4\s*%/i.test(String(r.text||r.body||'')));
      if(vag){
        answer='El honorario de la Obstetriz depende del resultado del parto: en parto vaginal equivale al 8 % de los honorarios del Obstetra; si el trabajo de parto termina en cesárea por razones de emergencia, equivale al 4 % de los honorarios del Obstetra.';
        best.page=vag.page; best._title='10. Obstetriz';
      }
    } else if(/nocturn/.test(nq)){
      const noct=records.find(r=>/Horario Nocturno/i.test(String(r.heading||r.title||'')) && /20\s*%/i.test(String(r.text||r.body||'')));
      const aplica=records.find(r=>/operaciones realizadas de emergencia/i.test(String(r.text||r.body||'')) && /consultas originadas por emergencias/i.test(String(r.text||r.body||'')));
      if(noct){
        answer='El horario nocturno, comprendido entre las 20:00 y las 08:00 del día siguiente, tiene un recargo del 20 % sobre la tarifa diurna. El Manual señala que este recargo es válido para operaciones de emergencia debidamente comprobadas y para consultas originadas por emergencias debidamente documentadas, aplicables en Emergencia y Hospitalización de la Clínica.';
        best.page=noct.page; best._title='7. Recargo en Honorarios Médicos y Quirúrgicos por Horario Nocturno y Feriados';
      }
    } else if(/fallec/.test(nq)){
      const r=records.find(x=>/fallecimiento después de las 12:00 horas/i.test(String(x.text||x.body||'')));
      if(r){answer='El día de egreso no se factura, excepto, entre otros casos, cuando ocurre un fallecimiento después de las 12:00 horas.'; best.page=r.page; best._title=r.heading||r.title||'Regla de ingreso y egreso';}
    } else if(/injerto.*oseo|oseo.*injerto/.test(nq) && /50\s*%/.test(best._body)){
      answer='En los procedimientos que requieran injerto óseo se adicionará el 50 % como concepto de obtención del mismo.';
    } else if(/feriad/.test(nq) && /20\s*%/.test(best._body)){
      answer='Los sábados desde las 14:00 horas, las 24 horas del domingo y los feriados tienen un recargo del 20 % sobre la tarifa diurna.';
    } else if(/cardiolog.*intervencion|intervencion.*cardiolog/.test(nq) && /ayudante|instrumentista/.test(norm(best._body))){
      answer='En los procedimientos de Cardiología Intervencionista que requieran Ayudante, Instrumentista o ambos, se facturará según se indique en el tarifario.';
    } else if(/sala.*bebe|bebe.*sala/.test(nq)){
      const sala=records.find(r=>/sala de beb[eé]s/i.test(String(r.heading||r.title||'')) && /cuna|incubadora/i.test(String(r.text||r.body||'')));
      if(sala){
        answer=clean(sala.text||sala.body||'').replace(/^G\.\s*Sala de Beb[eé]s\s*/i,'');
        best.page=sala.page; best._title=sala.heading||sala.title||'G. Sala de Bebés';
      }
    }
    return `<p>${esc2(answer)}</p><p class="darwen-note"><b>Fuente:</b> Manual de Normas · p. ${esc2(best.page||'-')} · ${esc2(best._title)}</p>`;
  }

  // ---------------------------------------------------------------------------
  // Darwen Smart Retrieval v2
  // Motor general para leer el Manual por concepto + intención, no por coincidencia
  // aislada de palabras. También conserva contexto breve para preguntas de seguimiento.
  // ---------------------------------------------------------------------------
  const darwenCtx={lastQuery:'',lastResolvedQuery:'',lastDomain:'',lastTopic:'',lastSource:'',lastKind:'',pendingTrainingQuery:'',pendingTrainingKind:'',pendingTrainingOptions:[],pendingTrainingCompany:'',pendingTrainingProduct:''};

  function darwenContentTokens(q){
    const discard=new Set([
      'que','qué','cual','cuál','cuales','cuáles','como','cómo','cuando','cuándo','donde','dónde','cuanto','cuánto','cuanta','cuánta','cuantos','cuántos','cuantas','cuántas',
      'se','le','les','lo','la','los','las','el','un','una','unos','unas','de','del','en','para','por','sobre','con','sin','al','a','y','o','es','son','esta','está','estan','están',
      'factura','facturar','facturacion','facturación','paga','pagar','pago','aplica','aplicar','corresponde','indica','dice','establece','manual','norma','normas',
      'honorario','honorarios','porcentaje','incluye','incluyen','significa','definicion','definición','concepto','cuanto','cuánto','valor','monto','regla'
    ]);
    return norm(q).split(/[^a-z0-9áéíóúñü.-]+/).filter(Boolean).filter(t=>t.length>=2 && !discard.has(t));
  }

  function darwenQuestionKind(q){
    const n=norm(q);
    if(/porcentaje|\d+\s*%|cuanto.*%|cuánto.*%|cuanto porcentaje|cuánto porcentaje/.test(n))return 'percentage';
    if(/dias? de estancia|días? de estancia|estancia.*dias|estancia.*días|cuantos dias|cuántos días/.test(n))return 'stay';
    if(/hora|horario|desde que hora|a partir de que hora|a partir de qué hora|nocturn|feriad/.test(n))return 'time';
    if(/que incluye|qué incluye|incluye|comprende/.test(n))return 'includes';
    if(/que es|qué es|definicion|definición|significa|entiendase|entiéndase/.test(n))return 'definition';
    if(/como se factura|cómo se factura|factur|cobr|paga|pago|honorari/.test(n))return 'billing';
    if(/requiere|requisito|documento|adjunt|sustento/.test(n))return 'requirement';
    return 'general';
  }

  function darwenMajorHeading(line){
    const x=clean(line);
    if(!x || x.length>150)return false;
    return /^(?:[A-ZÁÉÍÓÚÑ]\.\s+|\d+\.\s+[A-ZÁÉÍÓÚÑ]|[IVXLCDM]+\.\s+|(?:Epicrisis|Historia Clínica|Interconsultas|Hospitalización|Emergencia|Ambulatorio)\s*:)/i.test(x);
  }

  function darwenManualFragments(){
    const records=(window.manualRecords||((typeof manualRecords!=='undefined')?manualRecords:null)||window.manualData||[]);
    const out=[];
    records.forEach((r,ri)=>{
      const rawBody=String(r.text||r.body||(typeof manualBody==='function'?manualBody(r):'')||'');
      const body=clean(rawBody);
      const title=clean(typeof manualTitle==='function'?manualTitle(r):(r.heading||r.title||'Manual'));
      const lines=rawBody.split(/\n+/).map(clean).filter(Boolean);
      let current=[];
      const flush=()=>{
        if(!current.length)return;
        const first=current[0];
        const heading=darwenMajorHeading(first)?first:title;
        out.push({record:r,ri,page:r.page||'',chapter:r.chapter||'',heading,text:current.join('\n')});
        current=[];
      };
      lines.forEach(line=>{
        if(current.length && darwenMajorHeading(line))flush();
        current.push(line);
      });
      flush();
      if(!lines.length && title)out.push({record:r,ri,page:r.page||'',chapter:r.chapter||'',heading:title,text:body||title});
    });
    return out;
  }

  function darwenSmartManualSearch(q){
    let kind=darwenQuestionKind(q);
    let content=darwenContentTokens(q);
    let resolved=String(q||'');
    // Seguimientos breves: "¿y el primero?", "¿qué porcentaje se le aplica?"
    const genericFollow=new Set(['primero','primer','segundo','segunda','otro','otros','otra','otras','mismo','misma']);
    const isFollow=(content.length===0 || (content.length===1 && genericFollow.has(content[0]))) && darwenCtx.lastDomain==='MANUAL' && darwenCtx.lastTopic;
    if(isFollow){
      resolved=(q+' '+darwenCtx.lastTopic).trim();
      content=darwenContentTokens(resolved);
      if(kind==='general' && darwenCtx.lastKind)kind=darwenCtx.lastKind;
    }
    if(!content.length)return null;
    const phrase=content.join(' ');
    const frags=darwenManualFragments();
    let scored=frags.map(f=>{
      const nh=norm(f.heading), nt=norm(f.text), nr=norm(resolved);
      let score=0;
      if(phrase && nh.includes(phrase))score+=30000;
      if(phrase && nt.includes(phrase))score+=9000;
      let headingHits=0,bodyHits=0;
      content.forEach(t=>{
        if(nh.includes(t)){score+=5000;headingHits++;}
        if(nt.includes(t)){score+=700;bodyHits++;}
      });
      if(content.length>1 && headingHits===content.length)score+=15000;
      if(content.length>1 && bodyHits===content.length)score+=3500;
      if(kind==='percentage' && /\d+(?:[.,]\d+)?\s*%/.test(f.text))score+=4000;
      if(kind==='billing' && /factur|honorario|tarifa|cobro|raz[oó]n del|equivalente/i.test(f.text))score+=2500;
      if(kind==='includes' && /incluye|incluido|incluidos|comprende/i.test(f.text))score+=3000;
      if(kind==='definition' && /enti[eé]ndase|se entiende|es la|es el|unidad de|servicio de/i.test(f.text))score+=1800;
      if(kind==='definition' && /enti[eé]ndase|se entiende por|unidad de internamiento|es (?:la|el|una|un) /i.test(f.text))score+=6000;
      if(kind==='stay' && /hasta\s+(?:\w+\s+)?\(?\d+\)?\s*d[ií]as|estancia/i.test(f.text))score+=3500;
      if(kind==='time' && /\d{1,2}:\d{2}|\d+\s*horas|despu[eé]s de las|desde las/i.test(f.text))score+=2500;
      if(kind==='requirement' && /adjunt|requiere|deber[aá]|document|historia|epicrisis/i.test(f.text))score+=1800;
      if((f.page||0)<=6 || /[ií]ndice/i.test(f.heading))score-=25000;
      if(clean(f.text).length <= clean(f.heading).length+18)score-=22000;
      else score+=1200;
      // Evitar que un capítulo genérico gane a una sección específica.
      if(norm(f.heading)===norm(f.chapter) && f.chapter)score-=3000;
      return {...f,score,headingHits,bodyHits};
    }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.page-b.page);
    if(!scored.length || scored[0].score<4500)return null;
    const best=scored[0];
    const gap=scored[1]?best.score-scored[1].score:best.score;
    return {best,alternatives:scored.slice(1,5),kind,resolved,content,confidence:best.score,gap,usedContext:isFollow};
  }

  function darwenManualContextText(hit){
    const best=hit.best;
    const records=(window.manualRecords||((typeof manualRecords!=='undefined')?manualRecords:null)||window.manualData||[]);
    let pieces=[best.text];
    const topic=hit.content;
    // Si la sección termina en una introducción/cuadro, anexar el registro siguiente de la misma página
    // cuando contiene el mismo concepto o porcentajes/reglas que completan la sección.
    const major=(clean(best.heading).match(/^(\d+)\.\s+/)||[])[1]||'';
    for(let i=best.ri+1;i<Math.min(records.length,best.ri+5);i++){
      const r=records[i];
      const pg=Number(r.page||0), bpg=Number(best.page||0);
      if(pg && bpg && pg>bpg+1)break;
      const txt=clean(typeof manualBody==='function'?manualBody(r):(r.text||r.body||''));
      const rh=clean(r.heading||r.title||'');
      const nr=norm(txt+' '+rh);
      const shareCount=topic.filter(t=>nr.includes(t)).length;
      const shares=shareCount>=Math.min(2,topic.length);
      const startsBullet=/^[-•]/.test(txt);
      const completes=clean(best.text).endsWith(':') && startsBullet;
      const child=major && new RegExp('^'+major+'\.\d+\b').test(rh);
      const otherMajor=(rh.match(/^(\d+)\.\s+/)||[])[1]||'';
      if(otherMajor && major && otherMajor!==major)break;
      if(shares||completes||child)pieces.push(txt);
      else if(pg!==bpg)break;
    }
    return pieces.join('\n');
  }

  function darwenRelevantLines(text,content,kind){
    const lines=String(text||'').split(/\n+|(?<=[.;])\s+|\s+[−•]\s*/).map(clean).filter(Boolean);
    const scored=lines.map((line,idx)=>{
      const nl=norm(line); let score=0;
      content.forEach(t=>{if(nl.includes(t))score+=5;});
      if(kind==='percentage' && /\d+(?:[.,]\d+)?\s*%/.test(line))score+=10;
      if(kind==='billing' && /factur|honorario|tarifa|equivalente|raz[oó]n/i.test(line))score+=7;
      if(kind==='includes' && /incluye|incluido|no est[aá] incluido/i.test(line))score+=8;
      if(kind==='definition' && /enti[eé]ndase|se entiende|es la|es el|servicio de|unidad de/i.test(line))score+=8;
      if(kind==='stay' && /hasta|d[ií]as|estancia/i.test(line))score+=9;
      if(kind==='time' && /\d{1,2}:\d{2}|horas|despu[eé]s|desde/i.test(line))score+=9;
      if(kind==='requirement' && /adjunt|requiere|deber|historia|epicrisis|factura/i.test(line))score+=8;
      return {line,score,idx};
    }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.idx-b.idx);
    const chosen=[];
    scored.forEach(x=>{if(chosen.length<5 && !chosen.some(y=>y.line===x.line))chosen.push(x);});
    return chosen.sort((a,b)=>a.idx-b.idx).map(x=>x.line);
  }

  function darwenComposeManualAnswer(q,hit){
    const context=darwenManualContextText(hit);
    const nq=norm(q), kind=hit.kind, content=hit.content;
    let lines=darwenRelevantLines(context,content,kind);

    if(kind==='time' && clean(context).length<=700){
      lines=[clean(context)];
    }

    // En secciones cortas de facturación/honorarios, conservar la oración completa aunque el PDF la haya partido en varias líneas.
    if(kind==='billing' && clean(context).length<=900){
      const raw=String(context||'').split(/\n+/).map(clean).filter(Boolean);
      const body=raw.filter((x,i)=>!(i===0 && norm(x)===norm(hit.best.heading)));
      if(body.length)lines=[body.join(' ')];
    }

    // Porcentajes: si el usuario especifica primer/otro ayudante, entregar solo el correspondiente.
    if(kind==='percentage' || /porcentaje/.test(nq)){
      const pct=String(context).split(/\n+|(?<=[.;])\s+/).map(clean).filter(x=>/\d+(?:[.,]\d+)?\s*%/.test(x));
      if(/primer|primero/.test(nq) && /ayudant/.test(nq)) lines=pct.filter(x=>/primer ayudante/i.test(x));
      else if(/otros? ayudantes?/.test(nq)) lines=pct.filter(x=>/otros? ayudantes?/i.test(x));
      else if(/instrumentista/.test(nq)) lines=pct.filter(x=>/instrumentista/i.test(x));
      else if(/obstetriz/.test(nq)) lines=pct.filter(x=>/obstetriz|obstetra|parto/i.test(x));
      else if(/anestesiolog/.test(nq)) lines=pct.filter(x=>/anestesi[oó]logo|cirujano/i.test(x));
      else if(/ayudant/.test(nq)) lines=pct.filter(x=>/ayudante/i.test(x));
      if(!lines.length && pct.length)lines=pct.slice(0,4);
    }

    // Para "qué incluye" o definiciones, devolver el bloque de la sección, no un índice.
    if(kind==='includes' || kind==='definition'){
      const raw=String(context).split(/\n+/).map(clean).filter(Boolean);
      const body=raw.filter((x,i)=>!(i===0 && norm(x)===norm(hit.best.heading)));
      if(body.length)lines=body;
    }

    // Estancias: priorizar únicamente el procedimiento consultado, no todo el anexo.
    if(kind==='stay'){
      const raw=String(context).split(/\n+/).map(clean).filter(Boolean);
      const target=content.filter(t=>!['dia','dias','estancia','hospital','hospitalaria','hospitalario'].includes(t));
      const joined=String(context||'').replace(/\n+/g,' ');
      let exact=[];
      const segments=joined.split(/[−•]/).map(clean).filter(Boolean);
      if(target.length) exact=segments.filter(seg=>target.some(t=>norm(seg).includes(t)) && /d[ií]as|hasta/i.test(seg));
      if(!exact.length) exact=raw.filter(x=>(target.length?target.some(t=>norm(x).includes(t)):content.some(t=>norm(x).includes(t))) && /d[ií]as|hasta/i.test(x));
      if(exact.length)lines=exact.slice(0,3);
    }

    if(kind==='general'){
      const raw=String(hit.best.text||'').split(/\n+/).map(clean).filter(Boolean);
      const body=raw.filter((x,i)=>!(i===0 && norm(x)===norm(hit.best.heading)));
      if(body.length && body.join(' ').length<=900)lines=body;
    }

    if(!lines.length)return '';
    // Quitar encabezados repetidos y texto de índice.
    lines=lines.filter(x=>!/[ií]ndice general/i.test(x)).filter((x,i,a)=>a.indexOf(x)===i);
    let answer=lines.join(' ').replace(/\s+/g,' ').trim();
    const htxt=clean(hit.best.heading||'');
    if(kind!=='time' && htxt && norm(answer).startsWith(norm(htxt))) answer=clean(answer.slice(htxt.length).replace(/^[:.\-\s]+/,''));
    if(answer.length>900)answer=answer.slice(0,897).replace(/\s+\S*$/,'')+'…';
    if(!answer)return '';

    let heading=hit.best.heading||hit.best.record?.heading||hit.best.chapter||'Manual de Normas';
    // Si el mejor fragmento es una continuación con encabezado genérico, recuperar la sección padre inmediata.
    if(hit.best.chapter && norm(heading)===norm(hit.best.chapter)){
      const records=(window.manualRecords||((typeof manualRecords!=='undefined')?manualRecords:null)||window.manualData||[]);
      for(let j=hit.best.ri-1;j>=Math.max(0,hit.best.ri-3);j--){
        const pr=records[j]; if((pr.page||'')!==(hit.best.page||''))break;
        const ph=clean(pr.heading||pr.title||'');
        const ptxt=norm((pr.text||'')+' '+ph);
        if(ph && hit.content.some(t=>ptxt.includes(t)) && norm(ph)!==norm(pr.chapter||'')){heading=ph;break;}
      }
    }
    darwenCtx.lastDomain='MANUAL';
    darwenCtx.lastTopic=hit.content.join(' ');
    darwenCtx.lastSource=`Manual de Normas · p. ${hit.best.page||'-'} · ${heading}`;
    darwenCtx.lastKind=kind;
    return `<p>${esc2(answer)}</p><p class="darwen-note"><b>Fuente:</b> Manual de Normas · p. ${esc2(hit.best.page||'-')} · ${esc2(heading)}</p>`;
  }

  function darwenSmartManualAnswer(q){
    if(!moduleAllowed('manual'))return '';
    const hit=darwenSmartManualSearch(q);
    if(!hit)return '';
    // Solo asumir que es Manual si hay señal explícita o una coincidencia conceptual fuerte.
    const explicit=manualIntent(q);
    const strong=hit.confidence>=12000 && (hit.best.headingHits>0 || hit.best.bodyHits>=2);
    if(!explicit && !strong && !hit.usedContext)return '';
    return darwenComposeManualAnswer(hit.resolved||q,hit);
  }

  function darwenStripIaFAs(text){
    let result=String(text||'');
    const aliases=darbotIaFADictionary().flatMap(x=>x.aliases).sort((a,b)=>b.length-a.length);
    for(const alias of aliases){
      const escaped=alias.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
      result=result.replace(new RegExp('(^|[^a-z0-9])'+escaped+'(?=$|[^a-z0-9])','gi'),' ');
    }
    return clean(result);
  }
  function darwenFollowUpSubjectTokens(q){
    const generic=new Set([
      'continuacion','continuaciones','continuidad','cobertura','cubre','cubierto','cubierta','cubren',
      'requisito','requisitos','plazo','plazos','tiempo','dias','día','días','carta','garantia','garantía',
      'autorizacion','autorización','copago','deducible','carencia','espera','emergencia','urgencia','ambulatorio',
      'hospitalizacion','hospitalización','exclusion','exclusiones','condicion','condiciones','vigencia','tope','topes',
      'declaracion','declaración','documento','documentos','siteds','atiende','atencion','atención','aplica','aplican',
      'incluye','incluyen','requiere','requieren','puede','pueden','debo','debe','deben','como','cómo','cuando','cuándo',
      'donde','dónde','cual','cuál','cuales','cuáles','que','qué','quien','quién','cuanto','cuánto','cuantos','cuántos',
      'mismo','misma','mismos','mismas','tambien','también','ademas','además','entonces','eso','esto','ese','esa','ellos'
    ]);
    return darwenContentTokens(q).filter(t=>!generic.has(t));
  }
  function darwenLooksLikeTopicChange(q){
    const n=norm(q);
    if(/\b(otro tema|otra consulta|cambiando de tema|cambiemos de tema|ahora quiero preguntar|ahora sobre|pasando a|hablemos de)\b/.test(n))return true;
    const strong=darwenFollowUpSubjectTokens(q);
    if(!strong.length)return false;
    const previous=darwenFollowUpSubjectTokens([darwenCtx.lastResolvedQuery,darwenCtx.lastQuery,darwenCtx.lastTopic].filter(Boolean).join(' '));
    if(!previous.length)return true;
    return strong.some(t=>!previous.includes(t));
  }
  function darwenResolvedQuery(q){
    const raw=clean(q||''); if(!raw)return raw;
    const n=norm(raw);
    const pending=darwenCtx.pendingTrainingQuery;
    const previous=pending||darwenCtx.lastResolvedQuery||darwenCtx.lastQuery;
    const company=darbotDetectedIaFA(raw);
    const shortCompany=!!company && raw.split(/\s+/).length<=5 && !/\b(como|cuando|que|cual|por que|cuanto|es|son|cubre|cobertura|incluye|requiere|puede|emergencia)\b/.test(n);
    const shortProduct=/^(?:la\s+)?(?:eps|seguros?|amf|sctr|regular|potestativo|family hope|edad dorada)(?:\s+(?:eps|seguros?|amf|sctr))?$/.test(n);
    // Afirmaciones de seguimiento, no una pregunta nueva.
    const optionNumber=/^(?:la |el |opcion |opción |numero |número )?(primera|segunda|tercera|1|2|3)$/.exec(n);
    const options=darwenCtx.pendingTrainingOptions||[];
    let chosen='';
    if(pending && darwenCtx.pendingTrainingKind==='CONSULTA'){
      if(optionNumber){const index=({primera:0,segunda:1,tercera:2,'1':0,'2':1,'3':2})[optionNumber[1]];chosen=options[index]||'';}
      if(!chosen)chosen=options.find(x=>norm(x)===n||norm(x).includes(n) && n.length>=9)||'';
    }
    const clearPending=()=>{darwenCtx.pendingTrainingQuery='';darwenCtx.pendingTrainingKind='';darwenCtx.pendingTrainingOptions=[];};
    if(pending && chosen){
      const base=clean(pending+' '+chosen);darwenCtx.lastQuery=raw;darwenCtx.lastResolvedQuery=base;clearPending();return base;
    }
    if(previous && (shortCompany||shortProduct)){
      let base=previous;
      if(shortCompany)base=darwenStripIaFAs(base);
      if(shortProduct)base=base.replace(/\b(eps|seguros?|amf|sctr|regular|potestativo)\b/gi,' ');
      const resolved=clean(base+' '+raw);
      darwenCtx.lastQuery=raw;darwenCtx.lastResolvedQuery=resolved;clearPending();return resolved;
    }
    if(pending){
      // Si el usuario describe algo nuevo y completo, se permite cambiar de tema.
      // Si da un dato breve en respuesta a la aclaración, completar la pregunta anterior.
      const newQuestion=raw.split(/\s+/).length>=8 && /[¿?]|\b(como|cuando|que|cual|necesito|debo|cuanto)\b/.test(n);
      if(!newQuestion){const resolved=clean(pending+' '+raw);darwenCtx.lastQuery=raw;darwenCtx.lastResolvedQuery=resolved;clearPending();return resolved;}
      clearPending();
    }
    if(!previous){darwenCtx.lastQuery=raw;darwenCtx.lastResolvedQuery=raw;return raw;}
    const short=raw.split(/\s+/).filter(Boolean).length<=9;
    const followLead=/^(y\b|e\b|entonces\b|ademas\b|tambien\b|pero\b|en ese caso\b|y si\b|y en\b|que\b|como\b|cuando\b|cuanto\b|cual\b)/.test(n);
    const noStrongSubject=darwenFollowUpSubjectTokens(raw).length===0;
    const topicChange=darwenLooksLikeTopicChange(raw);
    if(!topicChange && (followLead || (short && noStrongSubject))){
      let base=darwenCtx.lastResolvedQuery||darwenCtx.lastQuery||darwenCtx.lastTopic;
      if(company)base=darwenStripIaFAs(base);
      const resolved=clean(base+' '+raw);darwenCtx.lastQuery=raw;darwenCtx.lastResolvedQuery=resolved;return resolved;
    }
    if(topicChange){darwenCtx.lastDomain='';darwenCtx.lastTopic='';darwenCtx.lastSource='';darwenCtx.lastKind='';clearPending();}
    darwenCtx.lastQuery=raw;darwenCtx.lastResolvedQuery=raw;return raw;
  }

  // La misma fuente que usa Capacitaciones tiene prioridad para preguntas operativas concretas.
  // La coincidencia se valida por compañía y producto; nunca se toma una respuesta de otra IAFA.
  // Consultas definicionales: responder una única definición sustentada y breve,
  // incluso si no se menciona la IAFA. Las coberturas particulares mantienen su
  // propia ruta y nunca heredan una respuesta de otra compañía.
  function darbotGenericDefinition2026(q){
    if(!moduleAllowed('capacitaciones')) return '';
    const nq=norm(q);
    if(darbotDetectedIaFA(q)) return '';
    if(/\b(peas|cie.?10|manual de normas|modulo de exclusiones|excel de exclusiones|factor(?:es)?|honorarios?|tarifarios?)\b/.test(nq)) return '';
    const asksDefinition=/\b(que es|que son|que significa|que quiere decir|definicion de|definir|en que consiste|a que se refiere|significado de|explicame que es)\b/.test(nq);
    if(!asksDefinition) return '';
    // No confundir definición con una solicitud de decisión de cobertura.
    if(/\b(se cubre|esta cubiert|estan cubiert|cubre|cubren|excluid|reembolsa|cuanto paga|copago de|porcentaje de cobertura|carta de garantia para)\b/.test(nq)) return '';
    const subjectQuery=nq.replace(/\b(que es|que son|que significa|que quiere decir|definicion de|definir|en que consiste|a que se refiere|significado de|explicame que es|explicame|significa|significado|quiero saber|quiero entender|podrias explicarme)\b/g,' ');
    const words=trainingWords(subjectQuery);
    if(!words.length) return '';
    const base=Array.isArray(window.CAPACITACIONES_MAESTRO)?window.CAPACITACIONES_MAESTRO:[];
    const candidates=base.filter(r=>norm(r.iafas||r.iafa)==='todas las iafas'&&/terminologia/.test(norm(r.tema||'')))
      .map(r=>{
        const title=norm(r.pregunta||'');
        if(!/^¿?que (es|son)\b|^¿?como se define\b/i.test(title))return null;
        const subject=trainingWords(r.pregunta||'');
        if(!subject.length)return null;
        const matched=words.filter(w=>subject.some(t=>t===w||t.startsWith(w)||w.startsWith(t)));
        const coverage=matched.length/words.length;
        const precision=matched.length/subject.length;
        // No basta con una palabra incidental ni con nombres de compañías.
        if(coverage<0.8||precision<0.8)return null;
        const exact=norm(q).replace(/[¿?¡!.,;:]/g,'').trim()===title.replace(/[¿?¡!.,;:]/g,'').trim();
        return {r,score:coverage*120+precision*100+(exact?100:0)};
      }).filter(Boolean).sort((a,b)=>b.score-a.score);
    if(!candidates.length)return '';
    if(candidates.length>1&&candidates[0].score-candidates[1].score<35 && norm(candidates[0].r.respuesta)!==norm(candidates[1].r.respuesta))return '';
    const r=candidates[0].r;
    const answer=clean(r.respuesta||r.resumen||'');
    if(!answer)return '';
    const src=clean(r.fuente||'Capacitaciones IAFAS');
    const pg=clean(r.pagina||'-');
    darwenCtx.pendingTrainingQuery='';darwenCtx.pendingTrainingKind='';darwenCtx.pendingTrainingOptions=[];
    darwenCtx.lastDomain='CAPACITACION';darwenCtx.lastTopic=clean(r.pregunta||q);
    darwenCtx.lastSource=`${src} · p. ${pg}`;darwenCtx.lastKind='definicion';
    return `<p>${esc2(answer)}</p><p class="darwen-note"><b>Fuente:</b> ${esc2(src)} · p. ${esc2(pg)}</p>`;
  }

  function darbotTrainingAnswer2026(q){
    if(!moduleAllowed('capacitaciones'))return '';
    // En consultas explícitas de otra fuente, no mezclar contenidos de Capacitaciones.
    const src=norm(q);
    const explicitOther=/\b(manual de normas|segun el manual|\bpeas\b|\bcie.?10\b|listas? ab|\bfactores?\b|\bhonorarios?\b|\btarifario\b|\bexclusiones?\b|\bnotebook\b|\bdarbook\b)\b/.test(src);
    if(explicitOther && !/capacitacion|segun la capacitacion|material de capacitacion/.test(src))return '';
    const iafa=darbotDetectedIaFA(q);
    const nq=norm(q);
    if(!iafa){
      const genericHits=buildCapHits(q,8);
      if(genericHits.length && genericHits[0]._score>=190 && trainingWords(q).length>=2){
        darwenCtx.pendingTrainingQuery=q;darwenCtx.pendingTrainingKind='IAFA';darwenCtx.pendingTrainingOptions=[];
        return `<p><b>Encontré información relacionada en Capacitaciones.</b> ¿De qué IAFA necesitas la respuesta?</p><p class="darwen-note">Conservaré tu pregunta para responder cuando indiques la compañía (por ejemplo, «La Positiva»).</p>`;
      }
      return '';
    }
    const hits=buildCapHits(q,12);
    if(!hits.length){
      if(/emergenc|urgenc|carta de garantia|continuidad|continuacion|ni[nñ]o sano|siteds|copago|coaseguro|deducible|carencia|maternidad|prenatal|postnatal|accidente|sctr|soat|oncolog/i.test(norm(q)))
        return `<p><b>No encontré una regla de capacitación suficientemente específica para ${esc2(iafa.label)} con esa descripción.</b></p><p>¿Puedes precisar el beneficio o tipo de atención? No aplicaré una condición de otro producto sin sustento.</p>`;
      return '';
    }
    const best=hits[0], second=hits[1], firstScore=best._score;
    const terms=trainingWords(q);
    // Detecta la misma pregunta con la compañía intercalada (ej.: '¿Se contempla
    // psicoprofilaxis en MAPFRE?'). Sólo se activa si el núcleo no genérico coincide
    // por completo con una pregunta del maestro, dentro de la IAFA ya filtrada.
    const exactCoreHits=hits.filter(r=>{
      const subject=trainingWords(r.pregunta||'');
      return subject.length>=1 && terms.length>=1 &&
        subject.every(w=>terms.some(t=>t===w||t.startsWith(w)||w.startsWith(t))) &&
        terms.every(w=>subject.some(t=>t===w||t.startsWith(w)||w.startsWith(t)));
    });
    if(exactCoreHits.length===1 && trainingWords(exactCoreHits[0].pregunta||'').length>=1){
      const matched=exactCoreHits[0];
      const reply=clean(matched.respuesta||matched.resumen||'');
      if(reply){
        const action=clean(matched.accion||matched.decision||'');
        const source=clean(matched.fuente||'Capacitaciones IAFAS');
        const page=clean(matched.pagina||'-');
        darwenCtx.pendingTrainingQuery='';darwenCtx.pendingTrainingKind='';darwenCtx.pendingTrainingOptions=[];
        darwenCtx.lastDomain='CAPACITACION';darwenCtx.lastTopic=clean(matched.pregunta||matched.tema||q);
        darwenCtx.lastSource=`${source} · ${page}`;darwenCtx.lastKind='operativo';
        return `<p><b>${esc2(iafa.label)}${matched.producto&&norm(matched.producto)!==norm(iafa.label)?' · '+esc2(matched.producto):''}</b></p><p>${esc2(reply)}</p>${action?`<p><b>Qué hacer:</b> ${esc2(action)}</p>`:''}<p class="darwen-note"><b>Fuente:</b> ${esc2(source)} · ${esc2(page)}</p>`;
      }
    }
    // La búsqueda tolera paráfrasis, pero exige suficiente información real de la pregunta.
    if(firstScore<155 || (!terms.length && firstScore<500)){
      if(/emergenc|urgenc|carta de garantia|continuidad|continuacion|ni[nñ]o sano|siteds|copago|coaseguro|deducible|carencia|maternidad|prenatal|postnatal|accidente|sctr|soat|oncolog/i.test(norm(q)))
        return `<p><b>Encontré referencias, pero no una coincidencia suficiente para responder con seguridad para ${esc2(iafa.label)}.</b></p><p>Precisa el beneficio o tipo de atención para buscar la regla correspondiente.</p>`;
      return '';
    }
    const sameTopic=hits.filter(x=>norm(x.tema||'')===norm(best.tema||''));
    const products=[...new Set(sameTopic.map(x=>clean(x.producto||x.sub_iafa||'')).filter(Boolean))];
    const productMentioned=/\beps\b|\bseguros?\b|\bamf\b|\bsctr\b/.test(nq);
    if(!productMentioned && products.length>1 && second && firstScore-second._score<110){
      darwenCtx.pendingTrainingQuery=q;darwenCtx.pendingTrainingKind='PRODUCTO';darwenCtx.pendingTrainingOptions=products.slice(0,6);
      const choices=products.slice(0,4).map(p=>`<li>${esc2(p)}</li>`).join('');
      return `<p><b>Encontré reglas de ${esc2(iafa.label)} que dependen del producto.</b> ¿Cuál corresponde al paciente?</p><ul>${choices}</ul><p class="darwen-note">No aplicaré una condición EPS a Seguros (ni al contrario) sin confirmar el producto.</p>`;
    }
    if(second&&firstScore-second._score<35 && norm(best.pregunta)!==norm(second.pregunta)){
      darwenCtx.pendingTrainingQuery=q;darwenCtx.pendingTrainingKind='CONSULTA';darwenCtx.pendingTrainingOptions=[best.pregunta,second.pregunta];
      return `<p><b>Encontré más de una regla cercana para ${esc2(iafa.label)}.</b> ¿Te refieres a alguna de estas consultas?</p><ul><li>${esc2(best.pregunta)}</li><li>${esc2(second.pregunta)}</li></ul><p class="darwen-note">Las dos respuestas pueden tener condiciones distintas. Elige la que corresponde al caso.</p>`;
    }
    const answer=clean(best.respuesta||best.resumen||'');
    if(!answer)return '';
    const action=clean(best.accion||best.decision||'');
    const source=clean(best.fuente||'Capacitaciones IAFAS');
    const page=clean(best.pagina||'-');
    const product=clean(best.producto||best.sub_iafa||'');
    darwenCtx.pendingTrainingQuery='';darwenCtx.pendingTrainingKind='';darwenCtx.pendingTrainingOptions=[];
    darwenCtx.lastDomain='CAPACITACION';darwenCtx.lastTopic=clean(best.pregunta||best.tema||q);
    darwenCtx.lastSource=`${source} · ${page}`;darwenCtx.lastKind='operativo';
    const warning=oncologyIntent(q)?'<p class="darwen-note"><b>Importante:</b> validar la decisión oncológica con Auditoría Médica.</p>':'';
    return `<p><b>${esc2(iafa.label)}${product&&norm(product)!==norm(iafa.label)?' · '+esc2(product):''}</b></p><p>${esc2(answer)}</p>${action?`<p><b>Qué hacer:</b> ${esc2(action)}</p>`:''}<p class="darwen-note"><b>Fuente:</b> ${esc2(source)} · ${esc2(page)}</p>${warning}`;
  }
  function darwenDirectTrainingAnswer(q){
    if(!moduleAllowed('capacitaciones'))return '';
    if(oncologyIntent(q))return '<p>Para temas oncológicos consultar con Auditoría Médica.</p>';
    const nq=norm(q);
    // Rutas operativas de alta precisión: una frase completa debe ganar a coincidencias genéricas.
    if(/continuacion(?:es)? de emergencia accidental|continuidad de emergencia accidental/.test(nq)){
      const base=Array.isArray(window.CAPACITACIONES_MAESTRO)?window.CAPACITACIONES_MAESTRO:[];
      const iafa=darbotDetectedIaFA(q);
      let exact=base.filter(r=>/continuacion|continuidad/.test(norm([r.pregunta,r.aliases,r.keywords].filter(Boolean).join(' '))) && /emergencia accidental|accidente/.test(norm([r.pregunta,r.aliases,r.keywords].filter(Boolean).join(' '))));
      if(iafa){const scoped=exact.filter(r=>darbotIaFATextMatches([r.iafas,r.iafa,r.producto,r.fuente].filter(Boolean).join(' '),iafa)); if(scoped.length)exact=scoped;}
      exact.sort((a,b)=>{
        const an=norm([a.pregunta,a.aliases,a.keywords].filter(Boolean).join(' '));
        const bn=norm([b.pregunta,b.aliases,b.keywords].filter(Boolean).join(' '));
        const as=(an.includes('continuacion emergencia accidental')?5000:0)+(an.includes('continuaciones')?700:0)+(an.includes('90 dias')?400:0);
        const bs=(bn.includes('continuacion emergencia accidental')?5000:0)+(bn.includes('continuaciones')?700:0)+(bn.includes('90 dias')?400:0);
        return bs-as;
      });
      const r=exact[0];
      if(r){
        darwenCtx.lastDomain='CAPACITACION';darwenCtx.lastTopic=clean(r.pregunta||'Continuación de emergencia accidental');darwenCtx.lastSource=`${r.fuente||'Capacitaciones IAFAS'} · p. ${r.pagina||'-'}`;darwenCtx.lastKind='operativo';
        return `<p>${esc2(clean(r.respuesta||r.resumen||''))}</p>${r.accion?`<p><b>Qué hacer:</b> ${esc2(clean(r.accion))}</p>`:''}<p class="darwen-note"><b>Fuente:</b> ${esc2(r.fuente||'Capacitaciones IAFAS')} · p. ${esc2(r.pagina||'-')}</p>`;
      }
    }
    const hits=buildCapHits(q,5);
    if(!hits.length)return '';
    const best=hits[0];
    const second=hits[1];
    const score=Number(best._score||0);
    const margin=score-Number(second?second._score:0);
    const operational=/carencia|latencia|continuidad|siteds|emergencia accidental|post hospital|postoperator|post operator|niño sano|nino sano|copago|deducible|coaseguro|tiempo de espera|oncolog|postnatal|prenatal|maternidad|carta de garantia|carta garantía/.test(nq);
    // Requiere una coincidencia fuerte para evitar que la capacitación desplace Manual, PEAS o Listas AB por una palabra incidental.
    if(score<520 && !operational)return '';
    if(score<220 && operational)return '';
    if(second && margin<35 && score<900)return '';
    const answer=clean(best.respuesta||best.resumen||'');
    if(!answer)return '';
    const source=best.fuente||'Lineamientos de Convenios, Cobertura y Pertinencia Médica 2026';
    const page=best.pagina||best.pagelink||'-';
    darwenCtx.lastDomain='CAPACITACION';
    darwenCtx.lastTopic=clean(best.pregunta||best.tema||q);
    darwenCtx.lastSource=`${source} · p. ${page}`;
    darwenCtx.lastKind='operativo';
    return `<p>${esc2(answer)}</p><p class="darwen-note"><b>Fuente:</b> ${esc2(source)} · p. ${esc2(page)}</p>`;
  }

  function darbotIsComplexCase(q){
    const facets=darbotCaseFacets(q);
    const n=norm(q);
    const connectors=(n.match(/\b(pero|luego|despues|ademas|entonces|posterior|posteriormente|mientras|aunque|si|cuando|requiere|necesita|pasa|queda)\b/g)||[]).length;
    return facets.length>=2 || connectors>=2 || clean(q).length>=140;
  }

  function darbotLocalComplexAnswer(q,cards){
    const relevant=(cards||[]).filter(c=>c.type==='CAP').slice(0,5);
    if(!relevant.length)return '';
    const blocks=relevant.map(c=>{
      const lines=clean(c.text||'').split(/\s*\|\s*/).filter(Boolean);
      const fact=lines[0]||clean(c.text||'');
      return '<li><b>'+esc2(c.title)+'</b>: '+esc2(fact)+'</li>';
    }).join('');
    const sources=relevant.map(c=>esc2(c.doc)).filter((x,i,a)=>a.indexOf(x)===i).slice(0,4).join('<br>');
    return '<p><b>Encontré reglas directamente relacionadas con el caso:</b></p><ul>'+blocks+'</ul><p class="darwen-note"><b>Fuentes:</b><br>'+sources+'</p><p class="darwen-note">Darbot no encontró suficiente capacidad de síntesis externa en este equipo para unir estas reglas en una conclusión única. No usar una coincidencia ajena al caso como respuesta.</p>';
  }

  // Respuestas puntuales sobre fuentes oficiales cargadas, sin suponer cobertura.
  function darwenExclusionAnswer(q){
    if(!moduleAllowed('exclusiones'))return '';
    const n=norm(q), hits=buildExclusionHits(q,4);
    if(!hits.length)return '';
    const questionRelevant=/\b(exclu\w*|excepcion\w*|no (?:se )?cubr\w*|sin cobertura|no (?:esta |está )?cubr\w*|lista de exclusiones)\b/.test(n);
    if(!questionRelevant)return '';
    const iafa=darbotDetectedIaFA(q);
    if(!iafa)return `<p>Encontré conceptos relacionados en Exclusiones. Precisa la IAFA para contrastar su clasificación y las excepciones aplicables.</p><p class="darwen-note">La ausencia de una exclusión no confirma cobertura.</p>`;
    const rows=hits.slice(0,3).map(r=>`<li><b>${esc2(r.Concepto)}</b> — ${esc2(r['Clasificación']||'No especificada')} / ${esc2(r['Segmentación']||'No especificada')}.<br><b>Excepción:</b> ${esc2(r['Excepción de la Exclusión']||'No especificada en la fuente')}.<br><small>PDF fuente: ${esc2(r['PDF fuente']||'No especificado')}</small></li>`).join('');
    return `<p><b>Exclusiones encontradas para ${esc2(iafa.label)}:</b></p><ul>${rows}</ul><p class="darwen-note">Verifica el plan y la documentación antes de concluir si corresponde cobertura o rechazo. Estas referencias provienen del Excel de Exclusiones vigente.</p>`;
  }
  function darwenCie10Answer(q){
    if(!moduleAllowed('cie10'))return '';
    const hits=buildCie10Hits(q,3);
    if(!hits.length)return '';
    return `<p><b>Coincidencias CIE-10 MINSA:</b></p><ul>${hits.map(r=>`<li><b>${esc2(r.title)}</b><br>${esc2(r.text)}</li>`).join('')}</ul><p class="darwen-note">Fuente: catálogo CIE-10 MINSA incorporado al Hub. El código no confirma por sí mismo cobertura.</p>`;
  }
  function darwenAnswer(q){
    const conversational=darwenCtx.pendingTrainingQuery?'':darwenSmallTalk(q); if(conversational)return conversational;
    const rq=darwenResolvedQuery(q);
    const genericDefinition=darbotGenericDefinition2026(rq);if(genericDefinition)return genericDefinition;
    const training2026=darbotTrainingAnswer2026(rq);if(training2026)return training2026;
    if(oncologyIntent(q))return oncologyGuardHtml();
    const preciseCie=darwenCie10Answer(q); if(preciseCie)return preciseCie;
    const preciseExc=darwenExclusionAnswer(q); if(preciseExc)return preciseExc;
    const complex=darbotIsComplexCase(q);
    if(!complex){
      if(peasIntent(rq)){ const peasDirect=darwenDirectPeasAnswer(rq); if(peasDirect)return peasDirect; }
      // Consultas operativas específicas (accidentes, continuidad, SITEDS, etc.) deben priorizar Capacitaciones.
      if(operationalTrainingIntent(rq) && !explicitManualIntent(rq)){ const trainingDirect=darwenDirectTrainingAnswer(rq); if(trainingDirect)return trainingDirect; }
      if(manualIntent(rq)){ const smartManual=darwenSmartManualAnswer(rq); if(smartManual)return smartManual; const manualDirect=darwenDirectManualAnswer(rq); if(manualDirect)return manualDirect; }
      if(!/\b(manual de normas|segun el manual|\bpeas\b|\bcie.?10\b|listas? ab|\bfactores?\b|\bhonorarios?\b|\btarifario\b|\bexclusiones?\b)\b/.test(norm(rq))){const trainingDirect=darwenDirectTrainingAnswer(rq); if(trainingDirect)return trainingDirect;}
      if(!peasIntent(rq)){ const peasDirect=darwenDirectPeasAnswer(rq); if(peasDirect)return peasDirect; }
    }
    const analysis=darbotCollectEvidence(rq); const {intent,cards}=analysis; const best=cards[0]; const checklist=miniChecklist(intent).slice(0,4);
    const analytical=darbotAnalyticalLocalAnswer(rq,analysis); if(analytical)return analytical;
    if(complex){ const localComplex=darbotLocalComplexAnswer(rq,cards); if(localComplex)return localComplex; }
    const direct=directFactAnswer(rq,cards); if(direct)return direct;
    if(!best) return '<p>Fuente no encontrada</p>';
    return '<p>Respuesta no encontrada</p>';
  }
  async function darwenApiAnswer(q){
    const conversational=darwenCtx.pendingTrainingQuery?'':darwenSmallTalk(q); if(conversational)return conversational;
    const rq=darwenResolvedQuery(q);
    const genericDefinition=darbotGenericDefinition2026(rq);if(genericDefinition)return genericDefinition;
    const training2026=darbotTrainingAnswer2026(rq);if(training2026)return training2026;
    if(oncologyIntent(q))return oncologyGuardHtml();
    const preciseCie=darwenCie10Answer(q); if(preciseCie)return preciseCie;
    const preciseExc=darwenExclusionAnswer(q); if(preciseExc)return preciseExc;
    const complex=darbotIsComplexCase(q);
    if(!complex){
      if(peasIntent(rq)){ const peasDirect=darwenDirectPeasAnswer(rq); if(peasDirect)return peasDirect; }
      // Consultas operativas específicas (accidentes, continuidad, SITEDS, etc.) deben priorizar Capacitaciones.
      if(operationalTrainingIntent(rq) && !explicitManualIntent(rq)){ const trainingDirect=darwenDirectTrainingAnswer(rq); if(trainingDirect)return trainingDirect; }
      if(manualIntent(rq)){ const smartManual=darwenSmartManualAnswer(rq); if(smartManual)return smartManual; const manualDirect=darwenDirectManualAnswer(rq); if(manualDirect)return manualDirect; }
      if(!/\b(manual de normas|segun el manual|\bpeas\b|\bcie.?10\b|listas? ab|\bfactores?\b|\bhonorarios?\b|\btarifario\b|\bexclusiones?\b)\b/.test(norm(rq))){const trainingDirect=darwenDirectTrainingAnswer(rq); if(trainingDirect)return trainingDirect;}
      if(!peasIntent(rq)){ const peasDirect=darwenDirectPeasAnswer(rq); if(peasDirect)return peasDirect; }
    }
    const analysis=darbotCollectEvidence(rq);
    const guarded=darbotOperationalGuardrail(rq,analysis); if(guarded)return guarded;
    const {intent,cards,facets,variants}=analysis;
    const ambiguity=darbotAmbiguity(rq,cards,facets);
    if(ambiguity)return `<p><b>Necesito precisar el alcance.</b> ${esc2(ambiguity)}</p>`;
    if(!complex){ const direct=directFactAnswer(rq,cards); if(direct)return direct; }
    if(!cards.length) return '<p>Fuente no encontrada</p>';
    const evidence=cards.slice(0,14).map((c,i)=>({
      prioridad:i+1,
      tipo:c.label,
      codigo_tipo:c.type,
      titulo:c.title,
      detalle:clean(c.text||'').slice(0,1400),
      fuente:c.doc,
      enlace:c.url||'',
      score:Math.round(c.score||0)
    }));
    const token=sessionStorage.getItem('iafas_hub_api_token_v1')||'';
    const res=await fetch('/api/darwen-chat',{method:'POST',headers:{'Content-Type':'application/json','X-Session-Token':token},body:JSON.stringify({message:rq,intent:intent.label,facets,queries:variants,evidence,history:darbotRecentHistory(8),reasoning:{mode:'deliberate',crossCheck:true,maxEvidence:14,askWhenAmbiguous:true,verifyIntent:true,preferSpecificCurrentSource:true,doNotInferWithoutEvidence:true,includeSource:true}})});
    const payload=await res.json().catch(()=>({ok:false,error:'Respuesta inválida'}));
    if(!res.ok||payload.ok===false)throw new Error(payload.error||'No se pudo consultar la IA.');
    const rawAnswer=String(payload.answer||'Respuesta no encontrada').replace(/^\s*respuesta\s+directa\s*:\s*/i,'');
    const safeAnswer=esc2(rawAnswer).replace(/\n/g,'<br>');
    const evidenceCount=payload.evidenceCount||evidence.length;
    return `<p>${safeAnswer}</p>${payload.source==='openai'?`<p class="darwen-note">Darbot contrastó ${evidenceCount} fuente(s) internas del Hub para elaborar esta respuesta.</p>`:''}`;
  }
  window.openDarwenChat=function(){
    if(!moduleAllowed('miniia'))return;
    const chat=$id('darwenChat'); if(!chat)return;
    chat.classList.add('open'); if($id('darwenLauncher'))$id('darwenLauncher').classList.add('hidden');
    darwenEnsureGreeting(); setTimeout(()=>{$id('darwenInput')?.focus();},80);
  };
  window.resetDarwenChat=function(){
    darwenReplyEpoch++;
    const box=$id('darwenMessages'); if(box)box.innerHTML='';
    window.speechSynthesis?.cancel?.();
    darwenStopTalking();
    darbotConversation.turns=[];darbotConversation.lastSocial='';darbotConversation.lastUser='';darwenCtx.lastQuery='';darwenCtx.lastResolvedQuery='';darwenCtx.lastDomain='';darwenCtx.lastTopic='';darwenCtx.lastSource='';darwenCtx.lastKind='';darwenCtx.pendingTrainingQuery='';darwenCtx.pendingTrainingKind='';darwenCtx.pendingTrainingOptions=[];
    darwenEnsureGreeting();
  };
  window.minimizeDarwenChat=function(){
    const chat=$id('darwenChat'); if(chat)chat.classList.remove('open');
    if($id('darwenLauncher'))$id('darwenLauncher').classList.remove('hidden');
  };
  window.darwenQuick=function(text){
    openDarwenChat(); const input=$id('darwenInput'); if(input){input.value=text; input.focus();}
  };
  let darwenReplyQueue=Promise.resolve();
  let darwenReplyEpoch=0;
  window.sendDarwenMessage=async function(event){
    if(event)event.preventDefault();
    const input=$id('darwenInput'); const q=clean(input?.value||''); if(!q)return;
    darwenAddMessage('user',esc2(q)); darbotRemember('user',q); input.value='';
    const typing=darwenTyping();
    const epoch=darwenReplyEpoch;
    darwenReplyQueue=darwenReplyQueue.catch(()=>{}).then(async()=>{
      if(epoch!==darwenReplyEpoch){darwenRemoveTyping(typing);return;}
      let answer='';
      try{answer=await darwenApiAnswer(q);}catch(_e){
        // El motor local no debe resolver dos veces una misma aclaración.
        try{answer=darwenAnswer(q);}catch(_fallback){answer='<p>No pude procesar esta consulta. Reintenta o revisa la fuente en el módulo correspondiente.</p>';}
      }
      darwenRemoveTyping(typing);
      if(epoch!==darwenReplyEpoch)return;
      darwenAddMessage('bot',answer);darbotRemember('assistant',darwenPlainText(answer));darwenSpeak(answer);
    });
  };
  let darwenRecognition=null;
  let darwenVoiceText='';
  let darwenVoiceSilenceTimer=null;
  let darwenVoiceHardStopTimer=null;
  function darwenClearVoiceTimers(){
    clearTimeout(darwenVoiceSilenceTimer);
    clearTimeout(darwenVoiceHardStopTimer);
    darwenVoiceSilenceTimer=null;
    darwenVoiceHardStopTimer=null;
  }
  function darwenPolishTranscript(raw){
    let t=clean(raw||'');
    if(!t)return '';
    t=t.replace(/\b(signo de interrogacion|signo de interrogación)\b/gi,'?')
       .replace(/\b(signo de exclamacion|signo de exclamación)\b/gi,'!')
       .replace(/\bpunto y coma\b/gi,';')
       .replace(/\bdos puntos\b/gi,':')
       .replace(/\bcoma\b/gi,',')
       .replace(/\bpunto\b/gi,'.');
    t=t.replace(/\s+([,.;:?!])/g,'$1').replace(/([,.;:?!])(?=\S)/g,'$1 ');
    t=t.replace(/\s+(pero|aunque|sin embargo)\s+/gi,', $1 ')
       .replace(/\s+(ademas|además|entonces|luego|despues|después)\s+/gi,'. $1, ');
    t=t.replace(/\s{2,}/g,' ').trim();
    const n=norm(t);
    const looksQuestion=/^(que|qué|como|cómo|cuando|cuándo|donde|dónde|cual|cuál|cuanto|cuánto|por que|por qué|si|necesita|requiere|debo|puedo|tengo que)\b/.test(n)
      || /\b(que debo|qué debo|que hago|qué hago|necesita|requiere|se cubre|esta cubierto|está cubierto|que diagnostico|qué diagnostico)\b/.test(n);
    if(looksQuestion && !/[?]$/.test(t)) t='¿'+t.replace(/^¿/,'').replace(/[.]$/,'')+'?';
    t=t.replace(/^([a-záéíóúñ])/i,m=>m.toUpperCase())
       .replace(/([.!?]\s+)([a-záéíóúñ])/gi,(_m,a,b)=>a+b.toUpperCase());
    return t;
  }

  window.toggleDarwenVoice=function(){
    openDarwenChat();
    darwenEnsureVoiceStage();
    const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
    const input=$id('darwenInput');
    if(!SpeechRecognition){darwenAddMessage('bot','<p>La opción de voz depende del navegador. Usa Google Chrome o Microsoft Edge, abre el portal con el servidor local y permite acceso al micrófono.</p>');return;}
    if(darwenRecognition){darwenClearVoiceTimers();darwenRecognition.stop();darwenRecognition=null;document.body.classList.remove('darwen-listening');darwenVoiceStatus('Escucha detenida.');return;}
    darwenVoiceText='';
    darwenRecognition=new SpeechRecognition();
    darwenRecognition.lang=(navigator.language&&navigator.language.toLowerCase().startsWith('es'))?navigator.language:'es-PE';
    darwenRecognition.interimResults=true;
    darwenRecognition.continuous=false;
    darwenRecognition.maxAlternatives=1;
    darwenRecognition.onstart=()=>{
      document.body.classList.add('darwen-listening');
      darwenVoiceStatus('Micrófono activo. Habla ahora.');
      darwenVoiceHardStopTimer=setTimeout(()=>{try{darwenRecognition?.stop();}catch(_e){}},10000);
    };
    darwenRecognition.onaudiostart=()=>darwenVoiceStatus('Audio detectado. Sigue hablando.');
    darwenRecognition.onspeechstart=()=>darwenVoiceStatus('Voz detectada. Te escucho...');
    darwenRecognition.onspeechend=()=>darwenVoiceStatus('Procesando lo que dijiste...');
    darwenRecognition.onresult=e=>{
      let transcript='';
      for(let i=e.resultIndex||0;i<e.results.length;i++) transcript+=' '+(e.results[i]?.[0]?.transcript||'');
      transcript=clean(transcript);
      if(transcript){
        darwenVoiceText=transcript;
        const preview=darwenPolishTranscript(transcript);
        if(input){input.value=preview; input.focus();}
        darwenVoiceStatus('Te escuché: '+preview);
        clearTimeout(darwenVoiceSilenceTimer);
        darwenVoiceSilenceTimer=setTimeout(()=>{try{darwenRecognition?.stop();}catch(_e){}},1400);
      }
    };
    darwenRecognition.onerror=e=>{
      darwenClearVoiceTimers();
      document.body.classList.remove('darwen-listening');
      const code=e?.error||'desconocido';
      const reason=code==='not-allowed'||code==='service-not-allowed'
        ?'No tengo permiso para usar el micrófono. Actívalo en el navegador y vuelve a intentar.'
        :code==='no-speech'
          ?'No detecté voz. Pulsa el micrófono y habla después de ver "Micrófono activo".'
          :`No pude tomar el audio con claridad. Error del navegador: ${code}.`;
      darwenAddMessage('bot',`<p>${esc2(reason)}</p>`);
      darwenVoiceStatus(reason);
    };
    darwenRecognition.onend=()=>{
      darwenClearVoiceTimers();
      darwenRecognition=null;
      document.body.classList.remove('darwen-listening');
      const text=darwenPolishTranscript(input?.value||darwenVoiceText);
      if(text){
        if(input)input.value=text;
        darwenVoiceStatus('Consulta interpretada y enviada.');
        setTimeout(()=>window.sendDarwenMessage(),80);
      }else{
        darwenVoiceStatus('No detecté voz. Toca el micrófono e intenta otra vez.');
      }
    };
    try{darwenRecognition.start();}
    catch(_e){darwenClearVoiceTimers();document.body.classList.remove('darwen-listening');darwenRecognition=null;darwenVoiceStatus('No pude iniciar el micrófono. Cierra y vuelve a abrir el chat.');}
  };
  window.toggleDarwenSpeech=function(){
    openDarwenChat();
    darwenEnsureVoiceStage();
    darwenSpeechEnabled=!darwenSpeechEnabled;
    document.body.classList.toggle('darwen-voice-mode',darwenSpeechEnabled);
    document.body.classList.toggle('darwen-speech-on',darwenSpeechEnabled);
    if(!darwenSpeechEnabled){window.speechSynthesis?.cancel?.();darwenStopTalking();darwenVoiceStatus('Voz desactivada.');}
    else{
      const msg=darwenGreeting();
      if(!darwenVoiceGreetingDone){
        darwenVoiceGreetingDone=true;
        const box=$id('darwenMessages');
        if(!box?.children?.length) darwenAddMessage('bot',msg);
      }
      darwenSpeak(msg);
    }
  };
  document.addEventListener('keydown',e=>{
    if(e.key==='Enter' && !e.shiftKey && e.target && e.target.id==='darwenInput'){e.preventDefault(); window.sendDarwenMessage(e);}
  });
  window.syncVersion=function(){ const el=document.querySelector('.app-version'); if(el)el.textContent='IAFAS HUB v4.2.146 · CAPACITACIONES READABILITY · 24 SEP 2026'; };
  setTimeout(()=>{try{window.syncVersion();}catch(e){}},50);
})();
