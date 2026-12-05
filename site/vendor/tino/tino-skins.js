// 티노 옷장: 학교 공식 티노 이모티콘 시트(app1·app2, 24종)와 학과(부)별 티노(tino_major1·2, 13종)에 나오는
// 옷·모자·얼굴 장식·손 소품을 3D 로 입힘.
// 옷은 맨몸 표면(몸통 단면표·팔다리 회전체)을 법선 방향으로 띄워 만든 껍질이라 몸 실루엣을 그대로 따름.
// 맨몸과 같은 2단 툰 음영 + 남색 외곽선(inverted hull)을 쓰고, 단추·글자·깃 같은 무늬는 셰이더로 직접 그림.
// 열린 끝(밑단·소매 끝)에는 안쪽으로 말린 단을 붙여 외곽선이 생기게 함.
// 손 소품은 팔 끝(손)에 붙어 같이 움직이고, 소품마다 팔을 드는 자세(hold)가 있음 (tino.js animateTino 가 적용).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tinoKit as K } from './tino.js';

const NAVY = 0x162b49, WHITE = K.WHITE;
const SKY = 0x8fcbf1, SKY_DEEP = 0x5f9fd8, CLOTH_WHITE = 0xeef2f7, YELLOW = 0xf5d74e;
const CHARCOAL = 0x474e5e, ORANGE = 0xef7a4a, PINK = 0xf7a6c4, RED = 0xe5454a, BROWN = 0xc99a5b, BROWN_DEEP = 0x8a6136;
const SILVER = 0xc9ced6, SLATE = 0x5d6270, PAPER = 0xf4f5f0, GLASS = 0xeef5fa, SUIT_BLACK = 0x2b2e35, INK = 0x101216;

// ---------- 형상 ----------
const ANG = (m) => Array.from({ length: m }, (_, j) => (j / m) * Math.PI * 2);
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);

// 몸통: v = 높이 y. 축 = 그 높이 단면의 중심
const TRUNK = {
  surf: (a, y) => K.trunkPoint(a, y),
  axis: (y) => new THREE.Vector3(0, y, (K.trunkPoint(0, y)[2] + K.trunkPoint(Math.PI, y)[2]) / 2),
};
// 팔·다리 회전체: v = 높이 y (단면 반지름은 공식 도안을 따른 tino.js 의 단면표 보간)
function limb(profile, sz) {
  const D = K.denseTable(profile, 16);
  const r = (y) => {
    let i = 0;
    while (i < D.length - 2 && D[i + 1][1] < y) i++;
    const t = Math.min(1, Math.max(0, (y - D[i][1]) / (D[i + 1][1] - D[i][1] || 1)));
    return D[i][0] + (D[i + 1][0] - D[i][0]) * t;
  };
  return { surf: (a, y) => { const R = r(y); return [Math.sin(a) * R, y, -Math.cos(a) * R * sz]; }, axis: (y) => new THREE.Vector3(0, y, 0) };
}
const ARM = limb(K.ARM_PROFILE, K.ARM_SZ), LEG = limb(K.LEG_PROFILE, K.LEG_SZ);

// 표면 S 의 [lo(a), hi(a)] 띠를 off 만큼 띄운 껍질. capLo/capHi = 극점 [x,y,z] 로 닫음, 아니면 말린 단
function cloth(S, { lo, hi, off, capLo, capHi, N = 26, M = 36 }) {
  lo = typeof lo === 'number' ? ((c) => () => c)(lo) : lo;
  hi = typeof hi === 'number' ? ((c) => () => c)(hi) : hi;
  const e = 1e-4;
  const onSurf = (a, v, l, h) => {
    const p = V(S.surf(a, v));
    const da = V(S.surf(a + e, v)).sub(V(S.surf(a - e, v)));
    const dv = V(S.surf(a, Math.min(h, v + e))).sub(V(S.surf(a, Math.max(l, v - e))));
    const n = da.cross(dv).normalize();
    const out = p.clone().sub(S.axis(v));
    if (!Number.isFinite(n.x) || n.lengthSq() < 0.5) n.copy(out).normalize();
    else if (n.dot(out) < 0) n.negate();
    return [p, n];
  };
  const ease = capHi ? (t) => Math.sin((t * Math.PI) / 2) : capLo ? (t) => 1 - Math.cos((t * Math.PI) / 2) : (t) => t;
  const angles = ANG(M);
  const ring = (t, k = 1, dy = 0) => angles.map((a) => {
    const l = lo(a), h = hi(a), v = l + (h - l) * t;
    const [p, n] = onSurf(a, v, l, h);
    return p.addScaledVector(n, off * k).add(new THREE.Vector3(0, dy, 0)).toArray();
  });
  const rings = [];
  if (capLo) rings.push(capLo); else rings.push(ring(0, 0.3, -0.007)); // 단: 몸 쪽으로 말려 들어감
  for (let i = capLo ? 1 : 0; i <= (capHi ? N - 1 : N); i++) rings.push(ring(ease(i / N)));
  if (capHi) rings.push(capHi); else rings.push(ring(1, 0.3, 0.007));
  return K.loft(rings);
}
const trunkCloth = (lo, hi, off, opt = {}) => cloth(TRUNK, {
  lo, hi, off, ...opt,
  capLo: lo === K.TRUNK_BOTTOM ? [0, K.TRUNK_BOTTOM - off, K.trunkPoint(0, K.TRUNK_BOTTOM)[2]] : undefined,
  capHi: hi === K.HEAD_TOP ? [0, K.HEAD_TOP + off, K.trunkPoint(0, K.HEAD_TOP)[2]] : undefined,
});

// 굽은 관 (수면모자 끝, 헤드폰 머리띠): pts 를 따라 radius(t) 굵기, 양 끝은 극점
function tube(pts, radius, M = 14) {
  const rings = [pts[0].toArray()];
  let N = null;
  for (let i = 1; i < pts.length - 1; i++) {
    const T = pts[i + 1].clone().sub(pts[i - 1]).normalize();
    N = N ? N.addScaledVector(T, -N.dot(T)).normalize() : new THREE.Vector3().crossVectors(T, Math.abs(T.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize();
    const B = new THREE.Vector3().crossVectors(T, N), r = radius(i / (pts.length - 1));
    rings.push(ANG(M).map((a) => pts[i].clone().addScaledVector(N, Math.cos(a) * r).addScaledVector(B, Math.sin(a) * r).toArray()));
  }
  rings.push(pts[pts.length - 1].toArray());
  return K.loft(rings);
}

// 세로축 회전체 (소품용): profile = [[r, y], ...], r=0 은 극점. M=6 이면 연필 같은 육각기둥
const lathe = (profile, M = 18, sx = 1, sz = 1) => K.loft(profile.map(([r, y]) => (r < 1e-6 ? [0, y, 0]
  : ANG(M).map((a) => [Math.sin(a) * r * sx, y, -Math.cos(a) * r * sz]))));
// 납작한 원판 (피켓·라켓 줄): 앞(-z)을 봄, 가장자리가 둥글어 외곽선이 끊기지 않음
const coin = (r, t, M = 28) => lathe([[0, -t], [r * 0.94, -t], [r, -t * 0.4], [r, t * 0.4], [r * 0.94, t], [0, t]], M).rotateX(Math.PI / 2);
const rbox = (w, h, d, r = Math.min(w, h, d) * 0.3) => { const g = new RoundedBoxGeometry(w, h, d, 2, r); g.deleteAttribute('uv'); return g; };
// 외곽선이 매끈하도록 정점을 합치고 법선을 다시 구함
function smoothGeo(g) {
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-4);
  g.computeVertexNormals();
  return g;
}
// 울퉁불퉁한 공 (응원 폼폼, 팝콘)
function bumpy(r, amp, freq, w = 22, h = 16) {
  const g = smoothGeo(new THREE.SphereGeometry(r, w, h));
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const k = 1 + amp * Math.sin(freq * v.x + 1.3) * Math.sin(freq * v.y + 0.4) * Math.sin(freq * v.z + 2.1);
    p.setXYZ(i, v.x * r * k, v.y * r * k, v.z * r * k);
  }
  g.computeVertexNormals();
  return g;
}
// 볼록한 하트 쿠션: 하트 윤곽 고리를 앞뒤로 쌓아 둥글게 (가운데가 가장 두꺼움)
function puffyHeart(size, depth) {
  const outline = ANG(40).map((t) => [16 * Math.sin(t) ** 3 / 16, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16 + 0.1]);
  const rings = [[0, 0, -depth]];
  for (let i = 1; i < 9; i++) {
    const z = -depth * Math.cos((i / 9) * Math.PI), k = Math.sqrt(1 - (z / depth) ** 2);
    rings.push(outline.map(([x, y]) => [x * size * k, y * size * k, z]));
  }
  rings.push([0, 0, depth]);
  return K.loft(rings);
}

