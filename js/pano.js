/* ==========================================================
   行记 — Qilian panorama on the home page.
   Same as the album pages: the picture first sits small and whole on the
   page; scrolling dives into it (the room dims, it grows to the full height
   of the screen), travels across it with a map showing which part is on
   screen, then settles back.
   ========================================================== */
(function () {
  'use strict';
  const pin = document.getElementById('panoPin');
  const img = document.getElementById('panoImg');
  if (!pin || !img || !window.gsap || !window.ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);

  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stage = pin.querySelector('.pano-stage');
  const veil = pin.querySelector('.pano-veil');
  const view = document.getElementById('panoView');
  const altEl = document.getElementById('panoAlt');
  const ar = 4096 / 784;

  const g = {};
  const measure = () => {
    g.W = stage.clientWidth; g.H = stage.clientHeight; g.w = g.H * ar;
    const pad = Math.min(72, g.W * 0.06);
    g.s0 = Math.min((g.W - 2 * pad) / g.w, 0.62);
    g.x0 = (g.W - g.w * g.s0) / 2; g.y0 = (g.H - g.H * g.s0) / 2;
    g.travel = Math.max(0, g.w - g.W);
    img.style.width = `${g.w}px`; img.style.height = `${g.H}px`;
  };

  const ease = gsap.parseEase('power2.inOut');
  const lerp = (a, b, k) => a + (b - a) * k;
  const lens = () => { const z = window.innerHeight * 0.7; return [z, g.travel * 1.1, z]; };
  const apply = (p) => {
    const [zi, tr, zo] = lens(), d = p * (zi + tr + zo);
    let sc, x, y, dim;
    if (d < zi) { const k = ease(d / zi); sc = lerp(g.s0, 1, k); x = lerp(g.x0, 0, k); y = lerp(g.y0, 0, k); dim = d / zi; }
    else if (d < zi + tr) { sc = 1; y = 0; x = -g.travel * ((d - zi) / tr); dim = 1; }
    else { const k = ease((d - zi - tr) / zo); sc = lerp(1, g.s0, k); x = lerp(-g.travel, g.x0, k); y = lerp(0, g.y0, k); dim = 1 - (d - zi - tr) / zo; }
    gsap.set(img, { x, y, scale: sc });
    veil.style.opacity = (dim * 0.94).toFixed(3);
    pin.classList.toggle('is-deep', dim > 0.5);
    const vis = Math.min(1, g.W / (g.w * sc));
    const left = Math.min(1 - vis, Math.max(0, -x / (g.w * sc)));
    view.style.width = `${vis * 100}%`; view.style.left = `${left * 100}%`;
    // The road climbs to the pass, then drops into the next valley.
    if (altEl) altEl.textContent = `${Math.round(3120 + Math.sin(left / Math.max(1 - vis, 0.01) * Math.PI) * 640).toLocaleString('en-US')} m`;
  };

  measure();
  if (REDUCED) { apply(0); return; }
  const prog = { p: 0 };
  gsap.to(prog, {
    p: 1, ease: 'none',
    onUpdate: () => apply(prog.p),
    scrollTrigger: {
      trigger: pin, pin: true, start: 'top top',
      end: () => { const [a, b, c] = lens(); return `+=${a + b + c}`; },
      scrub: 0.5, invalidateOnRefresh: true, anticipatePin: 1,
      onRefreshInit: measure,
      onRefresh: () => apply(prog.p),
      onToggle: (st) => window.wpSetPinned?.('qilian', st.isActive),
    },
  });
  apply(0);
  img.addEventListener('click', () => document.getElementById('panoInspectBtn')?.click());
})();
