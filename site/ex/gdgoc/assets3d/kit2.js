// 13 · 14 · 15장용 무대 (kit.js 의 다음 판). 근거: design/research/blender-three.md
// 달라진 것: 스튜디오 환경광(PMREM, 코드로 지은 소프트박스) · 접지 그림자(아래에서 본 깊이를 흐림) + 방향광 그림자 · 물리 재질(코팅 · 유리 · 비닐 투과)
//           · 표면을 훑는 스캔 빛(재질 셰이더에 더함) · 3D 자리에 붙는 HTML 글자(또렷함) · 스프링 이징. 먹 테두리는 쓰지 않는다.
// 캔버스는 불투명(덱 종이색 #FAFAFA 그대로)이다: 비닐·유리의 투과가 뒤 배경을 제대로 비추게 하려는 것. 그래서 글은 캔버스 위(z-index)에 얹는다.
import * as THREE from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { TEMPO, beat } from './tempo.js';
export { THREE };

export const C = { paper: 0xfafafa, ink: 0x2e2e2e, yellow: 0xffc421, pale: 0xf4e0a0, green: 0x0e5f35, red: 0xb3123b, orange: 0xb8500a, mid: 0x737373, white: 0xffffff };
export const hex = (n) => '#' + n.toString(16).padStart(6, '0');
export const FONT = '"Pretendard","Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif';
export const MONO = 'ui-monospace,"SF Mono",Menlo,monospace';
export const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const ease = {
  lin: (t) => t,
  out: (t) => 1 - Math.pow(1 - t, 3),
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  back: (t) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  spring: (t) => 1 - Math.exp(-6.5 * t) * Math.cos(11 * t),          // 살짝 넘쳤다 자리 잡음
  bounce: (t) => { const n = 7.5625, d = 2.75; return t < 1 / d ? n * t * t : t < 2 / d ? n * (t -= 1.5 / d) * t + 0.75 : t < 2.5 / d ? n * (t -= 2.25 / d) * t + 0.9375 : n * (t -= 2.625 / d) * t + 0.984375; },
};

/* ---------- 모델 ---------- */
let libP = null;
export function loadLib() {
  return (libP ||= new GLTFLoader().loadAsync(new URL('./models2.glb', import.meta.url).href).then((g) => g.scene));
}
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
  return t;
}
// 종이 섬유: 잔 얼룩을 bump 로
let fibre = null;
function fibreTex() {
  if (fibre) return fibre;
  fibre = canvasTex(256, 256, (x, W, H) => {
    x.fillStyle = '#808080'; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 2600; i++) {
      const a = Math.random() * Math.PI, l = 3 + Math.random() * 9, px = Math.random() * W, py = Math.random() * H, v = 100 + Math.random() * 70;
      x.strokeStyle = `rgba(${v},${v},${v},.5)`; x.lineWidth = 0.7; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke();
    }
  });
  fibre.colorSpace = THREE.NoColorSpace; fibre.wrapS = fibre.wrapT = THREE.RepeatWrapping; fibre.repeat.set(5, 6);
  return fibre;
}
const P = (o) => new THREE.MeshPhysicalMaterial(o);
// Blender 재질 이름 → 실제 재질
export const MATS = {
  pill_white: () => P({ color: 0xfbfaf5, roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.5, sheen: 0.4, sheenRoughness: 0.6, sheenColor: 0xffffff }),
  pill_yellow: () => P({ color: 0xf5c93c, roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.14 }),
  pill_blue: () => P({ color: 0x8db8ea, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.16 }),
  pill_pink: () => P({ color: 0xf2b8a8, roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.2 }),
  cap_top: () => P({ color: 0xffc421, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 }),
  cap_body: () => P({ color: 0xfdfdfb, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.06 }),
  ceramic: () => P({ color: 0xdcdad5, roughness: 0.28, clearcoat: 0.7, clearcoatRoughness: 0.12 }),
  paper: () => P({ color: 0xffffff, roughness: 0.96, bumpMap: fibreTex(), bumpScale: 0.6, sheen: 0.25, sheenRoughness: 0.9 }),
  paper_white: () => P({ color: 0xffffff, roughness: 0.94, bumpMap: fibreTex(), bumpScale: 0.4 }),
  film: () => P({ color: 0xedf0f1, roughness: 0.14, transmission: 0.92, thickness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08, attenuationColor: new THREE.Color(0xdfe9ee), attenuationDistance: 0.5, ior: 1.42, specularIntensity: 1, side: THREE.DoubleSide, envMapIntensity: 2.4 }),
  glass: () => P({ color: 0xffffff, roughness: 0.04, transmission: 1, thickness: 0.3, ior: 1.5, attenuationColor: new THREE.Color(0xffe9a8), attenuationDistance: 1.2, envMapIntensity: 1.4 }),
  print: () => new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
  mold: () => P({ color: 0xffffff, roughness: 0.55, clearcoat: 0.2, clearcoatRoughness: 0.4 }),
  block: () => P({ color: C.yellow, roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.25 }),
  gate: () => P({ color: C.ink, roughness: 0.4, clearcoat: 0.4, clearcoatRoughness: 0.3 }),
  coin: () => P({ color: C.green, roughness: 0.45, clearcoat: 0.4, clearcoatRoughness: 0.3 }),
};
export const SOFT = new Set(['film', 'glass', 'print']);   // 그림자를 드리우지 않는 것

