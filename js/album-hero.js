/* ==========================================================
   行记 — Album WebGL1 Hero Shaders (Zero Dependencies)
   7 place-specific hero atmospheres:
     mirror (Qinghai)  · snow (Lijiang)  · rays (Xinjiang)
     mist   (Japan)    · gold (Beijing)  · candle (Datong)
     drift  (Misc.)
   ========================================================== */
(function () {
  'use strict';

  const QUAD_VS = `
    attribute vec2 aPos;
    varying vec2 vUv;
    void main() {
      vUv = aPos * 0.5 + 0.5;
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
  `;

  const FLOW_FS = `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uPrev;
    uniform vec2 uPointer;
    uniform vec2 uVelocity;
    uniform float uAspect;
    uniform float uMoving;
    uniform float uDissipation;

    void main() {
      vec4 prev = texture2D(uPrev, vUv);
      vec2 vel = (prev.rg - 0.5) * 2.0;
      float str = prev.b;

      vel *= uDissipation;
      str *= uDissipation;

      vec2 d = vUv - uPointer;
      d.x *= uAspect;
      float dist = length(d);
      float inf = exp(-dist * dist * 68.0) * uMoving;

      vel = clamp(vel + uVelocity * inf * 1.5, -1.0, 1.0);
      str = clamp(str + inf * min(length(uVelocity) * 8.0 + 0.35, 1.0), 0.0, 1.0);
      gl_FragColor = vec4(vel * 0.5 + 0.5, str, 1.0);
    }
  `;

  const HEAD = `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uImage;
    uniform sampler2D uFlow;
    uniform vec2 uRes, uFocus, uMouse;
    uniform float uAr, uTime, uScroll, uIntro, uAspect, uGrain, uFadeAmt;
    uniform vec3 uFade;

    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    float vnoise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }
    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 4; i++) {
        v += a * vnoise(p);
        p *= 2.02;
        a *= 0.5;
      }
      return v;
    }
    float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

    vec2 cuv(vec2 uv) {
      float sa = uRes.x / max(uRes.y, 1.0);
      vec2 s = sa > uAr ? vec2(1.0, uAr / sa) : vec2(sa / uAr, 1.0);
      vec2 res = (1.0 - s) * uFocus + uv * s;
      return clamp(res, 0.001, 0.999);
    }
    vec3 img(vec2 uv) { return texture2D(uImage, cuv(uv)).rgb; }
    vec2 flowAt(vec2 uv) {
      vec3 f = texture2D(uFlow, uv).rgb;
      return (f.rg * 2.0 - 1.0) * f.b * smoothstep(0.02, 0.12, f.b);
    }
    vec2 imgToScreen(vec2 p) {
      float sa = uRes.x / max(uRes.y, 1.0);
      vec2 s = sa > uAr ? vec2(1.0, uAr / sa) : vec2(sa / uAr, 1.0);
      return (p - (1.0 - s) * uFocus) / s;
    }
  `;

  const TAIL = `
    void main() {
      vec2 suv = vUv;
      vec2 uv = (suv - 0.5) * (1.0 - uScroll * 0.08) + 0.5;
      vec3 col = fx(uv, suv);
      col = mix(col, uFade, clamp(uScroll * uFadeAmt, 0.0, 1.0));
      col += (hash(suv * uRes + fract(uTime * 7.0) * 91.0) - 0.5) * uGrain;
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const FX = {
    mirror: {
      grain: 0.022,
      fade: [0.941, 0.925, 0.886],
      fadeAmt: 0.45,
      frag: `
        uniform vec4 uRip[6];
        vec3 fx(vec2 uv, vec2 suv) {
          vec2 disp = vec2(0.0);
          float crest = 0.0;
          for (int i = 0; i < 6; i++) {
            vec4 r = uRip[i];
            float age = uTime - r.z;
            if (age < 0.0 || age > 5.0) continue;
            vec2 d = suv - r.xy;
            d.x *= uAspect;
            float dist = length(d);
            float front = age * 0.32;
            float env = exp(-abs(dist - front) * 12.0) * exp(-age * 0.8) * r.w;
            float w = sin((dist - front) * 64.0) * env;
            disp += normalize(d + 1e-5) * w * 0.012;
            crest += max(w, 0.0);
          }
          vec2 ic = cuv(uv);
          float water = smoothstep(0.5, 0.38, ic.y);
          disp.x += sin(ic.y * 210.0 + uTime * 1.3 + fbm(ic * 8.0 + uTime * 0.1) * 5.0) * 0.0011 * water;
          vec3 col = img(uv + disp);
          col += crest * 0.12 * vec3(0.9, 0.95, 1.0);
          return col;
        }
      `,
    },
    snow: {
      grain: 0.018,
      fade: [0.863, 0.902, 0.937],
      fadeAmt: 0.45,
      snow: true,
      frag: `
        vec3 fx(vec2 uv, vec2 suv) {
          vec2 par = (uMouse - 0.5) * 0.014;
          vec3 col = img(uv + par);
          col = mix(col, col * vec3(0.96, 1.0, 1.05), 0.45 * uIntro);
          return col;
        }
      `,
    },
    rays: {
      grain: 0.032,
      fade: [0.937, 0.878, 0.820],
      fadeAmt: 0.4,
      frag: `
        #define RAY_STEPS 16
        vec3 fx(vec2 uv, vec2 suv) {
          vec3 col = img(uv);
          vec2 L = imgToScreen(vec2(0.53, 0.68)) + (uMouse - 0.5) * 0.08;
          vec2 delta = (suv - L) * (0.55 / float(RAY_STEPS));
          vec2 p = uv;
          float decay = 1.0;
          vec3 acc = vec3(0.0);
          for (int i = 0; i < RAY_STEPS; i++) {
            p -= delta;
            vec3 s = img(p);
            float b = smoothstep(0.72, 0.98, luma(s));
            acc += s * b * decay;
            decay *= 0.93;
          }
          col += acc * (0.65 / float(RAY_STEPS)) * vec3(1.0, 0.86, 0.66) * uIntro;
          col = mix(col, smoothstep(0.0, 1.0, col) * vec3(1.04, 0.98, 0.9), 0.4 * uIntro);
          float target = uRes.x > uRes.y ? 2.35 : 0.86;
          float band = clamp((1.0 - (uRes.x / target) / max(uRes.y, 1.0)) * 0.5, 0.0, 0.4);
          band = band * smoothstep(0.0, 1.0, uIntro) * (1.0 - smoothstep(0.0, 0.45, uScroll));
          float bars = step(suv.y, band) + step(1.0 - band, suv.y);
          col = mix(col, vec3(0.03), clamp(bars, 0.0, 1.0));
          return col;
        }
      `,
    },
    mist: {
      grain: 0.02,
      fade: [0.953, 0.937, 0.906],
      fadeAmt: 0.55,
      flow: 0.982,
      frag: `
        const vec3 PAPER = vec3(0.953, 0.937, 0.906);
        vec3 fx(vec2 uv, vec2 suv) {
          vec2 f = flowAt(suv);
          vec3 col = img(uv - f * 0.015);
          vec2 q = vec2(suv.x * uAspect, suv.y);
          float m1 = fbm(q * 1.4 + vec2(uTime * 0.022, uTime * 0.004));
          float m2 = fbm(q * 3.0 - vec2(uTime * 0.032, -uTime * 0.01));
          float mist = smoothstep(0.38, 0.82, m1 * 0.65 + m2 * 0.35);
          mist *= 0.5 + 0.45 * smoothstep(0.9, 0.2, suv.y);
          float clear = texture2D(uFlow, suv).b;
          mist *= 1.0 - smoothstep(0.0, 0.45, clear);
          mist *= smoothstep(0.0, 1.0, uIntro);
          col = mix(col, PAPER, mist * 0.52);
          float g = luma(col);
          return mix(col, mix(vec3(g), col, 0.9), uIntro);
        }
      `,
    },
    gold: {
      grain: 0.022,
      fade: [0.914, 0.875, 0.871],
      fadeAmt: 0.45,
      flow: 0.95,
      frag: `
        vec3 fx(vec2 uv, vec2 suv) {
          vec2 f = flowAt(suv);
          vec2 ic = cuv(uv - f * 0.028);
          ic.x += sin(ic.y * 120.0 + uTime * 2.0) * 0.0005;
          vec3 col = texture2D(uImage, ic).rgb;
          float gild = smoothstep(0.12, 0.3, col.r - col.b) * smoothstep(0.35, 0.65, col.r);
          vec2 cell = floor(suv * uRes / 5.0);
          float tw = pow(hash(cell + floor(uTime * 5.0)), 40.0) * gild;
          col += tw * vec3(1.0, 0.88, 0.55) * 1.8;
          vec2 d = (suv - uMouse) * vec2(uAspect, 1.0);
          col += vec3(1.0, 0.55, 0.22) * 0.18 * exp(-dot(d, d) * 2.5);
          col = mix(col, col * vec3(1.06, 0.98, 0.86), 0.45);
          return col;
        }
      `,
    },
    candle: {
      grain: 0.032,
      fade: [0.039, 0.047, 0.067],
      fadeAmt: 0.0,
      frag: `
        uniform vec2 uLight;
        uniform float uRadius;
        vec3 fx(vec2 uv, vec2 suv) {
          vec3 col = img(uv);
          vec2 d = (suv - uLight) * vec2(uAspect, 1.0);
          float flick = 0.82 + 0.18 * vnoise(vec2(uTime * 6.0, 1.7)) + 0.05 * sin(uTime * 23.0);
          float light = exp(-dot(d, d) * uRadius) * flick * uIntro;
          float amb = 0.08 + smoothstep(0.0, 0.8, uScroll) * 0.72;
          vec3 warm = vec3(1.0, 0.78, 0.5);
          return col * (amb + light * 2.7 * warm) + warm * light * 0.025;
        }
      `,
    },
    drift: {
      grain: 0.026,
      fade: [0.953, 0.937, 0.906],
      fadeAmt: 0.45,
      frag: `
        vec3 fx(vec2 uv, vec2 suv) {
          float z = 1.0 - 0.025 * (0.5 + 0.5 * sin(uTime * 0.12)) * uIntro;
          vec2 par = (uMouse - 0.5) * 0.012 * uIntro;
          vec3 col = img((uv - 0.5) * z + 0.5 + par);
          float v = smoothstep(1.25, 0.35, length((suv - 0.5) * vec2(uAspect, 1.0) * 0.9));
          col *= mix(1.0, mix(0.75, 1.0, v), uIntro);
          vec2 d = (suv - uMouse) * vec2(uAspect, 1.0);
          col += vec3(1.0, 0.8, 0.6) * 0.06 * exp(-dot(d, d) * 3.0) * uIntro;
          return col;
        }
      `,
    },
  };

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

  function linkProg(gl, vsSrc, fsSrc) {
    const p = gl.createProgram();
    const vs = compile(gl, gl.VERTEX_SHADER, vsSrc);
    const fs = compile(gl, gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return null;
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(p));
      return null;
    }
    return p;
  }

  function createFbo(gl, w, h) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tex, fbo, w, h };
  }

  window.createAlbumHero = function (container, album) {
    const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const MOBILE = window.innerWidth < 820;
    if (REDUCED || !container) return null;

    const canvas = document.createElement('canvas');
    canvas.className = 'gl-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    container.prepend(canvas);

    const gl = canvas.getContext('webgl', {
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      canvas.remove();
      return null;
    }

    const def = FX[album.fx] || FX.drift;
    const prog = linkProg(gl, QUAD_VS, HEAD + def.frag + TAIL);
    if (!prog) {
      canvas.remove();
      return null;
    }

    const quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    // Optional flow FBO for mist / gold
    let flowProg = null;
    let flowFbos = null;
    let flowFlip = 0;
    let fU = null;
    if (def.flow) {
      flowProg = linkProg(gl, QUAD_VS, FLOW_FS);
      if (flowProg) {
        flowFbos = [createFbo(gl, 128, 128), createFbo(gl, 128, 128)];
        fU = {
          prev: gl.getUniformLocation(flowProg, 'uPrev'),
          pointer: gl.getUniformLocation(flowProg, 'uPointer'),
          velocity: gl.getUniformLocation(flowProg, 'uVelocity'),
          aspect: gl.getUniformLocation(flowProg, 'uAspect'),
          moving: gl.getUniformLocation(flowProg, 'uMoving'),
          dissipation: gl.getUniformLocation(flowProg, 'uDissipation'),
        };
      }
    }

    // Optional snow points pass for Lijiang
    let snowProg = null;
    let snowBuf = null;
    let snowCount = 0;
    let sU = null;
    if (def.snow) {
      const SNOW_VS = `
        attribute vec4 aSnow;
        uniform float uTime, uWind, uDpr, uIntro, uScroll, uH;
        varying float vA;
        void main() {
          float z = aSnow.z;
          float speed = 0.05 + z * 0.12 + aSnow.w * 0.04;
          float y = mod(aSnow.y + 1.0 - uTime * speed, 2.0) - 1.0;
          float x = aSnow.x + sin(uTime * (0.4 + aSnow.w) + z * 6.28) * 0.03 * (0.5 + z) + uWind * (0.3 + z) * 0.02;
          x = mod(x + 1.0, 2.0) - 1.0;
          gl_Position = vec4(x, y, 0.0, 1.0);
          gl_PointSize = (1.4 + z * z * 5.0 + aSnow.w * 1.2) * uDpr * (uH / 900.0 + 0.4);
          vA = (0.28 + z * 0.55) * uIntro * (1.0 - uScroll);
        }
      `;
      const SNOW_FS = `
        precision mediump float;
        varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.0, d) * vA;
          gl_FragColor = vec4(vec3(a), a);
        }
      `;
      snowProg = linkProg(gl, SNOW_VS, SNOW_FS);
      if (snowProg) {
        snowCount = MOBILE ? 360 : 720;
        const data = new Float32Array(snowCount * 4);
        for (let i = 0; i < snowCount; i++) {
          data[i * 4 + 0] = Math.random() * 2 - 1;
          data[i * 4 + 1] = Math.random() * 2 - 1;
          data[i * 4 + 2] = Math.random();
          data[i * 4 + 3] = Math.random();
        }
        snowBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, snowBuf);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        sU = {
          time: gl.getUniformLocation(snowProg, 'uTime'),
          wind: gl.getUniformLocation(snowProg, 'uWind'),
          dpr: gl.getUniformLocation(snowProg, 'uDpr'),
          intro: gl.getUniformLocation(snowProg, 'uIntro'),
          scroll: gl.getUniformLocation(snowProg, 'uScroll'),
          h: gl.getUniformLocation(snowProg, 'uH'),
        };
      }
    }

    const u = {
      image: gl.getUniformLocation(prog, 'uImage'),
      flow: gl.getUniformLocation(prog, 'uFlow'),
      res: gl.getUniformLocation(prog, 'uRes'),
      focus: gl.getUniformLocation(prog, 'uFocus'),
      mouse: gl.getUniformLocation(prog, 'uMouse'),
      ar: gl.getUniformLocation(prog, 'uAr'),
      time: gl.getUniformLocation(prog, 'uTime'),
      scroll: gl.getUniformLocation(prog, 'uScroll'),
      intro: gl.getUniformLocation(prog, 'uIntro'),
      aspect: gl.getUniformLocation(prog, 'uAspect'),
      grain: gl.getUniformLocation(prog, 'uGrain'),
      fadeAmt: gl.getUniformLocation(prog, 'uFadeAmt'),
      fade: gl.getUniformLocation(prog, 'uFade'),
      light: gl.getUniformLocation(prog, 'uLight'),
      radius: gl.getUniformLocation(prog, 'uRadius'),
      rip: Array.from({ length: 6 }, (_, i) => gl.getUniformLocation(prog, `uRip[${i}]`)),
    };

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([16, 16, 18]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const state = {
      ok: true,
      ready: false,
      visible: true,
      ar: 1.5,
      scroll: 0,
      intro: 0,
      mouse: { x: 0.5, y: 0.5 },
      target: { x: 0.5, y: 0.5 },
      vel: { x: 0, y: 0 },
      moving: 0,
      wind: 0,
      lastMove: -10,
      ripIdx: 0,
      rips: Array.from({ length: 6 }, () => [0, 0, -99, 0]),
      raf: 0,
      start: 0,
      dpr: Math.min(window.devicePixelRatio || 1, MOBILE ? 1.25 : 1.5),
    };

    function resize() {
      const w = Math.max(1, Math.round(container.clientWidth * state.dpr));
      const h = Math.max(1, Math.round(container.clientHeight * state.dpr));
      if (canvas.width === w && canvas.height === h) return;
      canvas.width = w;
      canvas.height = h;
    }

    function ripple(x, y, s) {
      if (album.fx !== 'mirror') return;
      const t = state.start ? (performance.now() - state.start) * 0.001 : 0;
      state.rips[state.ripIdx] = [x, y, t, s];
      state.ripIdx = (state.ripIdx + 1) % 6;
    }

    let lastX = null;
    let lastY = null;
    let lastRip = 0;
    let moveTimer = null;

    function onPointer(e, down) {
      const r = canvas.getBoundingClientRect();
      const x = (e.clientX - r.left) / Math.max(r.width, 1);
      const y = 1 - (e.clientY - r.top) / Math.max(r.height, 1);
      if (lastX !== null) {
        state.vel.x = Math.max(-1, Math.min(1, (x - lastX) * 14));
        state.vel.y = Math.max(-1, Math.min(1, (y - lastY) * 14));
      }
      lastX = x;
      lastY = y;
      state.target.x = x;
      state.target.y = y;
      state.moving = 1;
      state.lastMove = (performance.now() - state.start) * 0.001;
      clearTimeout(moveTimer);
      moveTimer = setTimeout(() => {
        state.moving = 0;
        lastX = null;
      }, 90);

      if (album.fx === 'mirror') {
        const now = performance.now() * 0.001;
        if (down) ripple(x, y, 1);
        else if (now - lastRip > 0.16) {
          lastRip = now;
          ripple(x, y, 0.35);
        }
      }
      if (album.fx === 'snow') {
        state.wind = (x - state.mouse.x) * 28;
      }
    }

    container.addEventListener('pointermove', (e) => onPointer(e, false), { passive: true });
    container.addEventListener('pointerdown', (e) => onPointer(e, true), { passive: true });

    function draw(now) {
      if (!state.start) state.start = now;
      const t = (now - state.start) * 0.001;
      const idle = t - state.lastMove > (MOBILE ? 1.5 : 3);
      if (idle) {
        state.target.x = 0.5 + Math.sin(t * 0.37) * 0.25;
        state.target.y = 0.52 + Math.sin(t * 0.53 + 1.3) * 0.16;
      }
      state.mouse.x += (state.target.x - state.mouse.x) * (idle ? 0.03 : 0.12);
      state.mouse.y += (state.target.y - state.mouse.y) * (idle ? 0.03 : 0.12);
      state.vel.x *= 0.85;
      state.vel.y *= 0.85;

      // Flow pass
      if (flowProg && flowFbos) {
        const src = flowFbos[flowFlip];
        const dst = flowFbos[1 - flowFlip];
        gl.useProgram(flowProg);
        const loc = gl.getAttribLocation(flowProg, 'aPos');
        gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
        gl.viewport(0, 0, dst.w, dst.h);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, src.tex);
        gl.uniform1i(fU.prev, 0);
        gl.uniform2f(fU.pointer, state.target.x, state.target.y);
        gl.uniform2f(fU.velocity, state.vel.x, state.vel.y);
        gl.uniform1f(fU.aspect, canvas.width / Math.max(canvas.height, 1));
        gl.uniform1f(fU.moving, state.moving);
        gl.uniform1f(fU.dissipation, def.flow);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        flowFlip = 1 - flowFlip;
      }

      // Main background shader
      gl.useProgram(prog);
      const pLoc = gl.getAttribLocation(prog, 'aPos');
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
      gl.enableVertexAttribArray(pLoc);
      gl.vertexAttribPointer(pLoc, 2, gl.FLOAT, false, 0, 0);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(u.image, 0);
      if (u.flow && flowFbos) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, flowFbos[flowFlip].tex);
        gl.uniform1i(u.flow, 1);
      }

      gl.uniform2f(u.res, container.clientWidth || 1, container.clientHeight || 1);
      gl.uniform2f(u.focus, album.focus[0], 1 - album.focus[1]);
      gl.uniform2f(u.mouse, state.mouse.x, state.mouse.y);
      gl.uniform1f(u.ar, state.ar);
      gl.uniform1f(u.time, t);
      gl.uniform1f(u.scroll, state.scroll);
      gl.uniform1f(u.intro, state.intro);
      gl.uniform1f(u.aspect, canvas.width / Math.max(canvas.height, 1));
      gl.uniform1f(u.grain, def.grain);
      gl.uniform1f(u.fadeAmt, def.fadeAmt);
      gl.uniform3f(u.fade, def.fade[0], def.fade[1], def.fade[2]);

      if (u.light) gl.uniform2f(u.light, state.mouse.x, state.mouse.y);
      if (u.radius) gl.uniform1f(u.radius, MOBILE ? 9.0 : 14.0);
      for (let i = 0; i < 6; i++) {
        if (u.rip[i]) gl.uniform4f(u.rip[i], state.rips[i][0], state.rips[i][1], state.rips[i][2], state.rips[i][3]);
      }

      gl.disable(gl.BLEND);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // Snow particles pass
      if (snowProg && snowBuf) {
        state.wind *= 0.96;
        gl.useProgram(snowProg);
        const sLoc = gl.getAttribLocation(snowProg, 'aSnow');
        gl.bindBuffer(gl.ARRAY_BUFFER, snowBuf);
        gl.enableVertexAttribArray(sLoc);
        gl.vertexAttribPointer(sLoc, 4, gl.FLOAT, false, 0, 0);
        gl.uniform1f(sU.time, t);
        gl.uniform1f(sU.wind, state.wind + Math.sin(t * 0.3) * 0.6);
        gl.uniform1f(sU.dpr, state.dpr);
        gl.uniform1f(sU.intro, state.intro);
        gl.uniform1f(sU.scroll, state.scroll);
        gl.uniform1f(sU.h, container.clientHeight || 800);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        gl.drawArrays(gl.POINTS, 0, snowCount);
        gl.disable(gl.BLEND);
      }
    }

    function frame(now) {
      if (!state.visible) {
        state.raf = 0;
        return;
      }
      resize();
      draw(now);
      state.raf = requestAnimationFrame(frame);
    }

    function play() {
      if (!state.ready || state.raf || !state.visible) return;
      state.raf = requestAnimationFrame(frame);
    }
    function stop() {
      cancelAnimationFrame(state.raf);
      state.raf = 0;
    }

    new IntersectionObserver(
      (entries) => {
        state.visible = entries[0].isIntersecting;
        if (state.visible) play();
        else stop();
      },
      { threshold: 0.01 }
    ).observe(container);

    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stop();
      else play();
    });

    const gpuSrc = (window.PAN_SRCS && window.PAN_SRCS[album.cover]) || `assets/img/${album.cover}`;

    const loadPromise = new Promise((resolve) => {
      const im = new Image();
      im.decoding = 'async';
      const upload = () => {
        state.ar = im.naturalWidth / Math.max(im.naturalHeight, 1);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        state.ready = true;
        resize();
        draw(performance.now());
        play();
        resolve(true);
      };
      im.onload = () => {
        if (typeof im.decode === 'function') im.decode().then(upload).catch(upload);
        else upload();
      };
      im.onerror = () => resolve(false);
      im.src = gpuSrc;
    });

    return {
      load: () => loadPromise,
      intro: (delay = 0) => {
        if (window.gsap) {
          gsap.to(state, { intro: 1, duration: 2.2, delay, ease: 'power2.out' });
        } else {
          state.intro = 1;
        }
        if (album.fx === 'mirror') {
          setTimeout(() => ripple(0.5, 0.34, 1), (delay + 0.5) * 1000);
          setTimeout(() => ripple(0.68, 0.24, 0.7), (delay + 1.2) * 1000);
        }
      },
      setScroll: (v) => {
        state.scroll = v;
      },
      resize,
    };
  };
})();
