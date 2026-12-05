// 티노 3D 해설자. ③ 설치·실행·사용 섹션에서 재현 창(parts/app.js)과 한 장면으로 묶여 단계마다 몸짓을 바꾼다.
//
// mount(el, opts) → { setStep(i), play(name), pointAt(target), destroy() }
//   el          : 재현 창을 품은 상자(위치 기준). 투명 캔버스를 이 안에 절대 위치로 얹는다(pointer-events: none).
//   opts.anchor : 재현 창 요소(app.js 를 mount 한 요소). 주면 창 기준으로 스스로 자리를 잡고,
//                 창의 단계(.pa-win[data-ch])·입력·결정 카드·덱 창을 읽어 알아서 반응한다.
//                 없으면 el 을 상자로 써서 가운데 바닥에 선다(단독 사용).
//   opts.pose   : 'front'(기본, 창 오른쪽 아래 모서리 앞 바닥에 서서 창과 겹침) | 'peek'(창 가장자리 뒤에서 빼꼼) | 'perch'(창 위 모서리에 올라섬)
//   opts.side   : 창이 티노의 어느 쪽(화면 기준)에 있나. 'left'(기본) | 'right'
//   opts.size   : 티노 키 = 창 높이 × size (기본 0.48)
//   opts.look   : 'hybrid'(기본, 매트 비닐 + 가는 남색 선) | 'vinyl'(선 없음)
//   opts.step   : 처음 단계 0~3 (anchor 가 있으면 창 단계를 따른다)
// 모델은 vendor/tino/tino.js 원본을 그대로 쓰고, 재질·추가 돌기·자세·조명은 여기서만 바꾼다.
// importmap 필요: "three", "three/addons/utils/" (tino.js 가 BufferGeometryUtils 를 가져옴)
import * as THREE from 'three';
import { createTino, tinoKit } from '../vendor/tino/tino.js';
import { RoomEnvironment } from '../deck/vendor/three/addons/environments/RoomEnvironment.js';

const RM_Q = matchMedia('(prefers-reduced-motion: reduce)');
const NECK = new THREE.Vector3(0, 1.36, -0.06);

function addCss(base) {
  const href = new URL('./tino.css', base).href;
  if (document.querySelector(`link[data-part="${href}"]`)) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet'; l.href = href; l.dataset.part = href;
  document.head.append(l);
}

// ---------- 스프링 (탄성 있는 이징) ----------
class Sp {
  constructor(x, k = 170, z = 0.55) { this.x = x; this.v = 0; this.k = k; this.c = 2 * Math.sqrt(k) * z; }
  to(t, dt, vmax = Infinity) {
    this.v += (this.k * (t - this.x) - this.c * this.v) * dt;
    if (this.v > vmax) this.v = vmax; else if (this.v < -vmax) this.v = -vmax;
    this.x += this.v * dt;
    return this.x;
  }
}

// ---------- 셰이더 조각 ----------
// 머리 굽힘: 목(NECK) 위쪽 정점만 회전·확대 → 고개 돌리기·갸웃·끄덕이기, 머리를 살짝 크게(귀여운 비율)
const BEND_PARS = 'uniform mat3 tnHeadR; uniform vec3 tnNeck; uniform float tnHeadS;\nfloat tnW(float y) { return smoothstep(1.2, 1.46, y); }\n';
const BEND_N = '\n  objectNormal = normalize(mix(objectNormal, tnHeadR * objectNormal, tnW(position.y)));';
const BEND_P = '\n  transformed = mix(transformed, tnNeck + tnHeadR * ((transformed - tnNeck) * tnHeadS), tnW(position.y));';

// 원본 피부 재질의 onBeforeCompile 을 가짜 셰이더에 한 번 돌려 얼굴·배 무늬 GLSL 만 꺼낸다 (원본 파일은 그대로)
function decalOf(skin) {
  try {
    const sh = { vertexShader: '#include <begin_vertex>', fragmentShader: 'void main() {\n#include <lights_fragment_begin>\n#include <color_fragment>\n}', uniforms: {} };
    skin.onBeforeCompile(sh);
    const glsl = sh.fragmentShader.split('#if NUM_HEMI_LIGHTS')[0];
    return glsl.includes('tinoDecal') ? glsl : null;
  } catch { return null; }
}

// 볼터치 가장자리 부드럽게(원본 원판 바깥으로 번지는 테), 눈 반짝 점
const EXTRA = `
uniform vec3 tnCheekC;
vec3 tnCheekSoft(vec3 c) {
  for (int i = 0; i < 2; i++) {
    float d = distance(vTPos, tnCheek[i]);
    c = mix(c, tnCheekC, (1.0 - smoothstep(0.07, 0.112, d)) * 0.9);
  }
  return c;
}
float tnGlintAt(vec3 c0) {
  float g = 0.0;
  for (int i = 0; i < 2; i++) {
    vec3 e = tnEye[i];
    g = max(g, tnFill(length(vTPos - (e + vec3(0.013, 0.017, -0.004))), 0.0125));
    g = max(g, tnFill(length(vTPos - (e + vec3(-0.012, -0.014, -0.004))), 0.0055) * 0.8);
  }
  return g * step(0.6, tnBlink);
}
`;

