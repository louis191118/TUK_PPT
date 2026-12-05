// 한국공학대학교 마스코트 '티노(Tino)' — 학교 공식 도안(캐릭터 턴어라운드)을 따라 만든 3D 모델.
// 흰 몸 + 남색 외곽선(#162B49), 파란 배(#0D57A7), 등의 파란 둥근 돌기, 볼터치(#3C63AE), 작은 이빨 두 개.
// 몸통+머리는 높이별 단면(폭·앞·뒤)을 이은 한 덩어리 메시, 얼굴·배 무늬는 셰이더로 표면에 직접 그림(텍스처 없음).
// 외곽선은 매끈한 법선으로 부풀린 뒷면(inverted hull) + 화면 기준 최소 두께(멀리서도 선이 사라지지 않음).
// 모델은 -z 방향을 바라봄, 발바닥 y=0, 키 약 2 단위.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const NAVY = 0x162b49, BLUE = 0x0d57a7, CHEEK = 0x3c63ae, WHITE = 0xe4e9f1; // 흰색은 화면 번짐(블룸) 없이 보이도록 살짝 낮춤
const LINE_W = 0.026;     // 외곽선 두께 (모델 단위)
const LINE_MIN_PX = 1.1;  // 멀리 있어도 최소 이 픽셀 두께는 유지

function toonGradient() {
  // 2단 만화 음영: 그늘은 살짝 푸른 회색, 밝은 면은 거의 흰색. 밝은 면을 넓게(빛과 120° 까지) 잡아 그늘은 가장자리에만
  const data = new Uint8Array([150, 158, 182, 255, 236, 238, 244, 255, 236, 238, 244, 255]);
  const t = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}

