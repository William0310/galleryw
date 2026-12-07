// Wphotographs — "Notebook" home (draft). Builds the page from content.js and choreographs it.
import { albums, photoIds } from '../data/albums.js';
import content from '../data/content.js';
import meta from '../data/meta.js';
import { caption, srcset, pick } from '../core/img.js';
import { esc } from '../core/env.js';
import { createGL } from './gl.js';

const { gsap, ScrollTrigger, Lenis } = window;
gsap.registerPlugin(ScrollTrigger);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const narrow = matchMedia('(max-width: 860px)').matches;
const deskTight = matchMedia('(max-width: 1100px), (max-aspect-ratio: 1/1)').matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const ratio = (id) => (meta[id] ? meta[id].w / meta[id].h : 1.5);
const isPano = (id) => ratio(id) >= 2.2;
const href = (slug) => `album-warm.html?a=${slug}`; // draft: album pages with the new top bar
const pad = (n) => String(n).padStart(2, '0');

const ph = (id, sizes, eager = false) => `<div class="ph" data-ph="${id}" style="aspect-ratio:${ratio(id).toFixed(4)}"><img data-src="${pick(id, 960)}" data-srcset="${srcset(id)}" sizes="${sizes}" alt="${esc(caption(id).e || caption(id).t)}" ${eager ? '' : 'loading="lazy"'} decoding="async"></div>`;

// ---------- Choose the photographs ----------
// Chapters take what they need first: the album's picks, then more from the album.
// Counts vary on purpose, so the rhythm doesn't repeat.
const counts = [3, 2, 4, 4, 2, 3, 3];
const used = new Set();
const chapterIds = albums.map((a, i) => {
  const want = counts[i % counts.length];
  const ids = [...a.picks, ...photoIds(a).filter((id) => !a.picks.includes(id) && !isPano(id))].filter((id) => meta[id]);
  const out = ids.slice(0, want);
  out.forEach((id) => used.add(id));
  return out;
});
const spare = albums.map((a) => photoIds(a).filter((id) => meta[id]));
const takeSpare = (i) => { const id = spare[i].find((x) => !used.has(x)); if (id) used.add(id); return id; };
const takeFlat = (i) => { const id = spare[i].find((x) => !used.has(x) && ratio(x) <= 1.8); if (id) used.add(id); return id; };

// Hero desk: one loose print per album, plus two more.
const deskIds = albums.map((_, i) => takeSpare(i) || albums[i].cover);
deskIds.push(takeSpare(3) || albums[3].picks[1], takeSpare(6) || albums[6].picks[1]);
// Margins strip: up to two more from every album.
const stripIds = [];
for (let k = 0; k < 2; k++) albums.forEach((_, i) => { const id = takeFlat(i); if (id) stripIds.push({ id, a: albums[i] }); });

// ---------- Hero desk ----------
// [left %, top %, width (vw), rotation°, depth]
const deskWide = [[55, 11, 14, -4, .9], [72, 6, 12, 3, .5], [62, 36, 18, 1.5, 1.2], [84, 31, 11, -5, .7], [50, 64, 12, 4, .8], [73, 62, 15, -2, 1], [33, 84, 8, -5, .6], [3, 88, 7, 4, .4], [90, 79, 8.5, 6, .5]];
const deskNarrow = [[50, 57, 30, -4, .9], [6, 60, 27, 3, .6], [28, 69, 40, 1.5, 1.2], [74, 66, 24, -5, .7], [2, 83, 25, 4, .8], [62, 82, 32, -2, 1], [-6, 2, 1, 0, 0], [-6, 2, 1, 0, 0], [-6, 2, 1, 0, 0]];
const desk = $('[data-desk]');
const deskPos = deskTight ? deskNarrow : deskWide;
document.documentElement.classList.toggle('desk-tight', deskTight);
desk.innerHTML = deskIds.map((id, i) => {
  const [l, t, w, r] = deskPos[i];
  if (w <= 1) return '';
  return `<a class="print" href="${href(albums[Math.min(i, 6)].slug)}" aria-label="${esc(albums[Math.min(i, 6)].name)}" style="left:${l}%;top:${t}%;width:${w}vw;--r:${r}deg">${ph(id, `${w}vw`, true)}</a>`;
}).join('');

