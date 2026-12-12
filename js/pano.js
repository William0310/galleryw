/* ==========================================================
   行记 — Qinghai Pinned Panorama (Zero-Lag WebGL1 UV Pan)
   Replaces the 9141px DOM translateX layer with a viewport-sized
   WebGL canvas panning a 4096px GPU texture (while keeping the
   full 9141x1750 plate available in the Lightbox + 1:1 Loupe).
   ========================================================== */
(function () {
  'use strict';

  const pin = document.getElementById('panoPin');
  const canvas = document.getElementById('panoCanvas');
  const fallbackImg = document.getElementById('panoFallback');
  if (!pin || !canvas) return;

  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const MOBILE = window.innerWidth < 821;
  const progressFill = document.getElementById('panoProgressFill');
  const altEl = document.getElementById('panoAlt');

  const VERT = `
    attribute vec2 aPos;
    varying vec2 vUv;
    void main() {
      vUv = aPos * 0.5 + 0.5;
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
  `;

  const FRAG = `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uImage;
    uniform float uTime;
    uniform float uProgress;
    uniform float uCanvasAsp;
    uniform float uImgAsp;
    uniform vec2  uPointer;
    uniform float uReveal;

    void main() {
      float visible = clamp(uCanvasAsp / max(uImgAsp, 0.01), 0.05, 1.0);
      float panMax = max(1.0 - visible, 0.0);

      // Gentle pointer micro-pan without ever clipping UV bounds
      float pointerShift = clamp(uPointer.x * 0.012, -0.012, 0.012);
      float x0 = clamp(panMax * uProgress + pointerShift * (1.0 - step(panMax, 0.001)), 0.0, panMax);

      // Subtle high-altitude sky wind breath concentrated in upper sky
      float skyMask = smoothstep(0.45, 0.95, vUv.y);
      float wind = sin(vUv.x * 5.0 + uTime * 0.35) * 0.0012 * skyMask;

      vec2 uv = vec2(
        clamp(x0 + vUv.x * visible, 0.001, 0.999),
        clamp(vUv.y + uPointer.y * 0.006 + wind, 0.001, 0.999)
      );

      vec3 col = texture2D(uImage, uv).rgb;

      // Soft edge vignette so white metadata & caption stay crisp
      vec2 vq = vUv - 0.5;
      col *= 1.0 - dot(vq, vq) * 0.28;
      col *= mix(0.2, 1.0, uReveal);

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  function compile(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }

  function initGL() {
    if (REDUCED) return null;
    const gl = canvas.getContext('webgl', {
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    });
    if (!gl) return null;

    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return null;

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(prog));
      return null;
    }
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const u = {
      image: gl.getUniformLocation(prog, 'uImage'),
      time: gl.getUniformLocation(prog, 'uTime'),
      progress: gl.getUniformLocation(prog, 'uProgress'),
      canvasAsp: gl.getUniformLocation(prog, 'uCanvasAsp'),
      imgAsp: gl.getUniformLocation(prog, 'uImgAsp'),
      pointer: gl.getUniformLocation(prog, 'uPointer'),
      reveal: gl.getUniformLocation(prog, 'uReveal'),
    };

    const state = {
      progress: 0,
      ready: false,
      reveal: 0,
      imgAsp: 4096 / 784,
      pointer: { x: 0, y: 0 },
      target: { x: 0, y: 0 },
      visible: false,
      raf: 0,
      start: 0,
    };

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([14, 14, 16]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(u.image, 0);

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, MOBILE ? 1.25 : 1.5);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width === w && canvas.height === h) return;
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }

    function draw(now) {
      if (!state.start) state.start = now;
      gl.uniform1f(u.time, (now - state.start) * 0.001);
      gl.uniform1f(u.progress, state.progress);
      gl.uniform1f(u.canvasAsp, canvas.width / Math.max(canvas.height, 1));
      gl.uniform1f(u.imgAsp, state.imgAsp);
      gl.uniform2f(u.pointer, state.pointer.x, state.pointer.y);
      gl.uniform1f(u.reveal, state.reveal);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function frame(now) {
      if (!state.visible) {
        state.raf = 0;
        return;
      }
      resize();
      state.pointer.x += (state.target.x - state.pointer.x) * 0.08;
      state.pointer.y += (state.target.y - state.pointer.y) * 0.08;
      if (state.ready && state.reveal < 1) {
        state.reveal = Math.min(1, state.reveal + 0.06);
      }
      draw(now);
      state.raf = requestAnimationFrame(frame);
    }

    state.play = () => {
      if (state.raf || !state.visible) return;
      state.raf = requestAnimationFrame(frame);
    };
    state.stop = () => {
      cancelAnimationFrame(state.raf);
      state.raf = 0;
    };

    const img = new Image();
    img.decoding = 'async';
    const uploadTexture = () => {
      state.imgAsp = img.naturalWidth / Math.max(img.naturalHeight, 1);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      state.ready = true;
      state.reveal = 1;
      resize();
      draw(performance.now());
      pin.classList.add('is-gl');
    };

    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(uploadTexture).catch(uploadTexture);
      } else {
        uploadTexture();
      }
    };
    img.src = (fallbackImg && fallbackImg.getAttribute('src')) || 'assets/img/qjpano-pan.webp';

    new IntersectionObserver(
      (entries) => {
        state.visible = entries[0].isIntersecting;
        if (state.visible) state.play();
        else state.stop();
      },
      { threshold: 0.01 }
    ).observe(pin);

    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) state.stop();
      else state.play();
    });
    if (!MOBILE) {
      window.addEventListener(
        'mousemove',
        (e) => {
          state.target.x = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
          state.target.y = 1 - (e.clientY / Math.max(window.innerHeight, 1)) * 2;
        },
        { passive: true }
      );
    }

    return state;
  }

  const glScene = initGL();

  function updateHUD(p) {
    if (progressFill) {
      progressFill.style.transform = `scaleX(${Math.max(0.02, p).toFixed(4)})`;
    }
    if (altEl) {
      const m = Math.round(3120 + p * 720);
      altEl.textContent = `${m.toLocaleString('en-US')} m`;
    }
  }

  if (!REDUCED && window.gsap && window.ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);
    ScrollTrigger.create({
      trigger: pin,
      start: 'top top',
      end: () =>
        '+=' +
        Math.round(
          gsap.utils.clamp(
            window.innerHeight * 1.15,
            window.innerHeight * 2.4,
            window.innerWidth * (MOBILE ? 2.2 : 1.55)
          )
        ),
      pin: true,
      scrub: true, // Single damping layer with Lenis — avoids double-damp lag
      anticipatePin: 1,
      invalidateOnRefresh: true,
      onToggle: (self) => window.wpSetPinned?.('pano', self.isActive),
      onUpdate: (self) => {
        const p = Math.max(0, Math.min(1, self.progress));
        if (glScene) {
          glScene.progress = p;
        } else if (fallbackImg) {
          fallbackImg.style.objectPosition = `${(p * 100).toFixed(2)}% 50%`;
        }
        updateHUD(p);
      },
    });
  } else {
    updateHUD(0);
  }
})();