/* ---------- 무대 ---------- */
function studioEnv(renderer) {   // 흰 방 + 위 큰 소프트박스 + 왼쪽 키 + 오른쪽 림
  const s = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(20, 12, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.5, 0.51), side: THREE.BackSide })); s.add(room);
  const panel = (w, h, v, pos, look) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v, v * 0.98), side: THREE.DoubleSide })); m.position.set(...pos); m.lookAt(...look); s.add(m); };
  panel(9, 6, 2.6, [0, 5.8, 1], [0, 0, 0]);        // 위
  panel(5, 5, 4.2, [-8, 3, 4], [0, 0, 0]);         // 왼쪽 앞 키
  panel(3, 6, 2.6, [8, 2.5, -3], [0, 0, 0]);       // 오른쪽 뒤 림
  panel(8, 2, 1.0, [0, 1.5, 9.5], [0, 1, 0]);    // 앞 채움
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 0.6, 0.6) })); floor.rotation.x = -Math.PI / 2; floor.position.y = -1.2; s.add(floor);
  const pm = new THREE.PMREMGenerator(renderer), tex = pm.fromScene(s, 0.03).texture;
  pm.dispose(); s.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); m.material.dispose(); } });
  return tex;
}
const BLUR_FS = 'uniform sampler2D t; uniform vec2 d; varying vec2 vUv; void main(){ vec4 s = texture2D(t, vUv) * 0.227; s += (texture2D(t, vUv + d * 1.385) + texture2D(t, vUv - d * 1.385)) * 0.316; s += (texture2D(t, vUv + d * 3.231) + texture2D(t, vUv - d * 3.231)) * 0.07; gl_FragColor = s; }';
const QUAD_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

