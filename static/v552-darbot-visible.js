/* v5.52: mount Darbot outside scroll/transform containers; synchronize session visibility. */
(function(){
  'use strict';
  const getLauncher=()=>document.getElementById('darwenLauncher');
  const getPanel=()=>document.getElementById('darwenChat');
  function authorized(){
    if(!((typeof sessionUser!=='undefined'&&sessionUser)||window.sessionUser))return false;
    try {return typeof window.canPage!=='function'||Boolean(window.canPage('miniia'));}
    catch(e){return false;}
  }
  function sync(){
    const launcher=getLauncher(),panel=getPanel();
    if(launcher&&launcher.parentNode!==document.body)document.body.appendChild(launcher);
    if(panel&&panel.parentNode!==document.body)document.body.appendChild(panel);
    const ok=authorized();
    document.body.dataset.darbotSession=ok?'active':'inactive';
    if(!ok){
      if(launcher){launcher.hidden=true;launcher.classList.add('hidden');launcher.setAttribute('aria-hidden','true');}
      if(panel)panel.classList.remove('open');
      return;
    }
    if(launcher){
      launcher.removeAttribute('data-module');
      launcher.hidden=false;
      launcher.classList.remove('v517-hidden');
      launcher.removeAttribute('aria-hidden');
      if(!panel?.classList.contains('open'))launcher.classList.remove('hidden');
    }
  }
  const openPrevious=window.openDarwenChat;
  window.openDarwenChat=function(){
    sync();if(!authorized())return;
    const guide=document.getElementById('guideOverlay');
    if(guide&&!guide.classList.contains('app-hidden')){
      try{window.closeGuide?.(true)}catch(_){guide.classList.add('app-hidden')}
    }
    try{if(typeof openPrevious==='function')openPrevious()}catch(e){console.error('Darbot engine:',e)}
    const panel=getPanel(),launcher=getLauncher();
    if(panel)panel.classList.add('open');
    if(launcher)launcher.classList.add('hidden');
    const msg=document.getElementById('darwenMessages');
    if(msg&&!msg.children.length)msg.innerHTML='<div class="darwen-msg bot"><div>Hola, soy Darbot. ¿Qué deseas consultar en las fuentes del Hub?</div></div>';
    document.getElementById('darwenInput')?.focus();
  };
  const minimizePrevious=window.minimizeDarwenChat;
  window.minimizeDarwenChat=function(){
    try{minimizePrevious?.()}catch(e){console.error('Darbot minimize:',e)}
    getPanel()?.classList.remove('open');getLauncher()?.classList.remove('hidden');sync();
  };
  for(const name of ['login','restoreSession','applyAccess','logout']){
    const previous=window[name];
    if(typeof previous==='function')window[name]=function(){
      const ret=previous.apply(this,arguments);
      sync();queueMicrotask(sync);
      return ret;
    };
  }
  document.addEventListener('DOMContentLoaded',sync);
  if(document.readyState!=='loading')sync();
  window.syncDarbotLauncher=sync;
})();
