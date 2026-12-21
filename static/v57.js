(function(){
  const $=id=>document.getElementById(id);
  function esc(s){return String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));}

  // Real moving EKG dot following the path.
  function enhanceEkg(){
    const svg=document.querySelector('.v55-home-ekg svg'); if(!svg||svg.querySelector('.v57-ekg-dot'))return;
    const track=svg.querySelector('.track'); if(!track)return; track.id='v57EkgPath';
    const ns='http://www.w3.org/2000/svg';
    const dot=document.createElementNS(ns,'circle');dot.setAttribute('r','5');dot.setAttribute('class','v57-ekg-dot');
    const motion=document.createElementNS(ns,'animateMotion');motion.setAttribute('dur','4.8s');motion.setAttribute('repeatCount','indefinite');motion.setAttribute('rotate','auto');
    const mpath=document.createElementNS(ns,'mpath');mpath.setAttributeNS('http://www.w3.org/1999/xlink','href','#v57EkgPath');mpath.setAttribute('href','#v57EkgPath');
    motion.appendChild(mpath);dot.appendChild(motion);svg.appendChild(dot);
  }

  // AB quick decision: actual current values, not static prose only.
  function ensureAbQuick(){
    const side=document.querySelector('#buscador .v5-side-note');
    if(!side)return;
    side.querySelectorAll('.v57-quick-grid').forEach(el=>el.remove());
  }
  function syncAbQuick(){
    const pairs=[['v57QuickCoverage','c'],['v57QuickCg','cg'],['v57QuickCond','conditionsState'],['v57QuickExc','exceptionsState']];
    pairs.forEach(([to,from])=>{const a=$(to),b=$(from);if(a&&b)a.textContent=(b.textContent||'-').trim()||'-';});
  }
  ['c','cg','conditionsState','exceptionsState'].forEach(id=>{const el=$(id);if(el)new MutationObserver(syncAbQuick).observe(el,{childList:true,subtree:true,characterData:true});});

  // Re-present legacy AB secondary results as clean cards; hidden table remains functional.
  function buildAbCards(){
    const details=document.querySelector('#buscador .v5-secondary-results');const tb=$('tb');if(!details||!tb)return;
    let host=details.querySelector('.v57-ab-other');if(!host){host=document.createElement('div');host.className='v57-ab-other';details.appendChild(host);}
    const rows=[...tb.querySelectorAll('tr[data-i]')];
    host.innerHTML=rows.slice(0,18).map((tr,idx)=>{
      const cells=tr.querySelectorAll('td');const id=cells[0]?.innerText.trim()||'';const list=cells[1]?.innerText.trim()||'';const tech=cells[2]?.querySelector('.tech')?.innerText.trim()||cells[2]?.innerText.trim()||'';const subs=[...cells[2]?.querySelectorAll('.sub')||[]].map(x=>x.innerText.trim()).filter(Boolean);const state=cells[3]?.innerText.trim()||'';
      return `<button class="v57-ab-card" data-row="${idx}"><div class="meta"><span>${esc(id)}</span><span>${esc(list)}</span><span>${esc(state)}</span></div><h4>${esc(tech)}</h4><p>${esc(subs.join(' · '))}</p></button>`;
    }).join('');
    host.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>rows[i]?.click());
  }
  const tb=$('tb');if(tb)new MutationObserver(buildAbCards).observe(tb,{childList:true,subtree:true});

  // Exclusion decision rewritten into the v5 editorial card.
  window.renderExclusionDecision=function(r){
    const host=$('excDecision'); if(!host)return;
    if(!r){host.innerHTML='<div class="empty-state">No encontré coincidencias. Prueba con otra palabra clave, IAFA o tecnología.</div>';window.renderExclusionSide?.(null);return;}
    const tags=String(r.keywords||'').split(/\s+/).filter(Boolean).slice(0,10);
    host.innerHTML=`<span class="v57-exc-eyebrow">Alerta de exclusión</span><h3 class="v57-exc-title">${esc(r.grupo)}</h3><p class="v57-exc-summary">${esc(r.resumen)}</p><div class="v57-exc-rule"><span>Regla práctica</span><p>${esc(r.regla)}</p></div><div class="v57-exc-tags">${tags.map(x=>`<span>${esc(x)}</span>`).join('')}</div>`;
    window.renderExclusionSide?.(r);
  };

  // Factors: keep source table hidden; generate compact evidence cards.
  function buildFactorCards(){
    const details=document.querySelector('#factores .v55-secondary');const body=$('factorTableBody');if(!details||!body)return;
    let host=details.querySelector('.v57-factor-cards');if(!host){host=document.createElement('div');host.className='v57-factor-cards';details.appendChild(host);}
    const rows=[...body.querySelectorAll('tr')];
    host.innerHTML=rows.map(tr=>{const td=tr.querySelectorAll('td');return `<article class="v57-factor-card"><div class="head"><h4>${esc(td[0]?.innerText.split('\n')[0]||'-')}</h4><span class="state">${esc(td[3]?.innerText||'-')}</span></div><p>${esc(td[1]?.innerText.replace(/\n/g,' · ')||'-')} · ${esc(td[2]?.innerText.replace(/\n/g,' · ')||'-')}</p><div class="v57-factor-values"><span>Honorario <b>${esc(td[4]?.innerText||'-')}</b></span><span>Servicios <b>${esc(td[5]?.innerText||'-')}</b></span></div></article>`}).join('');
  }
  const fbody=$('factorTableBody');if(fbody)new MutationObserver(buildFactorCards).observe(fbody,{childList:true,subtree:true});

  // Honorarios: replace native IAFA select visual with an in-brand slicer, preserving original select logic.
  function buildIaFASlicer(){
    const select=$('honIaFA');if(!select||document.querySelector('.v57-iafa-slicer'))return;
    const host=document.createElement('div');host.className='v57-iafa-slicer';
    [...select.options].filter(o=>o.value).forEach(o=>{const b=document.createElement('button');b.type='button';b.textContent=({'mapfre':'Mapfre','rimac':'Rímac','rímac':'Rímac','pacifico':'Pacífico','pacífico':'Pacífico','la positiva':'La Positiva','positiva':'La Positiva','sanitas':'Sanitas','garantía de salud':'Garantía de Salud','garantia de salud':'Garantía de Salud'}[String(o.textContent||'').trim().toLocaleLowerCase('es-PE')]||o.textContent);b.dataset.value=o.value;b.onclick=()=>{select.value=o.value;host.querySelectorAll('button').forEach(x=>x.classList.toggle('active',x===b));select.dispatchEvent(new Event('change',{bubbles:true}));};host.appendChild(b)});
    select.insertAdjacentElement('afterend',host);
    select.addEventListener('change',()=>host.querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.value===select.value)));
  }

  // Manual: change count to subtle text after searches, keeping logic intact.
  function polishManual(){const c=$('manualCount');if(c)c.title='Cantidad de coincidencias encontradas';}

  function init(){enhanceEkg();ensureAbQuick();buildAbCards();buildFactorCards();buildIaFASlicer();polishManual();}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