// 덱은 1920×1080 판을 transform: scale(k) 로 화면에 맞춘다. clientWidth 는 키우기 전 크기라 그대로 그리면
// 큰 모니터·전체화면·프로젝터(k>1)에서 캔버스가 늘어나 흐려진다. 화면에 실제로 보이는 크기 × 기기 배율로 그린다.
// 아래로는 1.5배(배율 1 화면에서도 가장자리가 매끈하게), 위로는 3배 · 긴 변 4096px 까지.
function sharpRatio(el, W, H) {
  const r = el.getBoundingClientRect(), k = r.width > 1 && W > 1 ? r.width / W : 1;
  return Math.min(Math.max(1.5, (devicePixelRatio || 1) * k), 3, 4096 / Math.max(W, H, 1));
}
export function createStage(el, o = {}) {
  const V = THREE.Vector3;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setClearColor(C.paper, 1);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  const cv = renderer.domElement;
  Object.assign(cv.style, { width: '100%', height: '100%', display: 'block', touchAction: 'none', cursor: 'grab' });
  el.appendChild(cv);

  const scene = new THREE.Scene();
  scene.environment = studioEnv(renderer);
  const camera = new THREE.PerspectiveCamera(o.fov || 26, 1, 0.1, 100);
  const home = { pos: new V(...(o.cam || [0, 5, 9])), tgt: new V(...(o.target || [0, 0, 0])) };
  const cam = { pos: home.pos.clone(), tgt: home.tgt.clone() };
  const FLOOR = o.floor ?? 0;
  const sun = new THREE.DirectionalLight(0xffffff, o.sun ?? 0.85);
  sun.position.set(-4.5, 6.5, 3); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 9; sun.shadow.blurSamples = 16; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  const SR = o.shadowRange || 7;
  Object.assign(sun.shadow.camera, { left: -SR, right: SR, top: SR, bottom: -SR, near: 0.5, far: 30 });
  scene.add(sun);
  const root = new THREE.Group(); scene.add(root);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: 0.17, depthWrite: false }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = FLOOR; ground.receiveShadow = true; scene.add(ground);

  /* 접지 그림자: 바닥 아래에서 위로 본 깊이를 흐려서 바닥에 깐다 (three.js 예제 webgl_shadow_contact 방식) */
  const CW = o.contact?.w || 12, CD = o.contact?.d || 8, CH = o.contact?.h || 0.9, CR = 256;
  const rtA = new THREE.WebGLRenderTarget(CR, CR), rtB = new THREE.WebGLRenderTarget(CR, CR);
  const csCam = new THREE.OrthographicCamera(-CW / 2, CW / 2, CD / 2, -CD / 2, 0, CH);
  csCam.position.set(o.contact?.x || 0, FLOOR, o.contact?.z || 0); csCam.rotation.x = Math.PI / 2; scene.add(csCam);
  const depthMat = new THREE.ShaderMaterial({ vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'void main(){ gl_FragColor = vec4(0., 0., 0., pow(1. - gl_FragCoord.z, 1.6)); }', depthTest: true, side: THREE.DoubleSide });
  const blurMat = new THREE.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader: BLUR_FS, uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } }, depthTest: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blurMat), qScene = new THREE.Scene(), qCam = new THREE.Camera(); qScene.add(quad);
  const csPlane = new THREE.Mesh(new THREE.PlaneGeometry(CW, CD), new THREE.MeshBasicMaterial({ map: rtA.texture, transparent: true, opacity: o.contact?.opacity ?? 0.5, depthWrite: false, toneMapped: false }));
  csPlane.rotation.x = Math.PI / 2; csPlane.scale.y = -1; csPlane.position.set(csCam.position.x, FLOOR + 0.002, csCam.position.z); csPlane.renderOrder = -1; scene.add(csPlane);
  const noShadow = [ground, csPlane];
  function contact() {
    const vis = noShadow.map((m) => m.visible); noShadow.forEach((m) => (m.visible = false));
    const bg = scene.background; scene.background = null; scene.overrideMaterial = depthMat;
    renderer.setClearColor(0x000000, 0); renderer.setRenderTarget(rtA); renderer.clear(); renderer.render(scene, csCam);
    scene.overrideMaterial = null; scene.background = bg;
    for (const [r, k] of [[3.2, 1], [1.6, 1], [0.8, 1]]) {
      blurMat.uniforms.t.value = rtA.texture; blurMat.uniforms.d.value.set(r / CR * k, 0); renderer.setRenderTarget(rtB); renderer.render(qScene, qCam);
      blurMat.uniforms.t.value = rtB.texture; blurMat.uniforms.d.value.set(0, r / CR * k); renderer.setRenderTarget(rtA); renderer.render(qScene, qCam);
    }
    renderer.setRenderTarget(null); renderer.setClearColor(C.paper, 1);
    noShadow.forEach((m, i) => (m.visible = vis[i]));
  }

  /* 스캔 빛: 재질마다 같은 uniform 을 물려 월드 좌표의 띠를 밝힌다 */
  const scan = { pos: { value: -99 }, axis: { value: new V(0, 0, 1) }, width: { value: 0.22 }, color: { value: new THREE.Color(C.yellow) }, gain: { value: 0 } };
  function scannable(m) {
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uScanPos: scan.pos, uScanAxis: scan.axis, uScanW: scan.width, uScanCol: scan.color, uScanGain: scan.gain });
      sh.vertexShader = 'varying vec3 vScanP;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vScanP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = 'varying vec3 vScanP; uniform float uScanPos, uScanW, uScanGain; uniform vec3 uScanAxis, uScanCol;\n' + sh.fragmentShader.replace('#include <dithering_fragment>',
        '#include <dithering_fragment>\n float sd = dot(vScanP, uScanAxis) - uScanPos; float band = exp(-sd * sd / (uScanW * uScanW)) + 0.35 * smoothstep(-1.6, 0.0, sd) * step(sd, 0.0);\n gl_FragColor.rgb = mix(gl_FragColor.rgb, uScanCol, clamp(band * uScanGain, 0., 0.85));');
    };
    m.customProgramCacheKey = () => 'scan';
    return m;
  }
  // 모델 꺼내기: 재질을 이름으로 갈아 끼운다. over = { 재질이름: 재질 } 로 바꿔 끼울 수 있다.
  function model(lib, name, { over = {}, scanOn = true } = {}) {
    const src = lib.getObjectByName(name);
    if (!src) throw new Error('모델 없음: ' + name);
    const o2 = src.clone(true);
    o2.traverse((m) => {
      if (!m.isMesh) return;
      const n = m.material.name, mm = over[n] || (MATS[n] ? MATS[n]() : m.material.clone());
      m.material = scanOn && !SOFT.has(n) ? scannable(mm) : mm; m.userData.mat = n;
      m.castShadow = !SOFT.has(n); m.receiveShadow = !SOFT.has(n);
      if (SOFT.has(n) && n !== 'film') noShadow.push(m);   // 비닐은 접지 그림자만 남긴다
    });
    const g = new THREE.Group(); g.add(o2); g.userData.inner = o2;
    return g;
  }

  /* 움직임 */
  let tweens = [], timers = [], ticks = [];
  const K = o.tempo ?? TEMPO;   // 박자(tempo.js)
  function to(target, props, { dur = 600, delay = 0, ease: e = ease.out, onUpdate, onDone } = {}) {
    dur = beat(dur, K); delay = beat(delay, K);
    const keys = Object.keys(props);
    tweens = tweens.filter((t) => !(t.target === target && t.keys.some((k) => keys.includes(k))));
    if (RM) { keys.forEach((k) => (target[k] = props[k])); onUpdate && onUpdate(1); onDone && onDone(); return; }
    tweens.push({ target, keys, props, dur, delay, e, onUpdate, onDone, t: 0, from: null });
  }
  const pop = (obj, s = 1, opt = {}) => { obj.visible = true; to(obj.scale, { x: s, y: s, z: s }, { dur: 620, ease: ease.spring, ...opt }); };
  const hide = (obj, opt = {}) => to(obj.scale, { x: 0.0001, y: 0.0001, z: 0.0001 }, { dur: 240, ...opt, onDone: () => { obj.visible = false; } });
  const after = (ms, fn) => { if (RM) return fn(); const id = setTimeout(fn, beat(ms, K)); timers.push(id); };
  const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };
  const moveCam = (pos, tgt, dur = 1100) => {
    const p = pos || home.pos.toArray(), t = tgt || home.tgt.toArray();
    to(cam.pos, { x: p[0], y: p[1], z: p[2] }, { dur, ease: ease.inOut });
    to(cam.tgt, { x: t[0], y: t[1], z: t[2] }, { dur, ease: ease.inOut });
  };

  /* HTML 글자: 3D 자리에 붙는다 */
  if (!document.getElementById('t3-css')) {
    const s = document.createElement('style'); s.id = 't3-css';
    s.textContent = `.t3{position:absolute;left:0;top:0;white-space:nowrap;pointer-events:none;opacity:0;transition:opacity .35s;font:800 30px/1.15 ${FONT};color:#2e2e2e;text-align:center;paint-order:stroke fill;-webkit-text-stroke:9px #fafafa;z-index:2;will-change:transform}
.t3.on{opacity:1}.t3 small{display:block;font:600 19px/1.3 ${MONO};color:#737373;letter-spacing:0}.t3 i{font-style:normal;box-shadow:inset 0 -0.42em 0 #ffc421}.t3 .ok{color:#0e5f35}.t3 .bad{color:#b3123b}.t3.l{text-align:left}.t3.s{font-size:22px;font-weight:700;color:#555}.t3.on.dim{opacity:.3}.t3.k{font-size:26px}.t3.hot::after{content:'';position:absolute;left:0;right:0;bottom:-7px;height:6px;border-radius:3px;background:#ffc421}
@media (prefers-reduced-motion: reduce){.t3{transition:none}}`;
    document.head.appendChild(s);
  }
  const tags = [];
  function tag(html, { cls = '', anchor = 'c' } = {}) {
    const d = document.createElement('div'); d.className = 't3 ' + cls; d.dataset.a3dUi = ''; d.innerHTML = html; el.appendChild(d);
    const t = { el: d, pos: new V(), obj: null, off: new V(), s: 1, anchor,
      at(p, off) { if (p.isObject3D) t.obj = p; else { t.obj = null; t.pos.set(...p); } if (off) t.off.set(...off); return t; },
      show(v = true, delay = 0) { v && delay && !RM ? after(delay, () => d.classList.add('on')) : d.classList.toggle('on', v); return t; },
      html(h) { d.innerHTML = h; return t; } };
    tags.push(t); return t;
  }

  /* 끌어서 돌리기 · 누르기 */
  let yaw = 0, pitch = 0, down = null, moved = 0, lastDrag = -1e9;
  const clicks = [], ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  const maxYaw = o.yaw ?? 0.6, maxPitch = o.pitch ?? 0.25;
  function pick(e) {
    if (!clicks.length) return null;
    const r = cv.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    let best = null;
    for (const c of clicks) { if (!c.obj.visible) continue; const hit = ray.intersectObject(c.obj, true)[0]; if (hit && (!best || hit.distance < best.d)) best = { d: hit.distance, fn: c.fn }; }
    return best;
  }
  cv.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; moved = 0; cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing'; });
  cv.addEventListener('pointermove', (e) => {
    if (down) {
      const dx = e.clientX - down.x, dy = e.clientY - down.y; down = { x: e.clientX, y: e.clientY };
      moved += Math.abs(dx) + Math.abs(dy);
      yaw = Math.max(-maxYaw, Math.min(maxYaw, yaw + dx * 0.008)); pitch = Math.max(-maxPitch, Math.min(maxPitch, pitch + dy * 0.005));
      lastDrag = performance.now();
    } else cv.style.cursor = pick(e) ? 'pointer' : 'grab';
  });
  cv.addEventListener('pointerup', (e) => { if (!down) return; down = null; cv.style.cursor = 'grab'; if (moved < 6) { const p = pick(e); p && p.fn(); } });
  cv.addEventListener('pointercancel', () => { down = null; });

  /* 그리기 */
  let visible = true, raf = 0, last = performance.now(), time = 0, dead = false, fit = 1, W = 1, H = 1, sharpN = 0;
  const io = new IntersectionObserver((es) => { visible = es[0].isIntersecting; }); io.observe(el);
  const ro = new ResizeObserver(() => {
    W = el.clientWidth || 1; H = el.clientHeight || 1;
    renderer.setPixelRatio(sharpRatio(el, W, H)); renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix();
    fit = Math.max(1, (o.fitAspect || 1.5) / (W / H));
  });
  ro.observe(el);
  const tmp = new V(), tv = new V();
  function frame(now) {
    if (dead) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(now - last, 60); last = now;
    if (!visible) return;
    time += dt * K;
    if (++sharpN % 30 === 0) { const pr = sharpRatio(el, W, H); if (Math.abs(pr - renderer.getPixelRatio()) > 0.05) { renderer.setPixelRatio(pr); renderer.setSize(W, H, false); } }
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
    if (!down && now - lastDrag > 1400) { yaw *= 0.93; pitch *= 0.93; }
    const sway = RM || o.sway === false ? 0 : Math.sin(time * 0.0005) * (o.sway ?? 0.045);
    root.rotation.y = yaw + sway; root.rotation.x = pitch;
    ticks.forEach((f) => f(time / 1000, (dt * K) / 1000));
    tmp.copy(cam.pos).sub(cam.tgt).multiplyScalar(fit).add(cam.tgt);
    camera.position.copy(tmp); camera.lookAt(cam.tgt);
    if (o.contact !== false) contact();
    renderer.render(scene, camera);
    for (const t of tags) {
      if (t.obj) t.obj.getWorldPosition(tv); else tv.copy(t.pos).applyMatrix4(root.matrixWorld);
      tv.add(t.off).project(camera);
      const x = (tv.x * 0.5 + 0.5) * W, y = (-tv.y * 0.5 + 0.5) * H;
      t.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(${t.anchor === 'l' ? '0' : t.anchor === 'r' ? '-100%' : '-50%'},-50%) scale(${t.s})`;
    }
  }
  raf = requestAnimationFrame(frame);

  const st = {
    THREE, el, scene, root, camera, cam, home, renderer, sun, scan, to, pop, hide, after, moveCam, model, tag, scannable,
    noShadow: (m) => { noShadow.push(m); return m; },
    onTick: (f) => ticks.push(f),
    onClick: (obj, fn) => clicks.push({ obj, fn }),
    // 스캔 한 번: axis 방향으로 from → to
    sweep(from, toV, { dur = 1500, axis = [0, 0, 1], gain = 0.75, onDone } = {}) {
      scan.axis.value.set(...axis); scan.pos.value = from; scan.gain.value = RM ? 0 : gain;
      to(scan.pos, { value: toV }, { dur, ease: ease.lin, onDone: () => { to(scan.gain, { value: 0 }, { dur: 250 }); onDone && onDone(); } });
    },
    api(steps, apply, extra = {}) {
      let cur = -1;
      const a = {
        steps, el,
        get step() { return cur; },
        go(i) { i = Math.max(0, Math.min(steps - 1, i)); clearTimers(); const prev = cur; cur = i; apply(i, prev); el.dispatchEvent(new CustomEvent('step', { detail: { step: i, steps } })); return a; },
        next() { return a.go(cur + 1); }, prev() { return a.go(cur - 1); },
        dispose() { dead = true; cancelAnimationFrame(raf); clearTimers(); io.disconnect(); ro.disconnect(); rtA.dispose(); rtB.dispose(); scene.environment.dispose(); renderer.dispose(); cv.remove(); el.querySelectorAll('[data-a3d-ui]').forEach((n) => n.remove()); },
        ...extra,
      };
      return a;
    },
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

/* ---------- 자주 쓰는 표시 ---------- */
const YEL = () => new THREE.MeshBasicMaterial({ color: C.yellow, toneMapped: false });
// 바닥에 눕는 모서리 괄호 넷 (w × d). 사진 틀·초점 잠금에 쓴다
export function brackets(w, d, { len = 0.34, t = 0.035, color } = {}) {
  const g = new THREE.Group(), m = color != null ? new THREE.MeshBasicMaterial({ color, toneMapped: false }) : YEL();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const a = new THREE.Mesh(new THREE.BoxGeometry(len, t, t), m); a.position.set(sx * (w / 2 - len / 2), 0, sz * d / 2);
    const b = new THREE.Mesh(new THREE.BoxGeometry(t, t, len), m); b.position.set(sx * w / 2, 0, sz * (d / 2 - len / 2));
    g.add(a, b);
  }
  g.userData.mat = m;
  return g;
}
export function ring(r = 0.42, t = 0.022, color = C.yellow) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(r, t, 10, 64), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
  m.rotation.x = Math.PI / 2;
  return m;
}
