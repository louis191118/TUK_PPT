// 발표용 3D 에셋 공통 틀. 에셋마다 mount(el, opts) → { steps, step, go, next, prev, dispose } 를 돌려준다.
// 끌면 돌아가고(놓으면 제자리), 누를 수 있는 것은 손가락 커서가 된다. 동작 줄이기에서는 움직임 없이 상태만 바뀐다.
import * as THREE from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { TEMPO, beat } from './tempo.js';
export { THREE };

/* ---------- Blender 모델 (models.glb, 만드는 법은 blender/build.py) ---------- */
let libP = null;
export function loadLib() {
  return (libP ||= new GLTFLoader().loadAsync(new URL('./models.glb', import.meta.url).href).then((g) => g.scene));
}
// 이름으로 모델을 꺼낸다(복사본). line = 먹 테두리 굵기, 0 이면 없음. 비치는 재질에는 테두리·그림자를 안 단다.
export function model(lib, name, { line = 0.026, shadow = true } = {}) {
  const src = lib.getObjectByName(name);
  if (!src) throw new Error('모델 없음: ' + name);
  const o = src.clone(true); o.position.set(0, 0, 0);
  const ms = [], ill = name.startsWith('ill_');
  o.traverse((m) => { if (m.isMesh) ms.push(m); });
  ms.forEach((m) => {
    m.material = m.material.clone();
    m.castShadow = shadow && !m.material.transparent; m.receiveShadow = !ill;   // 삽화 모델은 겹친 면끼리 그림자가 지지 않게
    if (line && !m.material.transparent) outline(m, line);
  });
  if (name.startsWith('ill_')) { const g = new THREE.Group(); g.add(o); return g; }   // 삽화 모델은 제 크기·세움을 갖고 있어 한 겹 싼다
  return o;
}

export const C = {
  paper: 0xfafafa, ink: 0x2e2e2e, yellow: 0xffc421, pale: 0xf4e0a0, green: 0x0e5f35,
  orange: 0xc2570a, red: 0xb3261e, blue: 0x8db8ea, brown: 0x664e34, skin: 0xf2c6a0,
  grey: 0xf0f0f0, mid: 0x858585, white: 0xffffff,
};
export const hex = (n) => '#' + n.toString(16).padStart(6, '0');
export const FONT = '"Pretendard","Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif';
export const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;

export const ease = {
  lin: (t) => t,
  out: (t) => 1 - Math.pow(1 - t, 3),
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  back: (t) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
};

/* ---------- 모양 ---------- */
function rr(w, h, r, cx = 0, cy = 0, s = new THREE.Shape()) {
  const x = cx - w / 2, y = cy - h / 2;
  r = Math.max(0.001, Math.min(r, w / 2, h / 2));
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
export const rrShape = (w, h, r, cx, cy) => rr(w, h, r, cx, cy);
export const rrPath = (w, h, r, cx, cy) => rr(w, h, r, cx, cy, new THREE.Path());

// 둥근 상자: 폭 w(x) · 높이 h(y) · 두께 d(z). r = 앞에서 본 모서리, b = 가장자리 둥글림
export function rbox(w, h, d, { r = 0.12, b = 0.04, holes = [] } = {}) {
  b = Math.min(b, d / 2 - 0.001, w / 2 - 0.001, h / 2 - 0.001);
  const s = rr(w - 2 * b, h - 2 * b, Math.max(r - b, 0.001));
  holes.forEach((p) => s.holes.push(p));
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 10 });
  g.translate(0, 0, -(d - 2 * b) / 2);
  return g;
}
// 그림을 입히는 둥근 판 (uv 0~1)
export function rrPlane(w, h, r = 0.1) {
  const g = new THREE.ShapeGeometry(rr(w, h, r), 10);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + w / 2) / w, (p.getY(i) + h / 2) / h);
  return g;
}