// Line drawings, one per album, drawn by scrolling (like the ensō in the intro).
const motifs = {
  // a salt lake: low hills, the horizon, their reflection, a small sun
  qinghai: 'M8 72 Q40 52 70 64 Q104 40 142 60 Q168 50 192 68 M4 82 L196 82 M36 98 L92 98 M112 98 L168 98 M64 112 L136 112 M88 124 L112 124 M88 34 a12 12 0 1 0 24 0 a12 12 0 1 0 -24 0',
  // the Jade Dragon: a jagged snow ridge with its snow line
  lijiang: 'M4 124 L44 74 L58 86 L92 28 L108 52 L122 42 L152 90 L166 80 L196 124 M76 56 L84 62 L92 52 L100 64 L108 56 L116 62 L126 52 M30 124 L170 124',
  // dunes running to the far west, and a low sun
  xinjiang: 'M2 112 Q48 72 96 102 T194 94 M24 130 Q86 102 148 126 T200 120 M136 44 a16 16 0 1 0 32 0 a16 16 0 1 0 -32 0 M118 70 L186 70',
  // a torii
  japan: 'M16 32 Q100 14 184 32 M34 48 L166 48 M100 22 L100 48 M60 30 L55 130 M140 30 L145 130 M44 130 L68 130 M132 130 L156 130',
  // the Tower of Buddhist Incense: tiered eaves turning up at the ends
  beijing: 'M100 10 L100 24 M54 36 Q60 41 68 39 Q100 22 132 39 Q140 41 146 36 M62 40 L62 58 M138 40 L138 58 M26 62 Q33 69 44 66 Q100 38 156 66 Q167 69 174 62 M48 68 L48 114 M84 68 L84 114 M116 68 L116 114 M152 68 L152 114 M34 114 L166 114 M24 128 L176 128',
  // a grotto niche: the arch, the halo, a seated figure
  datong: 'M34 132 L34 62 Q34 16 100 16 Q166 16 166 62 L166 132 M78 60 a22 22 0 1 0 44 0 a22 22 0 1 0 -44 0 M91 62 a9 9 0 1 0 18 0 a9 9 0 1 0 -18 0 M68 126 Q70 90 100 82 Q130 90 132 126 M56 130 L144 130',
  // a suspension bridge in the fog
  misc: 'M4 42 L60 30 Q100 96 140 30 L196 42 M60 132 L60 22 M140 132 L140 22 M4 98 L196 98 M80 56 L80 98 M100 64 L100 98 M120 56 L120 98 M30 36 L30 98 M170 36 L170 98',
};
const motif = (slug) => motifs[slug] ? `<svg class="motif" viewBox="0 0 200 140" aria-hidden="true"><path d="${motifs[slug]}"/></svg>` : '';