// 얼굴 앞 (x, y) 의 몸통 표면 z (목 위는 단면이 타원이라 각도로 바로 구함)
const faceZ = (x, y) => K.trunkPoint(Math.asin(Math.max(-1, Math.min(1, x / K.trunkPoint(Math.PI / 2, y)[0]))), y)[2];
// 머리 앞쪽을 감싸는 두께 있는 판 (고글·마스크·VR 기기): 각도 a0~a1, 높이 y0~y1 의 표면을 off0~off1 만큼 띄운 껍데기.
// 단면(가로)은 바깥 호 → 안쪽 호로 닫힌 고리, 위아래 끝은 두께 0 으로 모아 닫음
function slab(a0, a1, y0, y1, off0, off1, M = 18, N = 6) {
  const ring = (y, k) => {
    const mid = (off0 + off1) / 2, h = ((off1 - off0) / 2) * k;
    const at = (a, off) => { const p = V(K.trunkPoint(a, y)), n = p.clone().sub(TRUNK.axis(y)).setY(0).normalize(); return p.addScaledVector(n, off).toArray(); };
    const as = Array.from({ length: M + 1 }, (_, j) => a0 + ((a1 - a0) * j) / M);
    return [...as.map((a) => at(a, mid + h)), ...as.slice().reverse().map((a) => at(a, mid - h))];
  };
  const rings = [ring(y0 - 0.012, 0)];
  for (let i = 0; i <= N; i++) rings.push(ring(y0 + ((y1 - y0) * i) / N, 1));
  rings.push(ring(y1 + 0.012, 0));
  return K.loft(rings);
}

// ---------- 무늬 (셰이더) ----------
// p = 정점 좌표(몸 기준), fx = 정면에서 볼 때 화면 오른쪽 방향 (모델은 -z 를 봐서 -x 가 화면 오른쪽)
const PRE = `varying vec3 vTPos;
uniform vec3 gA; uniform vec3 gB; uniform vec3 gC; uniform vec3 gD;
float tnFill(float d, float r) { float fw = fwidth(d) * 0.8 + 1e-5; return 1.0 - smoothstep(r - fw, r + fw, d); }
float tnSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
// 'TU' 글자까지 거리 (q: 글자 가운데 기준, s: 글자 높이)
float tnTU(vec2 q, float s) {
  q /= s;
  float d = min(tnSeg(q, vec2(-0.66, 0.5), vec2(-0.1, 0.5)), tnSeg(q, vec2(-0.38, 0.5), vec2(-0.38, -0.5)));
  d = min(d, min(tnSeg(q, vec2(0.1, 0.5), vec2(0.1, -0.22)), tnSeg(q, vec2(0.62, 0.5), vec2(0.62, -0.22))));
  vec2 k = q - vec2(0.36, -0.22);
  if (k.y < 0.0) d = min(d, abs(length(k) - 0.26));
  return d * s;
}
// 둥근 모서리 상자까지 거리 (c: 가운데, h: 반 크기, r: 모서리 반지름) — 음수면 안쪽
float tnBox(vec2 q, vec2 c, vec2 h, float r) { vec2 d = abs(q - c) - h + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
// 'POP' 글자까지 거리 (q: 글자 가운데 기준, s: 글자 높이)
float tnPOP(vec2 q, float s) {
  q /= s;
  float d = 1e3;
  for (int i = 0; i < 3; i++) {
    vec2 k = q - vec2(float(i - 1) * 0.78, 0.0);
    if (i == 1) { d = min(d, abs(length(vec2(k.x / 0.8, k.y)) - 0.5) * 0.8); continue; }
    d = min(d, tnSeg(k, vec2(-0.26, -0.5), vec2(-0.26, 0.5)));
    vec2 b = k - vec2(-0.02, 0.24);
    d = min(d, b.x < 0.0 ? min(tnSeg(k, vec2(-0.26, 0.5), vec2(-0.02, 0.5)), tnSeg(k, vec2(-0.26, -0.02), vec2(-0.02, -0.02))) : abs(length(b) - 0.26));
  }
  return d * s;
}
`;
// 동그란 단추: 속은 col, 테두리 남색
const BUTTON = `vec3 tnButton(vec3 c, vec2 d, float r, vec3 col, vec3 ring) { float l = length(d); c = mix(c, col, tnFill(l, r)); return mix(c, ring, tnFill(abs(l - r), 0.006)); }
`;

// 재질: 숫자면 단색, 아니면 { key, colors: [A(바탕), B, C, D], glsl }
function material(pat, grad) {
  if (typeof pat === 'number') return K.toonMaterial(pat, grad);
  const [a, b = NAVY, c = NAVY, d = NAVY] = pat.colors;
  const uniforms = { gA: { value: new THREE.Color(a) }, gB: { value: new THREE.Color(b) }, gC: { value: new THREE.Color(c) }, gD: { value: new THREE.Color(d) } };
  const glsl = `${PRE}${BUTTON}vec3 tinoDecal(vec3 c) {\n  vec3 p = vTPos; float fx = -p.x; float front = step(p.z, -0.15);\n${pat.glsl}\n  return c;\n}\n`;
  return K.toonMaterial(a, grad, { glsl, uniforms, key: `g-${pat.key}` });
}