export function mat(color, o = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0, ...o });
}
const OUT_VS = 'uniform float t; void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * t, 1.0); }';
const OUT_FS = 'uniform vec3 c; void main(){ gl_FragColor = vec4(c, 1.0); \n#include <colorspace_fragment>\n }';
export function outline(mesh, t = 0.028, color = C.ink) {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: OUT_VS, fragmentShader: OUT_FS, uniforms: { t: { value: t }, c: { value: new THREE.Color(color) } } });
  const o = new THREE.Mesh(mesh.geometry, m);
  o.userData.outline = true;
  mesh.add(o);
  return mesh;
}
// 먹 테두리가 있는 덩어리
export function M(geo, color, { line = 0.028, shadow = true, ...mo } = {}) {
  const mesh = new THREE.Mesh(geo, color && color.isMaterial ? color : mat(color, mo));
  mesh.castShadow = shadow; mesh.receiveShadow = true;
  if (line) outline(mesh, line);
  return mesh;
}
export function tablet(r = 0.2, color = C.white) {
  const m = M(new THREE.SphereGeometry(r, 28, 18), color, { line: 0.022 });
  m.scale.y = 0.48;
  return m;
}
export function capsule(r, len, color, o) { return M(new THREE.CapsuleGeometry(r, len, 8, 20), color, o); }
export function check(size = 0.5, color = C.green) {
  const g = new THREE.Group();
  const a = M(rbox(size * 0.5, size * 0.2, size * 0.2, { r: 0.05, b: 0.03 }), color, { line: 0 });
  const b = M(rbox(size * 1.0, size * 0.2, size * 0.2, { r: 0.05, b: 0.03 }), color, { line: 0 });
  a.rotation.z = -Math.PI / 4; a.position.set(-size * 0.33, -size * 0.12, 0);
  b.rotation.z = Math.PI / 4; b.position.set(size * 0.13, size * 0.06, 0);
  g.add(a, b);
  return g;
}

