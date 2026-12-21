/* Small confirmation feedback for a successful clear action. No module logic changes. */
(function(){
  const selectors=['#buscador .v58-secondary','#exclusiones .exc48-clear','#factores .v58-secondary','#capacitaciones .capv5-search-row .capv5-secondary','#manual .v526-clear-btn','#peas .v526-clear-btn','#cie10 .cie-clear'];
  document.addEventListener('click',function(event){
    const button=event.target.closest(selectors.join(','));
    if(!button)return;
    button.classList.add('hub-clear-activated');
    window.setTimeout(function(){button.classList.remove('hub-clear-activated');},700);
  },true);
})();