// ---------- 옷 무늬 ----------
const P = {
  // 대학점퍼: 하늘색 몸판, 진한 하늘색 시보리(밑단·목) + 흰 줄, 앞섶 선과 흰 똑딱단추, 가슴 학교 엠블럼
  varsity: { key: 'varsity', colors: [SKY, CLOTH_WHITE, NAVY, SKY_DEEP], glsl: `
  float hemB = step(p.y, 0.45), hemT = step(1.285, p.y);
  c = mix(c, gD, max(hemB, hemT));
  c = mix(c, gB, max(tnFill(abs(p.y - 0.392), 0.01), tnFill(abs(p.y - 0.422), 0.01)) * hemB);
  c = mix(c, gB, tnFill(abs(p.y - 1.322), 0.01) * hemT);
  c = mix(c, gC, tnFill(abs(p.x), 0.007) * front * (1.0 - hemB) * (1.0 - hemT));
  for (int i = 0; i < 4; i++) c = mix(c, tnButton(c, vec2(fx + 0.055, p.y - 0.56 - float(i) * 0.19), 0.026, gB, gC), front);
  float e = length(vec2(fx - 0.22, p.y - 1.07));
  c = mix(c, gB, tnFill(e, 0.085) * front);
  c = mix(c, gC, tnFill(abs(e - 0.085), 0.007) * front);
  c = mix(c, gD, tnFill(abs(e - 0.048), 0.011) * front);
  c = mix(c, gC, tnFill(e, 0.016) * front);` },
  varsitySleeve: { key: 'varsity-sl', colors: [SKY, CLOTH_WHITE, NAVY, SKY_DEEP], glsl: `
  float cuff = step(p.y, -0.40);
  c = mix(c, gD, cuff);
  c = mix(c, gB, max(tnFill(abs(p.y + 0.432), 0.009), tnFill(abs(p.y + 0.462), 0.009)) * cuff);` },

  // 농구: 하늘색 민소매, 노란 V 넥 테두리·밑단, 남색 TU / 짙은 회색 반바지 + 노란 옆줄
  jersey: { key: 'jersey', colors: [SKY, WHITE, YELLOW, NAVY], glsl: `
  float vy = 1.13 + 1.25 * abs(p.x);
  c = mix(c, gB, step(vy, p.y) * front);
  c = mix(c, gC, tnFill(abs(p.y - vy) / 1.6, 0.014) * front * step(p.y, 1.37));
  c = mix(c, gC, step(p.y, 0.545));
  c = mix(c, gD, tnFill(tnTU(vec2(fx, p.y - 0.97), 0.15), 0.017) * front);` },
  shorts: { key: 'shorts', colors: [0x474e5e, YELLOW, NAVY], glsl: `
  c = mix(c, gB, tnFill(abs(abs(p.x) - 0.2), 0.022) * step(p.y, 0.43) * step(abs(p.z), 0.12));
  c = mix(c, gC, tnFill(abs(p.y - 0.535), 0.007) * step(0.45, p.y));` },

  // 야구: 흰 유니폼 + 하늘색 V 넥·앞섶, 남색 단추·TU / 흰 바지 + 남색 허리띠
  baseball: { key: 'baseball', colors: [CLOTH_WHITE, SKY, NAVY], glsl: `
  float vy = 1.2 + 1.0 * abs(p.x);
  c = mix(c, gB, tnFill(abs(p.y - vy) / 1.41, 0.014) * front * step(p.y, 1.37));
  c = mix(c, gB, tnFill(abs(p.x), 0.012) * front * step(p.y, 1.2));
  for (int i = 0; i < 3; i++) c = mix(c, gC, tnFill(length(vec2(p.x, p.y - 0.68 - float(i) * 0.17)), 0.015) * front);
  c = mix(c, gC, tnFill(tnTU(vec2(fx - 0.22, p.y - 1.04), 0.1), 0.012) * front);` },
  baseballSleeve: { key: 'baseball-sl', colors: [CLOTH_WHITE, SKY], glsl: `
  c = mix(c, gB, step(p.y, -0.185));` },
  baseballPants: { key: 'baseball-pt', colors: [CLOTH_WHITE, SKY, NAVY], glsl: `
  float belt = step(0.54, p.y);
  c = mix(c, gC, belt);
  c = mix(c, gB, step(abs(p.x), 0.05) * belt * front);
  c = mix(c, gB, tnFill(abs(abs(p.x) - 0.17), 0.012) * step(p.y, 0.43) * step(abs(p.z), 0.12));` },
  cap: { key: 'cap', colors: [SKY, SKY_DEEP, NAVY], glsl: `
  float zc = -0.19; vec2 r = vec2(p.x, p.z - zc);
  float ang = atan(r.x, -r.y);
  c = mix(c, gC, tnFill(abs(cos(3.0 * ang)) * length(r) / 3.0, 0.006) * step(1.86, p.y) * (1.0 - step(abs(ang), 0.6)));
  c = mix(c, gC, tnFill(tnTU(vec2(fx, p.y - 1.86), 0.075), 0.01) * step(p.z, -0.3));` },

  // 졸려: 하늘색 잠옷 + 흰 둥근 깃·소맷부리, 흰 단추 / 수면모자 흰 테
  pajama: { key: 'pajama', colors: [0xa8d6f6, CLOTH_WHITE, NAVY], glsl: `
  float f = 1.17 + 0.95 * abs(abs(p.x) - 0.12);
  c = mix(c, gB, step(f, p.y) * front);
  c = mix(c, gC, tnFill(abs(p.y - f) / 1.38, 0.008) * front * step(p.y, 1.37));
  c = mix(c, gC, tnFill(abs(p.x), 0.006) * front * step(p.y, f));
  for (int i = 0; i < 3; i++) c = mix(c, tnButton(c, vec2(p.x, p.y - 0.62 - float(i) * 0.2), 0.025, gB, gC), front);` },
  pajamaSleeve: { key: 'pajama-sl', colors: [0xa8d6f6, CLOTH_WHITE, NAVY], glsl: `
  c = mix(c, gB, step(p.y, -0.44));
  c = mix(c, gC, tnFill(abs(p.y + 0.44), 0.007));` },
  nightcap: { key: 'nightcap', colors: [0xa8d6f6, CLOTH_WHITE, NAVY], glsl: `
  vec2 r = vec2(p.x, p.z + 0.19);
  float by = 1.79 + 0.08 * (-r.y / max(length(r), 1e-3)) + 0.075;
  c = mix(c, gB, step(p.y, by));
  c = mix(c, gC, tnFill(abs(p.y - by), 0.007));` },

  // 공손: 흰 양복 + 하늘빛 셔츠, 남색 넥타이·깃 선·단추·주머니 / 남색 바지
  suit: { key: 'suit', colors: [CLOTH_WHITE, 0xd6e7f7, NAVY], glsl: `
  float vx = (p.y - 0.84) * 0.3;
  float inV = step(abs(p.x), vx) * step(0.84, p.y) * front;
  c = mix(c, gB, inV);
  float tw = 0.022 + max(0.0, 1.27 - p.y) * 0.09;
  float tie = step(abs(p.x), tw) * step(0.9, p.y) * step(p.y, 1.27) + step(abs(p.x), (p.y - 0.85) * 1.1) * step(0.85, p.y) * step(p.y, 0.9);
  tie = max(tie, step(length(vec2(p.x / 0.042, (p.y - 1.305) / 0.04)), 1.0));
  c = mix(c, gC, min(1.0, tie) * inV);
  c = mix(c, gC, tnFill(abs(abs(p.x) - vx) / 1.044, 0.008) * step(0.84, p.y) * front);
  c = mix(c, gC, tnFill(tnSeg(vec2(abs(p.x), p.y), vec2(0.05, 1.0), vec2(0.2, 1.34)), 0.008) * front);
  c = mix(c, gC, tnFill(abs(p.x), 0.007) * step(p.y, 0.84) * front);
  c = mix(c, gC, (tnFill(length(vec2(p.x, p.y - 0.73)), 0.022) + tnFill(length(vec2(p.x, p.y - 0.59)), 0.022)) * front);
  c = mix(c, gC, tnFill(tnSeg(vec2(abs(p.x), p.y), vec2(0.18, 0.58), vec2(0.34, 0.58)), 0.007) * front);` },
  suitSleeve: { key: 'suit-sl', colors: [CLOTH_WHITE, 0xd6e7f7, NAVY], glsl: `
  c = mix(c, gB, step(p.y, -0.455));
  c = mix(c, gC, tnFill(abs(p.y + 0.43), 0.007));` },

  // 댄스: 노란 헤드폰, 귀덮개 바깥에 밝은 원 + 남색 테
  phones: cupPat('phones', [YELLOW, 0xfff0a0, NAVY]),

  // 축구: 하늘색 반팔 + 흰 목테·소매 줄, 흰 TU(남색 테) / 하늘색 반바지 + 흰 옆줄
  soccer: { key: 'soccer', colors: [SKY, CLOTH_WHITE, NAVY], glsl: `
  c = mix(c, gB, tnFill(abs(p.y - 1.325), 0.014));
  float d = tnTU(vec2(fx - 0.2, p.y - 1.0), 0.12);
  c = mix(c, gC, tnFill(d, 0.026) * front);
  c = mix(c, gB, tnFill(d, 0.014) * front);` },
  soccerSleeve: { key: 'soccer-sl', colors: [SKY, CLOTH_WHITE], glsl: `
  c = mix(c, gB, max(tnFill(abs(p.y + 0.165), 0.011), tnFill(abs(p.y + 0.205), 0.011)));` },
  soccerShorts: { key: 'soccer-pt', colors: [SKY, CLOTH_WHITE, NAVY], glsl: `
  c = mix(c, gB, tnFill(abs(abs(p.x) - 0.2), 0.022) * step(p.y, 0.43) * step(abs(p.z), 0.12));
  c = mix(c, gC, tnFill(abs(p.y - 0.535), 0.007) * step(0.45, p.y));` },

  // 클라이밍: 하늘색 반팔, 등에 큰 흰 TU(남색 테) / 짙은 회색 반바지
  climbing: { key: 'climbing', colors: [SKY, CLOTH_WHITE, NAVY, SKY_DEEP], glsl: `
  c = mix(c, gD, tnFill(abs(p.y - 1.33), 0.014));
  float back = step(0.15, p.z);
  float d = tnTU(vec2(p.x, p.y - 0.98), 0.2);
  c = mix(c, gC, tnFill(d, 0.034) * back);
  c = mix(c, gB, tnFill(d, 0.02) * back);` },

  // 마라톤: 하늘색 민소매, 진한 목테 + 가슴에 흰 배번표(TU)
  marathon: { key: 'marathon', colors: [SKY, PAPER, NAVY, SKY_DEEP], glsl: `
  c = mix(c, gD, step(1.305, p.y));
  c = mix(c, gD, step(p.y, 0.5));
  float b = tnBox(vec2(fx, p.y), vec2(0.0, 0.86), vec2(0.17, 0.12), 0.02);
  c = mix(c, gB, tnFill(b, 0.0) * front);
  c = mix(c, gC, tnFill(abs(b), 0.006) * front);
  c = mix(c, gC, tnFill(tnTU(vec2(fx, p.y - 0.86), 0.1), 0.011) * front);
  c = mix(c, gC, (tnFill(length(vec2(fx - 0.13, p.y - 0.95)), 0.012) + tnFill(length(vec2(fx + 0.13, p.y - 0.95)), 0.012)) * front);` },

  // 테니스: 흰 카라티 + 하늘색 깃, 남색 단추·TU
  tennis: { key: 'tennis', colors: [CLOTH_WHITE, SKY, NAVY], glsl: `
  vec2 q = vec2(abs(p.x), p.y);
  float col = tnSeg(q, vec2(0.03, 1.27), vec2(0.17, 1.33)) - 0.045;
  c = mix(c, gB, tnFill(col, 0.0) * front);
  c = mix(c, gC, tnFill(abs(col), 0.006) * front);
  c = mix(c, gC, tnFill(tnSeg(vec2(p.x, p.y), vec2(0.0, 1.12), vec2(0.0, 1.25)), 0.006) * front);
  c = mix(c, gC, tnFill(length(vec2(p.x, p.y - 1.17)), 0.02) * front);
  c = mix(c, gC, tnFill(tnTU(vec2(fx - 0.22, p.y - 1.02), 0.09), 0.011) * front);` },

  // 알바: 갈색 앞치마 (몸 앞판·가슴판·목끈·허리끈만 남기고 나머지는 버림) + 앞주머니
  apron: { key: 'apron', colors: [BROWN, BROWN_DEEP, NAVY], glsl: `
  vec2 q = vec2(atan(p.x, -(p.z + 0.05)) * 0.47, p.y);
  float d = tnBox(q, vec2(0.0, 0.62), vec2(0.6, 0.32), 0.04);
  d = min(d, tnBox(q, vec2(0.0, 0.8), vec2(0.27, 0.42), 0.03));
  d = min(d, tnBox(q, vec2(0.0, 0.9), vec2(2.0, 0.026), 0.0));
  vec2 s = vec2(abs(q.x), q.y);
  d = min(d, tnSeg(s, vec2(0.24, 1.2), vec2(0.15, 1.37)) - 0.022);
  if (d > 0.0) discard;
  c = mix(c, gC, tnFill(-d, 0.008));
  float pk = tnBox(q, vec2(0.0, 0.58), vec2(0.21, 0.1), 0.03);
  c = mix(c, gB, tnFill(pk, 0.0) * 0.35);
  c = mix(c, gC, max(tnFill(abs(pk), 0.006), tnFill(abs(q.x), 0.005) * step(pk, 0.0)));` },

  // 야구 헬멧: 하늘색, 가장자리 진한 띠 / 귀 보호대는 헤드폰 귀덮개 모양
  helmet: { key: 'helmet', colors: [SKY, SKY_DEEP, NAVY], glsl: `
  vec2 r = vec2(p.x, p.z + 0.19);
  float by = 1.72 + 0.1 * (-r.y / max(length(r), 1e-3));
  c = mix(c, gB, step(p.y, by + 0.04));
  c = mix(c, gC, tnFill(abs(p.y - by - 0.04), 0.006));` },
  helmetEar: cupPat('helmet-ear', [SKY, SKY_DEEP, NAVY]),

  // 알바 모자: 갈색, 아래쪽 진한 갈색 띠
  albaCap: { key: 'alba-cap', colors: [BROWN, BROWN_DEEP, NAVY], glsl: `
  vec2 r = vec2(p.x, p.z + 0.19);
  float by = 1.76 + 0.07 * (-r.y / max(length(r), 1e-3));
  c = mix(c, gB, step(p.y, by + 0.06));
  c = mix(c, gC, tnFill(abs(p.y - by - 0.06), 0.006));` },

  // ---------- 손 소품 (좌표는 소품 자신의 원점 기준) ----------
  paper: { key: 'paper', colors: [PAPER, 0x9aa7bb], glsl: `
  float ln = tnFill(abs(fract((p.y + 0.4) / 0.05) - 0.5) * 0.05, 0.004) * step(abs(p.x), 0.11) * step(abs(p.y), 0.15);
  c = mix(c, gB, ln * step(p.z, 0.0));` },
  good: { key: 'good', colors: [PAPER, YELLOW, NAVY], glsl: `
  float l = length(p.xy - vec2(0.0, 0.8));
  c = mix(c, gB, tnFill(abs(l - 0.085), 0.04));
  c = mix(c, gC, max(tnFill(abs(l - 0.125), 0.005), tnFill(abs(l - 0.045), 0.005)) * step(l, 0.2));` },
  no: { key: 'no', colors: [PAPER, RED, NAVY], glsl: `
  vec2 q = p.xy - vec2(0.0, 0.8);
  float d = min(tnSeg(q, vec2(-0.09, -0.09), vec2(0.09, 0.09)), tnSeg(q, vec2(-0.09, 0.09), vec2(0.09, -0.09))) - 0.035;
  c = mix(c, gB, tnFill(d, 0.0) * step(length(q), 0.2));
  c = mix(c, gC, tnFill(abs(d), 0.005) * step(length(q), 0.2));` },
  basketball: { key: 'basketball', colors: [ORANGE, NAVY], glsl: `
  vec3 n = normalize(p);
  float d = min(min(abs(n.x), abs(n.y)), abs(abs(n.z) - 0.72));
  c = mix(c, gB, tnFill(d, 0.022));` },
  soccerBall: { key: 'soccer-ball', colors: [PAPER, NAVY], glsl: `
  vec3 n = abs(normalize(p));
  float m = max(max(dot(n, vec3(0.0, 0.5257, 0.8507)), dot(n, vec3(0.5257, 0.8507, 0.0))), dot(n, vec3(0.8507, 0.0, 0.5257)));
  c = mix(c, gB, tnFill(-m, -0.935));` },
  bat: { key: 'bat', colors: [SILVER, SLATE], glsl: `
  c = mix(c, gB, step(p.y, 0.26));` },
  strings: { key: 'strings', colors: [PAPER, 0x8f98a6], glsl: `
  float gx = abs(fract(p.x / 0.042 + 0.5) - 0.5) * 0.042, gy = abs(fract(p.y / 0.042 + 0.5) - 0.5) * 0.042;
  c = mix(c, gB, tnFill(min(gx, gy), 0.0035));` },
  trophy: { key: 'trophy', colors: [YELLOW, 0xffe98a, 0xc9a42a], glsl: `
  vec2 q = vec2(p.x, p.y - 0.34);
  float l = length(q), a = atan(q.y, q.x);
  float petal = l - 0.05 - 0.02 * cos(a * 8.0);
  c = mix(c, gB, tnFill(petal, 0.0) * step(p.z, -0.05));
  c = mix(c, gC, tnFill(abs(petal), 0.005) * step(p.z, -0.05));` },
  popcorn: { key: 'popcorn', colors: [RED, NAVY, PAPER], glsl: `
  c = mix(c, gC, tnFill(abs(p.y - 0.3), 0.012));
  c = mix(c, gB, tnFill(tnPOP(vec2(-p.x, p.y - 0.15), 0.1), 0.013) * step(p.z, -0.05));` },
  cup: { key: 'cup', colors: [PAPER, 0x7a4b2a], glsl: `
  c = mix(c, gB, step(0.08, p.y) * step(length(p.xz), 0.098));` },
  pencil: { key: 'pencil', colors: [YELLOW, NAVY, 0xf0cfa0, SILVER], glsl: `
  c = mix(c, gC, step(p.y, -0.14));
  c = mix(c, gB, step(p.y, -0.23));
  c = mix(c, gD, step(0.31, p.y));
  c = mix(c, vec3(0.95, 0.6, 0.66), step(0.36, p.y));` },
  clapper: { key: 'clapper', colors: [SLATE, PAPER], glsl: `
  float st = step(0.5, fract((p.x + p.y) / 0.09));
  c = mix(c, gB, st * step(0.115, p.y));
  c = mix(c, gB, tnFill(abs(p.y - 0.03), 0.004) * step(p.y, 0.1));` },
  textbook: { key: 'textbook', colors: [0xfbe7a1, PAPER], glsl: `
  c = mix(c, gB, step(0.022, p.x) * step(abs(p.y), 0.155) * step(abs(p.z), 0.12));` },

  // ---------- 학과(부)별 티노 ----------
  // 실험복 (생명화학·신소재): 흰 가운, 젖힌 깃(V) 선, 앞섶 선, 남색 단추 넷, 오른쪽 아래 주머니
  labcoat: { key: 'labcoat', colors: [CLOTH_WHITE, 0xdfe8f2, NAVY], glsl: `
  float vx = (p.y - 0.96) * 0.42;
  float inV = step(abs(p.x), vx) * step(0.96, p.y) * front;
  c = mix(c, gB, inV);
  c = mix(c, gC, tnFill(abs(abs(p.x) - vx) / 1.09, 0.007) * step(0.96, p.y) * front);
  c = mix(c, gC, tnFill(tnSeg(vec2(abs(p.x), p.y), vec2(0.08, 1.05), vec2(0.23, 1.34)), 0.007) * front);
  c = mix(c, gC, tnFill(abs(p.x + 0.015), 0.006) * step(p.y, 0.96) * front);
  for (int i = 0; i < 4; i++) c = mix(c, gC, tnFill(length(vec2(fx - 0.08, p.y - 0.9 + float(i) * 0.15)), 0.018) * front);
  c = mix(c, gC, tnFill(tnSeg(vec2(fx, p.y), vec2(0.2, 0.62), vec2(0.36, 0.62)), 0.007) * front);` },
  labcoatSleeve: { key: 'labcoat-sl', colors: [CLOTH_WHITE, NAVY], glsl: `
  c = mix(c, gB, tnFill(abs(p.y + 0.46), 0.006));` },
  // 방진복 (나노반도체): 흰 전신복, 앞 지퍼 선, 옅은 주름 선
  cleansuit: { key: 'cleansuit', colors: [CLOTH_WHITE, NAVY, 0xb9c3d1], glsl: `
  c = mix(c, gB, tnFill(abs(p.x), 0.006) * front);
  for (int i = 0; i < 2; i++) { float y = 0.72 + float(i) * 0.34; c = mix(c, gC, tnFill(tnSeg(vec2(abs(p.x), p.y), vec2(0.18, y), vec2(0.3, y + 0.01)), 0.006) * front); }` },
  cleanSleeve: { key: 'clean-sl', colors: [CLOTH_WHITE, 0xb9c3d1], glsl: `
  c = mix(c, gB, tnFill(abs(p.y + 0.15), 0.005) * step(p.z, 0.0));` },
  // 방진 두건: 머리를 다 덮고 얼굴만 타원으로 열림 (열린 가장자리 남색 선)
  hood: { key: 'hood', colors: [CLOTH_WHITE, NAVY], glsl: `
  float e = length(vec2(p.x / 0.34, (p.y - 1.7) / 0.205));
  if (e < 1.0 && p.z < -0.1) discard;
  c = mix(c, gB, tnFill(abs(e - 1.0) * 0.2, 0.008) * step(p.z, -0.1));` },
  goggles: { key: 'goggles', colors: [SKY, 0xd7efff, NAVY, 0x4aa3e0], glsl: `
  for (int i = 0; i < 2; i++) {
    float l = length(vec2(p.x - (i == 0 ? 0.135 : -0.135), p.y - 1.75));
    c = mix(c, gB, tnFill(l, 0.058));
    c = mix(c, gD, tnFill(l, 0.03));
  }` },
  mask: { key: 'mask', colors: [0xe3e8ef, 0x9aa7bb], glsl: `
  c = mix(c, gB, max(tnFill(abs(p.y - 1.595), 0.004), tnFill(abs(p.y - 1.635), 0.004)));` },
  vr: { key: 'vr', colors: [0xeceef2, 0xb4bac4], glsl: `
  c = mix(c, gB, tnFill(abs(p.y - 1.705), 0.012));` },
  flaskBlue: { key: 'flask-b', colors: [GLASS, 0x7cc6f2, NAVY], glsl: `
  c = mix(c, gB, step(p.y, 0.015));
  c = mix(c, gC, tnFill(abs(p.y - 0.015), 0.005) * step(length(p.xz), 0.12));` },
  flaskYellow: { key: 'flask-y', colors: [GLASS, YELLOW, NAVY], glsl: `
  c = mix(c, gB, step(p.y, 0.07));
  c = mix(c, gC, tnFill(abs(p.y - 0.07), 0.005));` },
  bulb: { key: 'bulb', colors: [0xffe56a, 0xfff6c2, 0xd9a81e], glsl: `
  c = mix(c, gB, tnFill(length(p.xy - vec2(0.05, 0.22)), 0.03) * step(p.z, 0.0));
  float f = tnSeg(vec2(abs(p.x), p.y), vec2(0.03, 0.08), vec2(0.045, 0.16));
  c = mix(c, gC, tnFill(f, 0.005) * step(p.z, 0.0));
  c = mix(c, gC, tnFill(abs(length(vec2(p.x, p.y - 0.17) * vec2(1.0, 1.8)) - 0.05), 0.005) * step(p.y, 0.17) * step(p.z, 0.0));` },
  screwBase: { key: 'screw', colors: [SILVER, 0x8e96a3], glsl: `
  c = mix(c, gB, tnFill(abs(fract(p.y / 0.03) - 0.5) * 0.03, 0.004));` },
  tablet: { key: 'tablet', colors: [0xb4bac4, 0xe8edf3, SKY, NAVY], glsl: `
  float sc = tnBox(p.xy, vec2(0.0), vec2(0.155, 0.105), 0.01);
  c = mix(c, gB, tnFill(sc, 0.0) * step(p.z, 0.0));
  float ic = tnBox(p.xy, vec2(0.0), vec2(0.04, 0.04), 0.012);
  c = mix(c, gC, tnFill(ic, 0.0) * step(p.z, 0.0));
  c = mix(c, gD, tnFill(abs(ic), 0.005) * step(p.z, 0.0));` },
  laptopLid: { key: 'laptop', colors: [0xb4bac4, PAPER, NAVY], glsl: `
  vec2 q = p.xy; float a = atan(q.y, q.x);
  float st = length(q) - 0.045 - 0.012 * cos(a * 8.0);
  c = mix(c, gB, tnFill(st, 0.0) * step(p.z, 0.0));
  c = mix(c, gC, tnFill(abs(st), 0.004) * step(p.z, 0.0));` },
  chip: { key: 'chip', colors: [0xa9aeb6, 0xd1d5db, NAVY], glsl: `
  float b = tnBox(p.xy, vec2(0.0), vec2(0.045, 0.045), 0.008);
  c = mix(c, gB, tnFill(b, 0.0));
  c = mix(c, gC, tnFill(abs(b), 0.004));
  c = mix(c, gC, tnFill(tnSeg(p.xy, vec2(-0.025, -0.025), vec2(0.025, 0.025)), 0.004));` },
  chart: { key: 'chart', colors: [PAPER, RED, 0xa4acb8], glsl: `
  vec2 q = vec2(-p.x, p.y);
  c = mix(c, gC, tnFill(min(tnSeg(q, vec2(-0.14, -0.1), vec2(-0.14, 0.1)), tnSeg(q, vec2(-0.14, -0.1), vec2(0.15, -0.1))), 0.004) * step(p.z, 0.0));
  vec2 k0 = vec2(-0.1, -0.06), k1 = vec2(-0.02, 0.02), k2 = vec2(0.04, -0.03), k3 = vec2(0.12, 0.08);
  float d = min(min(tnSeg(q, k0, k1), tnSeg(q, k1, k2)), tnSeg(q, k2, k3));
  float dots = min(min(length(q - k0), length(q - k1)), min(length(q - k2), length(q - k3)));
  c = mix(c, gB, max(tnFill(d, 0.007), tnFill(dots, 0.017)) * step(p.z, 0.0));` },
  // 인공지능: 'A.I' 가 적힌 하늘색 홀로그램 원판 (흰 글자, 진한 하늘색 테)
  ai: { key: 'ai', colors: [0x9fdcfb, PAPER, 0x4aa3e0], glsl: `
  vec2 q = vec2(-p.x, p.y) / 0.1; // 정면에서 읽히도록 좌우 뒤집음
  float d = min(tnSeg(q, vec2(-0.62, -0.38), vec2(-0.37, 0.38)), tnSeg(q, vec2(-0.37, 0.38), vec2(-0.12, -0.38)));
  d = min(d, tnSeg(q, vec2(-0.52, -0.1), vec2(-0.22, -0.1)));
  d = min(d, min(tnSeg(q, vec2(0.45, -0.38), vec2(0.45, 0.38)), length(q - vec2(0.13, -0.38))));
  c = mix(c, gB, tnFill(d * 0.1, 0.012));
  c = mix(c, gC, tnFill(abs(length(p.xy) - 0.11), 0.006));` },
};

