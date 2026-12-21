(()=>{
  const DURATION = 4800;
  const TRAIL_LENGTH = 190;
  const TRAIL_SAMPLES = 34;

  let raf = 0;
  let startTime = null;
  let cachedPath = null;
  let cachedTotal = 0;

  const byId = id => document.getElementById(id);

  function buildTrail(path, fromLen, toLen){
    if (toLen <= 0) return '';
    const span = Math.max(0, toLen - fromLen);
    const steps = Math.max(2, Math.min(TRAIL_SAMPLES, Math.ceil(span / 5)));
    let d = '';

    for (let i = 0; i <= steps; i++){
      const len = fromLen + (span * i / steps);
      const p = path.getPointAtLength(len);
      d += `${i === 0 ? 'M' : 'L'}${p.x.toFixed(2)} ${p.y.toFixed(2)} `;
    }
    return d.trim();
  }

  function frame(ts){
    const path = cachedPath || byId('v530EkgPath');
    const trail = byId('v530EkgTail');
    const dot = byId('v530EkgDot');

    if (!path || !trail || !dot){
      raf = requestAnimationFrame(frame);
      return;
    }

    if (!cachedPath || !cachedTotal){
      cachedPath = path;
      cachedTotal = path.getTotalLength();
    }
    if (startTime === null) startTime = ts;

    const elapsed = ts - startTime;
    const cycle = elapsed - Math.floor(elapsed / DURATION) * DURATION;
    const progress = cycle / DURATION;
    const pos = progress * cachedTotal;
    const p = path.getPointAtLength(pos);

    const from = Math.max(0, pos - TRAIL_LENGTH);
    trail.setAttribute('d', buildTrail(path, from, pos));
    dot.setAttribute('cx', p.x.toFixed(2));
    dot.setAttribute('cy', p.y.toFixed(2));

    raf = requestAnimationFrame(frame);
  }

  function init(){
    if (raf) cancelAnimationFrame(raf);
    cachedPath = byId('v530EkgPath');
    cachedTotal = cachedPath ? cachedPath.getTotalLength() : 0;
    startTime = null;
    raf = requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, {once:true});
  } else {
    init();
  }

  window.addEventListener('resize', ()=>{
    cachedPath = null;
    cachedTotal = 0;
  }, {passive:true});

  document.addEventListener('visibilitychange', ()=>{
    if (!document.hidden) init();
  });
})();
