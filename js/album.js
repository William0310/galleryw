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
      const s = document.createElement('section');
      s.className = 'b b-pano';
      const m = metaOf(b.id);
      const c = captionOf(b.id);
      const mapThumb = PAN_SRCS[b.id] || `assets/img/${b.id}`;
      s.style.setProperty('--ar', m.ar.toFixed(4));

      const pin = document.createElement('div');
      pin.className = 'b-pano__pin';
      const track = document.createElement('div');
      track.className = 'b-pano__track';
      track.append(makeFigure(b.id, { caption: false, className: 'ph--pano', eager: true, usePan: true }));

      const metaBar = document.createElement('div');
      metaBar.className = 'b-pano__meta';
      metaBar.innerHTML = `
        <div class="b-pano__cap">
          ${c.t ? `<span class="al-ph__t">${esc(c.t)}</span>` : ''}
          ${c.e ? `<span class="al-ph__e">${esc(c.e)}</span>` : ''}
          ${c.loc ? `<span class="al-ph__loc">${esc(c.loc)}</span>` : ''}
        </div>
        <div class="b-pano__map" aria-hidden="true"><img src="${mapThumb}" alt=""><i></i></div>
        <span class="b-pano__ratio">${m.ar.toFixed(2)} : 1 · panorama</span>
        <button class="b-pano__inspect" type="button" data-open="${b.id}" data-cursor="view">inspect 1:1 ↗</button>`;

      pin.append(track, metaBar);
      s.append(pin);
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
      s.innerHTML = `<span class="b-chapter__num" lang="zh">${esc(b.num)}</span><h2 class="b-chapter__zh" lang="zh">${esc(b.zh)}</h2><p class="b-chapter__en">${esc(b.en)}</p><span class="b-chapter__rule"></span>`;
      return s;
    },
    quote(b) {
      const s = document.createElement('section');
      s.className = 'b b-quote';
      s.innerHTML = `<p class="b-quote__zh" lang="zh">${esc(b.zh)}</p><p class="b-quote__en">${esc(b.en)}</p>`;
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

  // 1. Pinned sections strictly in document order
  let pinIdx = 0;
  main.querySelectorAll('.b-pano, .b-strip, .b-seq').forEach((s) => {
    const id = `al-pin-${++pinIdx}`;
    if (s.classList.contains('b-pano')) {
      setupHorizontal(s, s.querySelector('.b-pano__pin'), s.querySelector('.b-pano__track'), {
        map: s.querySelector('.b-pano__map i'),
        minRatio: 0.16,
        pinId: id,
        onFit: () => s.classList.add('b-pano--fit'),
      });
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
    main.querySelectorAll('.b-intro').forEach((s) => {
      gsap.from(s.children, {
        y: 26,
        opacity: 0,
        duration: 1.0,
        stagger: 0.1,
        ease: 'power3.out',
        scrollTrigger: { trigger: s, start: 'top 84%', once: true },
      });
    });

    main.querySelectorAll('.b-quote').forEach((s) => {
      gsap.fromTo(s.querySelector('.b-quote__zh'), { opacity: 0.18, y: 18 }, { opacity: 1, y: 0, ease: 'none', scrollTrigger: { trigger: s, start: 'top 80%', end: 'center 50%', scrub: true } });
      gsap.fromTo(s.querySelector('.b-quote__en'), { opacity: 0 }, { opacity: 1, scrollTrigger: { trigger: s, start: 'center 65%', end: 'center 45%', scrub: true } });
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