// 경영학부: 검은 정장 + 흰 셔츠 + 검은 넥타이 (공손 정장과 같은 무늬, 색만 다름)
P.suitBlack = { ...P.suit, key: 'suit-black', colors: [SUIT_BLACK, CLOTH_WHITE, INK] };
P.suitBlackSleeve = { ...P.suitSleeve, key: 'suit-black-sl', colors: [SUIT_BLACK, CLOTH_WHITE, INK] };

// 귀덮개 무늬 (헤드폰·야구 헬멧): 바깥쪽에 밝은 원 + 남색 테
function cupPat(key, colors) {
  return { key, colors, glsl: `
  float l = length(vec2(p.y - 1.6, p.z + 0.2));
  float outer = step(0.49, abs(p.x));
  c = mix(c, gB, tnFill(l, 0.07) * outer);
  c = mix(c, gC, tnFill(abs(l - 0.07), 0.006) * outer);` };
}

// ---------- 입히기 ----------
const TOP_OFF = 0.055, PANTS_OFF = 0.035, SLEEVE_OFF = 0.04;

function wardrobe(u) {
  const add = (geo, pat, parent) => { const m = u.part(geo, material(pat, u.grad), parent); u.garments.push(m); return m; };
  // 팔(0 = 몸 -x 쪽 = 정면에서 볼 때 화면 오른쪽, 1 = 화면 왼쪽)의 벌어짐 묶음. 소매·손 소품이 여기에 붙음
  const spread = (i) => {
    const g = new THREE.Group();
    g.rotation.z = (i === 0 ? -1 : 1) * K.ARM_SPREAD;
    u.arms[i].add(g);
    u.garments.push(g);
    return g;
  };
  const anchors = [];
  return {
    top(lo, pat) { add(trunkCloth(lo, 1.355, TOP_OFF), pat, u.body); },
    // 소매: 팔 축(어깨)에 붙어 같이 흔들림. 팔 형상의 벌어짐(rotateZ)은 묶음 회전으로
    sleeves(lo, pat) {
      for (const i of [0, 1]) u.part(cloth(ARM, { lo, hi: 0.06, off: SLEEVE_OFF, capHi: [0, 0.065 + SLEEVE_OFF, 0], N: 18, M: 20 }), material(pat, u.grad), spread(i));
    },
    // 장갑: 손끝(팔 아래 극점)부터 hi 높이까지 감싸는 통
    gloves(hi, pat) {
      const bottom = K.ARM_PROFILE[0][1];
      for (const i of [0, 1]) u.part(cloth(ARM, { lo: bottom, hi, off: SLEEVE_OFF + 0.005, capLo: [0, bottom - SLEEVE_OFF, 0], N: 10, M: 20 }), material(pat, u.grad), spread(i));
    },
    // 바지: 엉덩이 껍질 + 다리 통 (legLo = 바짓단 높이). waist·waistOff 를 키우면 윗옷을 바지 안에 넣어 입은 모양
    pants(legLo, pat, off = PANTS_OFF, waist = 0.57, waistOff = off) {
      add(trunkCloth(K.TRUNK_BOTTOM, waist, waistOff), pat, u.body);
      const [lx, , lz] = K.LEG_POS;
      for (const s of [-1, 1]) add(cloth(LEG, { lo: legLo, hi: 0.455, off, capHi: [0, 0.46 + off, 0], N: 12, M: 20 }), pat, u.body).position.set(s * lx, 0, lz);
    },
    // 앞치마처럼 몸 일부만 덮는 옷: 몸통 껍질을 셰이더에서 오려 냄(discard). 오린 가장자리 선은 셰이더가 그리므로 외곽선 껍질은 뗌
    // keepHull: 껍질이 실루엣 전체를 덮어(두건처럼) 오린 곳이 앞면뿐이면 외곽선 껍질을 남겨도 됨
    cutout(lo, hi, pat, off, keepHull = false) {
      const m = add(trunkCloth(lo, hi, off, { N: 22 }), pat, u.body);
      if (!keepHull) m.children[0].removeFromParent();
      m.castShadow = false;
    },
    // 머리 위 껍질: 앞이 높고 뒤가 낮은 가장자리(lo(a))에서 머리 꼭대기까지
    dome(front, back, pat, off = 0.045) {
      const lo = (a) => (front + back) / 2 + ((front - back) / 2) * Math.cos(a);
      return add(trunkCloth(lo, K.HEAD_TOP, off, { N: 22 }), pat, u.body);
    },
    // 머리띠: 앞이 높고 뒤가 낮게 이마를 두르는 띠
    band(front, back, width, pat, off = 0.03) {
      const lo = (a) => (front + back) / 2 + ((front - back) / 2) * Math.cos(a);
      add(trunkCloth(lo, (a) => lo(a) + width, off, { N: 6 }), pat, u.body);
    },
    // 양 귀덮개 (헤드폰·헬멧)
    earCups(pat) {
      const cup = [[0, -0.05], [0.1, -0.05], [0.125, -0.02], [0.125, 0.03], [0.1, 0.058], [0, 0.058]];
      for (const s of [-1, 1]) add(lathe(cup, 18, 1, 1.1).rotateZ(-s * Math.PI / 2).translate(s * 0.44, 1.6, -0.2), pat, u.body);
    },
    solid(geo, pat) { return add(geo, pat, u.body); },
    // 손에 든 소품: 손끝(쥔 자리)이 원점, 축은 몸과 같은 방향(y 위, -z 앞)이 되도록 팔 자세(hold)만큼 되돌려 놓음
    hand(i, geo, pat) {
      if (!anchors[i]) {
        const s = i === 0 ? -1 : 1, [hx, hin] = u.hold[i];
        const a = new THREE.Group();
        a.position.set(0, -0.6, -0.11);
        a.rotation.set(-hx, 0, -s * (K.ARM_SPREAD - hin), 'ZXY');
        spread(i).add(a);
        anchors[i] = a;
      }
      return add(geo, pat, anchors[i]);
    },
  };
}