// ---------- Chapters ----------
// Each chapter pins to the screen; its photographs arrive one by one as you scroll, and the
// page moves on only once they are all in place. Slots are boxes on the stage
// [left, top, width, height] as fractions; each photo is fitted inside its box.
const slots = {
  2: [[0, 0.02, 0.6, 0.82], [0.64, 0.2, 0.36, 0.8]],
  3: [[0, 0, 0.55, 0.6], [0.6, 0.08, 0.4, 0.5], [0.16, 0.6, 0.46, 0.4]],
  4: [[0, 0, 0.47, 0.5], [0.52, 0.04, 0.48, 0.44], [0.06, 0.53, 0.4, 0.47], [0.52, 0.5, 0.44, 0.5]],
};
$('[data-chapters]').innerHTML = albums.map((a, i) => {
  const ids = chapterIds[i];
  const plates = ids.map((id, k) => {
    const cap = caption(id);
    return `<figure class="plate" data-k="${k}">
      <a href="${href(a.slug)}">${ph(id, '(max-width: 860px) 70vw, 40vw')}</a>
      <figcaption><span class="plate__cap"><b>${esc(cap.t)}</b>${cap.e ? ` <i>${esc(cap.e)}</i>` : ''}</span><span>${esc(cap.loc || a.coords)}</span></figcaption>
    </figure>`;
  }).join('');
  return `<section class="chapter" id="ch-${a.slug}" aria-labelledby="ch-${a.slug}-h" data-flip="${i % 2}">
    <div class="chapter__pin">
      <header class="chapter__head">
        ${motif(a.slug)}
        <p class="chapter__no">Chapter ${pad(i + 1)} · ${esc(a.coords)}</p>
        <h2 class="chapter__name${a.name.length > 9 ? ' is-long' : ''}" id="ch-${a.slug}-h" data-lines>${esc(a.name)}<span class="chapter__zh">${esc(a.zh)}</span></h2>
        <p class="chapter__title">${esc(a.title)}<small>${esc(a.zhTitle)}</small></p>
        <p class="chapter__facts"><span class="chapter__count"><b data-n>0</b> / ${pad(ids.length)}</span><span>${photoIds(a).length} in the album</span>${a.note ? `<span>${esc(a.note)}</span>` : ''}</p>
        <a class="chapter__more" href="${href(a.slug)}">Open the album <span aria-hidden="true">→</span></a>
      </header>
      <div class="chapter__stage" data-stage>${plates}</div>
    </div>
  </section>`;
}).join('');

// Fit every plate into its slot (and again on resize).
const CAP = 30;
function layoutStages() {
  $$('.chapter').forEach((ch) => {
    const stage = $('[data-stage]', ch);
    const W = stage.clientWidth, H = stage.clientHeight;
    const plates = $$('.plate', ch);
    const flip = ch.dataset.flip === '1';
    plates.forEach((pl, k) => {
      let [l, t, w, h] = slots[plates.length][k];
      if (flip) l = 1 - l - w;
      const bw = w * W, bh = h * H - CAP;
      const r = ratio(pl.querySelector('.ph').dataset.ph);
      const pw = Math.min(bw, bh * r);
      // Lean each photo toward the stage centre so the group reads as one arrangement.
      const dx = (l + w / 2 < 0.5) ? bw - pw : 0;
      pl.style.left = `${l * W + dx}px`;
      pl.style.top = `${t * H}px`;
      pl.style.width = `${pw}px`;
      pl.classList.toggle("is-narrow", pw < 260);
    });
  });
}
layoutStages();

// ---------- Margins ----------
$('[data-strip]').innerHTML = stripIds.map(({ id, a }) => {
  const cap = caption(id);
  return `<figure class="slip"><a href="${href(a.slug)}">${ph(id, '40vw')}</a>
    <figcaption>${esc(cap.e || cap.t || a.title)}<span>${esc(cap.loc || a.name)}</span></figcaption></figure>`;
}).join('');

// ---------- About ----------
$('[data-about-lede]').textContent = content.about?.lede || '';
$('[data-about-quote]').textContent = content.about?.manifestoSub || '';