// ---------- 형상 도구 ----------
// 균일 Catmull-Rom 으로 표(행 = 여러 값)를 촘촘히 보간
function denseTable(tab, per = 24) {
  const out = [], K = tab.length;
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
  for (let i = 0; i < K - 1; i++) {
    const a = tab[Math.max(0, i - 1)], b = tab[i], c = tab[i + 1], d = tab[Math.min(K - 1, i + 2)];
    for (let s = 0; s < per; s++) out.push(b.map((_, k) => cr(a[k], b[k], c[k], d[k], s / per)));
  }
  out.push(tab[K - 1].slice());
  return out;
}
// 촘촘한 표를 (가중) 길이 기준으로 n 행으로 고르게 다시 뽑음
function resample(dense, n, weights) {
  const acc = [0];
  for (let i = 1; i < dense.length; i++) {
    let s = 0;
    for (let k = 0; k < weights.length; k++) s += ((dense[i][k] - dense[i - 1][k]) * weights[k]) ** 2;
    acc.push(acc[i - 1] + Math.sqrt(s));
  }
  const L = acc[acc.length - 1], out = [];
  let j = 0;
  for (let r = 0; r < n; r++) {
    const target = (L * r) / (n - 1);
    while (j < acc.length - 2 && acc[j + 1] < target) j++;
    const t = Math.min(1, Math.max(0, (target - acc[j]) / (acc[j + 1] - acc[j] || 1)));
    out.push(dense[j].map((v, k) => v + (dense[j + 1][k] - v) * t));
  }
  return out;
}
// 고리(점 배열)와 극점(점 하나)을 차례로 이어 닫힌 메시를 만듦. 이음매 없이 정점을 공유하므로 법선이 매끈함.
function loft(rings) {
  const pos = [], idx = [], start = [], isPole = [];
  for (const r of rings) {
    start.push(pos.length / 3);
    const pole = typeof r[0] === 'number';
    isPole.push(pole);
    if (pole) pos.push(r[0], r[1], r[2]); else for (const p of r) pos.push(p[0], p[1], p[2]);
  }
  for (let i = 0; i < rings.length - 1; i++) {
    const A = start[i], B = start[i + 1];
    if (isPole[i] && isPole[i + 1]) continue;
    const M = isPole[i] ? rings[i + 1].length : rings[i].length;
    for (let j = 0; j < M; j++) {
      const j1 = (j + 1) % M;
      if (isPole[i]) idx.push(A, B + j, B + j1);
      else if (isPole[i + 1]) idx.push(A + j, B, A + j1);
      else idx.push(A + j, B + j, A + j1, A + j1, B + j, B + j1);
    }
  }
  // 바깥을 향하도록 감김 방향 확인 (부호 있는 부피)
  let vol = 0;
  const v = (k) => [pos[3 * k], pos[3 * k + 1], pos[3 * k + 2]];
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [v(idx[t]), v(idx[t + 1]), v(idx[t + 2])];
    vol += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  }
  if (vol < 0) for (let t = 0; t < idx.length; t += 3) { const s = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = s; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
// 세로축 회전체(단면은 타원: sx, sz 배율). profile = [[r, y], ...], r=0 은 극점
function lathe(profile, M, sx = 1, sz = 1) {
  return loft(profile.map(([r, y]) => r < 1e-6 ? [0, y, 0]
    : Array.from({ length: M }, (_, j) => { const a = (j / M) * Math.PI * 2; return [Math.sin(a) * r * sx, y, -Math.cos(a) * r * sz]; })));
}
const ball = (r, w = 8, h = 6) => { const g = new THREE.SphereGeometry(r, w, h); g.deleteAttribute('uv'); return g; };
const at = (g, x, y, z) => g.translate(x, y, z);

// ---------- 몸통+머리 단면표: [y, 반폭, 앞 z, 뒤 z] (아래 극점 → 위 극점) ----------
// 정면도: 머리 폭 0.79, 목 잘록(1.355), 몸통 폭 ~1.03. 측면도: 얼굴이 앞으로 나오고 등은 꼬리까지 사선.
const TRUNK = [
  [0.175, 0.000, -0.040, -0.040],
  [0.190, 0.200, -0.250, 0.110],
  [0.235, 0.340, -0.360, 0.190],
  [0.320, 0.420, -0.455, 0.225],
  [0.450, 0.452, -0.515, 0.300],
  [0.640, 0.462, -0.548, 0.415],
  [0.870, 0.468, -0.552, 0.452],
  [1.050, 0.460, -0.532, 0.428],
  [1.200, 0.430, -0.495, 0.395],
  [1.300, 0.385, -0.455, 0.368],
  [1.355, 0.352, -0.432, 0.352],
  [1.405, 0.378, -0.500, 0.338],
  [1.470, 0.394, -0.565, 0.318],
  [1.560, 0.399, -0.605, 0.284],
  [1.650, 0.394, -0.620, 0.240],
  [1.740, 0.368, -0.600, 0.180],
  [1.810, 0.322, -0.562, 0.122],
  [1.870, 0.248, -0.488, 0.058],
  [1.908, 0.150, -0.370, -0.020],
  [1.928, 0.000, -0.175, -0.175],
];
const TRUNK_DENSE = denseTable(TRUNK);
const EGG = 0.12;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// 높이 y 에서의 단면 [반폭, 앞 z, 뒤 z]
function trunkRow(y) {
  const D = TRUNK_DENSE;
  let i = 0;
  while (i < D.length - 2 && D[i + 1][0] < y) i++;
  const t = Math.min(1, Math.max(0, (y - D[i][0]) / (D[i + 1][0] - D[i][0] || 1)));
  return D[i].slice(1).map((v, k) => v + (D[i + 1][k + 1] - v) * t);
}
// 각도 a(0 = 정면, 몸 오른쪽(+x)으로 돎)·높이 y 의 몸통 표면 점 (trunkGeometry 와 같은 식)
function trunkPoint(a, y) {
  const [w, zf, zb] = trunkRow(y);
  const k = EGG * smooth(1.36, 1.15, y);
  return [Math.sin(a) * w * (1 - k * Math.cos(a)), y, (zf + zb) / 2 - Math.cos(a) * ((zb - zf) / 2)];
}

// 정면에서 본 (x, y) 를 몸 앞쪽 표면 위 점으로 (얼굴 무늬 위치 계산용)
function trunkSurface(x, y) {
  const [w, zf, zb] = trunkRow(y);
  const s = Math.max(-1, Math.min(1, x / w));
  return new THREE.Vector3(x, y, (zf + zb) / 2 - ((zb - zf) / 2) * Math.cos(Math.asin(s))); // 머리 부분(달걀 보정 없음)
}

function trunkGeometry(M = 36, N = 44) {
  const rows = resample(TRUNK_DENSE, N, [1, 1, 0.6, 0.6]);
  return loft(rows.map(([y, w, zf, zb]) => {
    const zc = (zf + zb) / 2, d = (zb - zf) / 2;
    if (w < 1e-4) return [0, y, zc];
    const k = EGG * smooth(1.36, 1.15, y); // 몸통 단면은 앞이 살짝 좁은 달걀형 → 팔이 몸 앞에 걸쳐 보임
    return Array.from({ length: M }, (_, j) => {
      const a = (j / M) * Math.PI * 2;
      return [Math.sin(a) * w * (1 - k * Math.cos(a)), y, zc - Math.cos(a) * d];
    });
  }));
}

// 다리·팔 회전체 단면 [반지름, y] (팔은 어깨 축 기준으로 아래로 늘어짐)
const LEG_PROFILE = [[0, 0], [0.105, 0], [0.152, 0.028], [0.168, 0.08], [0.168, 0.26], [0.15, 0.4], [0, 0.46]];
const ARM_PROFILE = [[0, -0.69], [0.07, -0.675], [0.107, -0.63], [0.12, -0.56], [0.114, -0.46], [0.098, -0.28], [0.084, -0.1], [0.074, 0.0], [0.05, 0.05], [0, 0.065]];

// 꼬리: 등에서 이어져 뒤아래로 가늘어지는 쐐기. [z, 아래 y, 위 y, 반폭] (몸 좌표)
const TAIL = [
  [0.02, 0.56, 0.56, 0.0],
  [0.07, 0.31, 0.84, 0.10],
  [0.16, 0.255, 0.99, 0.150],
  [0.30, 0.235, 1.01, 0.190],
  [0.45, 0.240, 0.90, 0.192],
  [0.56, 0.253, 0.73, 0.160],
  [0.65, 0.262, 0.575, 0.120],
  [0.73, 0.273, 0.455, 0.085],
  [0.79, 0.287, 0.385, 0.056],
  [0.828, 0.305, 0.352, 0.032],
  [0.845, 0.328, 0.328, 0.0],
];
function tailGeometry(M = 14, N = 16) {
  const rows = resample(denseTable(TAIL), N, [1, 0.5, 0.5, 0.5]);
  return loft(rows.map(([z, yb, yt, rh]) => {
    const yc = (yb + yt) / 2, rv = (yt - yb) / 2;
    if (rh < 1e-4) return [0, yc, z];
    return Array.from({ length: M }, (_, j) => {
      const a = (j / M) * Math.PI * 2, c = Math.cos(a);
      // 단면은 아래가 넓은 달걀형: 위는 등줄기로 이어지고, 뒤에서 보면 U 자
      return [Math.sin(a) * rh * (1 - 0.38 * c), yc + c * rv, z];
    });
  }));
}

// ---------- 재질 ----------
function outlineMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      color: { value: new THREE.Color(NAVY) }, w: { value: LINE_W }, minPx: { value: LINE_MIN_PX }, viewH: { value: 900 },
    }]),
    vertexShader: `
      uniform float w; uniform float minPx; uniform float viewH;
      #include <fog_pars_vertex>
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * normal);
        float sc = length((modelViewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
        float px = -mvPosition.z * 2.0 / (projectionMatrix[1][1] * viewH);
        mvPosition.xyz += n * max(w * sc, minPx * px);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform vec3 color;
      #include <common>
      #include <fog_pars_fragment>
      void main() {
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    side: THREE.BackSide,
    fog: true,
  });
}

// 툰 재질: 2단 음영 + 하늘광(hemisphere)을 거의 평평하게 → 만화처럼 깔끔한 면.
// decal { glsl, uniforms, key } 이 있으면 정점 좌표(vTPos)로 무늬를 직접 그림 (텍스처 없이 어느 거리에서도 선명).
// glsl 은 varying vec3 vTPos 와 vec3 tinoDecal(vec3 c) 를 정의. 얼굴·배 무늬, 옷 무늬가 모두 이 방식.
const FLAT_HEMI = '#if NUM_HEMI_LIGHTS > 0\nvec3 tnHemi(HemisphereLight h, vec3 n) { return mix(h.groundColor, h.skyColor, 0.6 + 0.12 * dot(n, h.direction)); }\n#endif\n';
function toonMaterial(color, grad, decal) {
  const m = new THREE.MeshToonMaterial({ color, gradientMap: grad });
  m.onBeforeCompile = (sh) => {
    let frag = sh.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin
      .replace('getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal )', 'tnHemi( hemisphereLights[ i ], geometryNormal )'));
    frag = frag.replace('void main() {', FLAT_HEMI + 'void main() {');
    if (decal) {
      Object.assign(sh.uniforms, decal.uniforms);
      sh.vertexShader = 'varying vec3 vTPos;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vTPos = position;');
      frag = decal.glsl + frag.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = tinoDecal(diffuseColor.rgb);');
    }
    sh.fragmentShader = frag;
  };
  m.customProgramCacheKey = () => `tino-${decal ? decal.key : 'toon'}-v4`;
  return m;
}
const DECAL = `varying vec3 vTPos;
uniform vec3 tnEye[2]; uniform vec3 tnCheek[2]; uniform float tnBlink;
uniform vec3 tnNavy; uniform vec3 tnBlue; uniform vec3 tnPink;
float tnFill(float d, float r) { float fw = fwidth(d) * 0.8 + 1e-5; return 1.0 - smoothstep(r - fw, r + fw, d); }
float tnMouthY(float x) { float u = clamp(x, -0.17, 0.17) / 0.17; return 1.641 - 0.016 * (1.0 - u * u); }
vec3 tinoDecal(vec3 c) {
  vec3 p = vTPos;
  // 배: 앞에서 본 세로 타원을 몸 앞면에 투영 (옆에서는 초승달처럼 감싸 보임)
  c = mix(c, tnBlue, tnFill(length(vec2(p.x / 0.355, (p.y - 0.67) / 0.43)), 1.0) * step(p.z, -0.04));
  // 볼터치
  c = mix(c, tnPink, max(tnFill(distance(p, tnCheek[0]), 0.083), tnFill(distance(p, tnCheek[1]), 0.083)));
  // 눈 (깜빡임: 세로로 납작)
  for (int i = 0; i < 2; i++) {
    vec3 q = p - tnEye[i]; q.y /= tnBlink;
    c = mix(c, tnNavy, tnFill(length(q), 0.039));
  }
  if (p.z < -0.2 && p.y > 1.5) {
    // 이빨 두 개 (입선 아래, 정면 기준 살짝 오른쪽)
    for (int i = 0; i < 2; i++) {
      float tx = i == 0 ? -0.024 : -0.074;
      vec2 d = vec2(p.x - tx, p.y - tnMouthY(tx));
      float sd = length(vec2(d.x, d.y - clamp(d.y, -0.02, 0.03))) - 0.024;
      c = mix(c, tnNavy, tnFill(abs(sd), 0.0075) * step(d.y, 0.0));
    }
    // 입선 (볼 사이 살짝 웃는 선)
    float mx = clamp(p.x, -0.172, 0.172);
    c = mix(c, tnNavy, tnFill(length(vec2(p.x - mx, p.y - tnMouthY(mx))), 0.0095));
  }
  return c;
}
`;

export function createTino() {
  const grad = toonGradient();
  const white = toonMaterial(WHITE, grad), blue = toonMaterial(BLUE, grad);
  const line = outlineMaterial();
  const face = {
    tnEye: { value: [trunkSurface(0.135, 1.745), trunkSurface(-0.135, 1.745)] },
    tnCheek: { value: [trunkSurface(0.262, 1.672), trunkSurface(-0.262, 1.672)] },
    tnBlink: { value: 1 },
    tnNavy: { value: new THREE.Color(NAVY) }, tnBlue: { value: new THREE.Color(BLUE) }, tnPink: { value: new THREE.Color(CHEEK) },
  };
  const skin = toonMaterial(WHITE, grad, { glsl: DECAL, uniforms: face, key: 'skin' });

  const _vp = new THREE.Vector4();
  const setViewH = (r) => { r.getCurrentViewport(_vp); line.uniforms.viewH.value = Math.max(1, _vp.w); line.uniformsNeedUpdate = true; };
  const part = (geo, mat, parent) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    const hull = new THREE.Mesh(geo, line);
    hull.onBeforeRender = setViewH;
    m.add(hull);
    parent.add(m);
    return m;
  };

  const root = new THREE.Group();
  const body = new THREE.Group(); // 흔들림·기울임 적용 대상 (원점 = 발바닥 중심)
  root.add(body);

  // 몸통+머리 한 덩어리 (얼굴·배 무늬 포함)
  part(trunkGeometry(), skin, body);

  // 등 돌기: 머리 꼭대기(정면에서 보이는 반달)부터 등을 따라 내려오는 파란 공 4개
  // [y, z, 반지름, 바깥 법선 y, z] — 등 표면에서 반지름의 0.4 만큼 밖으로 내밀어 뒤에서 봐도 동그랗게 보이게
  // 머리 꼭대기 돌기는 따로 두어 모자를 쓰면 숨김
  const SPIKES = [[1.872, -0.020, 0.122, 0.95, 0.3], [1.722, 0.188, 0.104, 0.45, 0.9], [1.518, 0.300, 0.108, 0.4, 0.92], [1.270, 0.390, 0.116, 0.35, 0.94]];
  const spikeGeo = ([y, z, r, ny, nz]) => at(ball(r, 12, 8).scale(0.94, 1, 1), 0, y + ny * r * 0.4, z + nz * r * 0.4);
  const headSpike = part(spikeGeo(SPIKES[0]), blue, body);
  part(mergeGeometries(SPIKES.slice(1).map(spikeGeo)), blue, body);

  // 다리 + 발가락 (발가락은 발 앞쪽 아래의 작은 둥근 혹 두 개)
  const legParts = [];
  for (const s of [-1, 1]) {
    const cx = s * 0.215;
    legParts.push(at(lathe(LEG_PROFILE, 16, 1, 1.18), cx, 0, 0.01));
    for (const t of [-1, 1]) legParts.push(at(ball(0.042, 7, 5).scale(1, 0.8, 1), cx + t * 0.055, 0.03, -0.185));
  }
  part(mergeGeometries(legParts), white, body);

  // 팔: 어깨 축에서 아래로 늘어진 납작한 지느러미형, 아래 끝에 작은 손가락 혹 세 개
  const arms = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.415, 1.19, -0.13);
    body.add(pivot);
    const armParts = [lathe(ARM_PROFILE, 14, 1, 1.45)];
    for (const z of [-0.085, -0.02, 0.045]) armParts.push(at(ball(0.036, 7, 5), s * 0.03, -0.668, z));
    const g = mergeGeometries(armParts);
    g.rotateZ(s * 0.26); // 아래로 갈수록 바깥으로 벌어짐 (정면 실루엣)
    part(g, white, pivot);
    arms.push(pivot);
  }

  // 꼬리: 엉덩이 안쪽 축에서 좌우로 흔들림
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.55, 0.12);
  body.add(tailPivot);
  part(tailGeometry().translate(0, -0.55, -0.12), white, tailPivot);

  // grad·part 는 옷 입히기(tino-skins.js)에서 같은 음영·외곽선으로 부품을 붙일 때 씀
  root.userData = { body, arms, tailPivot, headSpike, grad, part, throwT: 0, summonT: 0, face, blinkT: 2.5 };
  return root;
}

// 옷·모자를 맨몸과 같은 형상·재질로 만들기 위한 도구 (tino-skins.js)
export const tinoKit = {
  loft, ball, at, denseTable, trunkPoint, toonMaterial, NAVY, WHITE, BLUE, CHEEK,
  TRUNK_BOTTOM: TRUNK[0][0], HEAD_TOP: TRUNK[TRUNK.length - 1][0], LINE_W,
  ARM_PROFILE, ARM_SZ: 1.45, ARM_PIVOT: [0.415, 1.19, -0.13], ARM_SPREAD: 0.26,
  LEG_PROFILE, LEG_SZ: 1.18, LEG_POS: [0.215, 0, 0.01],
};

const ease = (x) => x * x * (3 - 2 * x);
const lerp = THREE.MathUtils.lerp;

// 매 프레임 동작: 둥실 떠 있기, 꼬리 흔들기, 눈 깜빡임, 던지기/소환 팔 동작
export function animateTino(tino, t, dt, speed) {
  const u = tino.userData;
  const body = u.body;
  const glide = Math.min(1, speed * 0.02); // 0(정지) ~ 1(빠르게 비행)
  // 둥실: 위아래 + 살짝 말랑한 늘어남
  const bob = Math.sin(t * 2.2);
  body.position.y = bob * 0.05;
  const sq = 1 + Math.sin(t * 2.2 + 0.6) * 0.012;
  body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
  body.rotation.set(Math.sin(t * 1.1) * 0.02, 0, Math.sin(t * 1.3) * 0.025);
  // 꼬리: 좌우로 살랑, 빠를수록 크게 + 뒤로 들림
  u.tailPivot.rotation.y = Math.sin(t * 3.1) * (0.14 + glide * 0.12);
  u.tailPivot.rotation.x = -glide * 0.12 + Math.sin(t * 2.2 - 0.8) * 0.03;
  // 눈 깜빡임 (3~4초마다)
  if (u.face) {
    u.blinkT = (u.blinkT ?? 2.5) - dt;
    if (u.blinkT < -0.14) u.blinkT = 2.8 + ((t * 7.31) % 1.5);
    u.face.tnBlink.value = u.blinkT < 0 ? Math.max(0.12, Math.abs(u.blinkT / 0.07 + 1)) : 1;
  }
  u.throwT = Math.max(0, u.throwT - dt);
  u.summonT = Math.max(0, u.summonT - dt);
  const [left, right] = u.arms;
  // 기본: 살짝 흔들리는 팔, 비행 중엔 팔이 뒤로 끌리고 바깥으로 벌어짐
  // 손 소품을 들면 그 자세(hold = 팔마다 [앞으로 든 각, 안쪽으로 모은 각])가 기본이 되고 비행 중에도 덜 끌림
  const sway = Math.sin(t * 2.2 + 1.2) * 0.06;
  const [h0, h1] = u.hold ?? [[0, 0], [0, 0]];
  const g0 = h0[0] ? glide * 0.3 : glide, g1 = h1[0] ? glide * 0.3 : glide;
  left.rotation.set(h0[0] - g0 * 0.55 + sway, 0, h0[1] - g0 * 0.18);
  right.rotation.set(h1[0] - g1 * 0.55 - sway, 0, -h1[1] + g1 * 0.18);
  if (u.throwT > 0) {
    // 오른팔: 머리 뒤로 젖혔다가(와인드업) 앞으로 힘껏 휘두름 (0.35초), 몸도 비틀며 앞으로 숙임
    const k = 1 - u.throwT / 0.35;
    let ax, twist, lean;
    if (k < 0.35) { const e = ease(k / 0.35); ax = lerp(right.rotation.x, -2.7, e); twist = -0.35 * e; lean = 0.08 * e; }
    else if (k < 0.62) { const e = ease((k - 0.35) / 0.27); ax = lerp(-2.7, 1.5, e); twist = lerp(-0.35, 0.4, e); lean = lerp(0.08, -0.18, e); }
    else { const e = ease((k - 0.62) / 0.38); ax = lerp(1.5, right.rotation.x, e); twist = lerp(0.4, 0, e); lean = lerp(-0.18, 0, e); }
    right.rotation.x = ax; right.rotation.z = 0.12;
    left.rotation.x = -twist * 0.8; // 반대 팔은 균형을 잡듯 반대로
    body.rotation.y += twist; body.rotation.x += lean;
  }
  if (u.summonT > 0) {
    // 두 팔을 V 자로 번쩍 들고 몸을 뒤로 젖혀 하늘의 운석을 부름
    const el = 1.2 - u.summonT;
    const k = ease(Math.min(1, el / 0.25)) * ease(Math.min(1, u.summonT / 0.2));
    const pulse = Math.sin(el * 14) * 0.08 * k;
    left.rotation.x = lerp(left.rotation.x, 2.85 + pulse, k);
    right.rotation.x = lerp(right.rotation.x, 2.85 - pulse, k);
    left.rotation.z = lerp(left.rotation.z, -0.45, k);
    right.rotation.z = lerp(right.rotation.z, 0.45, k);
    body.rotation.x += 0.16 * k;
    body.position.y += 0.08 * k;
  }
}

export function throwTino(tino) { tino.userData.throwT = 0.35; }
export function summonTino(tino) { tino.userData.summonT = 1.2; }