// 소프트 매트 비닐: 거친 표면 + 얇은 코팅 + sheen + 우윳빛 투과(그늘을 살짝 밝힘) + 윤곽 쪽 옅은 청회색
function vinyl(color, U, skin) {
  const m = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color), roughness: 0.5, metalness: 0,
    clearcoat: 0.22, clearcoatRoughness: 0.45,
    sheen: 0.5, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xe4ecfa),
  });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U.bend, U.edge);
    let vs = BEND_PARS + sh.vertexShader
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>' + BEND_N)
      .replace('#include <begin_vertex>', '#include <begin_vertex>' + BEND_P + (skin ? '\n  vTPos = position;' : ''));
    let fs = sh.fragmentShader;
    let glint = '';
    if (skin) {
      // 원본 볼 원판은 같은 색으로 덮어 두고(tnPink = 볼 색), 부드러운 테를 먼저 깐 뒤 원본 무늬를 그린다
      Object.assign(sh.uniforms, U.face, skin.uniforms);
      vs = 'varying vec3 vTPos;\n' + vs;
      fs = skin.glsl + EXTRA + fs.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = tinoDecal(tnCheekSoft(diffuseColor.rgb));\n  float tnGlint = tnGlintAt(diffuseColor.rgb);\n  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), tnGlint);');
      glint = '\n  totalEmissiveRadiance += vec3(tnGlint) * 1.6;';
    }
    fs = fs.replace('uniform vec3 diffuse;', 'uniform vec3 diffuse;\nuniform vec3 tnEdge; uniform float tnMilk;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * tnMilk;' + glint)
      .replace('#include <opaque_fragment>', `
  {
    float fr = 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
    float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
    outgoingLight *= mix(vec3(1.0), tnEdge, smoothstep(0.5, 1.0, fr) * 0.42 * smoothstep(0.25, 0.8, lum));
  }
  #include <opaque_fragment>`);
    sh.vertexShader = vs;
    sh.fragmentShader = fs;
  };
  m.customProgramCacheKey = () => `tino-vinyl2-${skin ? 'skin' : 'plain'}`;
  return m;
}

// 외곽선(뒷면 부풀리기): 원본과 같은 방식 + 머리 굽힘 + 잘라내기 평면(빼꼼)
function outline(U, color, w, minPx) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U.bend, color: { value: new THREE.Color(color) }, w: { value: w }, minPx: { value: minPx }, viewH: { value: 900 } },
    vertexShader: BEND_PARS + `
      uniform float w; uniform float minPx; uniform float viewH;
      #include <clipping_planes_pars_vertex>
      void main() {
        float tw = tnW(position.y);
        vec3 p = mix(position, tnNeck + tnHeadR * ((position - tnNeck) * tnHeadS), tw);
        vec3 nn = normalize(mix(normal, tnHeadR * normal, tw));
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        vec3 n = normalize(normalMatrix * nn);
        float sc = length((modelViewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
        float px = -mvPosition.z * 2.0 / (projectionMatrix[1][1] * viewH);
        mvPosition.xyz += n * max(w * sc, minPx * px);
        gl_Position = projectionMatrix * mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader: `
      uniform vec3 color;
      #include <common>
      #include <clipping_planes_pars_fragment>
      void main() {
        #include <clipping_planes_fragment>
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide,
    clipping: true,
  });
}

// 참고 렌더처럼 등줄기·꼬리에 파란 돌기를 더한다 (원본은 머리 위 + 등 3개)
function addSpikes(tino, blueMat) {
  const u = tino.userData, K = tinoKit;
  const spike = (r, x, y, z) => K.at(K.ball(r, 14, 10).scale(0.94, 1, 1), x, y, z);
  // 등 아래쪽(꼬리 시작 위)
  u.part(spike(0.1, 0, 1.03 + 0.3 * 0.1 * 0.4, 0.43 + 0.95 * 0.1 * 0.4), blueMat, u.body);
  // 꼬리 윗면: 몸 좌표 [z, 위 y, r] → 꼬리 축(0, 0.55, 0.12) 기준 좌표
  for (const [z, y, r] of [[0.45, 0.9, 0.085], [0.6, 0.66, 0.07], [0.74, 0.445, 0.052]]) {
    u.part(spike(r, 0, y + 0.75 * r * 0.35 - 0.55, z + 0.66 * r * 0.35 - 0.12), blueMat, u.tailPivot);
  }
}