export const OUTFITS = [
  { id: 'none', name: '맨몸' },
  { id: 'varsity', name: '대학점퍼', wear: (w) => { w.top(0.34, P.varsity); w.sleeves(-0.5, P.varsitySleeve); } },
  { id: 'soccer', name: '축구 유니폼', wear: (w) => { w.top(0.48, P.soccer); w.sleeves(-0.23, P.soccerSleeve); w.pants(0.24, P.soccerShorts, 0.04); } },
  { id: 'basketball', name: '농구 유니폼', wear: (w) => { w.top(0.5, P.jersey); w.pants(0.25, P.shorts, 0.04); } },
  { id: 'baseball', name: '야구 유니폼', wear: (w) => { w.top(0.5, P.baseball); w.sleeves(-0.24, P.baseballSleeve); w.pants(0.12, P.baseballPants, PANTS_OFF, 0.62, 0.07); } },
  { id: 'climbing', name: '클라이밍', wear: (w) => { w.top(0.5, P.climbing); w.sleeves(-0.22, 0x8fcbf1); w.pants(0.2, CHARCOAL, 0.04); } },
  { id: 'marathon', name: '마라톤', wear: (w) => { w.top(0.46, P.marathon); w.pants(0.33, SKY_DEEP, 0.04); } },
  { id: 'tennis', name: '테니스', wear: (w) => { w.top(0.48, P.tennis); w.sleeves(-0.22, CLOTH_WHITE); w.pants(0.24, SKY, 0.04); } },
  { id: 'apron', name: '알바 앞치마', wear: (w) => { w.cutout(0.3, 1.355, P.apron, 0.04); } },
  { id: 'pajama', name: '잠옷', wear: (w) => { w.top(0.4, P.pajama); w.sleeves(-0.52, P.pajamaSleeve); w.pants(0.1, 0xa8d6f6); } },
  { id: 'suit', name: '정장', wear: (w) => { w.top(0.4, P.suit); w.sleeves(-0.5, P.suitSleeve); w.pants(0.1, 0x2c4a7e); } },
  { id: 'blacksuit', name: '검은 정장', wear: (w) => { w.top(0.4, P.suitBlack); w.sleeves(-0.5, P.suitBlackSleeve); w.pants(0.1, SUIT_BLACK); } },
  { id: 'labcoat', name: '실험복', wear: (w) => { w.top(0.3, P.labcoat); w.sleeves(-0.52, P.labcoatSleeve); } },
  { id: 'cleansuit', name: '방진복', wear: (w) => {
    w.top(0.36, P.cleansuit); w.sleeves(-0.48, P.cleanSleeve); w.pants(0.08, CLOTH_WHITE, PANTS_OFF, 0.62, 0.07); w.gloves(-0.44, SKY);
  } },
];

