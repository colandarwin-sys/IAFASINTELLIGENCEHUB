(function(){
  const E=s=>String(s??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
  window.manualCard=function(r,i){
    const body=(typeof manualBody==='function'?manualBody(r):(r.text||'')).replace(/\s+/g,' ').trim();
    return `<article class="v526-result-item manual-result" onclick="manualDetail(${i})"><div class="v526-result-meta"><span class="v526-page-badge">p. ${E(r.page)}</span><span class="v526-kind-badge">${E(typeof manualKind==='function'?manualKind(r):'Manual')}</span></div><h4>${E(typeof manualTitle==='function'?manualTitle(r):(r.heading||'Norma'))}</h4><p>${E(body)}</p></article>`;
  };
  window.manualDetail=function(i){
    const r=manualCurrent&&manualCurrent[i]; if(!r)return;
    const title=typeof manualTitle==='function'?manualTitle(r):(r.heading||'Norma');
    const body=typeof manualBody==='function'?manualBody(r):(r.text||'');
    const kind=typeof manualKind==='function'?manualKind(r):'Manual';
    const cite=typeof manualCitation==='function'?manualCitation(r):`${kind} · p. ${r.page}`;
    const tags=String(r.keywords||'').split(',').map(x=>x.trim()).filter(Boolean).slice(0,8);
    const el=document.getElementById('manualAnswer'); if(!el)return;
    el.innerHTML=`<div class="v526-answer-head"><div><div class="eyebrow">NORMA ENCONTRADA</div><h3>${E(title)}</h3></div><a class="v526-source-link" href="static/docs/manual-normas-facturacion.pdf#page=${E(r.page)}" target="_blank" rel="noopener">Abrir página ${E(r.page)}</a></div><div class="v526-answer-body"><div class="v526-quote">${E(body)}</div>${tags.length?`<div class="v526-keywords">${tags.map(x=>`<span>${E(x)}</span>`).join('')}</div>`:''}<div class="v526-source-foot"><span>Fuente · ${E(cite)}</span><span>Manual de Normas de Facturación</span></div></div>`;
    document.querySelectorAll('#manualResults .v526-result-item').forEach((x,idx)=>x.classList.toggle('sel',idx===i));
  };
  window.renderManual=function(){
    const list=document.getElementById('manualResults'); if(!list)return;
    const q=(document.getElementById('manual_q')?.value||'').trim();
    manualCurrent=typeof filteredManual==='function'?filteredManual():[];
    const count=document.getElementById('manualCount'); if(count)count.textContent=`${manualCurrent.length} resultados`;
    if(!q){list.innerHTML='';document.getElementById('manualAnswer').innerHTML='<div class="v526-empty"><span>MANUAL</span><h3>Busca una norma para comenzar</h3><p>La respuesta principal aparecerá aquí con su página y referencia de origen.</p></div>';return;}
    if(!manualCurrent.length){list.innerHTML='';document.getElementById('manualAnswer').innerHTML='<div class="v526-empty"><span>SIN COINCIDENCIAS</span><h3>No encontramos una norma relacionada</h3><p>Prueba con una palabra más específica o con menos términos.</p></div>';return;}
    list.innerHTML=manualCurrent.slice(0,28).map(window.manualCard).join('');
    window.manualDetail(0);
  };
  window.peasCard=function(r,i){
    let subtitle='';
    if(r.type==='COND') subtitle=(r.cie10||[]).slice(0,4).join(' · ')||'Condición asegurable';
    else if(r.type==='PROC') subtitle=[r.code,r.condition].filter(Boolean).join(' · ');
    else subtitle=(r.text||'').replace(/\s+/g,' ').slice(0,110);
    return `<article class="v526-result-item peas-result" onclick="peasDetail(${i})"><div class="v526-result-meta"><span class="v526-page-badge">p. ${E(r.page)}</span><span class="v526-kind-badge">${E(typeof peasKindLabel==='function'?peasKindLabel(r.type):r.type)}</span></div><h4>${E(r.heading)}</h4><p>${E(subtitle)}</p></article>`;
  };
  function procRows(rows){
    const shown=(rows||[]).slice(0,18);
    if(!shown.length)return '<div class="v526-field"><div class="v526-field-label">Prestaciones asociadas</div><div class="v526-field-value">No se encontraron prestaciones tabulares relacionadas.</div></div>';
    return `<div class="v526-proc-list"><div class="v526-proc-head"><h4>Prestaciones asociadas</h4><span>${rows.length} registros relacionados</span></div>${shown.map(p=>`<div class="v526-proc-row"><div class="code">${E(p.code||'—')}</div><div class="den">${E(p.denomination||'')}</div><div class="ctx">${E((p.context||'').slice(0,180))}</div></div>`).join('')}${rows.length>shown.length?`<div class="v526-show-more">Mostrando ${shown.length} de ${rows.length} prestaciones</div>`:''}</div>`;
  }
  window.peasDetail=function(i){
    const r=peasCurrent&&peasCurrent[i]; if(!r)return;
    const el=document.getElementById('peasAnswer'); if(!el)return;
    let body='';let decision='Incluida en PEAS';
    if(r.type==='COND'){
      const rows=r.related||((typeof peasRelatedProcedures==='function'&&r.raw)?peasRelatedProcedures(r.raw,document.getElementById('peas_q')?.value||''):[]);
      body=`<div class="v526-peas-hero"><div class="v526-peas-main"><div class="v526-field"><div class="v526-field-label">Condición asegurable</div><div class="v526-field-value">${E(r.heading)}</div></div><div class="v526-field"><div class="v526-field-label">Definición oficial</div><div class="v526-field-value">${E(r.text||'El PEAS registra esta condición asegurable.')}</div></div>${(r.cie10&&r.cie10.length)?`<div class="v526-field"><div class="v526-field-label">CIE-10 relacionados</div><div class="v526-cie-wrap">${r.cie10.map(x=>`<span class="v526-cie">${E(x)}</span>`).join('')}</div></div>`:''}${procRows(rows)}</div><aside class="v526-decision-card"><div class="eyebrow">DECISIÓN RÁPIDA</div><strong>${E(decision)}</strong><p>Validar precisiones, prestaciones y sustento técnico antes de comunicar la decisión.</p></aside></div>`;
    } else if(r.type==='PROC'){
      decision='Prestación relacionada';
      const cond=(window.peasConditions||[]).find(c=>typeof peasConditionKey==='function'&&peasConditionKey(c.title)===peasConditionKey(r.condition));
      const rows=cond&&typeof peasRelatedProcedures==='function'?peasRelatedProcedures(cond,document.getElementById('peas_q')?.value||r.code):[];
      body=`<div class="v526-peas-hero"><div class="v526-peas-main"><div class="v526-field"><div class="v526-field-label">Condición asegurable</div><div class="v526-field-value">${E(r.condition)}</div></div><div class="v526-field"><div class="v526-field-label">Código</div><div class="v526-field-value" style="color:#159FE6;font-weight:650">${E(r.code)}</div></div><div class="v526-field"><div class="v526-field-label">Prestación / procedimiento</div><div class="v526-field-value">${E(r.denomination)}</div></div><div class="v526-field"><div class="v526-field-label">Precisión / sustento</div><div class="v526-field-value">${E(r.text||'')}</div></div>${procRows(rows)}</div><aside class="v526-decision-card"><div class="eyebrow">DECISIÓN RÁPIDA</div><strong>${E(decision)}</strong><p>La prestación se muestra dentro del contexto de su condición asegurable y fuente PEAS.</p></aside></div>`;
    } else {
      decision='Texto fuente';
      body=`<div class="v526-peas-hero"><div class="v526-peas-main"><div class="v526-field"><div class="v526-field-label">Texto PEAS</div><div class="v526-field-value">${E(r.text||'')}</div></div></div><aside class="v526-decision-card"><div class="eyebrow">FUENTE</div><strong>${E(decision)}</strong><p>Revisar la página original para mantener el contexto documental.</p></aside></div>`;
    }
    el.innerHTML=`<div class="v526-answer-head"><div><div class="eyebrow">${E(typeof peasKindLabel==='function'?peasKindLabel(r.type):'PEAS')}</div><h3>${E(r.heading)}</h3></div><a class="v526-source-link" href="${window.PEAS_DOCUMENT_URL}#page=${E(r.page)}" target="_blank" rel="noopener">Abrir página ${E(r.page)}</a></div><div class="v526-answer-body">${body}<div class="v526-source-foot"><span>Fuente · PEAS · p. ${E(r.page)}</span><span>${E(r.chapter||'')}</span></div></div>`;
    document.querySelectorAll('#peasResults .v526-result-item').forEach((x,idx)=>x.classList.toggle('sel',idx===i));
  };
  window.renderPeas=function(){
    const list=document.getElementById('peasResults'); if(!list)return;
    peasCurrent=typeof filteredPeas==='function'?filteredPeas():[];
    const count=document.getElementById('peasCount'); if(count)count.textContent=`${peasCurrent.length} resultados`;
    const q=(document.getElementById('peas_q')?.value||'').trim();
    if(!q){list.innerHTML='';document.getElementById('peasAnswer').innerHTML='<div class="v526-empty"><span>PEAS</span><h3>Consulta una condición o prestación</h3><p>El resultado mostrará definición, CIE-10, prestaciones asociadas y fuente documental.</p></div>';return;}
    if(!peasCurrent.length){list.innerHTML='';document.getElementById('peasAnswer').innerHTML='<div class="v526-empty"><span>SIN COINCIDENCIAS</span><h3>No encontramos una coincidencia PEAS</h3><p>Prueba con un CIE-10, diagnóstico, procedimiento o un término más corto.</p></div>';return;}
    list.innerHTML=peasCurrent.slice(0,32).map(window.peasCard).join('');
    window.peasDetail(0);
  };
  window.clearPeasSearch=function(){const q=document.getElementById('peas_q');if(q)q.value='';activePeasType='ALL';document.querySelectorAll('#peas .v526-filter-row button').forEach((b,i)=>b.classList.toggle('active',i===0));window.renderPeas();};
})();
