(function(){
  const $=id=>document.getElementById(id);

  function cleanSearchInputs(){
    document.querySelectorAll('input.main-search,.v5-wide-search input,.v5-search-box input,.manual-query-row input,.cap136-search-row input').forEach(input=>{
      input.setAttribute('autocomplete','off');
      input.setAttribute('autocapitalize','off');
      input.setAttribute('spellcheck','false');
    });
  }

  function enforcePeasTitle(){
    const h=document.querySelector('#peas .titleblock h2,#peas .search-topbar .titleblock h2');
    if(!h)return;
    const wanted='PEAS';
    if(!h.textContent.trim().startsWith(wanted) || /Buscador por condición asegurable/i.test(h.textContent)){
      h.innerHTML='PEAS <span class="v59-peas-sub">(Plan Esencial de Aseguramiento en Salud)</span>';
    }
  }

  function profileName(){
    try{
      const u=window.sessionUser;
      if(u){
        const value=u.displayName||u.name||'Usuario';
        const el=$('v5UserName');if(el)el.textContent=String(u.name||'').toLowerCase()==='dcolan'?'Darwen Colán':value;
      }
    }catch(_e){}
  }

  function observePeas(){
    const sec=$('peas');
    if(!sec)return;
    new MutationObserver(()=>{enforcePeasTitle();cleanSearchInputs();}).observe(sec,{childList:true,subtree:true});
  }

  function init(){
    cleanSearchInputs();enforcePeasTitle();profileName();observePeas();
    setInterval(profileName,1200);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