// tall = 머리 위로 높이 솟아 미리보기 카메라를 더 멀리 둬야 하는 것
export const HATS = [
  { id: 'none', name: '없음' },
  { id: 'cap', name: '야구모자', hideSpike: true, wear: (w) => {
    w.dome(1.805, 1.665, P.cap, 0.042);
    w.solid(K.ball(1, 24, 12).scale(0.31, 0.03, 0.22).rotateX(-0.18).translate(0, 1.79, -0.63), SKY_DEEP);
    w.solid(K.ball(0.035, 10, 6).translate(0, K.HEAD_TOP + 0.06, K.trunkPoint(0, K.HEAD_TOP)[2]), SKY_DEEP);
  } },
  { id: 'helmet', name: '야구 헬멧', hideSpike: true, wear: (w) => {
    w.dome(1.815, 1.6, P.helmet, 0.065);
    w.solid(K.ball(1, 24, 12).scale(0.27, 0.03, 0.17).rotateX(-0.22).translate(0, 1.8, -0.64), SKY_DEEP);
    w.earCups(P.helmetEar);
  } },
  { id: 'headband', name: '테니스 헤어밴드', wear: (w) => { w.band(1.815, 1.73, 0.06, SKY); } },
  { id: 'alba', name: '알바 모자', hideSpike: true, wear: (w) => {
    w.dome(1.83, 1.69, P.albaCap, 0.05);
    w.solid(K.ball(1, 24, 12).scale(0.3, 0.028, 0.2).rotateX(-0.12).translate(0, 1.815, -0.62), BROWN);
  } },
  { id: 'nightcap', name: '수면모자', hideSpike: true, tall: true, wear: (w) => {
    w.dome(1.87, 1.71, P.nightcap, 0.045);
    // 머리 꼭대기에서 솟았다가 뒤로 늘어지는 고깔 + 흰 방울
    const c = new THREE.CubicBezierCurve3(new THREE.Vector3(0, 1.84, -0.2), new THREE.Vector3(0, 2.32, -0.12), new THREE.Vector3(-0.2, 2.3, 0.22), new THREE.Vector3(-0.4, 2.02, 0.42));
    w.solid(tube(c.getPoints(26), (t) => 0.3 * Math.pow(1 - t, 1.2) + 0.03, 18), 0xa8d6f6);
    w.solid(K.ball(0.088, 12, 8).translate(-0.41, 1.99, 0.43), CLOTH_WHITE);
  } },
  { id: 'phones', name: '헤드폰', wear: (w) => {
    const band = Array.from({ length: 25 }, (_, i) => { const t = -Math.PI / 2 + (i / 24) * Math.PI; return new THREE.Vector3(Math.sin(t) * 0.47, 1.6 + Math.cos(t) * 0.4, -0.2); });
    w.solid(tube(band, () => 0.032, 10), P.phones);
    w.earCups(P.phones);
  } },
  { id: 'hood', name: '방진 두건', hideSpike: true, wear: (w) => { w.cutout(1.36, K.HEAD_TOP, P.hood, 0.05, true); } },
  // 하트·우승 이모티콘의 머리 위 분홍 하트
  { id: 'heart', name: '머리 위 하트', tall: true, wear: (w) => { w.solid(puffyHeart(0.17, 0.06).rotateZ(0.12).translate(0.04, 2.2, -0.12), PINK); } },
];

// 얼굴 장식 (모자와 같이 쓸 수 있도록 따로 둠)
export const FACES = [
  { id: 'none', name: '없음' },
  // 전자공학부: 동그란 안경 (눈을 둘러싼 남색 테 + 콧등 다리)
  { id: 'glasses', name: '동그란 안경', wear: (w) => {
    for (const s of [-1, 1]) {
      const x = s * 0.135, y = 1.745;
      w.solid(new THREE.TorusGeometry(0.064, 0.011, 8, 28).rotateY(-s * 0.32).translate(x, y, faceZ(x, y) - 0.022), NAVY);
    }
    const z = faceZ(0, 1.755) - 0.03;
    w.solid(tube([-0.072, -0.03, 0, 0.03, 0.072].map((x) => new THREE.Vector3(x, 1.758 + 0.012 * Math.cos(x * 20), z + 0.004)), () => 0.009, 8), NAVY);
  } },
  // 게임공학과: 눈을 덮는 VR 기기 + 머리끈
  { id: 'vr', name: 'VR 헤드셋', wear: (w) => {
    w.solid(slab(-0.95, 0.95, 1.68, 1.86, 0.005, 0.11, 20, 6), P.vr);
    w.band(1.8, 1.7, 0.05, SLATE, 0.025);
  } },
  // 나노반도체공학과: 하늘색 방진 고글 + 흰 마스크
  { id: 'goggles', name: '방진 고글·마스크', wear: (w) => {
    w.solid(slab(-0.9, 0.9, 1.69, 1.815, 0.004, 0.06, 20, 5), P.goggles);
    w.solid(slab(-0.85, 0.85, 1.56, 1.675, 0.004, 0.045, 18, 5), P.mask);
  } },
];

