// One full-screen WebGL canvas draws every photograph on the page. Each photo keeps a DOM
// box (.ph) for layout, links and alt text; the canvas reads that box every frame and draws
// the image there with an ink-bleed reveal, paper grain, a quiet colour restraint that
// warms up on hover, and a slight bend when you scroll fast.
import * as THREE from 'three';
import meta from '../data/meta.js';
import { pick } from '../core/img.js';

const vert = /* glsl */ `
uniform vec4 uRect;   // x, y (from top), w, h in CSS px
uniform vec2 uView;
uniform float uRot;   // radians
uniform float uBend;  // scroll velocity, px per frame
varying vec2 vUv;
void main() {
  vUv = position.xy + 0.5;
  vec2 p = position.xy * uRect.zw;
  p.y += sin(vUv.x * 3.14159) * uBend;
  float c = cos(uRot), s = sin(uRot);
  p = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  vec2 ctr = uRect.xy + uRect.zw * 0.5;
  vec2 q = vec2(ctr.x + p.x, ctr.y - p.y);
  gl_Position = vec4(q.x / uView.x * 2.0 - 1.0, 1.0 - q.y / uView.y * 2.0, 0.0, 1.0);
}`;

const frag = /* glsl */ `
precision highp float;
uniform sampler2D uTex;
uniform float uHasTex;
uniform vec3 uCol;
uniform vec2 uSize;   // plane w, h
uniform vec2 uImg;    // image w, h
uniform float uProg;
uniform float uHover;
uniform float uTime;
uniform float uSeed;
uniform float uRest;  // 0..1 how much colour is held back
varying vec2 vUv;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }

void main() {
  // Ink-bleed reveal from the bottom, with a soft irregular edge.
  float n = fbm(vUv * vec2(3.2, 2.4) + uSeed * 7.1);
  float field = vUv.y * 0.78 + n * 0.34;
  float t = uProg * 1.32 - 0.04;
  float m = smoothstep(field - 0.07, field, t);
  if (m <= 0.001) discard;

  // Cover-fit, with a slow settle as it arrives and a small lean-in on hover.
  float pa = uSize.x / uSize.y, ia = uImg.x / uImg.y;
  vec2 sc = pa > ia ? vec2(1.0, ia / pa) : vec2(pa / ia, 1.0);
  float e = 1.0 - pow(1.0 - clamp(uProg, 0.0, 1.0), 3.0);
  float zoom = 1.0 / (1.12 - 0.12 * e + 0.035 * uHover);
  vec2 uv = (vUv - 0.5) * sc * zoom + 0.5;

  vec3 col = uCol;
  if (uHasTex > 0.0) col = mix(uCol, texture2D(uTex, uv).rgb, clamp(uHasTex, 0.0, 1.0));

  // Gentle restraint: a little colour held back, given back on hover.
  float g = dot(col, vec3(0.299, 0.587, 0.114));
  float keep = 1.0 - uRest * 0.22 * (1.0 - uHover);
  col = mix(vec3(g), col, keep);
  col *= mix(vec3(1.0), vec3(1.035, 1.0, 0.95), uRest * (1.0 - uHover));

  // Darker wet edge along the reveal front, like ink soaking into paper.
  float rim = smoothstep(0.0, 0.5, m) * (1.0 - smoothstep(0.5, 1.0, m));
  col *= 1.0 - rim * 0.35;

  // Paper grain.
  col += (hash(gl_FragCoord.xy + floor(uTime * 10.0)) - 0.5) * 0.045;
  gl_FragColor = vec4(col, m);
}`;

const ratioOf = (id) => (meta[id] ? meta[id].w / meta[id].h : 1);
const hex = (h) => {
  const c = new THREE.Color(h || '#d8cfc0');
  return new THREE.Vector3(c.r, c.g, c.b);
};