/* ---------- 글자 · 그림 ---------- */
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
// 한 줄 글자 판. h = 화면 속 높이. 글상자(둥근 바탕)는 쓰지 않는다: bg 를 주면 그 색을 글자색으로 쓰고 종이색 테두리만 둘러 겹쳐도 읽히게 한다.
export function label(text, { h = 0.36, color = C.ink, bg = null, weight = 700, pad = 0.5 } = {}) {
  const halo = bg != null;
  if (halo) { color = bg === C.yellow || bg === C.pale || bg === C.white ? C.ink : bg; weight = 800; }
  const px = 96, f = `${weight} ${px}px ${FONT}`;
  const mc = document.createElement('canvas').getContext('2d'); mc.font = f;
  const tw = Math.ceil(mc.measureText(text).width), padX = bg != null ? px * pad : 8;
  const W = tw + padX * 2, H = Math.round(px * (bg != null ? 1.7 : 1.3));
  const tex = canvasTex(W, H, (x) => {
    x.font = f; x.fillStyle = hex(color); x.textBaseline = 'middle'; x.textAlign = 'center';
    if (halo) { x.lineWidth = px * 0.26; x.lineJoin = 'round'; x.strokeStyle = hex(C.paper); x.strokeText(text, W / 2, H / 2 + px * 0.04); }
    x.fillText(text, W / 2, H / 2 + px * 0.04);
  });
  const hh = bg != null ? h * 1.7 / 1.3 : h, ww = hh * W / H;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(ww, hh), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
  m.userData.w = ww; m.userData.h = hh;
  m.renderOrder = 5;
  return m;
}
export function picture(tex, w, h, r = 0.08) {
  return new THREE.Mesh(rrPlane(w, h, r), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
}

/* ---------- 무대 ---------- */
// 덱은 1920×1080 판을 transform: scale(k) 로 화면에 맞춘다. clientWidth 는 키우기 전 크기라 그대로 그리면
// 큰 모니터·전체화면·프로젝터(k>1)에서 캔버스가 늘어나 흐려진다. 화면에 실제로 보이는 크기 × 기기 배율로 그린다.
// 아래로는 1.5배(배율 1 화면에서도 가장자리가 매끈하게), 위로는 3배 · 긴 변 4096px 까지.
function sharpRatio(el, W, H) {
  const r = el.getBoundingClientRect(), k = r.width > 1 && W > 1 ? r.width / W : 1;
  return Math.min(Math.max(1.5, (devicePixelRatio || 1) * k), 3, 4096 / Math.max(W, H, 1));
}
export function createStage(el, o = {}) {
  const V = THREE.Vector3;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const cv = renderer.domElement;
  Object.assign(cv.style, { width: '100%', height: '100%', display: 'block', touchAction: 'none', cursor: 'grab' });
  el.appendChild(cv);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(o.fov || 28, 1, 0.1, 100);
  const home = { pos: new V(...(o.cam || [0, 2.4, 11])), tgt: new V(...(o.target || [0, 0, 0])) };
  const cam = { pos: home.pos.clone(), tgt: home.tgt.clone() };
  scene.add(new THREE.HemisphereLight(0xffffff, 0xdcdcdc, 2.3));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(3.5, 8, 5.5); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 7; sun.shadow.bias = -0.0006;
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.5, far: 30 });
  scene.add(sun);
  const root = new THREE.Group(); scene.add(root);
  if (o.shadow !== false) {   // 바닥은 깊이를 쓰지 않는다: 바닥보다 낮게 내려간 글자를 가리지 않게
    const gr = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.13, depthWrite: false }));
    gr.rotation.x = -Math.PI / 2; gr.position.y = o.floor ?? -1.6; gr.receiveShadow = true; scene.add(gr);
  }

  /* 움직임 */
  let tweens = [], timers = [], ticks = [], boards = [];
  const K = o.tempo ?? TEMPO;   // 박자(tempo.js). UI 화면 에셋은 { tempo: 1 } 로 원래 속도
  function to(target, props, { dur = 600, delay = 0, ease: e = ease.out, onUpdate, onDone } = {}) {
    dur = beat(dur, K); delay = beat(delay, K);
    const keys = Object.keys(props);
    tweens = tweens.filter((t) => !(t.target === target && t.keys.some((k) => keys.includes(k))));
    if (RM) { keys.forEach((k) => (target[k] = props[k])); onUpdate && onUpdate(); onDone && onDone(); return; }
    tweens.push({ target, keys, props, dur, delay, e, onUpdate, onDone, t: 0, from: null });
  }
  const pop = (obj, s = 1, opt = {}) => { obj.visible = true; to(obj.scale, { x: s, y: s, z: s }, { dur: 450, ease: ease.back, ...opt }); };
  const hide = (obj, opt = {}) => to(obj.scale, { x: 0.0001, y: 0.0001, z: 0.0001 }, { dur: 260, ...opt, onDone: () => { obj.visible = false; } });
  const after = (ms, fn) => { if (RM) return fn(); const id = setTimeout(fn, beat(ms, K)); timers.push(id); };
  const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };
  const moveCam = (pos, tgt, dur = 900) => {
    const p = pos || home.pos.toArray(), t = tgt || home.tgt.toArray();
    to(cam.pos, { x: p[0], y: p[1], z: p[2] }, { dur, ease: ease.inOut });
    to(cam.tgt, { x: t[0], y: t[1], z: t[2] }, { dur, ease: ease.inOut });
  };

  /* 끌어서 돌리기 · 누르기 */
  let yaw = 0, pitch = 0, down = null, moved = 0, lastDrag = -1e9;
  const clicks = [], ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  const maxYaw = o.yaw ?? 0.9, maxPitch = o.pitch ?? 0.35;
  function pick(e) {
    if (!clicks.length) return null;
    const r = cv.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    let best = null;
    for (const c of clicks) {
      if (!c.obj.visible) continue;
      const hit = ray.intersectObject(c.obj, true)[0];
      if (hit && (!best || hit.distance < best.d)) best = { d: hit.distance, fn: c.fn };
    }
    return best;
  }
  cv.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; moved = 0; cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing'; });
  cv.addEventListener('pointermove', (e) => {
    if (down) {
      const dx = e.clientX - down.x, dy = e.clientY - down.y; down = { x: e.clientX, y: e.clientY };
      moved += Math.abs(dx) + Math.abs(dy);
      yaw = Math.max(-maxYaw, Math.min(maxYaw, yaw + dx * 0.008));
      pitch = Math.max(-maxPitch, Math.min(maxPitch, pitch + dy * 0.005));
      lastDrag = performance.now();
    } else cv.style.cursor = pick(e) ? 'pointer' : 'grab';
  });
  const up = (e) => {
    if (!down) return; down = null; cv.style.cursor = 'grab';
    if (moved < 6) { const p = pick(e); p && p.fn(); }
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', () => { down = null; });

  /* 그리기 */
  let visible = true, raf = 0, last = performance.now(), time = 0, dead = false;
  const io = new IntersectionObserver((es) => { visible = es[0].isIntersecting; });
  io.observe(el);
  let fit = 1, sizeW = 1, sizeH = 1, sharpN = 0;
  const ro = new ResizeObserver(() => {
    const w = el.clientWidth || 1, h = el.clientHeight || 1;
    renderer.setPixelRatio(sharpRatio(el, w, h)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    sizeW = w; sizeH = h;
    fit = Math.max(1, (o.fitAspect || 1.5) / (w / h));
  });
  ro.observe(el);
  const tmp = new V();
  function frame(now) {
    if (dead) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(now - last, 60); last = now;
    if (!visible) return;
    time += dt * K;
    if (++sharpN % 30 === 0) { const pr = sharpRatio(el, sizeW, sizeH); if (Math.abs(pr - renderer.getPixelRatio()) > 0.05) { renderer.setPixelRatio(pr); renderer.setSize(sizeW, sizeH, false); } }
    for (const t of tweens) {
      t.t += dt;
      if (t.t < t.delay) continue;
      if (!t.from) { t.from = {}; t.keys.forEach((k) => (t.from[k] = t.target[k])); }
      const u = Math.min(1, (t.t - t.delay) / t.dur), v = t.e(u);
      t.keys.forEach((k) => (t.target[k] = t.from[k] + (t.props[k] - t.from[k]) * v));
      t.onUpdate && t.onUpdate(u);
      if (u >= 1) { t.done = true; t.onDone && t.onDone(); }
    }
    tweens = tweens.filter((t) => !t.done);
    if (!down && now - lastDrag > 1400 && !o.keep) { yaw *= 0.93; pitch *= 0.93; }
    const sway = RM || o.sway === false ? 0 : Math.sin(time * 0.0006) * (o.sway ?? 0.07);
    root.rotation.y = yaw + sway; root.rotation.x = pitch;
    ticks.forEach((f) => f(time / 1000, (dt * K) / 1000));
    tmp.copy(cam.pos).sub(cam.tgt).multiplyScalar(fit).add(cam.tgt);
    camera.position.copy(tmp); camera.lookAt(cam.tgt);
    boards.forEach((b) => b.quaternion.copy(camera.quaternion).premultiply(root.getWorldQuaternion(new THREE.Quaternion()).invert()));
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  const st = {
    THREE, el, scene, root, camera, cam, home, renderer, to, pop, hide, after, moveCam,
    onTick: (f) => ticks.push(f),
    onClick: (obj, fn) => clicks.push({ obj, fn }),
    billboard: (m) => { boards.push(m); return m; },
    // 단계 api
    api(steps, apply, extra = {}) {
      let cur = -1;
      const a = {
        steps, el,
        get step() { return cur; },
        go(i) { i = Math.max(0, Math.min(steps - 1, i)); clearTimers(); const prev = cur; cur = i; apply(i, prev); el.dispatchEvent(new CustomEvent('step', { detail: { step: i, steps } })); return a; },
        next() { return a.go(cur + 1); }, prev() { return a.go(cur - 1); },
        dispose() { dead = true; cancelAnimationFrame(raf); clearTimers(); io.disconnect(); ro.disconnect(); renderer.dispose(); cv.remove(); el.querySelectorAll('[data-a3d-ui]').forEach((n) => n.remove()); },
        ...extra,
      };
      return a;
    },
    // 모델을 불러온 뒤에 짓는 에셋용. builder(lib, api) → apply 또는 { apply, extra }. 불러오기 전에 넘긴 단계는 기억했다가 적용한다.
    build(steps, builder, start = 0) {
      let real = null, pending = start;
      const a = st.api(steps, (i, prev) => { if (real) real(i, prev); else pending = i; });
      a.ready = loadLib().then((lib) => builder(lib, a)).then((r) => {
        if (typeof r !== 'function') { Object.assign(a, r.extra || {}); r = r.apply; }
        real = r; r(pending, -1); return a;
      });
      a.ready.catch((e) => console.error('[assets3d]', e));
      a.go(start);
      return a;
    },
  };
  return st;
}