// 손 소품. hold = 팔마다 [앞으로 든 각(rad), 안쪽으로 모은 각] (0 = 화면 오른쪽 팔, 1 = 화면 왼쪽 팔)
export const ITEMS = [
  { id: 'none', name: '없음' },
  { id: 'textbook', name: '전공책', hold: [[0, 0], [0.22, -0.05]], wear: (w) => {
    w.hand(1, rbox(0.07, 0.34, 0.26, 0.02).translate(0.07, 0.1, 0.0), P.textbook);
  } },
  { id: 'book', name: '펼친 책', hold: [[1.05, 0.5], [1.05, 0.5]], wear: (w) => {
    for (const s of [-1, 1]) w.solid(rbox(0.21, 0.28, 0.035, 0.012).translate(s * 0.105, 0, 0).rotateY(s * 0.3).rotateX(-0.45).translate(0, 0.98, -0.8), PAPER);
    w.solid(rbox(0.46, 0.3, 0.02, 0.008).rotateX(-0.45).translate(0, 0.975, -0.775), 0xa6adb8);
  } },
  { id: 'paper', name: '발표 자료', hold: [[0, 0], [0.85, 0.35]], wear: (w) => {
    w.hand(1, rbox(0.27, 0.36, 0.018, 0.006).rotateZ(0.08).translate(-0.12, 0.12, -0.06), P.paper);
    w.hand(1, rbox(0.27, 0.36, 0.018, 0.006).rotateZ(-0.05).translate(-0.1, 0.1, -0.03), PAPER);
  } },
  ...['good', 'no'].map((id) => ({ id, name: id === 'good' ? '좋아 피켓' : '안돼 피켓', tall: true, hold: [[0, 0], [1.2, 0]], wear: (w) => {
    w.hand(1, lathe([[0, -0.12], [0.022, -0.12], [0.022, 0.62], [0, 0.62]], 10), PAPER);
    w.hand(1, coin(0.19, 0.022).translate(0, 0.8, 0), P[id]);
  } })),
  { id: 'pompom', name: '응원 폼폼', tall: true, hold: [[2.1, 0.15], [2.1, 0.15]], wear: (w) => {
    for (const i of [0, 1]) w.hand(i, bumpy(0.17, 0.16, 9).translate(0, 0.02, -0.04), YELLOW);
  } },
  { id: 'basketball', name: '농구공', tall: true, hold: [[0, 0], [2.7, 0.12]], wear: (w) => {
    w.hand(1, smoothGeo(new THREE.SphereGeometry(0.2, 24, 16)), P.basketball).position.set(0, 0.17, 0);
  } },
  { id: 'soccerball', name: '축구공', wear: (w) => {
    w.solid(smoothGeo(new THREE.SphereGeometry(0.17, 24, 16)), P.soccerBall).position.set(0.44, 0.17, -0.52);
  } },
  { id: 'bat', name: '야구 방망이', hold: [[1.35, 0.3], [0, 0]], wear: (w) => {
    const prof = [[0, -0.1], [0.04, -0.1], [0.045, -0.075], [0.022, -0.06], [0.022, 0.3], [0.04, 0.55], [0.05, 0.8], [0.048, 0.88], [0, 0.9]];
    w.hand(0, lathe(prof, 14), P.bat).rotation.set(0.7, 0, 0.7, 'ZYX'); // 같은 쪽 어깨에 걸쳐 뒤로
  } },
  { id: 'racket', name: '테니스 라켓', tall: true, hold: [[0, 0], [0.9, 0.05]], wear: (w) => {
    const g = (geo) => geo.rotateZ(0.2);
    w.hand(1, g(lathe([[0, -0.1], [0.03, -0.1], [0.028, 0.3], [0, 0.32]], 8)), YELLOW);
    w.hand(1, g(new THREE.TorusGeometry(1, 0.17, 10, 36).scale(0.17, 0.22, 0.17).translate(0, 0.53, 0)), YELLOW);
    w.hand(1, g(coin(0.16, 0.006).scale(1, 0.21 / 0.16, 1).translate(0, 0.53, 0)), P.strings);
  } },
  { id: 'trophy', name: '우승 트로피', hold: [[1.0, 0.45], [1.0, 0.45]], wear: (w) => {
    const cup = [[0, 0.07], [0.1, 0.07], [0.04, 0.1], [0.03, 0.17], [0.06, 0.21], [0.15, 0.27], [0.18, 0.4], [0.185, 0.47], [0.17, 0.47], [0, 0.45]];
    const at = (geo) => geo.translate(0, 0.62, -0.74);
    w.solid(lathe(cup, 24), P.trophy).position.set(0, 0.62, -0.74);
    w.solid(at(rbox(0.26, 0.08, 0.2, 0.02).translate(0, 0.04, 0)), BROWN_DEEP);
    for (const s of [-1, 1]) w.solid(at(new THREE.TorusGeometry(0.07, 0.018, 8, 16, Math.PI).rotateZ(-s * Math.PI / 2).translate(s * 0.18, 0.37, 0)), YELLOW);
  } },
  { id: 'popcorn', name: '팝콘', hold: [[0, 0], [0.75, 0.42]], wear: (w) => {
    w.hand(1, lathe([[0, 0], [0.13, 0], [0.175, 0.32], [0.165, 0.32], [0, 0.3]], 22), P.popcorn).position.set(-0.12, -0.12, -0.12);
    w.hand(1, bumpy(0.17, 0.12, 14).scale(1, 0.55, 1).translate(-0.12, 0.22, -0.12), 0xfbe27a);
  } },
  { id: 'coffee', name: '커피', hold: [[0.95, 0.3], [0.95, 0.3]], wear: (w) => {
    w.hand(1, lathe([[0, 0], [0.09, 0], [0.1, 0.18], [0.085, 0.25], [0.075, 0.25], [0, 0.23]], 18).translate(-0.06, -0.05, -0.06), SILVER);
    w.hand(1, new THREE.TorusGeometry(0.055, 0.016, 8, 14).rotateY(Math.PI / 2).translate(0.04, 0.07, -0.06), SILVER);
    w.hand(0, lathe([[0, 0], [0.07, 0], [0.11, 0.08], [0.115, 0.1], [0.1, 0.1], [0, 0.085]], 18).translate(0.05, 0.0, -0.08), P.cup);
  } },
  { id: 'pencil', name: '연필', hold: [[0, 0], [1.05, 0.4]], wear: (w) => {
    w.hand(1, lathe([[0, -0.22], [0.012, -0.2], [0.036, -0.11], [0.036, 0.3], [0.029, 0.32], [0, 0.325]], 6).scale(1.25, 1.25, 1.25), P.pencil).rotation.set(0.3, 0, -0.35); // 무늬가 연필 축(y) 기준이라 기울임은 메시로
  } },
  // ---------- 학과(부)별 ----------
  { id: 'tablet', name: '태블릿', hold: [[0, 0], [0.7, 0.45]], wear: (w) => {
    const m = w.hand(1, rbox(0.34, 0.24, 0.022, 0.02), P.tablet);
    m.position.set(-0.16, 0.0, -0.08); m.rotation.set(-0.5, 0, -0.55);
  } },
  { id: 'caliper', name: '버니어 캘리퍼스', tall: true, hold: [[0, 0], [1.6, -0.05]], wear: (w) => {
    w.hand(1, rbox(0.04, 0.46, 0.02, 0.008).translate(0, 0.16, -0.04), SILVER);
    w.hand(1, rbox(0.16, 0.04, 0.02, 0.008).translate(0.08, 0.37, -0.04), SILVER);
    w.hand(1, rbox(0.13, 0.035, 0.02, 0.008).translate(0.07, 0.27, -0.04), SILVER);
    w.hand(1, rbox(0.06, 0.09, 0.034, 0.01).translate(0.0, 0.26, -0.04), SLATE);
  } },
  { id: 'wrench', name: '스패너', tall: true, hold: [[0, 0], [1.6, -0.05]], wear: (w) => {
    w.hand(1, rbox(0.055, 0.34, 0.026, 0.012).translate(0, 0.12, -0.03), SILVER);
    w.hand(1, new THREE.TorusGeometry(0.06, 0.024, 8, 18, Math.PI * 1.5).rotateZ(Math.PI * 0.75).translate(0, 0.34, -0.03), SILVER);
  } },
  { id: 'vrpads', name: 'VR 컨트롤러', hold: [[0.75, 0.2], [0.95, 0.3]], wear: (w) => {
    for (const i of [0, 1]) {
      w.hand(i, lathe([[0, -0.08], [0.028, -0.08], [0.032, 0.1], [0, 0.12]], 10).translate(0, 0, -0.05), 0xe4e7ec);
      w.hand(i, new THREE.TorusGeometry(0.055, 0.02, 8, 18).rotateX(Math.PI / 2).translate(0, 0.14, -0.05), 0xe4e7ec);
    }
  } },
  { id: 'flasks', name: '실험 플라스크', hold: [[0.65, 0.1], [0.65, 0.1]], wear: (w) => {
    w.hand(1, lathe([[0, -0.1], [0.05, -0.087], [0.087, -0.05], [0.1, 0], [0.087, 0.05], [0.05, 0.085], [0.035, 0.1], [0.035, 0.2], [0.042, 0.21], [0, 0.21]], 20), P.flaskBlue).position.set(0, 0.03, -0.08);
    w.hand(0, lathe([[0, 0], [0.11, 0], [0.115, 0.02], [0.04, 0.17], [0.035, 0.24], [0.042, 0.25], [0, 0.25]], 20), P.flaskYellow).position.set(0, -0.08, -0.08);
  } },
  { id: 'microscope', name: '현미경', hold: [[0.5, 0.3], [0.75, 0.45]], wear: (w) => {
    // 받침 → 뒤쪽 기둥 → 위에서 앞으로 굽은 팔 → 몸 쪽으로 기운 경통(접안렌즈가 눈 쪽), 아래 재물대
    const x = 0.06, z = -0.8;
    w.solid(rbox(0.26, 0.05, 0.26, 0.02).translate(x, 0.62, z), SLATE);
    // 관은 양 끝이 극점이라 점을 촘촘히 뽑아야 끝만 둥글고 몸통은 고른 굵기가 됨
    const path = (pts, n = 16) => new THREE.CatmullRomCurve3(pts.map((a) => V(a))).getPoints(n);
    w.solid(tube(path([[x, 0.62, z + 0.08], [x, 0.78, z + 0.1], [x, 0.94, z + 0.07], [x, 1.02, z - 0.0]]), () => 0.04, 10), SLATE);
    w.solid(tube(path([[x, 0.84, z - 0.08], [x, 0.93, z - 0.04], [x, 1.06, z + 0.01], [x, 1.2, z + 0.07]]), (t) => 0.045 + 0.012 * t, 12), 0x8f98a6);
    w.solid(rbox(0.22, 0.026, 0.18, 0.01).translate(x, 0.8, z - 0.06), SLATE);
    w.solid(K.ball(0.04, 10, 8).translate(x, 1.0, z), SLATE);
  } },
  { id: 'laptop', name: '노트북', hold: [[1.0, 0.45], [1.0, 0.45]], wear: (w) => {
    w.solid(rbox(0.42, 0.024, 0.28, 0.012).translate(0, 0.86, -0.76), 0xb4bac4);
    const lid = w.solid(rbox(0.42, 0.3, 0.018, 0.012), P.laptopLid);
    lid.position.set(0, 0.86 + 0.15 * Math.cos(0.25), -0.9 - 0.15 * Math.sin(0.25));
    lid.rotation.x = -0.25;
  } },
  { id: 'bulb', name: '전구', hold: [[1.0, 0.5], [1.0, 0.5]], wear: (w) => {
    w.solid(lathe([[0, 0.04], [0.055, 0.04], [0.06, 0.07], [0.1, 0.11], [0.125, 0.17], [0.12, 0.23], [0.09, 0.275], [0.045, 0.297], [0, 0.3]], 22), P.bulb).position.set(0, 0.9, -0.74);
    w.solid(lathe([[0, -0.06], [0.03, -0.06], [0.055, -0.04], [0.055, 0.045], [0, 0.045]], 18), P.screwBase).position.set(0, 0.9, -0.74);
  } },
  { id: 'chip', name: '반도체 칩', tall: true, hold: [[0, 0], [2.5, 0.05]], wear: (w) => {
    const pins = [];
    for (const s of [-1, 1]) for (const k of [-1, 0, 1]) { pins.push(rbox(0.05, 0.012, 0.01, 0.004).translate(s * 0.08, k * 0.035, 0)); pins.push(rbox(0.012, 0.05, 0.01, 0.004).translate(k * 0.035, s * 0.08, 0)); }
    w.hand(1, mergeGeometries(pins), SLATE).position.set(0, 0.16, -0.02);
    w.hand(1, rbox(0.13, 0.13, 0.024, 0.012), P.chip).position.set(0, 0.16, -0.02);
  } },
  { id: 'chart', name: '차트 보드', tall: true, hold: [[0, 0], [1.2, -0.1]], wear: (w) => {
    w.hand(1, rbox(0.38, 0.28, 0.02, 0.01), P.chart).position.set(0.08, 0.24, -0.02);
  } },
  { id: 'ai', name: 'AI 홀로그램', hold: [[0, 0], [1.1, 0.1]], wear: (w) => {
    w.hand(1, coin(0.13, 0.008), P.ai).position.set(0.04, 0.3, -0.12);
    for (const [x, y] of [[0.22, 0.42], [0.25, 0.2], [-0.12, 0.48]]) w.hand(1, coin(0.05, 0.006), 0x9fdcfb).position.set(x, y, -0.1);
  } },
  { id: 'clapper', name: '슬레이트', hold: [[0, 0], [1.0, 0.3]], wear: (w) => {
    w.hand(1, rbox(0.34, 0.22, 0.03, 0.012).translate(-0.06, 0.0, -0.05), P.clapper);
    w.hand(1, rbox(0.34, 0.055, 0.03, 0.01).translate(0.17, 0.0, 0).rotateZ(0.28).translate(-0.23, 0.15, -0.05), P.clapper);
  } },
];

