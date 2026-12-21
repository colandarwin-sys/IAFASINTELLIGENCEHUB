(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  function text(id){return ($(id)?.textContent||'').trim()||'-'}
  function syncDecision(){
    const cov=text('c'), cg=text('cg'), cond=text('conditionsState'), exc=text('exceptionsState');
    if($('v513DecisionCoverage')) $('v513DecisionCoverage').textContent=cov;
    if($('v513DecisionCg')) $('v513DecisionCg').textContent=cg;
    if($('v513DecisionCond')) $('v513DecisionCond').textContent=cond;
    if($('v513DecisionExc')) $('v513DecisionExc').textContent=exc;
    if($('v5IaFaEcho')) $('v5IaFaEcho').textContent=text('decisionCompany');
  }
  ['c','cg','conditionsState','exceptionsState','decisionCompany'].forEach(id=>{
    const el=$(id); if(!el)return;
    new MutationObserver(syncDecision).observe(el,{subtree:true,childList:true,characterData:true,attributes:true});
  });
  document.addEventListener('DOMContentLoaded',()=>setTimeout(syncDecision,50));
  setTimeout(syncDecision,250);
})();