function restyle(tino, look, U) {
  const u = tino.userData;
  let skinOld = null;
  tino.traverse((o) => { if (o.isMesh && o.material.customProgramCacheKey?.() === 'tino-skin-v4') skinOld = o.material; });
  const glsl = skinOld ? decalOf(skinOld) : null;
  const SKIN = 0xf4f6fa, BLUE = 0x0d57a7, CHEEK = 0x5578c0;
  const cheekC = new THREE.Color(CHEEK);
  const mats = {
    white: vinyl(SKIN, U, null),
    blue: vinyl(BLUE, U, null),
    skin: vinyl(SKIN, U, glsl ? { glsl, uniforms: { tnCheekC: { value: cheekC }, tnPink: { value: cheekC }, tnNavy: { value: new THREE.Color(0x0a1628) } } } : null),
  };
  const line = outline(U, 0x22385a, 0.012, 0.8);
  const _vp = new THREE.Vector4();
  const setViewH = (r) => { r.getCurrentViewport(_vp); line.uniforms.viewH.value = Math.max(1, _vp.w); };
  const olds = new Set();
  tino.traverse((o) => {
    if (!o.isMesh) return;
    olds.add(o.material);
    if (o.material.isShaderMaterial) {
      o.material = line; o.onBeforeRender = setViewH; o.visible = look !== 'vinyl'; o.castShadow = false;
      return;
    }
    const old = o.material;
    o.material = old === skinOld ? mats.skin : old.color.getHex() === BLUE ? mats.blue : mats.white;
    o.castShadow = true;
    o.receiveShadow = true;
  });
  olds.forEach((m) => m.dispose());
  return { mats, line };
}

// 바닥에 닿는 접지 그림자 (캔버스로 그린 타원). 진하고 좁게.
function blobTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(22,43,73,0.62)');
  r.addColorStop(0.3, 'rgba(22,43,73,0.42)');
  r.addColorStop(0.62, 'rgba(22,43,73,0.12)');
  r.addColorStop(1, 'rgba(22,43,73,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// 반짝이: 네 갈래 별 + 옅은 번짐
function starTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const halo = g.createRadialGradient(32, 32, 0, 32, 32, 30);
  halo.addColorStop(0, 'rgba(255,255,255,0.55)'); halo.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = halo; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#fff';
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 5 : 28;
    g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
  }
  g.closePath(); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// 바닥 그림자가 캔버스 가장자리에서 잘리지 않게 발에서 멀어질수록 사라지게
function fadeShadow(mat, r0, r1) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.tnFoot = mat.userData.foot;
    sh.vertexShader = 'varying vec3 vWP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vWP = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = `varying vec3 vWP; uniform vec3 tnFoot;\n` + sh.fragmentShader.replace('#include <tonemapping_fragment>',
      `gl_FragColor.a *= 1.0 - smoothstep(${r0.toFixed(2)}, ${r1.toFixed(2)}, length((vWP - tnFoot) * vec3(1.0, 0.8, 1.0)));\n  #include <tonemapping_fragment>`);
  };
  mat.userData.foot = { value: new THREE.Vector3() };
  mat.customProgramCacheKey = () => `tino-fade-${r0}-${r1}`;
  return mat;
}

const STEP_TARGET = [null, '.pa-input', '.pa-ask', '.pa-browser'];

