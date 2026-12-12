/* ==========================================================
   行记 — scroll choreography
   ========================================================== */
(function () {
  'use strict';

  gsap.registerPlugin(ScrollTrigger);
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TOUCH = window.matchMedia('(pointer: coarse)').matches;
  const MOBILE = window.innerWidth < 821;
  const PX = MOBILE ? 0.55 : 1; // parallax scale factor

  /* ---------- shared pinned state (pauses focus.js & blurs during pins) ---------- */
  const activePins = new Set();
  window.wpSetPinned = function (key, active) {
    if (active) activePins.add(key);
    else activePins.delete(key);
    document.body.classList.toggle('is-pinned', activePins.size > 0);
  };

  /* ---------- smooth scroll ---------- */
  let lenis = null;
  if (!REDUCED) {
    lenis = new Lenis({ duration: 1.25, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  function scrollToTarget(target) {
    if (lenis) lenis.scrollTo(target, { duration: 1.6, easing: (t) => 1 - Math.pow(1 - t, 4) });
    else document.querySelector(target)?.scrollIntoView({ behavior: 'smooth' });
  }

  /* ---------- text splitting ---------- */
  function splitWords(el, perChar) {
    const walk = (node) => {
      [...node.childNodes].forEach((child) => {
        if (child.nodeType === Node.TEXT_NODE) {
          const frag = document.createDocumentFragment();
          const tokens = child.textContent.split(/(\s+)/);
          tokens.forEach((tok) => {
            if (!tok) return;
            if (/^\s+$/.test(tok)) { frag.appendChild(document.createTextNode(' ')); return; }
            // CJK: every char becomes its own word
            const chunks = perChar === 'cjk' && /[\u3000-\u9fff\uff00-\uffef]/.test(tok) ? [...tok] : [tok];
            chunks.forEach((chunk) => {
              const w = document.createElement('span');
              w.className = 'word';
              if (perChar === true) {
                [...chunk].forEach((c) => {
                  const i = document.createElement('i');
                  i.textContent = c;
                  w.appendChild(i);
                });
              } else {
                const i = document.createElement('i');
                i.textContent = chunk;
                w.appendChild(i);
              }
              frag.appendChild(w);
            });
          });
          node.replaceChild(frag, child);
        } else if (child.nodeType === Node.ELEMENT_NODE && child.tagName !== 'BR' && !child.classList.contains('word')) {
          walk(child);
        }
      });
    };
    walk(el);
    return el.querySelectorAll('.word > i');
  }

  /* ---------- preloader + editorial matte hero intro ---------- */
  const heroStage = document.getElementById('heroStage');
  const heroTop = document.getElementById('heroTop');
  const heroOutline = document.getElementById('heroOutline');
  const heroFrame = document.getElementById('heroFrame');
  const heroReveal = document.getElementById('heroReveal');
  const heroParallax = document.getElementById('heroParallax');
  const heroImg = document.getElementById('heroImg');
  const heroFrameVeil = document.getElementById('heroFrameVeil');
  const heroPlateCap = document.getElementById('heroPlateCap');
  const heroFoot = document.getElementById('heroFoot');

  const heroReady = heroImg
    ? Promise.race([
        (heroImg.complete
          ? (heroImg.decode ? heroImg.decode().catch(() => {}) : Promise.resolve())
          : new Promise((res) => {
              heroImg.addEventListener('load', () => (heroImg.decode ? heroImg.decode().catch(() => {}).finally(res) : res()), { once: true });
              heroImg.addEventListener('error', res, { once: true });
            })),
        new Promise((res) => setTimeout(res, 2500)),
      ])
    : Promise.resolve();

  let FIRST_VISIT = true;
  try { FIRST_VISIT = !sessionStorage.getItem('wp_visited'); sessionStorage.setItem('wp_visited', '1'); } catch (e) {}
  /* The loading animation (山 水 城 海 爱 永恒) plays once, on the first visit of a
     session. Coming back from an album page goes straight to the hero intro; an inline
     script in <head> hides the preloader before first paint so it never flashes. */
  const SPEED = 1;

  const counter = { v: 0 };
  const numEl = document.getElementById('preloaderNum');
  const charEl = document.getElementById('preloaderChar');
  const chars = ['山', '水', '城', '海', '爱', '永恒'];
  let charIdx = 0;

  const charTimer = FIRST_VISIT ? setInterval(() => {
    charIdx = (charIdx + 1) % chars.length;
    charEl.textContent = chars[charIdx];
  }, 360 / SPEED) : 0;

  const countTween = !FIRST_VISIT ? Promise.resolve() : gsap.to(counter, {
    v: 100, duration: 2.1 / SPEED, ease: 'power2.inOut',
    onUpdate: () => { numEl.textContent = String(Math.round(counter.v)).padStart(2, '0'); },
  });

  const heroChars = gsap.utils.toArray('[data-hero-char]');
  const heroWords = gsap.utils.toArray('[data-hero-word]');
  const heroFades = gsap.utils.toArray('[data-hero-fade]');
  if (!REDUCED) {
    gsap.set(heroChars, { yPercent: 112 });
    gsap.set(heroWords, { yPercent: 115 });
    gsap.set(heroFades, { opacity: 0, y: 16 });
    if (heroOutline) gsap.set(heroOutline, { opacity: 0, scale: 0.985 });
    if (heroReveal) gsap.set(heroReveal, { clipPath: 'inset(100% 0% 0% 0%)' });
    if (heroImg) gsap.set(heroImg, { scale: 1.09 });
  }

  Promise.all([heroReady, countTween]).then(() => {
    clearInterval(charTimer);

    const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
    tl.timeScale(SPEED);
    if (FIRST_VISIT) {
      tl.to('.preloader-inner', { opacity: 0, y: -30, duration: 0.55, ease: 'power2.in' })
        .to('#preloader', { yPercent: -100, duration: 1.05, ease: 'expo.inOut' }, '-=0.1')
        .set('#preloader', { display: 'none' })
        .add(() => { document.body.classList.add('theme-anim'); }, '<');
    } else {
      gsap.set('#preloader', { display: 'none' });
      document.body.classList.add('theme-anim');
      tl.to({}, { duration: 0.85 }); // room for the hero reveal's '-=0.85' to start at 0
    }

    if (!REDUCED) {
      if (heroReveal) {
        tl.to(heroReveal, {
          clipPath: 'inset(0% 0% 0% 0%)', duration: 1.35, ease: 'expo.out',
          onComplete: () => gsap.set(heroReveal, { clearProps: 'clipPath' }),
        }, '-=0.85');
      }
      if (heroImg) tl.to(heroImg, { scale: 1, duration: 1.75, ease: 'power3.out' }, '<');
      if (heroOutline) tl.to(heroOutline, { opacity: 1, scale: 1, duration: 1.1, ease: 'power2.out' }, '-=1.25');
      tl.to(heroChars, { yPercent: 0, duration: 1.15, stagger: 0.08 }, '-=1.25')
        .to(heroWords, { yPercent: 0, duration: 1.0, stagger: 0.045 }, '-=0.95')
        .to(heroFades, { opacity: 1, y: 0, duration: 0.9, stagger: 0.1, ease: 'power3.out' }, '-=0.8');
    }
  });

  /* ---------- hero scroll-to-full-bleed + pointer micro-parallax ---------- */
  let heroScrollProgress = 0;

  if (!REDUCED && heroFrame && heroStage && heroOutline) {
    const getFrameInset = () => {
      const top = Math.max(0, heroOutline.offsetTop);
      const left = Math.max(0, heroOutline.offsetLeft);
      const right = Math.max(0, heroStage.clientWidth - left - heroOutline.offsetWidth);
      const bottom = Math.max(0, heroStage.clientHeight - top - heroOutline.offsetHeight);
      return `inset(${top}px ${right}px ${bottom}px ${left}px)`;
    };

    const heroTl = gsap.timeline({
      scrollTrigger: {
        trigger: '#hero',
        start: 'top top',
        end: 'bottom bottom',
        scrub: 0.35,
        invalidateOnRefresh: true,
        onUpdate: (self) => { heroScrollProgress = self.progress; },
      },
    });

    if (heroTop) heroTl.to(heroTop, { y: -44, opacity: 0, ease: 'power1.in', duration: 0.32 }, 0);
    if (heroFoot) heroTl.to(heroFoot, { y: 18, opacity: 0, ease: 'power1.in', duration: 0.28 }, 0);
    heroTl.to(heroOutline, { opacity: 0, ease: 'power1.in', duration: 0.24 }, 0)
      .fromTo(heroFrame,
        { clipPath: getFrameInset },
        { clipPath: 'inset(0px 0px 0px 0px)', ease: 'power2.inOut', duration: 0.72 },
        0
      );
    if (heroReveal) {
      heroTl.fromTo(heroReveal, { scale: 1.035 }, { scale: 1, ease: 'none', duration: 0.78 }, 0);
    }
    if (heroFrameVeil) heroTl.to(heroFrameVeil, { opacity: 1, ease: 'power1.out', duration: 0.28 }, 0.48);
    if (heroPlateCap) heroTl.to(heroPlateCap, { opacity: 1, y: 0, ease: 'power2.out', duration: 0.22 }, 0.58);
  }

  if (!REDUCED && !TOUCH && heroParallax && heroStage) {
    const px = gsap.quickTo(heroParallax, 'x', { duration: 0.9, ease: 'power3.out' });
    const py = gsap.quickTo(heroParallax, 'y', { duration: 0.9, ease: 'power3.out' });
    const ox = heroOutline ? gsap.quickTo(heroOutline, 'x', { duration: 1.05, ease: 'power3.out' }) : null;
    const oy = heroOutline ? gsap.quickTo(heroOutline, 'y', { duration: 1.05, ease: 'power3.out' }) : null;

    window.addEventListener('mousemove', (e) => {
      const rect = heroStage.getBoundingClientRect();
      if (rect.bottom <= 0 || rect.top >= window.innerHeight) return;
      const damp = Math.max(0, 1 - heroScrollProgress * 2.2);
      const nx = (e.clientX / window.innerWidth - 0.5) * 2;
      const ny = (e.clientY / window.innerHeight - 0.5) * 2;
      px(-nx * 10 * damp);
      py(-ny * 7 * damp);
      if (ox && oy) { ox(nx * 3.5 * damp); oy(ny * 2.5 * damp); }
    }, { passive: true });

    document.addEventListener('mouseleave', () => {
      px(0); py(0);
      if (ox && oy) { ox(0); oy(0); }
    });
  }

  /* ---------- progress bar ---------- */
  gsap.to('#progressBar', {
    scaleX: 1, ease: 'none',
    scrollTrigger: { trigger: document.body, start: 'top top', end: 'max', scrub: 0.4 },
  });

  /* ---------- cursor ---------- */
  const cursor = document.getElementById('cursor');
  if (window.matchMedia('(pointer: fine)').matches) {
    const dot = cursor.querySelector('.cursor-dot');
    const ring = cursor.querySelector('.cursor-ring');
    const label = cursor.querySelector('.cursor-label');
    const dotX = gsap.quickTo(dot, 'x', { duration: 0.12, ease: 'power2.out' });
    const dotY = gsap.quickTo(dot, 'y', { duration: 0.12, ease: 'power2.out' });
    const ringX = gsap.quickTo(ring, 'x', { duration: 0.45, ease: 'power3.out' });
    const ringY = gsap.quickTo(ring, 'y', { duration: 0.45, ease: 'power3.out' });
    window.addEventListener('mousemove', (e) => {
      dotX(e.clientX); dotY(e.clientY); ringX(e.clientX); ringY(e.clientY);
    }, { passive: true });
    document.addEventListener('mouseover', (e) => {
      const t = e.target.closest('[data-cursor], a, button');
      if (t) {
        cursor.classList.add('is-view');
        label.textContent = t.dataset.cursor === 'view' ? 'view' : '';
      } else {
        cursor.classList.remove('is-view');
      }
    });
  }

  /* ---------- menu ---------- */
  const menu = document.getElementById('menu');
  const menuBtn = document.getElementById('menuBtn');
  const headChapterBtn = document.getElementById('headChapter');
  const menuWord = menuBtn.querySelector('.menu-btn-word');
  const menuLinks = gsap.utils.toArray('.menu-list a.menu-jump');
  const menuPreviewImg = document.getElementById('menuPreviewImg');
  let menuOpen = false;
  gsap.set(menuLinks, { yPercent: 110 });

  const menuTl = gsap.timeline({ paused: true })
    .set(menu, { visibility: 'visible' })
    .to('.menu-bg', { y: '0%', duration: 0.85, ease: 'expo.inOut' })
    .to(menuLinks, { yPercent: 0, duration: 0.9, stagger: 0.055, ease: 'expo.out' }, '-=0.35')
    .fromTo('.menu-foot', { opacity: 0 }, { opacity: 1, duration: 0.5 }, '-=0.5');
  gsap.set('.menu-bg', { y: '-101%' });

  function toggleMenu(force) {
    menuOpen = typeof force === 'boolean' ? force : !menuOpen;
    document.body.classList.toggle('menu-open', menuOpen);
    menu.classList.toggle('is-open', menuOpen);
    menuBtn.setAttribute('aria-expanded', menuOpen);
    menu.setAttribute('aria-hidden', !menuOpen);
    menuWord.textContent = menuOpen ? menuWord.dataset.close : menuWord.dataset.open;
    if (menuOpen) {
      menuTl.timeScale(1).play();
      if (lenis) lenis.stop();
    } else {
      gsap.to('#menuPreview', { opacity: 0, duration: 0.2, overwrite: true });
      menuTl.timeScale(1.6).reverse().eventCallback('onReverseComplete', () => {
        menu.style.visibility = '';
      });
      if (lenis) lenis.start();
    }
  }
  menuBtn.addEventListener('click', () => toggleMenu());
  if (headChapterBtn) headChapterBtn.addEventListener('click', () => toggleMenu(true));

  document.querySelectorAll('.menu-list li').forEach((li) => {
    const jump = li.querySelector('.menu-jump');
    if (!jump) return;
    li.addEventListener('mouseenter', () => {
      if (!menuPreviewImg || !jump.dataset.preview) return;
      menuPreviewImg.src = jump.dataset.preview;
      gsap.to('#menuPreview', { opacity: 1, duration: 0.4 });
      gsap.fromTo(menuPreviewImg, { scale: 1.12 }, { scale: 1, duration: 0.65, ease: 'power2.out' });
    });
    li.addEventListener('mouseleave', () => gsap.to('#menuPreview', { opacity: 0, duration: 0.3 }));
  });

  document.querySelectorAll('[data-scrollto]').forEach((a) => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      const go = () => scrollToTarget(a.dataset.scrollto);
      if (menuOpen) { toggleMenu(false); setTimeout(go, 450); } else go();
    });
  });

  /* ---------- generic text reveals ---------- */
  document.querySelectorAll('[data-anim]').forEach((el) => {
    const kind = el.dataset.anim;
    if (REDUCED) return;

    if (kind === 'chars' || kind === 'chars-cn') {
      const targets = splitWords(el, kind === 'chars-cn' ? 'cjk' : true);
      gsap.set(targets, { yPercent: 115 });
      gsap.to(targets, {
        yPercent: 0, duration: 1.1, ease: 'expo.out',
        stagger: { each: 0.018, from: 'start' },
        scrollTrigger: { trigger: el, start: 'top 84%', once: true },
      });
    } else if (kind === 'lyric') {
      // Like word-by-word lyrics: every word waits in grey and lights up as the scroll reaches it.
      const targets = splitWords(el, 'cjk');
      gsap.set(targets, { opacity: 0.16 });
      gsap.to(targets, {
        opacity: 1, ease: 'none', stagger: 0.1,
        scrollTrigger: { trigger: el, start: 'top 82%', end: () => (el.offsetHeight > innerHeight * 0.3 ? 'bottom 40%' : 'bottom 55%'), scrub: 0.4, invalidateOnRefresh: true },
      });
    } else if (kind === 'words') {
      const targets = splitWords(el, false);
      gsap.set(targets, { yPercent: 110 });
      gsap.to(targets, {
        yPercent: 0, duration: 1.15, ease: 'expo.out', stagger: 0.028,
        scrollTrigger: { trigger: el, start: 'top 82%', once: true },
      });
    } else {
      gsap.fromTo(el, { opacity: 0, y: 28 }, {
        opacity: 1, y: 0, duration: 1.1, ease: 'power3.out',
        scrollTrigger: { trigger: el, start: 'top 88%', once: true },
      });
    }
  });

  /* ---------- keep trigger positions honest ----------
     Every frame on the page reserves its box up front, so a lazy image landing
     should not move anything. This is the safety net for the case where one
     slips through: a late size change shifts everything below it, and pinned
     scenes would then fire at the wrong scroll position. Debounced so a burst
     of images costs a single recalculation. */
  {
    let pending;
    const resync = () => { clearTimeout(pending); pending = setTimeout(() => ScrollTrigger.refresh(), 250); };
    document.querySelectorAll('img[loading="lazy"]').forEach((img) => {
      if (img.complete) return;
      img.addEventListener('load', resync, { once: true });
    });
  }

  /* ---------- figure reveals ---------- */
  if (!REDUCED) {
    document.querySelectorAll('.ph .ph-frame, .about-photo .ph-frame').forEach((frame) => {
      const img = frame.querySelector('img');
      gsap.set(frame, { clipPath: 'inset(100% 0% 0% 0%)' });
      gsap.set(img, { scale: 1.32 });
      ScrollTrigger.create({
        trigger: frame, start: 'top 88%', once: true,
        onEnter: () => {
          gsap.to(frame, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.35, ease: 'expo.inOut' });
          gsap.to(img, { scale: img.hasAttribute('data-deep') ? 1.0 : 1, duration: 1.8, ease: 'expo.out', delay: 0.1 });
        },
      });
    });

    /* deep parallax inside full-bleed frames */
    document.querySelectorAll('.ph-frame.deep img').forEach((img) => {
      gsap.fromTo(img, { yPercent: -11 }, {
        yPercent: 0, ease: 'none',
        scrollTrigger: { trigger: img.closest('.ph-frame'), start: 'top bottom', end: 'bottom top', scrub: true },
      });
    });

    /* element parallax */
    document.querySelectorAll('[data-speed]').forEach((el) => {
      const speed = parseFloat(el.dataset.speed) * PX;
      gsap.fromTo(el, { y: speed * 220 }, {
        y: speed * -220, ease: 'none',
        scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true },
      });
    });
  }

  /* ---------- zoom reveal (Lijiang) ---------- */
  if (!REDUCED) {
    const zoomTl = gsap.timeline({
      scrollTrigger: {
        trigger: '#zoomPin', start: 'top top', end: '+=170%',
        pin: true, scrub: true, anticipatePin: 1,
        onToggle: (self) => window.wpSetPinned('zoom', self.isActive),
      },
    });
    zoomTl.to('#zoomFrame', { width: '100vw', height: '100vh', ease: 'power1.inOut', duration: 1 })
      .to('#zoomFrame img', { scale: 1, ease: 'none', duration: 1 }, 0)
      .to('#zoomText', { opacity: 0, scale: 0.92, duration: 0.25 }, 0.75);
  } else {
    gsap.set('#zoomFrame', { width: '100vw', height: '100vh' });
  }

  /* ---------- chapter ruler, header indicator & 7 dyed paper stocks ---------- */
  const CHAPTERS = [
    { id: 'qinghai',  nextId: 'xinjiang',  num: '01 / 07', name: '青海 · QINGHAI',  paper: '#F0ECE2', accent: '#A64B2A' },
    { id: 'xinjiang', nextId: 'japan',    num: '02 / 07', name: '新疆 · XINJIANG', paper: '#EFE0D1', accent: '#B85224' },
    { id: 'japan',    nextId: 'beijing',  num: '03 / 07', name: '日本 · JAPAN',    paper: '#F3EFE7', accent: '#B84228' },
    { id: 'beijing',  nextId: 'datong',   num: '04 / 07', name: '北京 · BEIJING',  paper: '#E9DFDE', accent: '#9E3B2B' },
    { id: 'datong',   nextId: 'lijiang',     num: '05 / 07', name: '大同 · DATONG',   paper: null,      accent: null },
    { id: 'lijiang',  nextId: 'misc', num: '06 / 07', name: '丽江 · LIJIANG',  paper: '#DCE6EF', accent: '#2C5E82' },
    { id: 'misc',     nextId: 'about',    num: '07 / 07', name: '杂记 · MISC.',    paper: '#F3EFE7', accent: '#C2451E' },
    { id: 'about',    nextId: 'end',      num: 'AFTERWORD', name: '后记 · ABOUT',  paper: '#F3EFE7', accent: '#C2451E' },
  ];
  const headNum = document.getElementById('headChapterNum');
  const headName = document.getElementById('headChapterName');
  const ruler = document.getElementById('chapterRuler');
  const rulerLinks = ruler ? Array.from(ruler.querySelectorAll('[data-ruler]')) : [];

  function setChapterActive(chap) {
    if (!chap) {
      document.body.classList.remove('has-chapter');
      rulerLinks.forEach((a) => a.classList.remove('is-active'));
      document.body.style.removeProperty('--bg');
      document.body.style.removeProperty('--accent');
      return;
    }
    document.body.classList.add('has-chapter');
    if (headNum) headNum.textContent = chap.num;
    if (headName) headName.textContent = chap.name;
    rulerLinks.forEach((a) => a.classList.toggle('is-active', a.dataset.ruler === chap.id));
    if (chap.paper) {
      document.body.style.setProperty('--bg', chap.paper);
    } else {
      document.body.style.removeProperty('--bg');
    }
    if (chap.accent) {
      document.body.style.setProperty('--accent', chap.accent);
    } else {
      document.body.style.removeProperty('--accent');
    }
    window.wpSound?.chapter();
  }

  ScrollTrigger.create({
    trigger: '#hero',
    start: 'top top',
    end: 'bottom 25%',
    onLeave: () => setChapterActive(CHAPTERS[0]),
    onEnterBack: () => setChapterActive(null),
  });

  CHAPTERS.forEach((chap) => {
    const el = document.getElementById(chap.id);
    if (!el) return;
    ScrollTrigger.create({
      trigger: el,
      start: 'top 55%',
      endTrigger: '#' + chap.nextId,
      end: 'top 55%',
      refreshPriority: -1,
      invalidateOnRefresh: true,
      onEnter: () => setChapterActive(chap),
      onEnterBack: () => setChapterActive(chap),
    });
  });

  /* ---------- theme switching ---------- */
  document.querySelectorAll('[data-theme-dark]').forEach((sec) => {
    const isDatong = sec.id === 'datong';
    ScrollTrigger.create({
      trigger: sec,
      start: isDatong ? 'top 55%' : 'top 58%',
      endTrigger: isDatong ? '#lijiang' : undefined,
      end: isDatong ? 'top 55%' : (sec.id === 'end' ? '+=100000' : 'bottom 42%'),
      refreshPriority: -1,
      invalidateOnRefresh: true,
      onToggle: (self) => document.body.classList.toggle('theme-dark', self.isActive),
    });
  });

  /* ---------- misc dusk horizon reveal ---------- */
  if (document.getElementById('miscPin')) {
    if (!REDUCED) {
      const mTl = gsap.timeline({
        scrollTrigger: {
          trigger: '#miscPin', start: 'top top', end: '+=165%',
          pin: true, scrub: true, anticipatePin: 1,
          onToggle: (self) => window.wpSetPinned('misc', self.isActive),
        },
      });
      gsap.set('#miscPinText', { opacity: 0, y: 24 });
      mTl.to('#miscFrame', { width: '100vw', height: '100vh', ease: 'power1.inOut', duration: 1 })
        .to('#miscFrame img', { scale: 1, ease: 'none', duration: 1 }, 0)
        .to('#miscPinText', { opacity: 1, y: 0, duration: 0.3 }, 0.25)
        .to('#miscPinText', { opacity: 0, y: -18, duration: 0.25 }, 0.78);
    } else {
      gsap.set('#miscFrame', { width: '100vw', height: '100vh' });
    }
  }

  /* ---------- marquee ---------- */
  const marqueeTrack = document.querySelector('#marquee1 .marquee-track');
  if (marqueeTrack && !REDUCED) {
    const loop = gsap.to(marqueeTrack, { xPercent: -50, repeat: -1, duration: 26, ease: 'none' });
    ScrollTrigger.create({
      onUpdate: (self) => {
        const v = gsap.utils.clamp(-4, 4, 1 + Math.abs(self.getVelocity()) / 350);
        gsap.to(loop, { timeScale: self.direction * v, duration: 0.4, overwrite: true });
      },
    });
  }

  /* ---------- aperture reveal (Fuji) ---------- */
  if (!REDUCED) {
    const apTl = gsap.timeline({
      scrollTrigger: {
        trigger: '#aperturePin', start: 'top top', end: '+=190%',
        pin: true, scrub: true, anticipatePin: 1,
        onToggle: (self) => window.wpSetPinned('aperture', self.isActive),
      },
    });
    // 4 explicit components on both ends: the browser collapses the inset()
    // shorthand in computed style, which desyncs gsap's string interpolation
    const startInset = MOBILE ? 'inset(34% 22% 34% 22%)' : 'inset(38% 34% 38% 34%)';
    gsap.set('#apertureText', { opacity: 0, y: 50 });
    apTl.fromTo('#apertureFrame', { clipPath: startInset }, { clipPath: 'inset(0% 0% 0% 0%)', ease: 'power1.inOut', duration: 1, immediateRender: true })
      .to('#apertureFrame img', { scale: 1, ease: 'none', duration: 1 }, 0)
      .to('#apertureText', { opacity: 1, y: 0, duration: 0.3 }, 0.62);
  } else {
    gsap.set('#apertureFrame', { clipPath: 'inset(0% 0% 0% 0%)' });
    gsap.set('#apertureText', { opacity: 1 });
  }

  /* ---------- datong shadow → sky reveal ---------- */
  if (document.getElementById('datongPin')) {
    if (!REDUCED) {
      const dTl = gsap.timeline({
        scrollTrigger: {
          trigger: '#datongPin', start: 'top top', end: '+=185%',
          pin: true, scrub: true, anticipatePin: 1,
          onToggle: (self) => window.wpSetPinned('datong', self.isActive),
        },
      });
      gsap.set('#datongPinText', { opacity: 0, y: 28 });
      // the dark temple layer wipes upward, uncovering the bright dusk plain beneath
      dTl.fromTo('#datongShadow', { clipPath: 'inset(0% 0% 0% 0%)' }, { clipPath: 'inset(100% 0% 0% 0%)', ease: 'power1.inOut', duration: 1, immediateRender: true })
        .fromTo('#datongShadow img', { scale: 1.14 }, { scale: 1.34, ease: 'none', duration: 1 }, 0)
        .fromTo('#datongSky', { scale: 1.28 }, { scale: 1, ease: 'none', duration: 1 }, 0)
        .to('#datongPinText', { opacity: 1, y: 0, duration: 0.28 }, 0.12)
        .to('#datongPinText', { opacity: 0, y: -22, duration: 0.24 }, 0.74);
    } else {
      gsap.set('#datongShadow', { clipPath: 'inset(0% 0% 0% 0%)' });
    }
  }

  /* ---------- shared GPU FLIP lightbox + 1:1 Loupe ---------- */
  const galleryImgs = Array.from(document.querySelectorAll('.ph[data-cursor="view"] img, .about-photo img'));
  const panoPinEl = document.getElementById('panoPin');
  const panoInspectBtn = document.getElementById('panoInspectBtn');

  function readFigCaption(img) {
    const capEl = img.closest('figure')?.querySelector('figcaption');
    if (!capEl) return '';
    return Array.from(capEl.childNodes)
      .map((n) => n.textContent.trim())
      .filter(Boolean)
      .join(' · ');
  }

  const lb = window.createLightbox?.({
    getItems: () => {
      const list = galleryImgs.map((img) => ({
        el: img,
        previewSrc: img.currentSrc || img.src,
        fullSrc: img.src,
        caption: readFigCaption(img),
        alt: img.alt,
      }));
      if (panoPinEl) {
        list.unshift({
          el: panoPinEl,
          previewSrc: 'assets/img/qjpano-pan.webp',
          fullSrc: panoPinEl.dataset.full || 'assets/img/qjpano.webp',
          caption: panoPinEl.dataset.caption || '祁连山中 — the road over the pass',
          alt: 'Panorama of Qilian mountain pass',
          width: 9141,
          height: 1750,
        });
      }
      return list;
    },
    onOpen: () => lenis?.stop(),
    onClose: () => lenis?.start(),
  });

  galleryImgs.forEach((img, i) => {
    img.addEventListener('click', () => {
      if (!lb) return;
      const offset = panoPinEl ? 1 : 0;
      lb.openAt(i + offset, img);
    });
  });

  if (panoInspectBtn && panoPinEl) {
    panoInspectBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      lb?.openAt(0, panoPinEl);
    });
    panoPinEl.addEventListener('dblclick', () => lb?.openAt(0, panoPinEl));
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menuOpen) toggleMenu(false);
  });

  /* ---------- the end ---------- */
  if (!REDUCED) {
    gsap.fromTo('#endImg', { scale: 0.6, opacity: 0.25 }, {
      scale: 1, opacity: 1, ease: 'none',
      scrollTrigger: { trigger: '#end', start: 'top 85%', end: 'top 15%', scrub: 0.5 },
    });
  }
  document.getElementById('backTop').addEventListener('click', () => scrollToTarget('#top'));

  /* ---------- refresh after everything loads ---------- */
  // triggers are created out of document order (pins after theme switches),
  // so re-sort the refresh order before recalculating positions
  ScrollTrigger.sort();
  window.addEventListener('load', () => { ScrollTrigger.sort(); ScrollTrigger.refresh(); });
})();
