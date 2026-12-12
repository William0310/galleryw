/* ==========================================================
   行记 — scroll "golden-centre" focus (Performance-Optimized)
   - Zero layout reads during fullscreen pinned scenes (body.is-pinned)
   - IntersectionObserver tracks only near-viewport frames and assigns
     willChange dynamically instead of pinning all 18+ frames in VRAM
   - Removes per-frame CSS blur() to keep high-DPI panning at 60/120fps
   ========================================================== */
(function () {
  'use strict';

  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (REDUCED) return;

  const SIGMA = 0.56;
  const OPACITY_DROP = 0.56; // -> opacity .44
  const SCALE_DROP = 0.055; // -> scale .945
  const GRAY_MAX = 0.28; // -> grayscale(.28)
  const BRIGHT_DROP = 0.09; // -> brightness(.91)

  const frames = new Map(); // el -> { el, last, visible }
  let io = null;

  function setupObserver() {
    if (io) io.disconnect();
    io = new IntersectionObserver(
      (entries) => {
        for (let i = 0; i < entries.length; i++) {
          const entry = entries[i];
          const item = frames.get(entry.target);
          if (!item) continue;
          item.visible = entry.isIntersecting;
          entry.target.style.willChange = entry.isIntersecting ? 'transform, opacity' : 'auto';
          if (!entry.isIntersecting) apply(item, 0);
        }
      },
      { rootMargin: '140px 0px' }
    );
  }

  function collect() {
    setupObserver();
    frames.clear();
    document.querySelectorAll('.ph .ph-frame, .about-photo .ph-frame').forEach((el) => {
      frames.set(el, { el, last: -1, visible: false });
      io.observe(el);
    });
  }

  function apply(f, focus) {
    const q = Math.round(focus * 50) / 50;
    if (q === f.last) return;
    f.last = q;
    const inv = 1 - q;
    f.el.style.opacity = (1 - OPACITY_DROP * inv).toFixed(3);
    f.el.style.transform = 'scale(' + (1 - SCALE_DROP * inv).toFixed(4) + ')';
    f.el.style.filter =
      inv < 0.02
        ? 'none'
        : 'grayscale(' +
          (GRAY_MAX * inv).toFixed(3) +
          ') brightness(' +
          (1 - BRIGHT_DROP * inv).toFixed(3) +
          ')';
  }

  collect();
  if (!frames.size) return;

  let lastScroll = NaN;
  function update() {
    if (document.body.classList.contains('is-pinned')) return;
    const sy = window.scrollY || window.pageYOffset || 0;
    if (sy === lastScroll) return;
    lastScroll = sy;

    const vh = window.innerHeight;
    const vc = vh * 0.5;
    const half = vh * 0.5;

    frames.forEach((f) => {
      if (!f.visible) return;
      const r = f.el.getBoundingClientRect();
      if (r.bottom < -60 || r.top > vh + 60) {
        apply(f, 0);
        return;
      }
      let t = Math.abs(r.top + r.height * 0.5 - vc) / half;
      if (t > 1) t = 1;
      const x = t / SIGMA;
      apply(f, Math.exp(-0.5 * x * x));
    });
  }

  if (window.gsap && gsap.ticker) gsap.ticker.add(update);
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', () => {
    lastScroll = NaN;
    update();
  });
  window.addEventListener('load', () => {
    collect();
    lastScroll = NaN;
    update();
  });
  update();
})();