export function createGL(canvas) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: false });
  } catch (e) {
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const geo = new THREE.PlaneGeometry(1, 1, 24, 8);
  const loader = new THREE.TextureLoader();
  const view = new THREE.Vector2(innerWidth, innerHeight);
  const planes = [];

  const resize = () => {
    view.set(innerWidth, innerHeight);
    renderer.setSize(innerWidth, innerHeight, false);
  };
  resize();
  window.addEventListener('resize', resize);

  // Load textures only when a photo is getting close.
  const near = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      near.unobserve(e.target);
      const p = planes.find((q) => q.el === e.target);
      if (p) load(p);
    }
  }, { rootMargin: '120% 0px 120% 0px' });

  // Texture size follows the size on screen: 1.5x pixel density at most (more is invisible
  // through the grain), and capped lower on phones.
  const phone = matchMedia('(max-width: 860px)').matches;
  function load(p) {
    if (p.loading || p.mat.uniforms.uTex.value) return;
    p.loading = true;
    const w = Math.min(phone ? 1200 : 2000, Math.max(p.el.offsetWidth, p.el.offsetHeight * ratioOf(p.id)) * Math.min(devicePixelRatio || 1, 1.5));
    loader.load(pick(p.id, w), (tex) => {
      p.loading = false;
      if (p.far) { tex.dispose(); near.observe(p.el); return; }
      tex.colorSpace = THREE.NoColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      p.mat.uniforms.uTex.value = tex;
      window.gsap.to(p, { texIn: 1, duration: 0.7, ease: 'power1.out' });
    });
  }

  function add(el, id, { rot = () => 0, rest = 1, order = 0 } = {}) {
    const m = meta[id];
    const mat = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTex: { value: null }, uHasTex: { value: 0 }, uCol: { value: hex(m?.color) },
        uRect: { value: new THREE.Vector4() }, uView: { value: view }, uRot: { value: 0 }, uBend: { value: 0 },
        uSize: { value: new THREE.Vector2(1, 1) }, uImg: { value: new THREE.Vector2(m?.w || 1, m?.h || 1) },
        uProg: { value: 0 }, uHover: { value: 0 }, uTime: { value: 0 }, uSeed: { value: Math.random() }, uRest: { value: rest },
      },
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    scene.add(mesh);
    const p = { el, id, mat, mesh, rot, prog: 0, hover: 0, texIn: 0 };
    planes.push(p);
    near.observe(el);
    el.addEventListener('pointerenter', () => window.gsap.to(p, { hover: 1, duration: 0.8, ease: 'power2.out' }));
    el.addEventListener('pointerleave', () => window.gsap.to(p, { hover: 0, duration: 1.0, ease: 'power2.out' }));
    return p;
  }

  function render(time, velocity) {
    const bend = Math.abs(velocity) < 0.4 ? 0 : Math.max(-1, Math.min(1, velocity / 40)) * -10;
    for (const p of planes) {
      const r = p.el.getBoundingClientRect();
      // Free GPU memory for photos far away; they reload when they come near again.
      const far = r.bottom < -view.y * 3 || r.top > view.y * 4;
      if (far && !p.far) {
        p.far = true;
        const t = p.mat.uniforms.uTex.value;
        if (t) { t.dispose(); p.mat.uniforms.uTex.value = null; p.texIn = 0; near.observe(p.el); }
      } else if (!far) p.far = false;
      const visible = r.bottom > -200 && r.top < view.y + 200 && r.width > 0 && p.prog > 0.001;
      p.mesh.visible = visible;
      if (!visible) continue;
      const u = p.mat.uniforms;
      u.uRect.value.set(r.left, r.top, r.width, r.height);
      u.uSize.value.set(r.width, r.height);
      u.uRot.value = p.rot();
      u.uBend.value = bend * Math.min(1, r.height / 500);
      u.uProg.value = p.prog;
      u.uHover.value = p.hover;
      u.uHasTex.value = p.texIn;
      u.uTime.value = time;
    }
    renderer.render(scene, camera);
  }

  return { add, render, planes };
}
