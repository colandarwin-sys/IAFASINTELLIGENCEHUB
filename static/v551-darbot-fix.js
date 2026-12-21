/* v5.51 Darbot integration guard: preserves the existing answer engine. */
(function(){
  'use strict';
  function allowed(){
    try{return Boolean((typeof sessionUser!=='undefined'&&sessionUser)||window.sessionUser) && (typeof window.canPage!=='function'||window.canPage('miniia'));}
    catch(_){return Boolean((typeof sessionUser!=='undefined'&&sessionUser)||window.sessionUser);}
  }
  function closeWelcome(){
    const guide=document.getElementById('guideOverlay');
    if(guide && !guide.classList.contains('app-hidden')){
      if(typeof window.closeGuide==='function')window.closeGuide(true);
      else {guide.classList.add('app-hidden');document.body.classList.remove('guide-focus');}
    }
  }
  // Supports the original chat implementation; if the source engine throws,
  // keep the window accessible and visibly report the limitation.
  function openAssistant(){
    if(!allowed())return;
    closeWelcome();
    const panel=document.getElementById('darwenChat');
    const launcher=document.getElementById('darwenLauncher');
    if(!panel)return;
    try {
      if(typeof originalOpen==='function')originalOpen();
    }catch(error){console.error('Darbot initialization:',error);}
    panel.classList.add('open');
    if(launcher)launcher.classList.add('hidden');
    const messages=document.getElementById('darwenMessages');
    if(messages && !messages.children.length){
      messages.innerHTML='<div class="darwen-msg bot"><div>Hola. Soy Darbot. Escribe tu consulta sobre las fuentes disponibles del Hub.</div></div>';
    }
    document.getElementById('darwenInput')?.focus();
  }
  const originalOpen=typeof window.openDarwenChat==='function'?window.openDarwenChat:null;
  window.openDarwenChat=openAssistant;
  const originalMinimize=typeof window.minimizeDarwenChat==='function'?window.minimizeDarwenChat:null;
  window.minimizeDarwenChat=function(){
    try{originalMinimize?.();}catch(e){console.error('Darbot minimize:',e);}
    document.getElementById('darwenChat')?.classList.remove('open');
    document.getElementById('darwenLauncher')?.classList.remove('hidden');
  };
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape' && document.getElementById('darwenChat')?.classList.contains('open'))window.minimizeDarwenChat();
  });
})();