// 공식 이모티콘 이름을 딴 완성 스킨 (옷 + 머리 + 손 소품 묶음). 엄지척(최고)·카메라(감독의 삼각대)처럼 손 모양이나 큰 소도구가 필요한 건 빼고 다 옮김
export const SKINS = [
  { id: 'basic', name: '기본 티노', outfit: 'none', hat: 'none' },
  { id: 'varsity', name: '대학점퍼', outfit: 'varsity', hat: 'none', item: 'textbook' },
  { id: 'heart', name: '하트', outfit: 'none', hat: 'heart' },
  { id: 'cheer', name: '응원', outfit: 'none', hat: 'none', item: 'pompom' },
  { id: 'reading', name: '독서', outfit: 'none', hat: 'none', item: 'book' },
  { id: 'present', name: '발표', outfit: 'none', hat: 'none', item: 'paper' },
  { id: 'good', name: '좋아', outfit: 'none', hat: 'none', item: 'good' },
  { id: 'no', name: '안돼', outfit: 'none', hat: 'none', item: 'no' },
  { id: 'soccer', name: '축구', outfit: 'soccer', hat: 'none', item: 'soccerball' },
  { id: 'basketball', name: '농구', outfit: 'basketball', hat: 'none', item: 'basketball' },
  { id: 'baseball', name: '야구', outfit: 'baseball', hat: 'helmet', item: 'bat' },
  { id: 'polite', name: '공손', outfit: 'suit', hat: 'none' },
  { id: 'director', name: '감독', outfit: 'none', hat: 'none', item: 'clapper' },
  { id: 'climbing', name: '클라이밍', outfit: 'climbing', hat: 'none' },
  { id: 'marathon', name: '마라톤', outfit: 'marathon', hat: 'none' },
  { id: 'tennis', name: '테니스', outfit: 'tennis', hat: 'headband', item: 'racket' },
  { id: 'dance', name: '댄스', outfit: 'none', hat: 'phones' },
  { id: 'sleepy', name: '졸려', outfit: 'pajama', hat: 'nightcap' },
  { id: 'win', name: '우승', outfit: 'none', hat: 'heart', item: 'trophy' },
  { id: 'popcorn', name: '팝콘', outfit: 'none', hat: 'none', item: 'popcorn' },
  { id: 'study', name: '공부', outfit: 'none', hat: 'none', item: 'pencil' },
  { id: 'alba', name: '알바', outfit: 'apron', hat: 'alba', item: 'coffee' },
  // 학과(부)별 티노 (공식 홈페이지 tino_major1·2). 메카트로닉스공학부는 큰 로봇팔 장비가 주인공이라 뺌
  { id: 'm-computer', major: true, name: '컴퓨터공학부', outfit: 'none', hat: 'none', item: 'tablet' },
  { id: 'm-mdesign', major: true, name: '기계설계공학부', outfit: 'none', hat: 'none', item: 'caliper' },
  { id: 'm-game', major: true, name: '게임공학과', outfit: 'none', hat: 'none', face: 'vr', item: 'vrpads' },
  { id: 'm-electronic', major: true, name: '전자공학부', outfit: 'none', hat: 'none', face: 'glasses' },
  { id: 'm-mech', major: true, name: '기계공학과', outfit: 'none', hat: 'none', item: 'wrench' },
  { id: 'm-business', major: true, name: '경영학부', outfit: 'blacksuit', hat: 'none', item: 'chart' },
  { id: 'm-biochem', major: true, name: '생명화학공학과', outfit: 'labcoat', hat: 'none', item: 'flasks' },
  { id: 'm-material', major: true, name: '신소재공학과', outfit: 'labcoat', hat: 'none', item: 'microscope' },
  { id: 'm-design', major: true, name: '디자인공학부', outfit: 'none', hat: 'none', item: 'laptop' },
  { id: 'm-energy', major: true, name: '에너지·전기공학과', outfit: 'none', hat: 'none', item: 'bulb' },
  { id: 'm-nano', major: true, name: '나노반도체공학과', outfit: 'cleansuit', hat: 'hood', face: 'goggles', item: 'chip' },
  { id: 'm-ai', major: true, name: '인공지능학과', outfit: 'none', hat: 'none', item: 'ai' },
].map((s) => ({ face: 'none', item: 'none', ...s }));

// 미리보기 카메라를 위로 넓혀야 하는 모습인지
export const isTall = (look) => !!(HATS.find((h) => h.id === look?.hat)?.tall || ITEMS.find((i) => i.id === look?.item)?.tall);

// 티노에 옷·모자·얼굴 장식·소품 입히기 (이전 것은 벗기고 GPU 자원 해제). look = { outfit, hat, face, item }
export function dressTino(tino, look) {
  const u = tino.userData;
  for (const g of u.garments ?? []) {
    g.removeFromParent();
    g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.material.isMeshToonMaterial) o.material.dispose(); } });
  }
  u.garments = [];
  const outfit = OUTFITS.find((o) => o.id === look?.outfit) ?? OUTFITS[0];
  const hat = HATS.find((h) => h.id === look?.hat) ?? HATS[0];
  const face = FACES.find((f) => f.id === look?.face) ?? FACES[0];
  const item = ITEMS.find((i) => i.id === look?.item) ?? ITEMS[0];
  u.hold = item.hold ?? [[0, 0], [0, 0]];
  const w = wardrobe(u);
  outfit.wear?.(w);
  hat.wear?.(w);
  face.wear?.(w);
  item.wear?.(w);
  u.headSpike.visible = !hat.hideSpike;
  u.look = { outfit: outfit.id, hat: hat.id, face: face.id, item: item.id };
}
