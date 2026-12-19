/* 景深 · Depth — the whole journal laid on one long sheet that bends into depth as you scroll.
   Near you the sheet is a floor; further away it curls up into a wall, so its edges converge
   fast at the bottom and run nearly vertical at the top. CSS can't bend one element, so the
   paper is cut into thin strips and every strip / photo / label is placed along that curve.
   Pure DOM + CSS 3D (no WebGL), so it also works opened from file://. */
(() => {
  const A = window.ALBUMS, ORDER = window.ALBUM_ORDER, META = window.PHOTO_META || {}, CAP = window.PHOTO_CAPTIONS || {};
  const IMG = 'assets/img/';
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s) => document.querySelector(s);
  const world = $('#dWorld'), stage = $('#dStage'), spacer = $('#dSpacer');
  const root = document.documentElement;
  const ZH_NUM = ['壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌'];
  const DEG = Math.PI / 180;

  /* ---------- colour helpers ---------- */
  const hex = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const rgba = (h, a) => `rgba(${hex(h).join(',')},${a})`;
  const mix = (h, k) => { const c = hex(h).map((v) => Math.round(v * k)); return `rgb(${c.join(',')})`; };
  const lum = (h) => { const [r, g, b] = hex(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
  const extrude = (h, n) => { const s = []; for (let i = 1; i <= n; i++) s.push(`${i * 0.6}px ${i}px 0 ${mix(h, 1 - i * 0.035)}`); s.push(`${n}px ${n * 1.6}px ${n * 1.2}px rgba(0,0,0,.35)`); return s.join(','); };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = (e0, e1, v) => { const t = clamp((v - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };

  const ratio = (id) => { const m = META[id]; return m ? m[0] / m[1] : 1.5; };
  function photosOf(a) {
    const out = [a.cover];
    a.blocks.forEach((b) => { if (b.id) out.push(b.id); if (b.ids) out.push(...b.ids); });
    const seen = new Set();
    return out.filter((id) => id && !seen.has(id) && seen.add(id)).slice(0, 9);
  }

  function themeVars(node, p) {
    const darkBg = lum(p.bg) < 0.3;
    node.style.setProperty('--bg', p.bg);
    node.style.setProperty('--tc', p.accent);
    node.style.setProperty('--tc2', rgba(p.fg, .62));
    node.style.setProperty('--grid', rgba(p.fg, darkBg ? .07 : .06));
    node.style.setProperty('--edge', rgba(p.fg, .2));
    node.style.setProperty('--slab', mix(p.bg, .55));
    node.style.setProperty('--extrude', extrude(darkBg ? '#7a6238' : p.accent, 11));
  }
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

  /* ---------- geometry ---------- */
  // Every piece lives at a sheet coordinate s (px down the column). Each frame it gets
  // d = distance *up the sheet* from the anchor line near the bottom of the screen, and the
  // curve table turns d into a screen position (y, z) and a lean angle a.
  let W, H, PL, L, yA, persp, cell;
  let AF, AW, D0, D1;              // floor angle, wall angle, bend start/end (in d)
  let dMin, dMax; const STEP = 3;
  let TY, TZ, TA, tblT = -1;
  const pieces = [];                // {node, s, h, kind, ...}
  let bands = [];

  function alpha(d) { return (AF - (AF - AW) * smooth(D0, D1, d)) * DEG; }

  function buildTable(T) {
    const n = Math.round((dMax - dMin) / STEP) + 1, i0 = Math.round(-dMin / STEP);
    TY = new Float32Array(n); TZ = new Float32Array(n); TA = new Float32Array(n);
    for (let i = 0; i < n; i++) TA[i] = T * alpha(dMin + i * STEP);
    TY[i0] = yA; TZ[i0] = 0;
    for (let i = i0 + 1; i < n; i++) { const a = (TA[i - 1] + TA[i]) / 2; TY[i] = TY[i - 1] - STEP * Math.cos(a); TZ[i] = TZ[i - 1] - STEP * Math.sin(a); }
    for (let i = i0 - 1; i >= 0; i--) { const a = (TA[i] + TA[i + 1]) / 2; TY[i] = TY[i + 1] + STEP * Math.cos(a); TZ[i] = TZ[i + 1] + STEP * Math.sin(a); }
    tblT = T;
  }
  function at(arr, d) {
    const f = (d - dMin) / STEP, i = Math.floor(f);
    if (i < 0) return arr[0]; if (i >= arr.length - 1) return arr[arr.length - 1];
    return arr[i] + (arr[i + 1] - arr[i]) * (f - i);
  }

  /* ---------- building pieces ---------- */
  function add(node, x, s, w, h, kind, extra = {}) {
    node.classList.add('pe');
    node.style.left = (PL + x) + 'px'; node.style.width = w + 'px'; node.style.height = h + 'px';
    world.appendChild(node);
    const p = Object.assign({ node, s, h, kind, shown: true }, extra);
    pieces.push(p);
    return p;
  }

  function paper(s0, h, pal, cls) {
    // the sheet itself, cut into strips that can follow the bend
    const S = cell; // one strip per grid row: the seams fall on the grid lines
    for (let t = 0; t < h; t += S) {
      const sh = Math.min(S, h - t);
      const st = el('div', 'strip' + (cls ? ' ' + cls : ''));
      st.style.backgroundColor = pal.bg;
      st.style.setProperty('--grid', rgba(pal.fg, lum(pal.bg) < 0.3 ? .07 : .06));
      st.style.setProperty('--edge', rgba(pal.fg, .22));
      add(st, 0, s0 + t, W, sh + 1, 'strip');
    }
  }

  function photo(id) {
    const c = CAP[id] || {};
    const img = new Image();
    img.decoding = 'async'; img.dataset.src = IMG + id; img.alt = c.e || c.t || ''; img.dataset.id = id;
    return img;
  }

  function flatBlock(html, s, h, pal, css = '') {
    const n = el('div', 'flatblock', html);
    if (pal) themeVars(n, pal);
    n.style.cssText += css;
    return add(n, 0, s, W, h, 'flat');
  }

  function build() {
    world.innerHTML = ''; pieces.length = 0; bands = [];
    const vw = innerWidth, vh = innerHeight, mobile = vw < 900;
    W = Math.round(mobile ? vw * 0.98 : Math.min(1280, Math.max(640, vw * 0.72)));
    H = vh; PL = (vw - W) / 2; cell = W / 12;
    // the curve: a floor near you, curling up into a wall in the distance
    AF = REDUCED ? 0 : mobile ? 66 : 70;
    AW = REDUCED ? 0 : mobile ? 12 : 14;
    D0 = vh * 0.3; D1 = vh * (mobile ? 2.1 : 2.4);
    yA = vh * 0.94;
    persp = Math.round(mobile ? Math.max(700, vh * 0.95) : Math.max(950, vh * 1.05));
    dMin = -Math.ceil(vh * 1.2 / STEP) * STEP; dMax = Math.ceil(vh * 7 / STEP) * STEP;
    root.style.setProperty('--W', W + 'px');
    root.style.setProperty('--persp', persp + 'px');
    tblT = -1;
    const g = W * 0.08;
    let y = 0;

    /* hero */
    const dark = { bg: '#111318', fg: '#ebe6dc', accent: '#ebe6dc' };
    // the opening sheet borrows the homepage hero: cream paper, a spaced title, one matted plate
    const home = { bg: '#f3efe7', fg: '#1d1a16', accent: '#c2451e' };
    const heroH = vh * 1.02;
    paper(0, heroH, home, 'strip--home');
    flatBlock(`<div class="h-top">
        <p class="h-kicker">a photographic record · 2023 — 2026</p>
        <h1 class="h-cn">WPHOTOGRAPHS</h1>
        <p class="h-en">A Travelogue by William</p>
      </div>`, vh * (mobile ? 0.11 : 0.09), vh * 0.17, home);
    const fTop = vh * (mobile ? 0.3 : 0.29), fBot = vh * (mobile ? 0.86 : 0.875);
    const fSide = mobile ? W * 0.06 : W * 0.09;
    const fw = W - 2 * fSide, fh = fBot - fTop;
    // corner ticks printed on the paper, the plate itself lifts away from them
    flatBlock(`<div class="h-matte" style="left:${fSide}px;width:${fw}px;height:${fh}px"><i class="tl"></i><i class="tr"></i><i class="bl"></i><i class="br"></i></div>`, fTop, fh, home);
    {
      const node = el('div', 'it it--lift it--plate');
      themeVars(node, home);
      const shade = el('div', 'shade'), card = el('div', 'card');
      const img = photo('liuli.webp'); img.alt = 'Autumn maple foliage reflected in the dark lacquer table of Rurikoin, Kyoto';
      card.append(img, el('div', 'h-cap', '<span>Plate 00 · Opening Frame</span><span>35.06°N 135.80°E — Rurikoin, Kyoto</span>'));
      node.append(shade, card);
      add(node, fSide, fTop, fw, fh, 'lift', { card, shade, img, lift: W * 0.09, yaw: 0 });
    }
    flatBlock(`<div class="h-foot"><span>35.06°N 135.80°E — Rurikoin, Kyoto</span><span class="h-cue"><i></i>scroll</span><span lang="zh">京都 · 琉璃光院</span></div>`,
      vh * 0.92, vh * 0.06, home, `padding:0 ${fSide}px`);
    bands.push({ y: 0, h: heroH, key: null });
    y = heroH;

    /* albums */
    ORDER.forEach((key, ai) => {
      const a = A[key]; if (!a) return;
      const p = a.palette, y0 = y;
      y += W * 0.12;
      flatBlock(`<div class="t-meta"><b>${a.no} / 0${ORDER.length}</b><span>${a.coords}</span><span>${a.note}</span></div>`, y, 24, p, `padding:0 ${g}px`);
      y += W * 0.05;

      const th = W * 0.34;
      const tnode = el('div', 'it it--title');
      themeVars(tnode, p);
      const tcard = el('div', 'card', `<span class="t-big" lang="zh">${a.zh}</span><span class="t-en">${a.title} — ${a.name}</span>`);
      tnode.append(tcard);
      const title = add(tnode, g, y, W - 2 * g, th, 'title', { card: tcard });
      y += th + W * 0.08;

      photosOf(a).forEach((id, i) => {
        const r = ratio(id);
        let w, x;
        if (i === 0) { w = r < 1 ? W * 0.62 : W - 2 * g; x = (W - w) / 2; }
        else if (r > 2.1) { w = W - 2 * g; x = g; }
        else {
          const k = i % 3;
          w = W * (k === 0 ? 0.66 : 0.54);
          if (r < 1) w *= 0.72;
          x = k === 1 ? g : k === 2 ? W - g - w : (W - w) / 2;
        }
        const h = w / r;
        const node = el('div', 'it it--lift');
        themeVars(node, p);
        const shade = el('div', 'shade'), card = el('div', 'card');
        const img = photo(id);
        card.appendChild(img);
        node.append(shade, card);
        // every photo floats; heights vary so the stack reads in layers
        const lift = W * (0.05 + 0.11 * (((i * 7 + ai * 3) % 5) / 4));
        add(node, x, y, w, h, 'lift', { card, shade, img, lift, yaw: (i % 2 ? 1 : -1) * (1 + (i % 3)) });

        const c = CAP[id];
        const sideRoom = x > W * 0.3 || x + w < W * 0.7;
        if (c && W > 600 && sideRoom) {
          const side = x > W * 0.3 ? 'l' : 'r';
          const nx = side === 'r' ? x + w + 38 : x - 38;
          const loc = (c.loc || '').replace(/</g, '');
          const nd = el('div', 'note note--' + side, `<b lang="zh">${c.t}</b>${String(i + 1).padStart(2, '0')} · ${loc}<i></i>`);
          if (side === 'r') nd.style.left = nx + 'px'; else nd.style.right = (W - nx) + 'px';
          const ld = nd.querySelector('i'); ld.style.width = '24px';
          if (side === 'l') ld.style.left = 'calc(100% + 14px)'; else ld.style.right = 'calc(100% + 14px)';
          const wrap = el('div', 'flatblock'); themeVars(wrap, p); wrap.appendChild(nd);
          add(wrap, 0, y + h * 0.42, W, 40, 'flat');
        }
        y += h + W * 0.12;
      });

      flatBlock(`<div class="t-end"><p class="t-meta"><b lang="zh">卷${ZH_NUM[ai]}终</b><span>End of album ${a.no}</span></p>
        <a class="cta" href="album.html?a=${key}">Open album <span aria-hidden="true">↗</span></a></div>`, y, 50, p, `padding:0 ${g}px`);
      y += W * 0.16;
      paper(y0, y - y0, p); // the sheet sits 1px+ below every other piece, so 3D sorting keeps it underneath
      bands.push({ y: y0, h: y - y0, key, title });
    });

    /* outro */
    const outH = vh * 0.9;
    paper(y, outH, dark, 'strip--dark');
    flatBlock(`<div class="hero-in"><p class="hero-k">End of the road</p><p class="hero-e" lang="zh" style="font-family:var(--cjk);font-style:normal;letter-spacing:.2em">路的尽头</p>
      <a class="cta" href="index.html" style="--tc:#ebe6dc;--bg:#111318">← Back to 行记</a></div>`, y + W * 0.12, outH * 0.6, dark, `padding:0 ${g}px`);
    bands.push({ y, h: outH, key: null });
    y += outH;
    L = y;

    /* rulers along both edges */
    for (let t = 0; t < L; t += 100) {
      const major = t % 500 === 0;
      const lab = `<span>${String(t).padStart(5, '0')}</span>`;
      const row = el('div', 'tickrow' + (major ? '' : ' tickrow--minor'), `<div class="tick tick--l">${lab}</div><div class="tick tick--r">${lab}</div>`);
      add(row, 0, t, W, 12, 'flat');
    }

    spacer.style.height = Math.round(L - yA + vh * 0.9) + 'px';
    buildIndex();
  }

  /* ---------- index + leader ---------- */
  const idx = $('#dIndex');
  function buildIndex() {
    idx.innerHTML = ORDER.map((k) => `<a href="#${k}" data-k="${k}"><i></i><span lang="zh">${A[k].zh}</span><span>${A[k].name}</span></a>`).join('');
    idx.querySelectorAll('a').forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault();
      const b = bands.find((x) => x.key === a.dataset.k);
      if (b) scrollTo({ top: Math.max(0, b.title.s - yA + H * 0.55), behavior: REDUCED ? 'auto' : 'smooth' });
    }));
  }

  /* ---------- per frame ---------- */
  let cur = scrollY, last = performance.now(), active = null, readT = 0;
  const leaderPath = $('#dLeaderPath'), leaderDot = $('#dLeaderDot'), depthEl = $('#dDepth'), coordEl = $('#dCoord'), hint = $('#dHint');

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const target = scrollY;
    cur += (target - cur) * (REDUCED ? 1 : 1 - Math.exp(-dt * 9));
    if (Math.abs(target - cur) < 0.05) cur = target;

    // the page bends back over the first ~80% of a screen
    const T = REDUCED ? 0 : smooth(0, H * 0.8, cur);
    readT = T;
    if (Math.abs(T - tblT) > 0.0005) buildTable(T);
    stage.style.setProperty('--fog', (T * 0.7).toFixed(3));
    hint.style.opacity = cur > 40 ? 0 : 1;

    const line = cur + yA, zMax = persp * 0.82;
    for (const p of pieces) {
      const dc = line - (p.s + p.h / 2);
      if (dc < dMin + 10 || dc > dMax - 10) { if (p.shown) { p.node.style.visibility = 'hidden'; p.shown = false; } continue; }
      const yy = at(TY, dc), zz = at(TZ, dc), a = at(TA, dc);
      if (zz > zMax || yy < -H * 0.6 || yy > H * 1.8) { if (p.shown) { p.node.style.visibility = 'hidden'; p.shown = false; } continue; }
      if (!p.shown) { p.node.style.visibility = ''; p.shown = true; }
      // keep rigid pieces clear of the paper as it curls under them
      const sag = p.kind === 'strip' ? 0 : 1 + p.h * Math.abs(at(TA, dc + p.h / 2) - at(TA, dc - p.h / 2)) / 8;
      p.node.style.transform = `translate3d(0,${(yy - p.h / 2).toFixed(2)}px,${zz.toFixed(2)}px) rotateX(${a.toFixed(4)}rad) translateZ(${sag.toFixed(2)}px)`;

      if (p.kind === 'lift') {
        if (p.img && dc > -H * 2.6) { p.img.src = p.img.dataset.src; p.img = null; }
        // rises as it travels up the floor, fully afloat by the time the sheet starts to curl
        const k = T * smooth(-H * 0.15, H * 0.75, dc);
        p.card.style.transform = `translateZ(${(k * p.lift + 0.5).toFixed(1)}px) rotateZ(${(p.yaw * k).toFixed(2)}deg)`;
        p.shade.style.opacity = (k * 0.6).toFixed(3);
        p.shade.style.filter = `blur(${(6 + k * 26).toFixed(0)}px)`;
        p.shade.style.transform = `translate(${(k * 2).toFixed(1)}%, ${(k * 4).toFixed(1)}%)`;
      } else if (p.kind === 'title') {
        const k = T * smooth(-H * 0.1, H * 0.55, dc);
        p.card.style.transform = `rotateX(${(-k * a * 0.95).toFixed(4)}rad) translateZ(1px)`;
      }
    }

    let now_ = null;
    const probe = line - H * 0.45;
    for (const b of bands) if (b.key && probe >= b.y && probe < b.y + b.h) now_ = b;
    if (now_ !== active) {
      active = now_;
      idx.querySelectorAll('a').forEach((a) => a.classList.toggle('is-on', !!active && a.dataset.k === active.key));
      coordEl.textContent = active ? `${A[active.key].zh} · ${A[active.key].coords}` : '—';
    }
    depthEl.textContent = String(Math.round(cur)).padStart(5, '0');
    drawLeader();
    drawTerrain(now);
    requestAnimationFrame(frame);
  }

  function hideLeader() { leaderPath.style.opacity = 0; leaderDot.style.opacity = 0; }
  function drawLeader() {
    if (!active || innerWidth < 1200) return hideLeader();
    const link = idx.querySelector('a.is-on'); if (!link) return hideLeader();
    const r0 = link.getBoundingClientRect();
    const r1 = active.title.card.querySelector('.t-big').getBoundingClientRect();
    if (r1.bottom < 40 || r1.top > innerHeight - 40 || !active.title.shown) return hideLeader();
    const x0 = r0.right + 10, y0 = r0.top + r0.height / 2, x1 = r1.left - 10, y1 = r1.top + r1.height * 0.55, mx = x0 + (x1 - x0) * 0.5;
    leaderPath.setAttribute('d', `M${x0},${y0} C${mx},${y0} ${mx},${y1} ${x1},${y1}`);
    leaderDot.setAttribute('cx', x1); leaderDot.setAttribute('cy', y1);
    leaderPath.style.opacity = 1; leaderDot.style.opacity = 1;
  }

  /* ---------- wireframe terrain in the void ---------- */
  const cv = $('#dTerrain'), cx = cv.getContext('2d'), altEl = $('#dTerrainAlt');
  const N = 20;
  const hgt = (x, z) => {
    const r = Math.hypot(x - 0.1, z + 0.05);
    return 0.62 * Math.exp(-r * r * 5.5) + 0.22 * Math.exp(-((x + 0.45) ** 2 + (z - 0.35) ** 2) * 9) + 0.05 * Math.sin(x * 9 + z * 4) * Math.cos(z * 7);
  };
  const mesh = [];
  for (let i = 0; i <= N; i++) { mesh[i] = []; for (let j = 0; j <= N; j++) { const x = i / N * 2 - 1, z = j / N * 2 - 1; mesh[i][j] = [x, hgt(x, z), z]; } }
  function drawTerrain(now) {
    if (innerWidth < 1200) return;
    const dpr = Math.min(2, devicePixelRatio || 1), w = 280, h = 220;
    if (cv.width !== w * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, w, h);
    const ang = now * 0.00012 + cur * 0.0009, ca = Math.cos(ang), sa = Math.sin(ang);
    const pitch = 0.5 + readT * 0.35, cp = Math.cos(pitch), sp = Math.sin(pitch);
    const proj = ([x, y, z]) => {
      const rx = x * ca - z * sa, rz = x * sa + z * ca;
      const yy = y * cp - rz * sp, zz = y * sp + rz * cp + 3.2;
      const f = 300 / zz; return [w / 2 + rx * f, h * 0.62 - yy * f];
    };
    const P = mesh.map((row) => row.map(proj));
    cx.lineWidth = 0.7;
    for (let i = 0; i <= N; i++) {
      cx.beginPath(); for (let j = 0; j <= N; j++) { const [a, b] = P[i][j]; j ? cx.lineTo(a, b) : cx.moveTo(a, b); }
      cx.strokeStyle = 'rgba(235,230,220,.28)'; cx.stroke();
      cx.beginPath(); for (let j = 0; j <= N; j++) { const [a, b] = P[j][i]; j ? cx.lineTo(a, b) : cx.moveTo(a, b); }
      cx.strokeStyle = 'rgba(235,230,220,.14)'; cx.stroke();
    }
    const [sx, sy] = proj([0.1, hgt(0.1, -0.05), -0.05]);
    cx.fillStyle = '#ebe6dc'; cx.beginPath(); cx.arc(sx, sy, 2.4, 0, 7); cx.fill();
    cx.strokeStyle = 'rgba(235,230,220,.5)'; cx.beginPath(); cx.moveTo(sx, sy); cx.lineTo(sx, sy - 26); cx.lineTo(sx + 30, sy - 26); cx.stroke();
    const alt = active ? (A[active.key].note || '') : '3,120 m';
    if (altEl.textContent !== alt) altEl.textContent = alt;
  }

  /* ---------- lightbox ---------- */
  const lb = $('#dLb'), lbImg = $('#dLbImg'), lbCap = $('#dLbCap');
  world.addEventListener('click', (e) => {
    const img = e.target.closest('img'); if (!img) return;
    const c = CAP[img.dataset.id] || {};
    lbImg.src = img.src; lbImg.alt = img.alt;
    lbCap.innerHTML = c.t ? `<b lang="zh">${c.t}</b>${c.e || ''}${c.loc ? ' · ' + c.loc : ''}` : '';
    lb.hidden = false;
  });
  lb.addEventListener('click', () => { lb.hidden = true; });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') lb.hidden = true; });

  /* ---------- boot ---------- */
  let rz, lastW = innerWidth;
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (Math.abs(innerWidth - lastW) > 40 || Math.abs(innerHeight - H) > 140) { lastW = innerWidth; build(); } }, 200); });
  build();
  requestAnimationFrame(frame);
})();