// =====================================================================
// Motion
// =====================================================================
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
let lenis = null;
if (!reduce && Lenis) {
  lenis = new Lenis({ lerp: 0.085, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}
let lastY = scrollY;
let velocity = 0;

// Split headlines into masked lines (by <br>), and paragraphs into words.
$$('[data-lines]').forEach((el) => {
  el.innerHTML = el.innerHTML.split(/<br\s*\/?>/i).map((l) => `<span class="line"><span>${l}</span></span>`).join('');
});
const ink = $('[data-ink]');
ink.innerHTML = ink.textContent.trim().split(/\s+/).map((w) => `<span class="w">${w}</span>`).join(' ');

// WebGL photographs.
const gl = reduce ? null : createGL($('.gl'));
const planeOf = new Map();
if (gl) {
  document.documentElement.classList.add('gl-on');
  $$('.print').forEach((el, i) => {
    const state = { r: parseFloat(el.style.getPropertyValue('--r')) || 0 };
    el._state = state;
    planeOf.set(el, gl.add(el, el.querySelector('.ph').dataset.ph, { rot: () => (-state.r * Math.PI) / 180, rest: 0.6, order: 2 }));
  });
  $$('.ph').filter((el) => !el.closest('.print')).forEach((el) => planeOf.set(el, gl.add(el, el.dataset.ph)));
  // .maker__img is itself the .ph
}

const reveal = (el, delay = 0) => {
  const p = planeOf.get(el) || planeOf.get(el.closest('.print'));
  if (p) gsap.to(p, { prog: 1, duration: 2.0, delay, ease: 'power2.out' });
  (el.classList.contains('ph') ? el : el.querySelector('.ph'))?.classList.add('is-in');
};

// Hero entrance.
const heroTl = gsap.timeline({ delay: 0.15 });
heroTl.from('.hero__title .line > span', { yPercent: 110, duration: 1.3, ease: 'power4.out', stagger: 0.12 })
  .to('.hero__stroke path', { strokeDashoffset: 0, duration: 1.6, ease: 'power2.inOut' }, 0.7)
  .from('.hero [data-rise]', { y: 18, opacity: 0, duration: 1.1, ease: 'power3.out', stagger: 0.1 }, 0.4);
$$('.print').forEach((el, i) => {
  heroTl.from(el, { y: 50, duration: 1.8, ease: 'power3.out' }, 0.25 + i * 0.09);
  heroTl.add(() => reveal(el), 0.25 + i * 0.09);
});

// Hero: prints drift away at different speeds, turning a little, as the desk scrolls off.
$$('.print').forEach((el, i) => {
  const depth = deskPos[i]?.[4] ?? 1;
  const s = el._state || { r: 0 };
  gsap.to(el, { y: () => -innerHeight * 0.55 * depth, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
  gsap.to(s, { r: s.r + (i % 2 ? 7 : -7) * depth, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
    onUpdate: () => el.style.setProperty('--r', `${s.r}deg`) });
});
gsap.to('.hero__copy', { y: () => -innerHeight * 0.18, opacity: 0.2, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });

// Hero: the desk leans gently toward the pointer.
if (!narrow && !reduce) {
  const prints = $$('.print').map((el, i) => ({ el, d: deskPos[i]?.[4] ?? 1, x: gsap.quickTo(el, 'x', { duration: 1.4, ease: 'power3.out' }) }));
  window.addEventListener('pointermove', (e) => {
    if (scrollY > innerHeight) return;
    const nx = e.clientX / innerWidth - 0.5;
    prints.forEach((p) => p.x(-nx * 34 * p.d));
  });
}

// Intro: words ink in as you read; the ensō draws itself.
gsap.to('.intro__text .w', { opacity: 1, stagger: 0.04, ease: 'none', scrollTrigger: { trigger: '.intro__text', start: 'top 78%', end: 'bottom 45%', scrub: true } });
gsap.to('.enso path', { strokeDashoffset: 0, ease: 'none', scrollTrigger: { trigger: '.intro', start: 'top 70%', end: 'bottom 60%', scrub: true } });

// Headlines and asides rise as they arrive.
$$('[data-lines]').filter((el) => !el.closest('.hero')).forEach((el) => {
  gsap.from(el.querySelectorAll('.line > span'), { yPercent: 110, duration: 1.3, ease: 'power4.out', stagger: 0.1, scrollTrigger: { trigger: el, start: 'top 88%' } });
});
$$('[data-rise]').filter((el) => !el.closest('.hero')).forEach((el) => {
  gsap.from(el, { y: 24, opacity: 0, duration: 1.2, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 90%' } });
});

// Photographs reveal as they enter, and drift at slightly different speeds (parallax).
$$('.ph').filter((el) => !el.closest('.print') && !el.closest('.slip') && !el.closest('.chapter')).forEach((el) => {
  ScrollTrigger.create({ trigger: el, start: 'top 92%', once: true, onEnter: () => reveal(el) });
});
// Chapters: pinned; each photo rises and inks in, in turn, as you scroll.
$$('.chapter').forEach((ch) => {
  const plates = $$('.plate', ch);
  const counter = $('[data-n]', ch);
  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: ch, pin: $('.chapter__pin', ch), start: 'top top', end: () => `+=${innerHeight * (0.55 * plates.length + 0.35)}`,
      scrub: 0.6, invalidateOnRefresh: true,
    },
  });
  plates.forEach((pl, k) => {
    const el = pl.querySelector('.ph');
    const p = planeOf.get(el);
    const at = k * 0.85;
    tl.fromTo(pl, { y: () => innerHeight * 0.45 }, { y: 0, duration: 1, ease: 'power3.out' }, at);
    if (p) tl.to(p, { prog: 1, duration: 1.1, ease: 'power1.out' }, at);
    else tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.8 }, at);
    tl.fromTo(pl.querySelector('figcaption'), { opacity: 0 }, { opacity: 1, duration: 0.4 }, at + 0.7);
    tl.call(() => { counter.textContent = pad(k + 1); }, null, at + 0.5);
    tl.call(() => { counter.textContent = pad(k); }, null, at + 0.49);
  });
  // The album's line drawing draws itself while the photos arrive.
  const path = $('.motif path', ch);
  if (path) {
    const len = path.getTotalLength();
    gsap.set(path, { strokeDasharray: len, strokeDashoffset: len });
    tl.to(path, { strokeDashoffset: 0, ease: 'none', duration: Math.max(1.2, plates.length * 0.85) }, 0);
  }
  tl.to({}, { duration: 0.6 }); // a moment to look at the finished arrangement
});
window.addEventListener('resize', () => { layoutStages(); });

// Margins: pinned, and the strip travels sideways.
const strip = $('[data-strip]');
const travel = () => Math.max(0, strip.scrollWidth - innerWidth);
gsap.to(strip, {
  x: () => -travel(), ease: 'none',
  scrollTrigger: { trigger: '.margins', pin: '.margins__pin', start: 'top top', end: () => `+=${travel()}`, scrub: true, invalidateOnRefresh: true,
    onUpdate: (st) => gsap.set('[data-strip-bar]', { scaleX: st.progress }) },
});
// Strip photos reveal by horizontal position, not by vertical scroll.
const slipCheck = () => {
  for (const el of $$('.slip .ph')) {
    if (el.classList.contains('is-in')) continue;
    const r = el.getBoundingClientRect();
    if (r.left < innerWidth * 0.98 && r.top < innerHeight) reveal(el);
  }
};

$$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  const t = $(a.getAttribute('href'));
  if (!t) return;
  e.preventDefault();
  lenis ? lenis.scrollTo(t, { offset: -60, duration: 1.6 }) : t.scrollIntoView({ behavior: 'smooth' });
}));
$('[data-top]').addEventListener('click', () => (lenis ? lenis.scrollTo(0, { duration: 2 }) : scrollTo({ top: 0, behavior: 'smooth' })));

// Top bar hairline.
const top = $('.top');

// One frame loop for everything.
gsap.ticker.add((time, dt) => {
  const y = scrollY;
  velocity += (y - lastY - velocity) * Math.min(1, 0.18 * (dt / 16.7));
  lastY = y;
  top.classList.toggle('is-scrolled', y > 20);
  slipCheck();
  gl?.render(time, velocity);
});

// Without WebGL the <img> elements are the photos; with it they never download.
if (!gl) $$('.ph img[data-src]').forEach((im) => { im.srcset = im.dataset.srcset; im.src = im.dataset.src; });
if (!gl) $$('.print').forEach((el) => el.querySelector('.ph').classList.add('is-in'));
window.addEventListener('load', () => ScrollTrigger.refresh());
