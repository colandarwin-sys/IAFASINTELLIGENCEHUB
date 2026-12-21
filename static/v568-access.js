function hubGoFirst(modules){const id=modules.find(x=>typeof canPage==='function'&&canPage(x));if(id)goV5(id);}
(function(){
 function apply(){if(!window.sessionUser)return;document.querySelectorAll('.v516-slot[data-access-group]').forEach(el=>{
  const ids=el.dataset.accessGroup.split(',');const allowed=ids.some(id=>canPage(id));el.hidden=!allowed;el.classList.toggle('v517-hidden',!allowed);});
  document.querySelectorAll('.v566-side-modules [data-access-group]').forEach(el=>{const available=el.dataset.accessGroup.split(',').filter(canPage);el.hidden=!available.length;el.classList.toggle('v517-hidden',!available.length);});
  document.querySelectorAll('.v516-menu-slot .v5-pop [data-module]').forEach(el=>{el.hidden=!canPage(el.dataset.module);el.classList.toggle('v517-hidden',el.hidden);});
  document.querySelectorAll('.v516-nav .v516-slot[data-module],.sidebar [data-module],.v516-nav .v516-slot[data-access-group]').forEach(el=>{const ids=(el.dataset.accessGroup||el.dataset.module||'').split(',');const visible=ids.some(id=>canPage(id));el.hidden=!visible;el.classList.toggle('v517-hidden',!visible);});
  document.querySelectorAll('.v516-nav .v516-slot[data-access-group] .v5-pop [data-module]').forEach(el=>{const visible=canPage(el.dataset.module);el.hidden=!visible;el.classList.toggle('v517-hidden',!visible);});
  const descriptions=[
    ['buscador,exclusiones,factores'],['capacitaciones'],['honorarios'],['manual,peas,cie10,procesos'],['darbook'],['miniia']
  ];
  [...document.querySelectorAll('.v566-side-modules .v5-module-grid button')].forEach((button,index)=>{
    const ids=descriptions[index]?.[0]?.split(',');
    if(!ids)return;
    const labels=ids.filter(canPage).map(id=>({buscador:'Listas AB',exclusiones:'Exclusiones IAFAS',factores:'Factores IAFAS',manual:'Manual de Normas de Facturación',peas:'PEAS',cie10:'CIE-10 MINSA',procesos:'Procesos de Gerencia',capacitaciones:'Capacitaciones',honorarios:'Honorarios',darbook:'Notebook',miniia:'Darbot'})[id]);
    const p=button.querySelector('p');if(p&&labels.length)p.textContent=labels.join(' · ');
  });
 }
 const original=window.applyV517Access;
 const check=()=>{apply();if(typeof hubRenderRecent==='function')hubRenderRecent();};
 document.addEventListener('DOMContentLoaded',()=>setTimeout(check,120));
 window.addEventListener('focus',check);
 window.hubV568Apply=check;
})();