export function mount(el, opts = {}) {
  const o = { side: 'left', look: 'hybrid', pose: 'front', size: 0.48, step: 0, css: true, anchor: null, ...opts };
  if (o.css) addCss(import.meta.url);
  const S = o.side === 'right' ? -1 : 1; // 화면 왼쪽 = 모델 +x (모델은 -z 를 보고, 카메라는 -z 쪽에서 바라봄)
  const anchor = o.anchor;
  el.classList.add(anchor ? 'tino-stage' : 'tino3d');

  const canvas = document.createElement('canvas');
  canvas.className = 'tino-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    return { setStep() {}, play() {}, pointAt() {}, destroy() { el.classList.remove('tino-stage', 'tino3d'); } };
  }
  el.append(canvas);
  renderer.setClearColor(0xffffff, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.48;
  const camera = new THREE.PerspectiveCamera(16, 1, 0.1, 80);

  // 빛: 창 그림자(CSS, 위·약간 앞에서 똑바로 아래)와 같은 방향의 키 + 반대편 차가운 필 + 뒤에서 림 + 하늘광
  const hemi = new THREE.HemisphereLight(0xffffff, 0xc6cfdc, 0.5);
  const key = new THREE.DirectionalLight(0xfff5ea, 2.5);
  key.castShadow = true;
  key.shadow.mapSize.set(512, 512);
  Object.assign(key.shadow.camera, { left: -2.8, right: 2.8, top: 2.8, bottom: -2.8, near: 0.5, far: 20 });
  key.shadow.radius = 8; key.shadow.blurSamples = 10; key.shadow.bias = -0.0005; key.shadow.normalBias = 0.02;
  const fill = new THREE.DirectionalLight(0xdbe5ff, 0.6);
  const rim = new THREE.DirectionalLight(0xffffff, 1.7);
  scene.add(hemi, key, key.target, fill, rim);

  // 그림자 받는 면: 바닥(넓고 옅게) + 창 표면 + 발밑 접지 타원(진하고 좁게)
  const floorMat = fadeShadow(new THREE.ShadowMaterial({ color: 0x162b49, opacity: 0.11 }), 0.45, 1.5);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  const paneMat = fadeShadow(new THREE.ShadowMaterial({ color: 0x162b49, opacity: 0.09 }), 0.9, 2.1);
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), paneMat);
  pane.rotation.y = Math.PI; pane.receiveShadow = true;
  scene.add(floor, pane);
  const blobTex = blobTexture();
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.52), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, toneMapped: false }));
  blob.rotation.x = -Math.PI / 2; blob.renderOrder = -1;
  scene.add(blob);

  // 티노
  const U = {
    bend: { tnHeadR: { value: new THREE.Matrix3() }, tnNeck: { value: NECK.clone() }, tnHeadS: { value: 1.08 } },
    edge: { tnEdge: { value: new THREE.Color(0xa3b3ca) }, tnMilk: { value: 0.05 } },
    face: null,
  };
  const tino = createTino();
  U.face = tino.userData.face;
  addSpikes(tino, new THREE.MeshToonMaterial({ color: 0x0d57a7 }));
  const styled = restyle(tino, o.look, U);
  scene.add(tino);
  const u = tino.userData, body = u.body;
  const nearArm = S > 0 ? u.arms[1] : u.arms[0], nearS = S > 0 ? 1 : -1;
  const farArm = S > 0 ? u.arms[0] : u.arms[1], farS = -nearS;

  // 반짝이
  const starTex = starTexture();
  const sparks = Array.from({ length: 14 }, (_, i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, color: [0x0d57a7, 0x3c63ae, 0x6f94d6][i % 3], transparent: true, depthWrite: false, toneMapped: false, opacity: 0 }));
    s.visible = false; s.userData = { v: new THREE.Vector3(), life: 0, max: 1, size: 0.1 };
    scene.add(s);
    return s;
  });
  let sparkI = 0;
  function burst(n, from, up = 1) {
    for (let i = 0; i < n; i++) {
      const s = sparks[sparkI++ % sparks.length], d = s.userData;
      const a = Math.random() * Math.PI * 2, sp = 0.5 + Math.random() * 0.7;
      s.position.copy(from).add(new THREE.Vector3(Math.cos(a) * 0.15, Math.random() * 0.1, Math.sin(a) * 0.08 - 0.1));
      d.v.set(Math.cos(a) * sp * 0.8, (0.9 + Math.random() * 0.8) * up, -0.2 - Math.random() * 0.3);
      d.life = 0; d.max = 0.8 + Math.random() * 0.5; d.size = 0.09 + Math.random() * 0.09;
      s.visible = true;
    }
  }

  // ---------- 자리 잡기: 창 사각형 → 캔버스 영역·카메라·바닥·창 면 ----------
  const L = { l: 0, t: 0, cw: 0, ch: 0, k: 1, D: 10, er: null, win: null, sc: 1 };
  let lowFx = false; // 저사양 모드: 프레임이 계속 늦으면 켠다(픽셀 비율 1, 그림자 갱신 격프레임, 30fps)
  const _v = new THREE.Vector3();
  let sized = '';
  const pick = (s) => anchor?.querySelector(s);
  function layout() {
    const er = el.getBoundingClientRect();
    L.er = er; L.sc = (el.offsetWidth && er.width / el.offsetWidth) || 1;
    let a, Ht;
    const winEl = anchor ? (anchor.querySelector('.pa-win') || anchor) : null;
    if (winEl) {
      const r = winEl.getBoundingClientRect();
      const sc = L.sc;
      a = { l: (r.left - er.left) / sc, t: (r.top - er.top) / sc, w: r.width / sc, h: r.height / sc };
      Ht = a.h * o.size;
    } else {
      a = null;
      Ht = Math.min(er.height * 0.78, er.width * 1.0);
    }
    if (!(Ht > 4)) return false;
    L.win = a;
    const k = Ht / 2.05;
    let fx, base, zT;
    if (!a) { fx = er.width / 2; base = er.height * 0.92; zT = 0; }
    else if (o.pose === 'perch') { fx = S > 0 ? a.l + a.w - 0.34 * Ht : a.l + 0.34 * Ht; base = a.t; zT = 0; }
    else if (o.pose === 'peek') { fx = S > 0 ? a.l + a.w + 0.06 * Ht : a.l - 0.06 * Ht; base = a.t + a.h; zT = 0.45; }
    else { fx = S > 0 ? a.l + a.w - 0.04 * Ht : a.l + 0.04 * Ht; base = a.t + a.h; zT = -0.55; }
    const cw = Math.round(a ? 2.1 * Ht : er.width), ch = Math.round(a ? 1.8 * Ht : er.height);
    const l = Math.round(a ? fx - cw / 2 : 0), t = Math.round(a ? base - 0.8 * ch : 0);
    // 픽셀 비율: 화면 배율(sc)까지 곱해 실제 화면 해상도로 그리되 1.5 상한(저사양 모드면 1)
    const pr = Math.min(lowFx ? 1 : 1.5, (window.devicePixelRatio || 1) * L.sc);
    const key8 = `${l},${t},${cw},${ch},${k.toFixed(3)},${pr.toFixed(2)}`;
    if (key8 === sized) return true;
    sized = key8;
    Object.assign(L, { l, t, cw, ch, k, zT });
    canvas.style.cssText = a ? `left:${l}px;top:${t}px;width:${cw}px;height:${ch}px` : '';
    renderer.setPixelRatio(pr);
    renderer.setSize(cw, ch, false);
    camera.aspect = cw / ch;
    const D = (ch / 2 / k) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    L.D = D;
    camera.position.set(0, 0, -D); camera.lookAt(0, 0, 0); camera.updateProjectionMatrix();
    const X = (px) => -(px - (l + cw / 2)) / k, Y = (py) => -(py - (t + ch / 2)) / k;
    const floorY = Y(base);
    const fxw = X(fx) * (D + zT) / D;
    tino.position.set(fxw, floorY, zT);
    blob.position.set(fxw, floorY + 0.003, zT + 0.02);
    // 바닥: 앞 장면이면 창 앞(z<0)만, 빼꼼이면 창 뒤, 올라서면 창 윗변 좁은 턱
    const [z0, z1] = !a ? [-3, 3] : o.pose === 'peek' ? [0, 3] : o.pose === 'perch' ? [-0.07, 0.07] : [-3, 0];
    floor.scale.set(8, z1 - z0, 1);
    floor.position.set(fxw, floorY, (z0 + z1) / 2);
    floorMat.userData.foot.value.set(fxw, floorY, zT);
    // 창 표면 (z=0): 앞 장면·올라서기에서 티노 그림자를 받는다
    pane.visible = !!a && o.pose !== 'peek';
    if (a) {
      const x1 = X(a.l), x2 = X(a.l + a.w), y1 = Y(a.t + a.h), y2 = Y(a.t);
      pane.scale.set(Math.abs(x2 - x1), y2 - y1, 1);
      pane.position.set((x1 + x2) / 2, (y1 + y2) / 2, 0.002);
      paneMat.userData.foot.value.set(fxw, floorY + 1.0, 0);
    }
    // 빼꼼: 카메라와 창 가장자리를 지나는 평면으로 창 안쪽을 잘라 창 뒤에 숨은 것처럼
    if (a && o.pose === 'peek') {
      const xe = X(S > 0 ? a.l + a.w : a.l);
      const E1 = new THREE.Vector3(xe, -10, 0), E2 = new THREE.Vector3(xe, 10, 0), C = camera.position;
      const n = new THREE.Vector3().subVectors(E2, E1).cross(new THREE.Vector3().subVectors(C, E1)).normalize();
      const test = new THREE.Vector3(xe - S, 0, 0);
      if (n.dot(test.sub(E1)) < 0) n.negate();
      renderer.clippingPlanes = [new THREE.Plane().setFromNormalAndCoplanarPoint(n, E1)];
    } else renderer.clippingPlanes = [];
    // 빛 위치는 티노 기준
    key.position.set(fxw - S * 1.1, floorY + 6.5, zT - 4.2); key.target.position.set(fxw, floorY + 0.9, zT);
    fill.position.set(fxw + S * 3.5, floorY + 1.8, zT - 2.6);
    rim.position.set(fxw + S * 2.4, floorY + 3.4, zT + 4.2);
    return true;
  }
  // 요소/좌표 → 캔버스 픽셀
  function elPx(e, fx = 0.5, fy = 0.5) {
    const r = e.getBoundingClientRect();
    return [(r.left + r.width * fx - L.er.left) / L.sc - L.l, (r.top + r.height * fy - L.er.top) / L.sc - L.t];
  }
  function worldPx(obj, off) {
    obj.localToWorld(_v.copy(off)); _v.project(camera);
    return [(_v.x + 1) / 2 * L.cw, (1 - _v.y) / 2 * L.ch];
  }

  // ---------- 상태 ----------
  const sp = {
    yaw: new Sp(0.15), lean: new Sp(0), pitch: new Sp(0),
    hYaw: new Sp(0, 70, 0.62), hPitch: new Sp(0, 70, 0.62), hRoll: new Sp(0.08, 90, 0.5),
    nF: new Sp(0.05, 150, 0.5), nO: new Sp(0.12, 150, 0.5), fF: new Sp(0.05, 150, 0.5), fO: new Sp(0.12, 150, 0.5),
    sq: new Sp(0, 260, 0.32), ent: new Sp(0, 120, 0.42),
  };
  let t = 0, blinkT = 2.0, hy = 0, hv = 0, step = Math.max(0, Math.min(3, o.step | 0)), lastStep = -1, stepT = 0;
  let act = null; // { name, t0, dur }
  let manualTarget = null, answered = 0, wasAsking = false, entered = false, lastJump = -9;
  const ptr = { x: 0, y: 0, at: -99 };
  let look = { x: 0, y: 0, until: 0 };
  const G = 14;
  function jump(h) { if (hy > 0.001) return false; hv = Math.sqrt(2 * G * h); sp.sq.v += 1.1; lastJump = t; return true; }
  function play(name, dur) { act = { name, t0: t, dur: dur ?? ({ hello: 2.8, nodclap: 1.7, cheer: 3.0, tilt: 1.6, nod: 1.2, jump: 0.8, clap: 1.4 })[name] ?? 2 }; if (name === 'jump') jump(0.28); }
  function onStep(i) {
    lastStep = i; stepT = 0; blinkT = Math.min(blinkT, 0.15);
    if (i === 0) play('hello');
    if (i === 1) jump(0.12);
    if (i === 3) play('cheer', 3.2);
  }

  // 한 프레임: 앱 상태 읽기 → 목표 자세 → 스프링 → 리그에 적용
  function tick(dt, still) {
    t += dt; stepT += dt;
    tino.updateMatrixWorld();
    const win = pick('.pa-win');
    if (anchor && win && win.dataset.ch != null && win.dataset.ch !== '') step = +win.dataset.ch;
    if (step !== lastStep) { if (still) lastStep = step; else onStep(step); }
    const asking = !!win?.classList.contains('asking');
    const typing = !!pick('.pa-input')?.classList.contains('has');
    const deckOn = !!pick('.pa-box')?.classList.contains('deck-on');
    if (anchor && !still) {
      const n = anchor.querySelectorAll('.pa-ask.answered').length;
      if (n > answered && step === 2) play('nodclap');
      answered = n;
      if (asking && !wasAsking && step === 2) play('tilt');
      wasAsking = asking;
      if (deckOn && step === 3 && stepT > 1.5 && (!act || act.name !== 'cheer') && t - lastJump > 2.6) play('cheer', 1.9);
    }
    if (act && t - act.t0 > act.dur) act = null;
    const A = act ? act.name : '', at = act ? t - act.t0 : 0;
    const T = still ? 0 : t;

    // 기본: 살짝 창 쪽으로, 고개는 창 반대쪽으로 갸웃
    const tg = { yaw: 0.16, lean: 0, pitch: 0, hRoll: 0.09, near: [0.05, 0.12], far: [0.05, 0.12] };
    let aim = null, gaze = null;
    if (o.pose === 'peek') { tg.lean = -0.2; tg.hRoll = 0.16; }
    if (step === 0) {
      tg.far = [0.25, 2.2 + Math.sin(T * 10) * 0.26 * (still ? 0 : Math.sin(Math.min(1, ((T % 3.4) / 3.4) / 0.6) * Math.PI))];
      tg.yaw = 0.08;
      if (!still && !act && stepT > 2 && (T % 3.4) < 0.02 + dt) jump(0.07);
    } else if (step === 1) {
      tg.yaw = 0.24; tg.lean = 0.04;
      const e = typing ? pick('.pa-input') : (pick('.pa-feed')?.lastElementChild || pick('.pa-input'));
      if (e) aim = gaze = elPx(e, typing ? 0.3 : 0.5, 0.5);
    } else if (step === 2) {
      tg.yaw = 0.22;
      const cards = anchor ? anchor.querySelectorAll('.pa-ask:not(.answered)') : [];
      const c = cards[cards.length - 1];
      if (asking && c) { aim = gaze = elPx(c, 0.6, 0.45); tg.hRoll = 0.3; }
      else tg.near = [0.62, 0.55];
    } else if (step === 3) {
      tg.near = [0.25, 2.35]; tg.far = [0.25, 2.35]; tg.yaw = 0.1; tg.pitch = 0.05;
      const b = deckOn && pick('.pa-browser');
      if (b) gaze = elPx(b, 0.5, 0.4);
    }
    if (manualTarget) aim = gaze = manualTarget.call ? manualTarget() : manualTarget;
    if (!anchor && step === 1 && !manualTarget) tg.near = [0.32, 1.38];

    // 한 번짜리 동작
    if (A === 'hello') {
      tg.far = [0.25, 2.25 + Math.sin(at * 11) * 0.28];
      if (at > 0.05 && at < 1.4 && hy <= 0.001 && t - lastJump > 0.5) jump(0.1);
    } else if (A === 'tilt') {
      tg.hRoll = 0.32;
    } else if (A === 'nodclap' || A === 'nod' || A === 'clap') {
      if (A !== 'clap') tg.pitchNod = -0.2 * Math.max(0, Math.sin(at * 2 * Math.PI / 0.55)) * (at < 1.1 ? 1 : 0);
      if (A !== 'nod') {
        const c = Math.sin(at * 2 * Math.PI * 2.6);
        tg.near = [1.3, -0.42 - 0.17 * c]; tg.far = [1.3, -0.42 - 0.17 * c];
        aim = null;
      }
    } else if (A === 'cheer') {
      tg.near = [0.25, 2.4]; tg.far = [0.25, 2.4];
      if (hy <= 0.001 && t - lastJump > 0.62 && at < act.dur - 0.5) jump(0.24);
    }

    // 가리키기: 어깨(화면) → 대상(화면) 각도로 가까운 팔을 든다
    if (aim && L.cw) {
      const [sx, sy] = worldPx(nearArm, new THREE.Vector3(0, 0, 0));
      const dx = (sx - aim[0]) * S, dy = aim[1] - sy;
      const phi = Math.atan2(dx, dy);
      tg.near = [0.22, THREE.MathUtils.clamp(phi - 0.26, 0.25, 2.6)];
    }
    // 시선: 지금 단계의 대상 → 없으면 마우스 → 오래 가만있으면 가끔 두리번
    let gx = 0, gy = 0;
    if (L.cw && !still) {
      const [hx, hyp] = worldPx(body, new THREE.Vector3(0, 1.62, -0.3));
      let g = gaze;
      if (!g && t - ptr.at < 3.5) g = [(ptr.x - L.er.left) / L.sc - L.l, (ptr.y - L.er.top) / L.sc - L.t];
      if (!g) {
        if (t > look.until) look = { x: (Math.random() - 0.5) * 2.4 * L.k * 2, y: (Math.random() - 0.6) * L.k, until: t + 1.6 + Math.random() * 2.6 };
        g = [hx + look.x, hyp + look.y];
      }
      const R = Math.max(80, L.k * 2.2);
      gx = Math.atan((g[0] - hx) / R); // + = 화면 오른쪽
      gy = Math.atan((hyp - g[1]) / R); // + = 위
    }
    const rootYaw = -S * sp.yaw.x;
    const hYawT = THREE.MathUtils.clamp(gx * 0.8 - rootYaw, -0.4, 0.4);
    const hPitchT = THREE.MathUtils.clamp(gy * 0.6, -0.3, 0.14) + (tg.pitchNod || 0) + (typing && step === 1 && !still ? Math.sin(T * 12) * 0.05 : 0);

    // 스프링
    const k = still ? 1 : dt;
    if (still) for (const s of Object.values(sp)) s.v = 0;
    const set = (s, v) => (still ? (s.x = v) : s.to(v, k));
    set(sp.yaw, tg.yaw); set(sp.lean, tg.lean); set(sp.pitch, tg.pitch);
    set(sp.hRoll, tg.hRoll * S);
    if (still) { sp.hYaw.x = 0; sp.hPitch.x = 0; } else { sp.hYaw.to(hYawT, k, 3); sp.hPitch.to(hPitchT, k, 3); }
    set(sp.nF, tg.near[0]); set(sp.nO, tg.near[1]); set(sp.fF, tg.far[0]); set(sp.fO, tg.far[1]);
    set(sp.ent, entered || still ? 1 : 0);

    // 점프 (탄도) + 착지 스쿼시
    if (!still) {
      if (hy > 0 || hv > 0) {
        hv -= G * dt; hy += hv * dt;
        if (hy <= 0) {
          hy = 0; sp.sq.v += hv * 0.36; // 착지: 아래로 눌림
          if (A === 'cheer' || step === 3) burst(5, tino.localToWorld(new THREE.Vector3(0, 1.9, 0)));
          hv = 0;
        }
      }
      sp.sq.to(hy > 0 ? THREE.MathUtils.clamp(hv * 0.02, -0.05, 0.08) : 0, dt);
    }
    // 적용
    const breath = still ? 0 : Math.sin(T * 2.0) * 0.012;
    const sq = sp.sq.x + breath;
    const e = Math.max(0.001, sp.ent.x);
    tino.scale.setScalar(e);
    tino.rotation.y = rootYaw;
    body.position.y = hy;
    body.scale.set(1 / Math.sqrt(1 + sq), 1 + sq, 1 / Math.sqrt(1 + sq));
    body.rotation.set(-sp.pitch.x, Math.sin(T * 0.9) * 0.02, -S * sp.lean.x + Math.sin(T * 1.25) * 0.012);
    const sway = still ? 0 : Math.sin(T * 2.0 + 1.2) * 0.04;
    nearArm.rotation.set(sp.nF.x + sway * 0.5, 0, nearS * sp.nO.x);
    farArm.rotation.set(sp.fF.x - sway, 0, farS * sp.fO.x);
    U.bend.tnHeadR.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(sp.hPitch.x, sp.hYaw.x, sp.hRoll.x, 'YXZ')));
    u.tailPivot.rotation.y = still ? 0.1 : Math.sin(T * 3.1) * (0.16 + (step === 3 ? 0.12 : 0));
    u.tailPivot.rotation.x = still ? 0 : Math.sin(T * 2.0 - 0.8) * 0.04;
    if (still) u.face.tnBlink.value = 1;
    else {
      blinkT -= dt;
      if (blinkT < -0.14) blinkT = 2.4 + Math.random() * 2.2;
      u.face.tnBlink.value = blinkT < 0 ? Math.max(0.1, Math.abs(blinkT / 0.07 + 1)) : 1;
    }
    // 접지 그림자: 뛰면 작고 옅게
    const bs = (1 - Math.min(0.5, hy * 1.6)) * e;
    blob.scale.set(bs, bs, 1);
    blob.material.opacity = 1 - Math.min(0.7, hy * 2.4);
    // 반짝이
    for (const s of sparks) {
      if (!s.visible) continue;
      const d = s.userData;
      d.life += dt; d.v.y -= 1.6 * dt;
      s.position.addScaledVector(d.v, dt);
      const q = d.life / d.max;
      if (q >= 1) { s.visible = false; continue; }
      s.material.opacity = Math.sin(Math.PI * Math.min(1, q * 1.3));
      s.material.rotation += dt * 2;
      s.scale.setScalar(d.size * (0.6 + 0.6 * Math.sin(Math.PI * q)));
    }
  }

  function draw() { if (L.cw) renderer.render(scene, camera); }

  // ---------- 루프: rAF 하나, 보일 때만 ----------
  let raf = 0, last = 0, visible = false, reduced = RM_Q.matches;
  let acc = 0, cnt = 0, born = 0, odd = false, lastDraw = 0, slow = false;
  function frame(now) {
    raf = 0;
    if (!born) born = now;
    const gap = last ? now - last : 16.7;
    last = now;
    // 2초 남짓(120프레임) 평균 간격이 24ms 를 넘으면 저사양 모드, 그 뒤에도 40ms 를 넘으면 정지 자세(창 단계가 바뀔 때만 다시 그림)
    if (now - born > 2500) { acc += gap; if (++cnt >= 120) { const avg = acc / cnt; acc = 0; cnt = 0;
      if (!lowFx && avg > 24) { lowFx = true; sized = ''; key.shadow.mapSize.set(256, 256); key.shadow.map?.dispose(); key.shadow.map = null; }
      else if (lowFx && avg > 40) { slow = true; still(); return; } } }
    if (lowFx) { odd = !odd; if (odd) { loop(); return; } } // 30fps
    const dt = Math.min(1 / 20, lastDraw ? (now - lastDraw) / 1000 : 1 / 60);
    lastDraw = now;
    layout();
    tick(dt, false);
    draw();
    loop();
  }
  function loop() { if (!raf && visible && !reduced && !slow && !document.hidden) raf = requestAnimationFrame(frame); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; last = 0; lastDraw = 0; }
  function still() { if (layout()) { tick(0, true); tick(0, true); draw(); } }

  const io = new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    if (visible) {
      if (reduced) still();
      else {
        if (!entered) { entered = true; sp.ent.x = 0.001; setTimeout(() => jump(0.32), 60); }
        loop();
      }
    } else stop();
  }, { rootMargin: '0px', threshold: 0.25 });
  io.observe(anchor || el);
  const ro = new ResizeObserver(() => { sized = ''; if (reduced || slow || !raf) still(); });
  ro.observe(el);
  if (anchor) ro.observe(anchor);
  const onVis = () => { if (document.hidden) stop(); else loop(); };
  document.addEventListener('visibilitychange', onVis);
  const onRM = () => { reduced = RM_Q.matches; if (reduced) { stop(); still(); } else loop(); };
  RM_Q.addEventListener?.('change', onRM);
  const onPtr = (e) => { ptr.x = e.clientX; ptr.y = e.clientY; ptr.at = t; };
  window.addEventListener('pointermove', onPtr, { passive: true });
  // 움직임 줄이기: 루프 없이 창 단계가 바뀔 때만 정지 자세를 다시 그린다
  const onAppStep = () => { if (reduced || slow) requestAnimationFrame(still); };
  anchor?.addEventListener('app:step', onAppStep);

  still();
  // 셰이더(그림자 포함)를 미리 만들어 둔다 → 섹션에 처음 들어갈 때 멈칫하지 않게
  try { renderer.compileAsync(scene, camera).then(() => { if (!raf) { const k = renderer.shadowMap.needsUpdate; renderer.render(scene, camera); renderer.shadowMap.needsUpdate = k; } }).catch(() => {}); } catch { /* 선택 */ }

  return {
    canvas,
    setStep(i) { step = Math.max(0, Math.min(3, i | 0)); if (reduced) still(); },
    play(name, ms) { if (reduced) return; play(name, ms ? ms / 1000 : undefined); loop(); },
    /** 가리키기: 요소 | [x, y](캔버스 기준이 아닌 el 기준 픽셀) | null(해제) */
    pointAt(target) {
      if (!target) manualTarget = null;
      else if (target instanceof Element) manualTarget = () => elPx(target);
      else manualTarget = () => [target[0] - L.l, target[1] - L.t];
      if (reduced) still();
    },
    destroy() {
      stop(); io.disconnect(); ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pointermove', onPtr);
      anchor?.removeEventListener('app:step', onAppStep);
      RM_Q.removeEventListener?.('change', onRM);
      const mats = new Set();
      scene.traverse((x) => { if (x.geometry) x.geometry.dispose(); if (x.material) mats.add(x.material); });
      mats.forEach((m) => m.dispose());
      Object.values(styled.mats).forEach((m) => m.dispose()); styled.line.dispose();
      blobTex.dispose(); starTex.dispose(); envRT.dispose(); pmrem.dispose(); u.grad?.dispose();
      renderer.dispose();
      canvas.remove();
      el.classList.remove('tino-stage', 'tino3d');
    },
  };
}
