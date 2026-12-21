(function(){
  const $=id=>document.getElementById(id);

  function displayName(){
    try{
      if(typeof sessionUser!=='undefined' && sessionUser){
        if(String(sessionUser.name||'').toLowerCase()==='dcolan') return 'Darwen Colán';
        return sessionUser.displayName||sessionUser.name||'Usuario';
      }
    }catch(_e){}
    return 'Usuario';
  }

  function syncUserMenu(){
    const n=$('v517UserName'); if(n)n.textContent=displayName();
    const legacy=$('userName'); if(legacy)legacy.textContent=displayName();
  }

  function rebuildAbCards(){
    const details=document.querySelector('#buscador .v5-secondary-results');
    const tb=$('tb'); if(!details||!tb)return;
    let host=details.querySelector('.v57-ab-other');
    if(!host){host=document.createElement('div');host.className='v57-ab-other';details.appendChild(host);}
    const rows=[...tb.querySelectorAll('tr[data-i]')];
    if(!rows.length){host.innerHTML='';return;}
    host.innerHTML=rows.slice(0,24).map((tr,i)=>{
      const td=tr.querySelectorAll('td');
      const id=(td[0]?.innerText||'').trim();
      const list=(td[1]?.innerText||'').trim();
      const tech=(td[2]?.querySelector('.tech')?.innerText||td[2]?.innerText||'').trim();
      const subs=[...td[2]?.querySelectorAll('.sub')||[]].map(x=>x.innerText.trim()).filter(Boolean);
      const state=(td[3]?.innerText||'').trim();
      const esc=s=>String(s||'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
      return `<button type="button" class="v57-ab-card" data-v58-row="${i}"><div class="meta"><span>${esc(id)}</span><span>${esc(list)}</span><span>${esc(state)}</span></div><h4>${esc(tech)}</h4><p>${esc(subs.join(' · '))}</p></button>`;
    }).join('');
    host.querySelectorAll('[data-v58-row]').forEach((b,i)=>b.addEventListener('click',()=>rows[i]?.click()));
  }

  function syncQuickDecision(){
    const map=[['v57QuickCoverage','c'],['v57QuickCg','cg'],['v57QuickCond','conditionsState'],['v57QuickExc','exceptionsState']];
    for(const [to,from] of map){const a=$(to),b=$(from);if(a&&b)a.textContent=(b.textContent||'-').trim()||'-';}
  }

  function normalizeButtons(){
    document.querySelectorAll('#manual .manual-query-row button,#peas .manual-query-row button,#capacitaciones .cap136-search-row button').forEach(b=>b.classList.add('v58-primary'));
  }

  function titleConsistency(){
    const peasTitle=document.querySelector('#peas .titleblock h2');
    if(peasTitle && !peasTitle.dataset.v58){
      peasTitle.dataset.v58='1';
      peasTitle.innerHTML='PEAS <span class="v58-title-sub">(Plan Esencial de Aseguramiento en Salud)</span>';
    }
  }

  function initObservers(){
    const tb=$('tb'); if(tb)new MutationObserver(()=>setTimeout(rebuildAbCards,0)).observe(tb,{childList:true,subtree:true,characterData:true});
    ['c','cg','conditionsState','exceptionsState'].forEach(id=>{const el=$(id);if(el)new MutationObserver(syncQuickDecision).observe(el,{childList:true,subtree:true,characterData:true,attributes:true});});
  }

  function init(){
    syncUserMenu();normalizeButtons();titleConsistency();rebuildAbCards();syncQuickDecision();initObservers();
    setInterval(syncUserMenu,900);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
