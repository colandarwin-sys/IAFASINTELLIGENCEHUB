(function(){
  const allowed=id=>{try{return typeof window.canPage==='function'&&window.canPage(id)}catch(e){return false}};
  const groupVisible=el=>String(el?.dataset?.accessGroup||'').split(',').map(x=>x.trim()).filter(Boolean).some(allowed);
  function setHidden(el,hidden){if(!el)return;el.hidden=!!hidden;el.classList.toggle('v517-hidden',!!hidden)}
  function apply(){
    if(!window.sessionUser)return;
    const display=sessionUser.displayName||sessionUser.name||'Usuario';
    const name=document.getElementById('v517UserName');if(name)name.textContent=display;
    const oldName=document.getElementById('v5UserName');if(oldName)oldName.textContent=display;
    document.querySelectorAll('[data-module]').forEach(el=>setHidden(el,!allowed(el.dataset.module)));
    document.querySelectorAll('[data-access-group]').forEach(el=>setHidden(el,!groupVisible(el)));
    document.querySelectorAll('.v516-menu-slot').forEach(slot=>{
      const pop=slot.querySelector('.v5-pop'); if(!pop)return;
      const visible=[...pop.children].some(x=>!x.hidden&&!x.classList.contains('v517-hidden'));
      if(slot.dataset.accessGroup)setHidden(slot,!visible);
    });
    const launcher=document.getElementById('darwenLauncher');setHidden(launcher,!allowed('miniia'));
    const chat=document.getElementById('darwenChat');if(chat&&!allowed('miniia'))chat.classList.remove('open');
    // Hide guide rows and welcome tiles that correspond to unavailable modules.
    document.querySelectorAll('.guide-steps [data-module],.guide-steps [data-access-group],.welcome-modules [data-module]').forEach(el=>{
      if(el.dataset.module)setHidden(el,!allowed(el.dataset.module));
      else setHidden(el,!groupVisible(el));
    });
    // Never leave user on a page whose permission was removed.
    const shown=document.querySelector('.page.show');
    if(shown&&shown.id&&typeof window.MODULES!=='undefined'&&MODULES[shown.id]&&!allowed(shown.id)){
      const fallback=['inicio','buscador','capacitaciones','honorarios','manual','peas'].find(allowed);
      if(fallback&&typeof window.goV5==='function')window.goV5(fallback);
    }
  }
  window.applyV517Access=apply;
  document.addEventListener('DOMContentLoaded',()=>setTimeout(apply,80));
  const oldLogin=window.login;if(typeof oldLogin==='function')window.login=function(e){const r=oldLogin.apply(this,arguments);setTimeout(apply,40);return r};
  const oldRestore=window.restoreSession;if(typeof oldRestore==='function')window.restoreSession=function(){const r=oldRestore.apply(this,arguments);setTimeout(apply,40);return r};
  // Guard menu opening itself if a whole group is unavailable.
  const oldToggle=window.toggleV5Menu;if(typeof oldToggle==='function')window.toggleV5Menu=function(id,e){const pop=document.getElementById(id);const slot=pop?.closest('.v516-slot');if(slot?.dataset.accessGroup&&!groupVisible(slot))return;if(slot?.dataset.module&&!allowed(slot.dataset.module))return;return oldToggle.apply(this,arguments)};
})();