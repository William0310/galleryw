/* ==========================================================
   行记 — Tactile Web Audio (Woody Click + Shutter + Paper Rustle)
   Zero audio asset files; respects mute state & user gesture policy.
   ========================================================== */
(function () {
  'use strict';

  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;

  let ctx = null;
  let userInteracted = false;
  let muted = false;
  let lastChapterSound = 0;

  try {
    muted = sessionStorage.getItem('wp_muted') === '1';
  } catch (e) {}

  function syncMuteUI() {
    document.querySelectorAll('[data-sound-toggle]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(!muted));
      btn.classList.toggle('is-muted', muted);
      const label = btn.querySelector('.sound-label');
      if (label) label.textContent = muted ? 'sound off' : 'sound';
    });
  }

  function getCtx() {
    if (muted) return null;
    if (!ctx) ctx = new Ctx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playClick() {
    const ac = getCtx();
    if (!ac) return;
    const now = ac.currentTime;

    const osc = ac.createOscillator();
    const oscGain = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(300, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.05);
    oscGain.gain.setValueAtTime(0.0001, now);
    oscGain.gain.exponentialRampToValueAtTime(0.32, now + 0.004);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    osc.connect(oscGain).connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.07);

    const noiseDur = 0.03;
    const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * noiseDur), ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    const noise = ac.createBufferSource();
    noise.buffer = buffer;
    const noiseFilter = ac.createBiquadFilter();
    noiseFilter.type = 'lowpass';
    noiseFilter.frequency.setValueAtTime(620, now);
    const noiseGain = ac.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.16, now + 0.002);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);

    noise.connect(noiseFilter).connect(noiseGain).connect(ac.destination);
    noise.start(now);
    noise.stop(now + noiseDur);
  }

  function playShutter() {
    const ac = getCtx();
    if (!ac) return;
    const now = ac.currentTime;

    // Dual crisp mechanical curtain transient (open + close leaf)
    [0, 0.034].forEach((offset, idx) => {
      const dur = 0.024;
      const buf = ac.createBuffer(1, Math.ceil(ac.sampleRate * dur), ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (data.length * 0.35));
      }
      const src = ac.createBufferSource();
      src.buffer = buf;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(idx === 0 ? 1850 : 1350, now + offset);
      bp.Q.setValueAtTime(1.4, now + offset);
      const g = ac.createGain();
      g.gain.setValueAtTime(idx === 0 ? 0.16 : 0.11, now + offset);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);
      src.connect(bp).connect(g).connect(ac.destination);
      src.start(now + offset);
    });
  }

  function playChapter() {
    if (!userInteracted || muted) return;
    const nowMs = performance.now();
    if (nowMs - lastChapterSound < 900) return;
    lastChapterSound = nowMs;

    const ac = getCtx();
    if (!ac || ac.state !== 'running') return;
    const now = ac.currentTime;

    const dur = 0.14;
    const buf = ac.createBuffer(1, Math.ceil(ac.sampleRate * dur), ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const env = Math.sin((i / data.length) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ac.createBufferSource();
    src.buffer = buf;
    const lp = ac.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(520, now);
    lp.Q.setValueAtTime(0.8, now);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.045, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(lp).connect(g).connect(ac.destination);
    src.start(now);
  }

  function toggleMute() {
    muted = !muted;
    try {
      sessionStorage.setItem('wp_muted', muted ? '1' : '0');
    } catch (e) {}
    syncMuteUI();
    if (!muted) playClick();
  }

  window.wpSound = {
    click: playClick,
    shutter: playShutter,
    chapter: playChapter,
    isMuted: () => muted,
    toggle: toggleMute,
  };

  const SELECTOR =
    'button:not([data-sound-toggle]), [role="button"], .album-link, .menu-list a, .album-home, .end-news, .album-back, .brand, .head-chapter';

  document.addEventListener(
    'pointerdown',
    () => {
      userInteracted = true;
    },
    { passive: true }
  );

  document.addEventListener('click', (e) => {
    userInteracted = true;
    const toggleBtn = e.target.closest('[data-sound-toggle]');
    if (toggleBtn) {
      toggleMute();
      return;
    }
    const btn = e.target.closest(SELECTOR);
    if (!btn || btn.disabled) return;
    playClick();
  });

  syncMuteUI();
})();
