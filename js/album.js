/* ==========================================================
   行记 — Upgraded Album Subpage Engine
   Renders modular blocks (hero, pano + minimap, strip, solo,
   row, counter, marquee, sequence, grid) with album-specific
   ScrollTrigger reveal grammars, palette shifts, & FLIP Lightbox.
   ========================================================== */
(function () {
  'use strict';

  gsap.registerPlugin(ScrollTrigger);
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TOUCH = window.matchMedia('(pointer: coarse)').matches;
  const META = window.PHOTO_META || {};
  const CAPTIONS = window.PHOTO_CAPTIONS || {};
  const PAN_SRCS = window.PAN_SRCS || {};

  /* ---------- resolve album ---------- */
  const slugParam = new URLSearchParams(location.search).get('a');
  const order = window.ALBUM_ORDER || Object.keys(window.ALBUMS);
  const key = window.ALBUMS[slugParam] ? slugParam : order[0];
  const album = window.ALBUMS[key];

  document.title = `WPHOTO — ${album.title} · ${album.cn}`;
  document.body.classList.add('album-' + key, 't-' + key);

  // Set initial palette before first paint settles
  if (album.palette) {
    document.body.style.setProperty('--bg', album.palette.bg);
    document.body.style.setProperty('--fg', album.palette.fg);
    document.body.style.setProperty('--muted', album.palette.muted);
    document.body.style.setProperty('--accent', album.palette.accent);
  }
  if (album.dark) document.body.classList.add('theme-dark');
  requestAnimationFrame(() => document.body.classList.add('theme-anim'));

  /* ---------- shared pinned state ---------- */
  const activePins = new Set();
  window.wpSetPinned = function (pinKey, active) {
    if (active) activePins.add(pinKey);
    else activePins.delete(pinKey);
    document.body.classList.toggle('is-pinned', activePins.size > 0);
  };

  /* ---------- helpers ---------- */
  function metaOf(id) {
    const m = META[id];
    return m ? { w: m[0], h: m[1], ar: m[0] / m[1] } : { w: 1500, h: 1000, ar: 1.5 };
  }

  function captionOf(id) {
    return CAPTIONS[id] || { t: '', e: id.replace(/\.webp$/i, ''), loc: '' };
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function uniquePhotoIds(al) {
    const set = new Set([al.cover]);
    al.blocks.forEach((b) => {
      if (b.id) set.add(b.id);
      if (b.ids) b.ids.forEach((id) => set.add(id));
    });
    return [...set];
  }

  function makeFigure(id, { caption = true, className = '', eager = false, usePan = false } = {}) {
    const m = metaOf(id);
    const c = captionOf(id);
    const fullSrc = `assets/img/${id}`;
    const displaySrc = usePan && PAN_SRCS[id] ? PAN_SRCS[id] : fullSrc;

    const fig = document.createElement('figure');
    fig.className = `al-ph ${className}`.trim();
    fig.dataset.id = id;
    fig.dataset.cursor = 'view';
    fig.style.setProperty('--ar', m.ar.toFixed(4));

    const capText = [c.t, c.e, c.loc].filter(Boolean).join(' · ');
    fig.innerHTML = `
      <div class="al-ph__frame">
        <div class="al-ph__inner">
          <img class="al-ph__img" src="${displaySrc}" data-full="${fullSrc}" width="${m.w}" height="${m.h}" alt="${esc(capText)}" loading="${eager ? 'eager' : 'lazy'}" decoding="async">
        </div>
      </div>
      ${
        caption
          ? `<figcaption class="al-ph__cap">
              ${c.t ? `<span class="al-ph__t">${esc(c.t)}</span>` : ''}
              ${c.e ? `<span class="al-ph__e">${esc(c.e)}</span>` : ''}
              ${c.loc ? `<span class="al-ph__loc">${esc(c.loc)}</span>` : ''}
            </figcaption>`
          : ''
      }`;
    return fig;
  }

  /* ---------- line drawings: one per chapter, drawn by scrolling ---------- */
  // viewBox 0 0 400 160. Each is a few strokes, the way you'd sketch the place in a notebook.
  const pagoda = (() => {
    let d = 'M200 6 L200 26 M196 14 L204 14 M196 20 L204 20 ';
    for (let i = 0; i < 5; i++) {
      const y = 34 + i * 24, w = 34 + i * 9;
      d += `M${200 - w - 8} ${y + 3} Q${200 - w} ${y + 2} ${200 - w + 10} ${y - 4} L${200 + w - 10} ${y - 4} Q${200 + w} ${y + 2} ${200 + w + 8} ${y + 3} `;
      d += `M${200 - w * 0.62} ${y} L${200 - w * 0.62} ${y + 19} M${200 + w * 0.62} ${y} L${200 + w * 0.62} ${y + 19} `;
    }
    return d + 'M120 156 L280 156';
  })();
  const ART = {
    fuji: 'M8 150 L148 44 Q160 36 172 38 L228 38 Q240 36 252 44 L392 150 M148 44 L162 64 L176 52 L190 70 L204 54 L218 68 L232 52 L252 44 M296 52 a16 16 0 1 0 32 0 a16 16 0 1 0 -32 0 M70 156 L330 156 M120 164 L280 164',
    kyoto: pagoda,
    tokyo: 'M200 8 L200 22 M200 22 L172 156 M200 22 L228 156 M190 70 L210 70 M184 102 L216 102 M178 132 L222 132 M190 70 L216 102 M210 70 L184 102 M184 102 L222 132 M216 102 L178 132 M20 156 L20 110 L56 110 L56 156 M64 156 L64 84 L96 84 L96 156 M104 156 L104 122 L140 122 L140 156 M260 156 L260 100 L292 100 L292 156 M300 156 L300 128 L340 128 L340 156 M348 156 L348 90 L380 90 L380 156 M8 156 L392 156',
    grotto: 'M110 156 L110 76 Q110 18 200 18 Q290 18 290 76 L290 156 M168 74 a32 32 0 1 0 64 0 a32 32 0 1 0 -64 0 M187 76 a13 13 0 1 0 26 0 a13 13 0 1 0 -26 0 M152 150 Q156 104 200 94 Q244 104 248 150 M136 154 L264 154',
    volcano: 'M4 152 Q70 150 110 96 L146 92 Q196 150 270 152 M110 96 Q128 104 146 92 M200 152 Q270 150 300 112 L326 110 Q360 150 396 152 M300 112 Q313 118 326 110 M40 128 Q60 122 80 128 M300 60 a14 14 0 1 0 28 0 a14 14 0 1 0 -28 0',
    bridge: 'M4 60 L110 40 Q200 128 290 40 L396 60 M110 156 L110 24 M290 156 L290 24 M100 40 L120 40 M280 40 L300 40 M4 120 L396 120 M140 72 L140 120 M170 92 L170 120 M200 100 L200 120 M230 92 L230 120 M260 72 L260 120 M40 52 L40 120 M360 52 L360 120 M20 140 Q60 134 100 140 M300 146 Q340 140 380 146',
    city: 'M10 156 L10 96 L40 96 L40 156 M40 156 L40 70 L76 70 L76 156 M76 156 L76 110 L110 110 L110 156 M110 156 L110 52 L150 52 L150 156 M150 156 L150 86 L188 86 L188 156 M250 156 L250 62 L286 62 L286 156 M286 156 L286 100 L322 100 L322 156 M322 156 L322 44 L358 44 L358 156 M358 156 L358 116 L392 116 L392 156 M120 70 L140 70 M120 90 L140 90 M332 64 L348 64 M332 84 L348 84 M0 30 Q200 70 400 26 M214 49 L214 58 M200 58 L228 58 L228 78 L200 78 Z',
  };
  const artSvg = (name) => (ART[name] ? `<svg class="b-art" viewBox="0 0 400 170" aria-hidden="true"><path d="${ART[name]}"/></svg>` : '');

  // Forbidden City gate studs: nine rows of nine.
  const studs = () => {
    let c = '';
    for (let r = 0; r < 9; r++) for (let k = 0; k < 9; k++) c += `<circle cx="${10 + k * 20}" cy="${10 + r * 20}" r="5.2"/>`;
    return `<svg class="b-studs" viewBox="0 0 180 180" aria-hidden="true">${c}</svg>`;
  };
  // A small auspicious cloud.
  const cloud = '<svg class="b-art b-art--cloud" viewBox="0 0 120 60" aria-hidden="true"><path d="M8 46 Q2 30 18 28 Q20 12 38 16 Q46 2 64 10 Q80 2 88 18 Q106 16 108 32 Q118 40 108 48 L14 48 Q8 48 8 46 M30 48 Q36 40 46 46 M62 48 Q70 38 80 46"/></svg>';

  /* ---------- render hero + blocks + next ---------- */
  const main = document.getElementById('albumMain');
  const allIds = uniquePhotoIds(album);
  const albumIndex = order.indexOf(key);

  const hero = document.createElement('section');
  hero.className = 'al-hero';
  hero.setAttribute('aria-label', `${album.name} ${album.zh}`);
  hero.innerHTML = `
    <div class="al-hero__media">
      <img class="al-hero__fallback" src="${PAN_SRCS[album.cover] || `assets/img/${album.cover}`}" alt="" aria-hidden="true" style="object-position:${album.focus[0] * 100}% ${album.focus[1] * 100}%">
    </div>
    <div class="al-hero__shade"></div>
    <div class="al-hero__text">
      <p class="al-hero__kicker"><span>Album ${pad2(albumIndex + 1)} / ${pad2(order.length)}</span><span>${esc(album.coords)}</span></p>
      <div class="al-hero__title">
        <h1 class="al-hero__name">${esc(album.name)}</h1>
        <span class="al-hero__zh" lang="zh">${esc(album.zh)}</span>
      </div>
      <p class="al-hero__sub"><span class="al-hero__en">${esc(album.title)}</span><span class="al-hero__zht" lang="zh">${esc(album.zhTitle)}</span></p>
      <p class="al-hero__meta"><span>${pad2(allIds.length)} frames</span><span>${esc(album.note)}</span></p>
    </div>
    <button class="al-hero__view" type="button" data-open="${album.cover}" data-cursor="view"><span>View full frame</span> <i>↗</i></button>
  `;

  const RENDER = {
    intro(b) {
      const s = document.createElement('section');
      s.className = 'b b-intro';
      s.innerHTML = `
        <p class="b-intro__lead" lang="${key === 'japan' ? 'ja' : 'zh'}">${esc(b.zh)}</p>
        <p class="b-intro__en">${esc(b.en)}</p>
        <p class="b-intro__body">${esc(b.body)}</p>`;
      return s;
    },
    full(b) {
      const s = document.createElement('section');
      s.className = 'b b-full';
      s.append(makeFigure(b.id, { className: 'ph--full', eager: false }));
      return s;
    },
    row(b) {
      const s = document.createElement('section');
      s.className = `b b-row ${b.gap === 'wide' ? 'b-row--wide' : ''}`.trim();
      const ars = b.ids.map((id) => metaOf(id).ar);
      const sum = ars.reduce((acc, v) => acc + v, 0);
      if (sum > 1.45) s.classList.add('b-row--stack');
      s.style.setProperty('--n', b.ids.length);
      s.style.setProperty('--sum', sum.toFixed(3));
      b.ids.forEach((id, i) => {
        const f = makeFigure(id);
        f.style.flex = `${ars[i].toFixed(4)} 1 0`;
        s.append(f);
      });
      return s;
    },
    pano(b) {
      // The panorama first sits small, whole, on the page. Scrolling dives into it — the
      // room dims, the picture grows to the full height of the screen — then travels across
      // it, with a map below showing which part you're looking at; then it settles back.
      const s = document.createElement('section');
      s.className = 'b b-pano';
      const m = metaOf(b.id);
      const c = captionOf(b.id);
      const mapThumb = PAN_SRCS[b.id] || `assets/img/${b.id}`;
      s.style.setProperty('--ar', m.ar.toFixed(4));
      s.innerHTML = `
        <div class="b-pano__pin">
          <div class="b-pano__veil"></div>
          <div class="b-pano__stage"></div>
          <div class="b-pano__meta">
            <div class="b-pano__cap">
              ${c.t ? `<span class="al-ph__t">${esc(c.t)}</span>` : ''}
              ${c.e ? `<span class="al-ph__e">${esc(c.e)}</span>` : ''}
              ${c.loc ? `<span class="al-ph__loc">${esc(c.loc)}</span>` : ''}
            </div>
            <div class="b-pano__map" aria-hidden="true"><img src="${mapThumb}" alt=""><i></i></div>
            <span class="b-pano__ratio">${m.ar.toFixed(2)} : 1 · panorama</span>
            <button class="b-pano__inspect" type="button" data-open="${b.id}" data-cursor="view">inspect 1:1 ↗</button>
          </div>
        </div>`;
      s.querySelector('.b-pano__stage').append(makeFigure(b.id, { caption: false, className: 'ph--pano', eager: true, usePan: true }));
      return s;
    },
    strip(b) {
      const s = document.createElement('section');
      s.className = 'b b-strip';
      const pin = document.createElement('div');
      pin.className = 'b-strip__pin';
      const track = document.createElement('div');
      track.className = 'b-strip__track';
      const head = document.createElement('div');
      head.className = 'b-strip__head';
      head.innerHTML = `<span class="b-strip__zh" lang="zh">${esc(b.zh)}</span><span class="b-strip__en">${esc(b.title)}</span><span class="b-strip__n">${pad2(b.ids.length)} frames →</span>`;
      track.append(head);
      b.ids.forEach((id, idx) => {
        const f = makeFigure(id, { className: 'ph--strip', eager: true });
        f.dataset.frame = pad2(idx + 1);
        track.append(f);
      });
      const prog = document.createElement('div');
      prog.className = 'b-strip__progress';
      prog.innerHTML = '<i></i>';
      pin.append(track, prog);
      s.append(pin);
      return s;
    },
    solo(b) {
      const s = document.createElement('section');
      s.className = `b b-solo b-solo--${b.align || 'center'} b-solo--${b.size || 'm'}`;
      s.append(makeFigure(b.id));
      return s;
    },
    chapter(b) {
      const s = document.createElement('section');
      s.className = 'b b-chapter';
      if (b.palette) s.dataset.palette = JSON.stringify(b.palette);
      s.innerHTML = `${artSvg(b.art)}<span class="b-chapter__num" lang="zh">${esc(b.num)}</span><h2 class="b-chapter__zh" lang="zh">${esc(b.zh)}</h2><p class="b-chapter__en">${esc(b.en)}</p><span class="b-chapter__rule"></span>`;
      return s;
    },
    quote(b) {
      const s = document.createElement('section');
      s.className = 'b b-quote';
      // Set vertically, the way it would be brushed; each character inks in as you scroll.
      s.className = 'b b-quote b-quote--v';
      const chars = [...b.zh].map((ch) => `<span>${esc(ch)}</span>`).join('');
      const orn = b.ornament === 'studs' ? studs() : b.ornament === 'cloud' ? cloud : '';
      s.innerHTML = `<div class="b-quote__orn">${orn}</div><p class="b-quote__zh" lang="zh">${chars}</p><p class="b-quote__en">${esc(b.en)}</p>`;
      return s;
    },
    marquee(b) {
      const s = document.createElement('section');
      s.className = 'b b-marquee';
      const t = esc(b.text).repeat(4);
      s.innerHTML = `<div class="b-marquee__line"><span>${t}</span><span aria-hidden="true">${t}</span></div><div class="b-marquee__line b-marquee__line--rev" aria-hidden="true"><span>${t}</span><span>${t}</span></div>`;
      return s;
    },
    counter(b) {
      const s = document.createElement('section');
      s.className = 'b b-counter';
      s.innerHTML = `
        <div class="b-counter__gauge" aria-hidden="true"><i></i></div>
        <p class="b-counter__num"><span class="b-counter__val" data-to="${b.to}">0</span><span class="b-counter__unit">${esc(b.unit)}</span></p>
        <p class="b-counter__label">${esc(b.label)}</p>`;
      return s;
    },
    grid(b) {
      const s = document.createElement('section');
      s.className = 'b b-grid';
      b.ids.forEach((id) => s.append(makeFigure(id)));
      return s;
    },
    sequence(b) {
      const s = document.createElement('section');
      s.className = 'b b-seq';
      const pin = document.createElement('div');
      pin.className = 'b-seq__pin';
      const stack = document.createElement('div');
      stack.className = 'b-seq__stack';
      b.ids.forEach((id, i) => {
        const f = makeFigure(id, { caption: false, className: 'ph--seq', eager: true });
        f.style.zIndex = String(i + 1);
        stack.append(f);
      });
      const labels = document.createElement('ol');
      labels.className = 'b-seq__labels';
      labels.innerHTML = b.ids
        .map((id, i) => {
          const c = captionOf(id);
          return `<li><span class="b-seq__l">${esc(b.labels[i])}</span><span class="b-seq__t">${esc(c.t)} · ${esc(c.e)}</span></li>`;
        })
        .join('');
      pin.append(stack, labels);
      s.append(pin);
      return s;
    },
  };

  const blocksFrag = document.createDocumentFragment();
  album.blocks.forEach((b) => {
    const fn = RENDER[b.type];
    if (!fn) return;
    const node = fn(b);
    node.dataset.type = b.type;
    blocksFrag.append(node);
  });

  // Next album banner
  const nextSlug = order[(albumIndex + 1) % order.length];
  const nextAlbum = window.ALBUMS[nextSlug];
  const nextSec = document.createElement('section');
  nextSec.className = 'al-next';
  nextSec.innerHTML = `
    <a class="al-next__link" href="album.html?a=${nextSlug}" data-cursor="view">
      <span class="al-next__kicker">Next album · ${pad2(order.indexOf(nextSlug) + 1)} / ${pad2(order.length)}</span>
      <span class="al-next__name">${esc(nextAlbum.name)}</span>
      <span class="al-next__zh" lang="zh">${esc(nextAlbum.zh)}</span>
      <span class="al-next__media"></span>
    </a>`;
  nextSec.querySelector('.al-next__media').append(makeFigure(nextAlbum.cover, { caption: false }));

  main.append(hero, blocksFrag, nextSec);

  /* ---------- smooth scroll ---------- */
  let lenis = null;
  if (!REDUCED && window.Lenis) {
    lenis = new Lenis({ duration: 1.25, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  /* ---------- progress bar ---------- */
  gsap.to('#progressBar', {
    scaleX: 1,
    ease: 'none',
    scrollTrigger: { trigger: document.body, start: 'top top', end: 'max', scrub: 0.4 },
  });

  /* ---------- cursor ---------- */
  const cursor = document.getElementById('cursor');
  if (cursor && window.matchMedia('(pointer: fine)').matches) {
    const dot = cursor.querySelector('.cursor-dot');
    const ring = cursor.querySelector('.cursor-ring');
    const label = cursor.querySelector('.cursor-label');
    const dotX = gsap.quickTo(dot, 'x', { duration: 0.12, ease: 'power2.out' });
    const dotY = gsap.quickTo(dot, 'y', { duration: 0.12, ease: 'power2.out' });
    const ringX = gsap.quickTo(ring, 'x', { duration: 0.45, ease: 'power3.out' });
    const ringY = gsap.quickTo(ring, 'y', { duration: 0.45, ease: 'power3.out' });
    window.addEventListener('mousemove', (e) => {
      dotX(e.clientX);
      dotY(e.clientY);
      ringX(e.clientX);
      ringY(e.clientY);
    }, { passive: true });
    document.addEventListener('mouseover', (e) => {
      const t = e.target.closest('[data-cursor], a, button');
      if (t) {
        cursor.classList.add('is-view');
        if (label) label.textContent = t.dataset.cursor === 'view' ? 'view' : '';
      } else {
        cursor.classList.remove('is-view');
      }
    });
  }

  /* ---------- WebGL album hero ---------- */
  const fallbackImg = hero.querySelector('.al-hero__fallback');
  const sharpLoader = new Image();
  sharpLoader.src = fallbackImg.src;
  sharpLoader.decode?.().then(() => fallbackImg.classList.add('is-sharp')).catch(() => fallbackImg.classList.add('is-sharp'));

  const glHero = window.createAlbumHero?.(hero.querySelector('.al-hero__media'), album);
  if (glHero) {
    glHero.load().then((ok) => {
      if (ok) hero.classList.add('gl-ready');
      glHero.intro(0.15);
    });
    ScrollTrigger.create({
      trigger: hero,
      start: 'top top',
      end: 'bottom top',
      scrub: true,
      onUpdate: (st) => glHero.setScroll(st.progress),
    });
  }
  if (!REDUCED) {
    gsap.from('.al-hero__text > *, .al-hero__view', {
      y: 22,
      opacity: 0,
      duration: 1.1,
      stagger: 0.08,
      ease: 'expo.out',
      delay: 0.15,
    });
    gsap.to('.al-hero__text', {
      yPercent: -30,
      opacity: 0,
      ease: 'none',
      scrollTrigger: { trigger: hero, start: 'top top', end: '85% top', scrub: true },
    });
  }

  /* ---------- album-specific reveal grammars ---------- */
  const REVEALS = {
    qinghai: (frame, inner) =>
      gsap
        .timeline()
        .fromTo(frame, { clipPath: 'inset(14% 12% 14% 12%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.25, ease: 'expo.out' })
        .fromTo(inner, { scale: 1.32 }, { scale: 1, duration: 1.7, ease: 'expo.out' }, 0),
    lijiang: (frame, inner) =>
      gsap
        .timeline()
        .fromTo(frame, { clipPath: 'inset(0% 0% 0% 100%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.35, ease: 'expo.inOut' })
        .fromTo(inner, { xPercent: -10, scale: 1.14 }, { xPercent: 0, scale: 1, duration: 1.5, ease: 'expo.inOut' }, 0),
    xinjiang: (frame, inner) =>
      gsap
        .timeline()
        .fromTo(frame, { clipPath: 'inset(46% 0% 46% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.4, ease: 'expo.inOut' })
        .fromTo(inner, { scale: 1.22 }, { scale: 1, duration: 1.9, ease: 'power3.out' }, 0),
    japan: (frame, inner) =>
      gsap
        .timeline()
        .fromTo(frame, { opacity: 0, y: 42 }, { opacity: 1, y: 0, duration: 1.8, ease: 'power2.out' })
        .fromTo(inner, { scale: 1.06 }, { scale: 1, duration: 2.4, ease: 'power2.out' }, 0),
    beijing: (frame, inner) =>
      gsap
        .timeline()
        .fromTo(frame, { clipPath: 'inset(0% 0% 100% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.5, ease: 'power4.inOut' })
        .fromTo(inner, { yPercent: -8, scale: 1.1 }, { yPercent: 0, scale: 1, duration: 1.8, ease: 'power3.out' }, 0),
    datong: (frame, inner) =>
      gsap
        .timeline()
        .fromTo(frame, { clipPath: 'inset(0% 48% 0% 48%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.45, ease: 'expo.inOut' })
        .fromTo(inner, { scale: 1.18, filter: 'brightness(0.35)' }, { scale: 1, filter: 'brightness(1)', duration: 1.9, ease: 'power2.out', clearProps: 'filter' }, 0),
    misc: (frame, inner) =>
      gsap
        .timeline()
        .fromTo(frame, { clipPath: 'inset(12% 0% 0% 0%)', opacity: 0 }, { clipPath: 'inset(0% 0% 0% 0%)', opacity: 1, duration: 1.35, ease: 'power3.out' })
        .fromTo(inner, { yPercent: 6, scale: 1.08 }, { yPercent: 0, scale: 1, duration: 1.7, ease: 'power3.out' }, 0),
  };

  function setupHorizontal(section, pin, track, { map, bar, minRatio = 0.2, onFit, pinId }) {
    const dist = () => Math.max(0, track.scrollWidth - pin.clientWidth);
    if (REDUCED || dist() < window.innerWidth * minRatio) {
      onFit && onFit();
      if (REDUCED) track.parentElement.classList.add('is-native');
      return;
    }
    const frac = () => Math.min(1, pin.clientWidth / Math.max(track.scrollWidth, 1));
    if (map) map.style.width = `${frac() * 100}%`;
    gsap.to(track, {
      x: () => -dist(),
      ease: 'none',
      scrollTrigger: {
        trigger: section,
        pin,
        start: 'top top',
        end: () => `+=${dist()}`,
        scrub: true,
        invalidateOnRefresh: true,
        refreshPriority: 1,
        anticipatePin: 1,
        onToggle: (st) => window.wpSetPinned(pinId, st.isActive),
        onRefresh: () => {
          if (map) map.style.width = `${frac() * 100}%`;
        },
        onUpdate: (st) => {
          if (map) map.style.left = `${st.progress * (1 - frac()) * 100}%`;
          if (bar) bar.style.transform = `scaleX(${st.progress})`;
        },
      },
    });
  }

  function setupDive(section, pinId) {
    const pin = section.querySelector('.b-pano__pin');
    const stage = section.querySelector('.b-pano__stage');
    const fig = stage.querySelector('.al-ph');
    const veil = section.querySelector('.b-pano__veil');
    const view = section.querySelector('.b-pano__map i');
    const ar = metaOf(fig.dataset.id).ar;
    // Geometry, recomputed on every refresh: the picture is laid out at the full height of the
    // stage, and scaled down for the "on the page" state.
    const g = {};
    const measure = () => {
      g.W = stage.clientWidth; g.H = stage.clientHeight;
      g.w = g.H * ar;
      const pad = Math.min(72, g.W * 0.06);
      g.s0 = Math.min((g.W - 2 * pad) / g.w, 0.62);
      g.x0 = (g.W - g.w * g.s0) / 2; g.y0 = (g.H - g.H * g.s0) / 2;
      g.travel = Math.max(0, g.w - g.W);
      fig.style.width = `${g.w}px`; fig.style.height = `${g.H}px`;
    };
    measure();
    if (REDUCED || g.travel < g.W * 0.12) {
      section.classList.add('b-pano--fit');
      fig.style.width = ''; fig.style.height = '';
      return;
    }
    // Three stretches of scroll: dive in, travel across, surface. Their lengths are in pixels
    // of scroll, so the travel speed matches the width of the picture.
    const ease = gsap.parseEase('power2.inOut');
    const lerp = (a, b, k) => a + (b - a) * k;
    const lens = () => { const z = window.innerHeight * 0.7; return [z, g.travel * 1.1, z]; };
    const apply = (p) => {
      const [zi, tr, zo] = lens(), L = zi + tr + zo, d = p * L;
      let sc, x, y, dim;
      if (d < zi) { const k = ease(d / zi); sc = lerp(g.s0, 1, k); x = lerp(g.x0, 0, k); y = lerp(g.y0, 0, k); dim = d / zi; }
      else if (d < zi + tr) { sc = 1; y = 0; x = -g.travel * ((d - zi) / tr); dim = 1; }
      else { const k = ease((d - zi - tr) / zo); sc = lerp(1, g.s0, k); x = lerp(-g.travel, g.x0, k); y = lerp(0, g.y0, k); dim = 1 - (d - zi - tr) / zo; }
      gsap.set(fig, { x, y, scale: sc });
      veil.style.opacity = (dim * 0.94).toFixed(3);
      section.classList.toggle('is-deep', dim > 0.5);
      // The map frame shows exactly the part of the picture that is on screen.
      const vis = Math.min(1, g.W / (g.w * sc));
      const left = Math.min(1 - vis, Math.max(0, -x / (g.w * sc)));
      view.style.width = `${vis * 100}%`; view.style.left = `${left * 100}%`;
    };
    gsap.set(fig, { transformOrigin: '0 0' });
    const prog = { p: 0 };
    gsap.to(prog, {
      p: 1, ease: 'none',
      onUpdate: () => apply(prog.p),
      scrollTrigger: {
        trigger: section, pin, start: 'top top',
        end: () => { const [a, b, c] = lens(); return `+=${a + b + c}`; },
        scrub: 0.5, invalidateOnRefresh: true, refreshPriority: 1, anticipatePin: 1,
        onRefreshInit: measure,
        onRefresh: () => apply(prog.p),
        onToggle: (st) => window.wpSetPinned(pinId, st.isActive),
      },
    });
    apply(0);
  }

  // 1. Pinned sections strictly in document order
  let pinIdx = 0;
  main.querySelectorAll('.b-pano, .b-strip, .b-seq').forEach((s) => {
    const id = `al-pin-${++pinIdx}`;
    if (s.classList.contains('b-pano')) {
      setupDive(s, id);
    } else if (s.classList.contains('b-strip')) {
      setupHorizontal(s, s.querySelector('.b-strip__pin'), s.querySelector('.b-strip__track'), {
        bar: s.querySelector('.b-strip__progress i'),
        minRatio: 0.05,
        pinId: id,
        onFit: () => s.classList.add('b-strip--fit'),
      });
    } else if (s.classList.contains('b-seq')) {
      const pin = s.querySelector('.b-seq__pin');
      const figs = [...s.querySelectorAll('.ph--seq')];
      const labels = [...s.querySelectorAll('.b-seq__labels li')];
      labels[0]?.classList.add('is-active');
      if (REDUCED) {
        s.classList.add('is-static');
        return;
      }
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: s,
          pin,
          start: 'top top',
          end: () => `+=${window.innerHeight * Math.max(1, figs.length - 1) * 0.9}`,
          scrub: true,
          invalidateOnRefresh: true,
          refreshPriority: 1,
          anticipatePin: 1,
          onToggle: (st) => window.wpSetPinned(id, st.isActive),
          onUpdate: (st) => {
            const i = Math.min(figs.length - 1, Math.round(st.progress * (figs.length - 1)));
            labels.forEach((l, j) => l.classList.toggle('is-active', j === i));
          },
        },
      });
      figs.slice(1).forEach((f, i) => {
        tl.fromTo(f.querySelector('.al-ph__frame'), { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', ease: 'none', duration: 1 }, i)
          .fromTo(f.querySelector('.al-ph__inner'), { scale: 1.18, yPercent: 8 }, { scale: 1, yPercent: 0, ease: 'none', duration: 1 }, i)
          .fromTo(figs[i].querySelector('.al-ph__inner'), { scale: 1, filter: 'brightness(1)' }, { scale: 0.92, filter: 'brightness(0.55)', ease: 'none', duration: 1 }, i);
      });
    }
  });

  // 2. Photo reveal choreography
  const revealFn = REVEALS[key] || REVEALS.qinghai;
  if (!REDUCED) {
    main.querySelectorAll('.b-full .al-ph, .b-row .al-ph, .b-solo .al-ph, .b-grid .al-ph, .al-next .al-ph').forEach((fig) => {
      const frame = fig.querySelector('.al-ph__frame');
      const inner = fig.querySelector('.al-ph__inner');
      const cap = fig.querySelector('.al-ph__cap');
      const tl = revealFn(frame, inner).pause();
      if (cap) tl.fromTo(cap, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.85, ease: 'power2.out' }, 0.45);
      ScrollTrigger.create({ trigger: fig, start: 'top 90%', once: true, onEnter: () => tl.play() });
    });

    if (key !== 'japan') {
      main.querySelectorAll('.b-full .al-ph__img').forEach((img) => {
        gsap.fromTo(img, { yPercent: -5 }, { yPercent: 5, ease: 'none', scrollTrigger: { trigger: img.closest('.b-full'), start: 'top bottom', end: 'bottom top', scrub: true } });
      });
    }
  }

  // 3. Typography & chapter palette shifts (Datong dark->light, Misc dusk->night)
  if (!REDUCED) {
    // Intro text lights up word by word as you scroll, like synced lyrics.
    const lyric = (el, end) => {
      const parts = [];
      el.childNodes.forEach((n) => {
        if (n.nodeType !== 3) return;
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach((tok) => {
          if (!tok) return;
          if (/^\s+$/.test(tok)) { frag.append(' '); return; }
          // CJK and Japanese go character by character, other text word by word.
          (/[\u3000-\u9fff\uff00-\uffef]/.test(tok) ? [...tok] : [tok]).forEach((t) => {
            const w = document.createElement('span'); w.className = 'ly'; w.textContent = t; parts.push(w); frag.append(w);
          });
        });
        n.replaceWith(frag);
      });
      gsap.set(parts, { opacity: 0.16 });
      gsap.to(parts, { opacity: 1, ease: 'none', stagger: 0.1, scrollTrigger: { trigger: el, start: 'top 85%', end, scrub: 0.4 } });
    };
    main.querySelectorAll('.b-intro__lead, .b-intro__en').forEach((el) => lyric(el, 'bottom 62%'));
    main.querySelectorAll('.b-intro__body, .al-next__kicker').forEach((el) => lyric(el, 'bottom 50%'));
    main.querySelectorAll('.b-intro').forEach((s) => {
      gsap.from(s.children, {
        y: 26,
        duration: 1.0,
        stagger: 0.1,
        ease: 'power3.out',
        scrollTrigger: { trigger: s, start: 'top 84%', once: true },
      });
    });


    main.querySelectorAll('.b-chapter').forEach((s) => {
      gsap.from(s.querySelectorAll('.b-chapter__num, .b-chapter__zh, .b-chapter__en'), {
        y: 24,
        opacity: 0,
        duration: 0.9,
        stagger: 0.08,
        ease: 'expo.out',
        scrollTrigger: { trigger: s, start: 'top 80%', once: true },
      });
      gsap.fromTo(s.querySelector('.b-chapter__rule'), { scaleX: 0 }, { scaleX: 1, duration: 1.1, ease: 'expo.inOut', scrollTrigger: { trigger: s, start: 'top 78%', once: true } });
    });

    main.querySelectorAll('.b-marquee').forEach((s) => {
      const [a, b] = s.querySelectorAll('.b-marquee__line');
      if (a) gsap.fromTo(a, { xPercent: 0 }, { xPercent: -22, ease: 'none', scrollTrigger: { trigger: s, start: 'top bottom', end: 'bottom top', scrub: true } });
      if (b) gsap.fromTo(b, { xPercent: -22 }, { xPercent: 0, ease: 'none', scrollTrigger: { trigger: s, start: 'top bottom', end: 'bottom top', scrub: true } });
    });
  }

  // Chapter drawings draw themselves as the chapter comes up; quotes ink in a character at a time.
  main.querySelectorAll('.b-art path').forEach((path) => {
    const len = path.getTotalLength();
    if (REDUCED) return;
    gsap.fromTo(path, { strokeDasharray: len, strokeDashoffset: len }, {
      strokeDashoffset: 0, ease: 'none',
      scrollTrigger: { trigger: path.closest('.b'), start: 'top 85%', end: 'center 45%', scrub: 0.6 },
    });
  });
  main.querySelectorAll('.b-quote--v').forEach((s) => {
    if (REDUCED) return;
    const st = { trigger: s, start: 'top 75%', end: 'center 40%', scrub: 0.6 };
    gsap.fromTo(s.querySelectorAll('.b-quote__zh span'), { opacity: 0.12 }, { opacity: 1, stagger: 0.12, ease: 'none', scrollTrigger: st });
    const dots = s.querySelectorAll('.b-studs circle');
    if (dots.length) gsap.fromTo(dots, { scale: 0, transformOrigin: '50% 50%' }, { scale: 1, stagger: { each: 0.02, grid: [9, 9], from: 'start' }, ease: 'back.out(3)', scrollTrigger: { trigger: s, start: 'top 85%', end: 'center 50%', scrub: 0.6 } });
  });

  main.querySelectorAll('.b-counter').forEach((s) => {
    const val = s.querySelector('.b-counter__val');
    const to = +val.dataset.to;
    const gauge = s.querySelector('.b-counter__gauge i');
    const fmt = new Intl.NumberFormat('en-US');
    if (REDUCED) {
      val.textContent = fmt.format(to);
      if (gauge) gauge.style.transform = 'scaleY(1)';
      return;
    }
    const st = { v: 0 };
    gsap.to(st, {
      v: to,
      ease: 'power1.inOut',
      scrollTrigger: { trigger: s, start: 'top 85%', end: 'center 45%', scrub: true },
      onUpdate: () => {
        val.textContent = fmt.format(Math.round(st.v));
        if (gauge) gauge.style.transform = `scaleY(${st.v / to})`;
      },
    });
  });

  // Smooth scrubbed palette shifts across multi-act chapters (Datong Shadow->Light, Misc Dusk->Night)
  const paletteChapters = [...main.querySelectorAll('.b-chapter[data-palette]')];
  if (paletteChapters.length > 0) {
    let prev = album.palette;
    paletteChapters.forEach((sec) => {
      const next = JSON.parse(sec.dataset.palette);
      const fromPal = prev;
      ScrollTrigger.create({
        trigger: sec,
        start: 'top 72%',
        end: 'top 32%',
        refreshPriority: -1,
        invalidateOnRefresh: true,
        onEnter: () => {
          document.body.style.setProperty('--bg', next.bg);
          document.body.style.setProperty('--fg', next.fg);
          document.body.style.setProperty('--muted', next.muted);
          document.body.classList.toggle('theme-dark', Boolean(next.dark));
          window.wpSound?.chapter();
        },
        onLeaveBack: () => {
          document.body.style.setProperty('--bg', fromPal.bg);
          document.body.style.setProperty('--fg', fromPal.fg);
          document.body.style.setProperty('--muted', fromPal.muted);
          document.body.classList.toggle('theme-dark', Boolean(fromPal.dark ?? album.dark));
          window.wpSound?.chapter();
        },
      });
      prev = next;
    });
  }

  /* ---------- shared GPU FLIP lightbox + 1:1 Loupe ---------- */
  const lb = window.createLightbox?.({
    getItems: () =>
      allIds.map((id) => {
        const fig = main.querySelector(`.al-ph[data-id="${CSS.escape(id)}"]`);
        const img = fig ? fig.querySelector('.al-ph__img') : hero.querySelector('.al-hero__fallback');
        const c = captionOf(id);
        const m = metaOf(id);
        return {
          el: img,
          previewSrc: PAN_SRCS[id] || `assets/img/${id}`,
          fullSrc: `assets/img/${id}`,
          caption: [c.t, c.e, c.loc].filter(Boolean).join(' · '),
          alt: c.e || id,
          width: m.w,
          height: m.h,
        };
      }),
    onOpen: () => lenis?.stop(),
    onClose: () => lenis?.start(),
  });

  main.addEventListener('click', (e) => {
    if (e.target.closest('a')) return;
    const opener = e.target.closest('[data-open]');
    const fig = e.target.closest('.al-ph');
    const id = opener ? opener.dataset.open : fig?.dataset.id;
    if (!id || !lb) return;
    const idx = Math.max(0, allIds.indexOf(id));
    const srcEl = fig ? fig.querySelector('.al-ph__img') : hero.querySelector('.al-hero__media');
    lb.openAt(idx, srcEl);
  });

  ScrollTrigger.sort();
  document.fonts?.ready.then(() => ScrollTrigger.refresh());
  window.addEventListener('load', () => {
    ScrollTrigger.sort();
    ScrollTrigger.refresh();
  });
})();
