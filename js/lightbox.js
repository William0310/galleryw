/* ==========================================================
   行记 — Shared GPU FLIP Lightbox + 1:1 Optical Loupe
   - Zero-layout-thrash GPU transform FLIP open & close
   - Keyboard (←/→/Esc/Z), touch swipe, & Prev/Next navigation
   - Full-resolution plate loading (data-full) + 2.6× Darkroom Loupe
   ========================================================== */
(function () {
  'use strict';

  window.createLightbox = function ({ getItems, onOpen, onClose } = {}) {
    const lightbox = document.getElementById('lightbox');
    const lbImg = document.getElementById('lightboxImg');
    const lbVeil = document.getElementById('lightboxVeil');
    const lbCap = document.getElementById('lightboxCap');
    const lbCount = document.getElementById('lightboxCount');
    const lbClose = document.getElementById('lightboxClose');
    const lbPrev = document.getElementById('lightboxPrev');
    const lbNext = document.getElementById('lightboxNext');
    const lbLoupeBtn = document.getElementById('lightboxLoupeBtn');
    const lbLoupe = document.getElementById('lightboxLoupe');
    if (!lightbox || !lbImg) return null;

    const FINE = window.matchMedia('(pointer: fine)').matches;
    let items = [];
    let currentIdx = 0;
    let isOpen = false;
    let loupePinned = false;
    let loupeHolding = false;
    let activeLoadToken = 0;
    let currentSrc = '';

    function computeTargetBox(natW, natH) {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const margin = Math.min(vw, vh) * 0.06;
      const sidePad = vw > 760 ? 112 : 20;
      const maxW = Math.max(160, vw - margin * 2 - sidePad);
      const maxH = Math.max(160, vh - margin * 2 - 74);
      const ratio = Math.min(maxW / Math.max(natW, 1), maxH / Math.max(natH, 1));
      const tw = natW * ratio;
      const th = natH * ratio;
      return {
        tw,
        th,
        tx: (vw - tw) * 0.5,
        ty: (vh - th - 40) * 0.5,
      };
    }

    function updateMeta(idx) {
      const item = items[idx];
      if (!item) return;
      if (lbCap) lbCap.textContent = item.caption || '';
      if (lbCount) {
        lbCount.textContent = `${String(idx + 1).padStart(2, '0')} / ${String(items.length).padStart(2, '0')}`;
      }
      if (lbPrev) lbPrev.disabled = items.length <= 1;
      if (lbNext) lbNext.disabled = items.length <= 1;
    }

    function setActiveSource(item) {
      const previewSrc = item.previewSrc || item.fullSrc;
      const fullSrc = item.fullSrc || previewSrc;
      const token = ++activeLoadToken;
      currentSrc = previewSrc;
      lbImg.src = previewSrc;
      lbImg.alt = item.alt || item.caption || '';

      if (fullSrc && fullSrc !== previewSrc) {
        const hi = new Image();
        hi.onload = () => {
          if (token !== activeLoadToken || !isOpen) return;
          currentSrc = fullSrc;
          lbImg.src = fullSrc;
          if (lbLoupe && (loupePinned || loupeHolding)) {
            lbLoupe.style.backgroundImage = `url("${currentSrc}")`;
          }
        };
        hi.src = fullSrc;
      }
    }

    function setLoupeActive(active) {
      if (!lbLoupe) return;
      if (!FINE) {
        // On touch devices, toggle crisp 2× center zoom
        lbImg.classList.toggle('is-touch-zoom', active);
        if (lbLoupeBtn) lbLoupeBtn.classList.toggle('is-active', active);
        return;
      }
      lightbox.classList.toggle('is-loupe', active);
      if (lbLoupeBtn) lbLoupeBtn.classList.toggle('is-active', loupePinned);
      if (active) {
        lbLoupe.style.backgroundImage = `url("${currentSrc}")`;
      }
    }

    function updateLoupePos(clientX, clientY) {
      if (!FINE || !lbLoupe || (!loupePinned && !loupeHolding)) return;
      const r = lbImg.getBoundingClientRect();
      if (
        clientX < r.left ||
        clientX > r.right ||
        clientY < r.top ||
        clientY > r.bottom
      ) {
        lbLoupe.style.opacity = '0';
        return;
      }
      lbLoupe.style.opacity = '1';
      const nx = (clientX - r.left) / Math.max(r.width, 1);
      const ny = (clientY - r.top) / Math.max(r.height, 1);
      const zoom = 2.6;
      const lensSize = 220;
      const half = lensSize * 0.5;
      const bgW = r.width * zoom;
      const bgH = r.height * zoom;
      const bgX = -(nx * bgW - half);
      const bgY = -(ny * bgH - half);

      lbLoupe.style.transform = `translate3d(${(clientX - half).toFixed(1)}px, ${(clientY - half).toFixed(1)}px, 0)`;
      lbLoupe.style.backgroundSize = `${bgW.toFixed(1)}px ${bgH.toFixed(1)}px`;
      lbLoupe.style.backgroundPosition = `${bgX.toFixed(1)}px ${bgY.toFixed(1)}px`;
    }

    function openAt(idx, sourceEl) {
      items = (typeof getItems === 'function' ? getItems() : items) || [];
      if (!items.length) return;
      currentIdx = Math.max(0, Math.min(items.length - 1, idx));
      const item = items[currentIdx];

      if (isOpen) {
        stepTo(currentIdx);
        return;
      }
      isOpen = true;
      loupePinned = false;
      loupeHolding = false;
      setLoupeActive(false);

      const el = sourceEl || item.el;
      const rect = el ? el.getBoundingClientRect() : { left: window.innerWidth * 0.25, top: window.innerHeight * 0.25, width: 320, height: 220 };
      const natW = item.width || el?.naturalWidth || rect.width || 1200;
      const natH = item.height || el?.naturalHeight || rect.height || 800;
      const box = computeTargetBox(natW, natH);

      setActiveSource(item);
      updateMeta(currentIdx);

      lightbox.classList.add('is-open');
      lightbox.setAttribute('aria-hidden', 'false');
      document.body.classList.add('is-lightbox');
      onOpen?.();
      window.wpSound?.shutter();

      gsap.killTweensOf([lbImg, lbVeil, lbCap, lbCount, lbClose, lbPrev, lbNext, lbLoupeBtn]);
      gsap.set(lbImg, {
        left: box.tx,
        top: box.ty,
        width: box.tw,
        height: box.th,
        opacity: 1,
        transformOrigin: 'top left',
      });

      const dx = rect.left - box.tx;
      const dy = rect.top - box.ty;
      const sx = rect.width / Math.max(box.tw, 1);
      const sy = rect.height / Math.max(box.th, 1);

      gsap.to(lbVeil, { opacity: 1, duration: 0.42, ease: 'power2.out' });
      gsap.fromTo(
        lbImg,
        { x: dx, y: dy, scaleX: sx, scaleY: sy },
        { x: 0, y: 0, scaleX: 1, scaleY: 1, duration: 0.68, ease: 'expo.inOut' }
      );
      gsap.to([lbCap, lbCount, lbClose, lbPrev, lbNext, lbLoupeBtn].filter(Boolean), {
        opacity: 1,
        duration: 0.36,
        delay: 0.28,
      });
    }

    function stepTo(nextIdx) {
      if (!isOpen || items.length <= 1) return;
      currentIdx = (nextIdx + items.length) % items.length;
      const item = items[currentIdx];
      loupeHolding = false;
      if (!loupePinned) setLoupeActive(false);

      const natW = item.width || item.el?.naturalWidth || 1200;
      const natH = item.height || item.el?.naturalHeight || 800;
      const box = computeTargetBox(natW, natH);

      gsap.to(lbImg, {
        opacity: 0,
        scale: 0.97,
        duration: 0.16,
        ease: 'power2.in',
        onComplete: () => {
          setActiveSource(item);
          updateMeta(currentIdx);
          gsap.set(lbImg, {
            left: box.tx,
            top: box.ty,
            width: box.tw,
            height: box.th,
            x: 0,
            y: 0,
            scaleX: 1,
            scaleY: 1,
          });
          gsap.fromTo(
            lbImg,
            { opacity: 0, scale: 0.985 },
            { opacity: 1, scale: 1, duration: 0.26, ease: 'power2.out' }
          );
        },
      });
      window.wpSound?.click();
    }

    function close() {
      if (!isOpen) return;
      isOpen = false;
      loupePinned = false;
      loupeHolding = false;
      setLoupeActive(false);
      lbImg.classList.remove('is-touch-zoom');

      const item = items[currentIdx];
      const srcEl = item?.el;
      const r = srcEl ? srcEl.getBoundingClientRect() : null;
      const canFlipBack =
        r && r.width > 10 && r.height > 10 && r.bottom > 0 && r.top < window.innerHeight;

      gsap.to([lbCap, lbCount, lbClose, lbPrev, lbNext, lbLoupeBtn].filter(Boolean), {
        opacity: 0,
        duration: 0.18,
      });

      const finish = () => {
        lightbox.classList.remove('is-open');
        lightbox.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('is-lightbox');
        gsap.set(lbImg, { clearProps: 'transform,opacity' });
        onClose?.();
      };

      if (canFlipBack) {
        const cur = lbImg.getBoundingClientRect();
        const dx = r.left - cur.left;
        const dy = r.top - cur.top;
        const sx = r.width / Math.max(cur.width, 1);
        const sy = r.height / Math.max(cur.height, 1);
        gsap.to(lbVeil, { opacity: 0, duration: 0.45, delay: 0.12 });
        gsap.to(lbImg, {
          x: dx,
          y: dy,
          scaleX: sx,
          scaleY: sy,
          duration: 0.52,
          ease: 'expo.inOut',
          onComplete: finish,
        });
      } else {
        gsap.to(lbImg, { opacity: 0, scale: 0.96, duration: 0.3, ease: 'power2.in' });
        gsap.to(lbVeil, { opacity: 0, duration: 0.36, onComplete: finish });
      }
    }

    // Wire controls
    if (lbVeil) lbVeil.addEventListener('click', close);
    if (lbClose) lbClose.addEventListener('click', close);
    if (lbPrev) lbPrev.addEventListener('click', () => stepTo(currentIdx - 1));
    if (lbNext) lbNext.addEventListener('click', () => stepTo(currentIdx + 1));

    if (lbLoupeBtn) {
      lbLoupeBtn.addEventListener('click', () => {
        loupePinned = !loupePinned;
        setLoupeActive(loupePinned);
        if (loupePinned && FINE) {
          const r = lbImg.getBoundingClientRect();
          updateLoupePos(r.left + r.width * 0.5, r.top + r.height * 0.5);
        }
      });
    }

    if (FINE) {
      lbImg.addEventListener('mousedown', (e) => {
        if (!isOpen || e.button !== 0) return;
        loupeHolding = true;
        setLoupeActive(true);
        updateLoupePos(e.clientX, e.clientY);
      });
      window.addEventListener('mousemove', (e) => {
        if (!isOpen) return;
        updateLoupePos(e.clientX, e.clientY);
      }, { passive: true });
      window.addEventListener('mouseup', () => {
        if (!loupeHolding) return;
        loupeHolding = false;
        if (!loupePinned) setLoupeActive(false);
      });
    }

    // Touch swipe navigation on lightbox
    let tsX = 0;
    let tsY = 0;
    lightbox.addEventListener(
      'touchstart',
      (e) => {
        if (!isOpen || e.touches.length !== 1 || lbImg.classList.contains('is-touch-zoom')) return;
        tsX = e.touches[0].clientX;
        tsY = e.touches[0].clientY;
      },
      { passive: true }
    );
    lightbox.addEventListener(
      'touchend',
      (e) => {
        if (!isOpen || e.changedTouches.length !== 1 || lbImg.classList.contains('is-touch-zoom')) return;
        const dx = e.changedTouches[0].clientX - tsX;
        const dy = e.changedTouches[0].clientY - tsY;
        if (Math.abs(dx) > 52 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          stepTo(dx > 0 ? currentIdx - 1 : currentIdx + 1);
        }
      },
      { passive: true }
    );

    window.addEventListener('keydown', (e) => {
      if (!isOpen) return;
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowLeft') stepTo(currentIdx - 1);
      else if (e.key === 'ArrowRight') stepTo(currentIdx + 1);
      else if (e.key.toLowerCase() === 'z') {
        loupePinned = !loupePinned;
        setLoupeActive(loupePinned);
      }
    });

    window.addEventListener('resize', () => {
      if (!isOpen) return;
      const item = items[currentIdx];
      if (!item) return;
      const natW = item.width || item.el?.naturalWidth || 1200;
      const natH = item.height || item.el?.naturalHeight || 800;
      const box = computeTargetBox(natW, natH);
      gsap.set(lbImg, {
        left: box.tx,
        top: box.ty,
        width: box.tw,
        height: box.th,
        x: 0,
        y: 0,
        scaleX: 1,
        scaleY: 1,
      });
    });

    return {
      openAt,
      close,
      isOpen: () => isOpen,
    };
  };
})();
