// 사이 장면 「한 줄이 덱이 되기까지」 v5 (work/interlude.md)
// 한 공간, 끊김 없는 카메라. 스킬의 실제 단계와 파일을 그대로 따라간다:
//   init     검색창에 한 줄 → deck/brief.md · STATE.md
//   research 검색 결과 목록이 떨어지고, 결과가 웹 창으로 날아가 펼쳐진다. 창 사이 그물 위로 데이터 빛 → research/
//            창에서 글 조각이 뜯겨 AI 로 온다. 스캔 → 체크(흡수, evidence/*.json 하나씩) / 회색(바닥으로)
//   단어     흡수한 조각은 단어(배터리·냉각수·520 km…)로 흩어져 공간을 떠돌다
//   outline  → 다시 모여 outline.md 의 줄이 된다
//   assets   → 남은 단어가 차 표면으로 모이며 차체가 깎여 나온다(와이어 틀 → 초록 경계선이 지나간 자리만 실체) → assets/3d/
//   build    판(장)이 차 뒤로 서고 제목이 써진다 → slides/ · web/slides/
//   motion   키프레임 줄 위 재생 머리가 지나가며 차가 돌고 이름표가 붙는다
// 그림 품질: 실제 그림자(부드러운 PCF), 두께 있는 카드, 관성·되튐·스크롤 속도 기울임, 손떨림 카메라.
// 깊이와 공간감(v6, Igloo 실측 기준): 빛 효과는 넣지 않는다. 옅은 회청색 대기 + 심도 흐림 + 약한 비네트(forge-post.js),
//   카드는 주광을 등지면 조금 가라앉고, 카메라 앞을 스치는 흐린 창이 화면에 층을 만든다.
// 차: ev-anatomy 의 아이오닉 6 (CC BY 4.0) — 실내·배지 제거, 단순화, Draco 1.1MB, 무광 처리. 섹션이 가까워질 때 불러온다.
//
// mount(el) → { set(p), destroy() }
import * as THREE from 'three';
import { GLTFLoader } from '../deck/vendor/three/addons/GLTFLoader.js';
import { DRACOLoader } from '../deck/vendor/three/addons/DRACOLoader.js';
import { RoomEnvironment } from '../deck/vendor/three/addons/environments/RoomEnvironment.js';
import { createPost } from './forge-post.js';

const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const GREEN = new THREE.Color('#1B8A4E');
const GLOW = new THREE.Color('#2FBF6B');
const FOGC = new THREE.Color('#E6EBF0');
// 모든 카드가 함께 받는 주광 방향과 음영 세기(면의 방향이 읽히게)
const LIGHT = { uKey: { value: new THREE.Vector3(0.45, 0.62, 0.64).normalize() }, uShade: { value: 0 } };
const INK = '#191F28';
const IMGS = ['ev-2', 'ev-3', 'ev-4', 'ev-5', 'ev-6', 'ev-7', 'route-0', 'route-1', 'scene-0'];

/* ── 박자 (섹션 진행도 0~1) ── */
const T = {
  composer: [0.0, 0.012], ctype: [0.01, 0.042], send: 0.046, chip: [0.05, 0.06], fly: [0.062, 0.1],
  bar: [0.098, 0.108], type: [0.106, 0.124], enter: 0.128,
  results: [0.131, 0.148], launch: [0.146, 0.19], wave: [0.165, 0.23],
  collect: [0.23, 0.35],
  outline: [0.35, 0.47], dtitle: [0.362, 0.375], away: [0.47, 0.5],
  cage: [0.49, 0.52], scan: [0.52, 0.64],
  frame: [0.655, 0.675], holder: [0.668, 0.68], fitcar: [0.662, 0.705], grid: [0.69, 0.71], ltitle: [0.71, 0.727], lsub: [0.725, 0.738], lnum: [0.737, 0.755],
  lbul: [0.752, 0.78], guidesOut: [0.79, 0.82],
  board: [0.655, 0.69], tl: [0.83, 0.845], play: [0.845, 0.99],
};
const ROW_T = (i) => 0.377 + i * 0.018, ROW_D = 0.016;
const CAR_X0 = -2.8, CAR_X1 = 2.8;
export const BEATS = [0.1, 0.23, 0.35, 0.49, 0.655, 0.83];   // 글 박자 경계(main.js)

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const seg = (x, a, b) => clamp((x - a) / (b - a));
const sstep = (t) => t * t * (3 - 2 * t);
const s5 = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const outC = (t) => 1 - Math.pow(1 - t, 3);
const outBack = (t, c = 1.7) => 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
const bump = (x, a, b) => Math.sin(Math.PI * seg(x, a, b));
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const rr = (a, b) => a + (b - a) * rnd();
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const bez = (a, m, b, t, out = V(0, 0, 0)) => out.copy(a).multiplyScalar((1 - t) * (1 - t)).addScaledVector(m, 2 * (1 - t) * t).addScaledVector(b, t * t);
const noise1 = (t) => Math.sin(t * 1.3) * 0.5 + Math.sin(t * 2.7 + 1.3) * 0.3 + Math.sin(t * 5.1 + 2.1) * 0.2;

/* ───────── 캔버스 그림 ───────── */
const DPR = 2.5;
function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.ceil(w * DPR); c.height = Math.ceil(h * DPR); const x = c.getContext('2d'); x.scale(DPR, DPR); return [c, x]; }
function tex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function rrect(x, X, Y, W, H, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + W, Y, X + W, Y + H, r); x.arcTo(X + W, Y + H, X, Y + H, r); x.arcTo(X, Y + H, X, Y, r); x.arcTo(X, Y, X + W, Y, r); x.closePath(); }
const F = (w, s) => `${w} ${s}px Pretendard, "Apple SD Gothic Neo", sans-serif`;
const MONO = (w, s) => `${w} ${s}px ui-monospace, "SF Mono", Menlo, monospace`;
function paper(x, W, H, r = 14) { rrect(x, 1, 1, W - 2, H - 2, r); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 2; x.strokeStyle = '#D9DEE3'; x.stroke(); }
function bars(x, X, Y, W, n, gap = 14, h = 9, last = 0.6, col = '#DCE0E4') {
  for (let i = 0; i < n; i++) { x.fillStyle = col; rrect(x, X, Y + i * gap, W * (i === n - 1 ? last : 1 - (i % 3) * 0.08), h, h / 2); x.fill(); }
}
function textCanvas(str, { size = 64, weight = 700, color = INK, pad = 0.12 } = {}) {
  const m = document.createElement('canvas').getContext('2d'); m.font = F(weight, size);
  const w = Math.ceil(m.measureText(str).width * 0.97 + size * pad * 2), h = Math.ceil(size * 1.36);
  const [c, x] = canvas(w, h);
  x.font = F(weight, size); x.fillStyle = color; x.textBaseline = 'middle'; try { x.letterSpacing = `${-0.035 * size}px`; } catch { /* 없음 */ }
  x.fillText(str, size * pad, h / 2 + size * 0.04);
  return { c, w, h };
}
function searchBar() {
  const W = 720, H = 96, [c, x] = canvas(W, H);
  rrect(x, 2, 2, W - 4, H - 4, 46); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 2.5; x.strokeStyle = '#D1D6DB'; x.stroke();
  x.strokeStyle = '#6B7684'; x.lineWidth = 4; x.beginPath(); x.arc(52, 44, 14, 0, 7); x.stroke(); x.beginPath(); x.moveTo(62, 55); x.lineTo(74, 67); x.stroke();
  x.fillStyle = INK; rrect(x, W - 84, 20, 60, 56, 28); x.fill();
  x.strokeStyle = '#fff'; x.lineWidth = 4; x.beginPath(); x.moveTo(W - 64, 48); x.lineTo(W - 44, 48); x.moveTo(W - 52, 38); x.lineTo(W - 42, 48); x.lineTo(W - 52, 58); x.stroke();
  return { c, w: W, h: H };
}
function resultRow(title, domain, dot) {
  const W = 620, H = 74, [c, x] = canvas(W, H);
  x.fillStyle = dot; x.beginPath(); x.arc(26, 26, 11, 0, 7); x.fill();
  x.fillStyle = '#6B7684'; x.font = F(600, 15); x.fillText(domain, 46, 31);
  x.fillStyle = '#1A56C4'; x.font = F(700, 22); x.fillText(title, 14, 62);
  return { c, w: W, h: H };
}
function webCard(domain, title, im, kind = 0) {
  const W = 400, H = 290, [c, x] = canvas(W, H); paper(x, W, H, 16);
  x.fillStyle = '#F2F4F6'; rrect(x, 1, 1, W - 2, 38, 16); x.fill(); x.fillRect(1, 22, W - 2, 17);
  ['#FF6159', '#FFBD2E', '#28C941'].forEach((f, i) => { x.fillStyle = f; x.globalAlpha = 0.75; x.beginPath(); x.arc(20 + i * 15, 20, 5, 0, 7); x.fill(); x.globalAlpha = 1; });
  x.fillStyle = '#fff'; rrect(x, 72, 10, W - 90, 20, 10); x.fill();
  x.fillStyle = '#B0B8C1'; rrect(x, 82, 16, 7, 8, 2); x.fill();
  x.fillStyle = '#6B7684'; x.font = F(600, 12); x.fillText(domain, 96, 24.5);
  x.fillStyle = INK; x.font = F(700, 21); x.fillText(title, 22, 72);
  if (kind === 0 && im) { x.save(); rrect(x, 22, 90, 156, 100, 9); x.clip(); const iw = im.naturalWidth, ih = im.naturalHeight; x.drawImage(im, iw * 0.25, ih * 0.2, iw * 0.5, ih * 0.55, 22, 90, 156, 100); x.restore(); bars(x, 192, 94, W - 214, 5, 18, 8); }
  else if (kind === 1) { bars(x, 22, 92, W - 44, 3, 17, 8); x.fillStyle = '#F2F4F6'; rrect(x, 22, 146, W - 44, 54, 9); x.fill(); x.fillStyle = INK; x.font = F(700, 30); x.fillText('520 km', 36, 184); }
  else if (kind === 3) { for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) { x.fillStyle = r === 0 ? '#DCE0E4' : '#F2F4F6'; x.fillRect(22 + k * 89, 92 + r * 26, 85, 22); } }
  else bars(x, 22, 92, W - 44, 6, 17, 8);
  bars(x, 22, 212, W - 44, 4, 17, 8, 0.45);
  return { c, w: W, h: H };
}
function pdfCard(title, src) {
  const W = 270, H = 350, [c, x] = canvas(W, H);
  x.beginPath(); x.moveTo(1, 1); x.lineTo(W - 48, 1); x.lineTo(W - 1, 48); x.lineTo(W - 1, H - 1); x.lineTo(1, H - 1); x.closePath();
  x.fillStyle = '#fff'; x.fill(); x.lineWidth = 2; x.strokeStyle = '#D9DEE3'; x.stroke();
  x.fillStyle = '#EEF0F2'; x.beginPath(); x.moveTo(W - 48, 1); x.lineTo(W - 48, 48); x.lineTo(W - 1, 48); x.closePath(); x.fill(); x.stroke();
  x.fillStyle = '#D93A3A'; rrect(x, 22, 22, 42, 22, 5); x.fill(); x.fillStyle = '#fff'; x.font = F(700, 12); x.fillText('PDF', 30, 37.5);
  x.fillStyle = INK; x.font = F(700, 19); x.fillText(title, 22, 76);
  x.fillStyle = '#8B95A1'; x.font = F(600, 12); x.fillText(src, 22, 97);
  bars(x, 22, 116, W - 44, 4, 15, 7);
  for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) { x.fillStyle = r === 0 ? '#D1D6DB' : '#EEF0F2'; x.fillRect(22 + k * 76, 192 + r * 22, 72, 18); }
  bars(x, 22, 296, W - 44, 2, 15, 7, 0.4);
  return { c, w: W, h: H };
}
function statCard(label, value, unit, src) {
  const W = 300, H = 166, [c, x] = canvas(W, H); paper(x, W, H, 14);
  x.fillStyle = '#6B7684'; x.font = F(600, 15); x.fillText(label, 22, 36);
  x.fillStyle = INK; x.font = F(700, 56); try { x.letterSpacing = '-2px'; } catch { /* 없음 */ }
  x.fillText(value, 20, 104); const vw = x.measureText(value).width;
  try { x.letterSpacing = '0px'; } catch { /* 없음 */ }
  x.fillStyle = '#4E5968'; x.font = F(700, 22); x.fillText(unit, 30 + vw, 104);
  x.fillStyle = '#8B95A1'; x.font = F(600, 12); x.fillText(src, 22, 142);
  return { c, w: W, h: H };
}
function quoteCard(text, src) {
  const m = document.createElement('canvas').getContext('2d'); m.font = F(700, 18);
  const W = Math.ceil(m.measureText(text).width + 52), H = 112, [c, x] = canvas(W, H); paper(x, W, H, 12);
  x.fillStyle = 'rgba(47,191,107,.22)'; rrect(x, 16, 22, W - 32, 36, 6); x.fill();
  x.fillStyle = INK; x.font = F(700, 18); x.fillText(text, 26, 46);
  x.fillStyle = '#8B95A1'; x.font = F(600, 12); x.fillText(src, 22, 88);
  return { c, w: W, h: H };
}
const OUTLINE = ['전기차는 어떻게 움직이나', '바닥에 깔린 배터리 팩', '모터와 인버터', '열을 다루는 냉각 회로', '충전 18분의 비밀'];
function outlineCanvas() {
  const W = 520, H = 620, [c, x] = canvas(W, H); paper(x, W, H, 16);
  x.fillStyle = '#8B95A1'; x.font = MONO(600, 15); x.fillText('deck/outline.md', 30, 42);
  x.fillStyle = '#E5E8EB'; x.fillRect(30, 60, W - 60, 1.5);
  x.fillStyle = '#6B7684'; x.font = F(600, 15); x.fillText('10분 · 5장 · 근거 9개', 30, 136);
  OUTLINE.forEach((t, i) => { const y = 196 + i * 82; bars(x, 70, y + 16, W - 110, 2, 15, 7, 0.55, '#EEF0F2'); });
  return { c, w: W, h: H };
}
function composerCanvas() {
  const W = 780, H = 200, [c, x] = canvas(W, H);
  rrect(x, 2, 2, W - 4, H - 4, 26); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 2.5; x.strokeStyle = '#D1D6DB'; x.stroke();
  x.fillStyle = '#8B95A1'; x.font = F(600, 17); x.fillText('Claude Code', 30, 44);
  x.fillStyle = '#B0B8C1'; x.font = F(500, 17); x.fillText('+', 32, 170); x.fillText('Opus', 64, 170);
  x.fillStyle = INK; x.beginPath(); x.arc(W - 48, 156, 24, 0, 7); x.fill();
  x.strokeStyle = '#fff'; x.lineWidth = 3.5; x.lineCap = 'round'; x.beginPath(); x.moveTo(W - 48, 166); x.lineTo(W - 48, 146); x.moveTo(W - 57, 154); x.lineTo(W - 48, 145); x.lineTo(W - 39, 154); x.stroke();
  return { c, w: W, h: H };
}
function holderCanvas() {
  const W = 720, H = 460, [c, x] = canvas(W, H);
  x.setLineDash([14, 10]); x.lineWidth = 3; x.strokeStyle = '#2FBF6B'; rrect(x, 3, 3, W - 6, H - 6, 14); x.stroke();
  x.setLineDash([]); x.fillStyle = 'rgba(47,191,107,.06)'; rrect(x, 3, 3, W - 6, H - 6, 14); x.fill();
  x.fillStyle = '#1B8A4E'; x.font = MONO(600, 22); x.fillText('3D · ioniq6.glb', 24, 42);
  return { c, w: W, h: H };
}
function boardCanvas() {
  const W = 1600, H = 900, [c, x] = canvas(W, H);
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#8B95A1'; x.font = F(600, 24); x.fillText('01 · 구조', 72, 820);
  x.fillStyle = '#B0B8C1'; x.fillText('출처 · 제조사 제원표 · 환경부 인증', W - 470, 820);
  return { c, w: W, h: H };
}
function timelineCanvas() {
  const W = 900, H = 90, [c, x] = canvas(W, H);
  x.fillStyle = '#8B95A1'; x.font = MONO(600, 16); x.fillText('motion', 0, 22);
  x.fillStyle = '#D1D6DB'; x.fillRect(0, 54, W, 3);
  return { c, w: W, h: H };
}
const CODE = [
  ['c', '// assets/3d/ioniq6.js'],
  ['k', "const car = await load('ioniq6.glb')"],
  ['k', "car.body.material = matte('#E8EBEE')"],
  ['k', 'car.wheels.forEach((w) => w.spin(speed))'],
  ['k', 'const pack = cells(12, 8)'],
  ['k', 'pack.position.y = 0.32'],
  ['k', 'scene.add(car, pack)'],
  ['k', "explode(car, { steps: 9 })"],
  ['k', "export default car"],
];
function codeCanvas() {
  const W = 640, H = 420, [c, x] = canvas(W, H);
  rrect(x, 1, 1, W - 2, H - 2, 16); x.fillStyle = '#191F28'; x.fill();
  ['#FF6159', '#FFBD2E', '#28C941'].forEach((f, i) => { x.fillStyle = f; x.beginPath(); x.arc(24 + i * 16, 24, 5.5, 0, 7); x.fill(); });
  x.fillStyle = '#8B95A1'; x.font = MONO(600, 14); x.fillText('ioniq6.js', 92, 29);
  CODE.forEach(([k, t], i) => {
    const y = 84 + i * 36;
    x.fillStyle = '#4E5968'; x.font = MONO(500, 16); x.fillText(String(i + 1).padStart(2, ' '), 22, y);
    x.font = MONO(600, 18);
    if (k === 'c') { x.fillStyle = '#6B7684'; x.fillText(t, 62, y); return; }
    // 아주 단순한 강조: 키워드 초록, 문자열 옅은 초록, 나머지 흰색
    let xx = 62;
    t.split(/('[^']*')/).forEach((part) => {
      if (/^'/.test(part)) { x.fillStyle = '#9FE3B8'; x.fillText(part, xx, y); xx += x.measureText(part).width; return; }
      part.split(/(\b(?:const|await|export|default)\b)/).forEach((q) => {
        x.fillStyle = /^(const|await|export|default)$/.test(q) ? '#2FBF6B' : '#E9ECEF'; x.fillText(q, xx, y); xx += x.measureText(q).width;
      });
    });
  });
  return { c, w: W, h: H };
}
function labelCanvas(t) {
  const m = document.createElement('canvas').getContext('2d'); m.font = F(700, 30);
  const W = Math.ceil(m.measureText(t).width + 40), H = 50, [c, x] = canvas(W, H);
  x.fillStyle = '#1B8A4E'; x.beginPath(); x.arc(10, 25, 7, 0, 7); x.fill();
  x.fillStyle = INK; x.font = F(700, 30); x.fillText(t, 26, 36);
  return { c, w: W, h: H };
}
function portalCanvas() {
  const W = 1600, H = 1000, [c, x] = canvas(W, H);
  x.lineWidth = 6; x.strokeStyle = '#191F28'; rrect(x, 3, 3, W - 6, H - 6, 26); x.stroke();
  x.fillStyle = '#F2F4F6'; x.save(); rrect(x, 3, 3, W - 6, 120, 26); x.clip(); x.fillRect(0, 0, W, 123); x.restore();
  x.fillStyle = '#191F28'; x.fillRect(3, 120, W - 6, 4);
  ['#FF6159', '#FFBD2E', '#28C941'].forEach((f, i) => { x.fillStyle = f; x.beginPath(); x.arc(46 + i * 34, 40, 11, 0, 7); x.fill(); });
  // 탭
  x.fillStyle = '#fff'; rrect(x, 170, 14, 330, 46, 12); x.fill(); x.fillStyle = INK; x.font = F(700, 22); x.fillText('전기차 구조 - 검색', 196, 45);
  x.fillStyle = '#8B95A1'; x.font = F(600, 22); x.fillText('새 탭', 540, 45); x.fillText('＋', 640, 45);
  // 주소창
  x.fillStyle = '#fff'; rrect(x, 40, 70, W - 80, 40, 20); x.fill();
  x.fillStyle = '#1B8A4E'; x.font = MONO(700, 22); x.fillText('https://', 66, 97);
  x.fillStyle = INK; x.font = MONO(600, 22); x.fillText('search.web/?q=전기차+구조', 170, 97);
  return { c, w: W, h: H };
}
const ICONS = ['link', 'wifi', 'cursor', '@', '#', 'www', 'https://', 'play', 'heart', 'chat', 'spin', '</>', '404', 'down', 'img', 'bell'];
function iconAtlas() {
  const C = 4, CS = 160, [c, x] = canvas(C * CS, C * CS);
  ICONS.forEach((k, i) => {
    const ox = (i % C) * CS, oy = Math.floor(i / C) * CS, cx = ox + CS / 2, cy = oy + CS / 2;
    x.save(); x.strokeStyle = INK; x.fillStyle = INK; x.lineWidth = 9; x.lineCap = 'round'; x.lineJoin = 'round';
    const green = i % 4 === 1; if (green) { x.strokeStyle = '#1B8A4E'; x.fillStyle = '#1B8A4E'; }
    const T2 = (t, s) => { x.font = F(800, s); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, cx, cy + 4); };
    if (k === 'link') { rrect(x, cx - 52, cy - 22, 60, 44, 22); x.stroke(); rrect(x, cx - 8, cy - 22, 60, 44, 22); x.stroke(); }
    else if (k === 'wifi') { [44, 30, 16].forEach((r) => { x.beginPath(); x.arc(cx, cy + 30, r, Math.PI * 1.2, Math.PI * 1.8); x.stroke(); }); x.beginPath(); x.arc(cx, cy + 30, 6, 0, 7); x.fill(); }
    else if (k === 'cursor') { x.beginPath(); x.moveTo(cx - 26, cy - 44); x.lineTo(cx - 26, cy + 30); x.lineTo(cx - 6, cy + 12); x.lineTo(cx + 10, cy + 44); x.lineTo(cx + 22, cy + 38); x.lineTo(cx + 6, cy + 6); x.lineTo(cx + 32, cy + 4); x.closePath(); x.fill(); }
    else if (k === 'play') { rrect(x, cx - 56, cy - 38, 112, 76, 18); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(cx - 14, cy - 20); x.lineTo(cx + 22, cy); x.lineTo(cx - 14, cy + 20); x.closePath(); x.fill(); }
    else if (k === 'heart') { x.beginPath(); x.moveTo(cx, cy + 40); x.bezierCurveTo(cx - 70, cy - 4, cx - 30, cy - 56, cx, cy - 20); x.bezierCurveTo(cx + 30, cy - 56, cx + 70, cy - 4, cx, cy + 40); x.fill(); }
    else if (k === 'chat') { rrect(x, cx - 52, cy - 38, 104, 66, 18); x.stroke(); x.beginPath(); x.moveTo(cx - 24, cy + 28); x.lineTo(cx - 34, cy + 46); x.lineTo(cx - 4, cy + 28); x.stroke(); }
    else if (k === 'spin') { x.lineWidth = 11; x.beginPath(); x.arc(cx, cy, 36, 0, Math.PI * 1.5); x.stroke(); }
    else if (k === 'down') { x.beginPath(); x.moveTo(cx, cy - 40); x.lineTo(cx, cy + 20); x.moveTo(cx - 24, cy - 2); x.lineTo(cx, cy + 22); x.lineTo(cx + 24, cy - 2); x.moveTo(cx - 40, cy + 40); x.lineTo(cx + 40, cy + 40); x.stroke(); }
    else if (k === 'img') { rrect(x, cx - 50, cy - 38, 100, 76, 10); x.stroke(); x.beginPath(); x.moveTo(cx - 40, cy + 28); x.lineTo(cx - 10, cy - 6); x.lineTo(cx + 10, cy + 12); x.lineTo(cx + 22, cy); x.lineTo(cx + 40, cy + 28); x.stroke(); x.beginPath(); x.arc(cx + 22, cy - 18, 8, 0, 7); x.fill(); }
    else if (k === 'bell') { x.beginPath(); x.moveTo(cx - 34, cy + 22); x.quadraticCurveTo(cx - 30, cy - 40, cx, cy - 40); x.quadraticCurveTo(cx + 30, cy - 40, cx + 34, cy + 22); x.closePath(); x.stroke(); x.beginPath(); x.arc(cx, cy + 34, 8, 0, 7); x.fill(); }
    else T2(k, k.length > 3 ? (k.length > 5 ? 34 : 50) : 84);
    x.restore();
  });
  return { c, C };
}
function replyCanvas() {
  const W = 760, H = 84, [c, x] = canvas(W, H);
  x.fillStyle = '#8B95A1'; x.font = F(600, 16); x.fillText('Claude', 6, 20);
  rrect(x, 2, 32, W - 4, 48, 24); x.fillStyle = '#F2F4F6'; x.fill();
  x.strokeStyle = '#1B8A4E'; x.lineWidth = 4; x.lineCap = 'round'; x.beginPath(); x.arc(32, 56, 10, 0, Math.PI * 1.5); x.stroke();
  x.fillStyle = INK; x.font = F(700, 21); x.fillText('웹 검색', 56, 63);
  x.fillStyle = '#6B7684'; x.font = F(600, 21); x.fillText('전기차 구조 발표 · 자료 찾는 중', 140, 63);
  return { c, w: W, h: H };
}
function badgeCanvas() {
  const S = 96, [c, x] = canvas(S, S);
  x.fillStyle = '#1B8A4E'; x.beginPath(); x.arc(S / 2, S / 2, S / 2 - 6, 0, 7); x.fill();
  x.strokeStyle = '#fff'; x.lineWidth = 9; x.lineCap = 'round'; x.lineJoin = 'round';
  x.beginPath(); x.moveTo(S * 0.3, S * 0.52); x.lineTo(S * 0.44, S * 0.66); x.lineTo(S * 0.71, S * 0.37); x.stroke();
  return c;
}
function radial(size, stops) {
  const [c, x] = canvas(size, size), g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([o, col]) => g.addColorStop(o, col)); x.fillStyle = g; x.fillRect(0, 0, size, size); return c;
}
function softShadow(k = 0.34) {
  const W = 256, H = 128, [c, x] = canvas(W, H);
  const g = x.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2);
  g.addColorStop(0, `rgba(25,31,40,${k})`); g.addColorStop(0.5, `rgba(25,31,40,${k * 0.4})`); g.addColorStop(1, 'rgba(25,31,40,0)');
  x.save(); x.scale(1, H / W); x.fillStyle = g; x.fillRect(0, 0, W, W); x.restore(); return c;
}
function ringCanvas() {
  const S = 512, [c, x] = canvas(S, S);
  for (const [r, a, w] of [[0.47, 0.95, 4], [0.445, 0.35, 10], [0.41, 0.12, 20]]) { x.strokeStyle = `rgba(47,191,107,${a})`; x.lineWidth = w; x.beginPath(); x.arc(S / 2, S / 2, S * r, 0, 7); x.stroke(); }
  return c;
}
// 단어 아틀라스: 한 칸에 단어 하나(가운데 정렬), 칸마다 실제 글자 폭 비율을 기록
const WORDS = ['배터리', '셀', '모터', '인버터', '냉각수', '열관리', '충전', '800V', '520 km', '주행거리', '차체', '섀시', '회생 제동', '감속기', '전비', '공기저항',
  '0.21 Cd', '84 kWh', '플랫폼', 'E-GMP', '효율', '출력', '토크', '휠', '충전구', '급속 충전', '18분', 'BMS', '팩', '모듈', '히트펌프', '경량화',
  '알루미늄', '안전', '구조', '270 Wh/kg', '99%', '냉각 판', '바닥', '전기차'];
function wordAtlas() {
  const C = 8, R = 5, CW = 256, CH = 64, [c, x] = canvas(C * CW, R * CH);
  const rects = [];
  x.textBaseline = 'middle'; x.textAlign = 'center';
  WORDS.forEach((w, i) => {
    const cx = (i % C) * CW, cy = Math.floor(i / C) * CH;
    x.font = F(700, 38); const tw = Math.min(CW - 8, x.measureText(w).width + 10);
    x.fillStyle = INK; x.fillText(w, cx + CW / 2, cy + CH / 2 + 2, CW - 10);
    rects.push({ u: (cx + (CW - tw) / 2) / (C * CW), v: 1 - (cy + CH) / (R * CH), du: tw / (C * CW), dv: CH / (R * CH), aspect: tw / CH });
  });
  return { c, rects };
}

/* ───────── 재질 ───────── */
const OUT = '\n#include <colorspace_fragment>\n';
const cardVS = `
  varying vec2 vUv; varying float vDepth; varying vec3 vN;
  void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
    vec4 mv = viewMatrix * w; vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`;
const cardFS = `
  uniform sampler2D map; uniform float uOpacity; uniform vec3 uG; uniform vec3 uGlow; uniform vec3 uFogC;
  uniform float uClip; uniform float uClipY; uniform vec2 uFog; uniform float uFade; uniform float uScan; uniform float uRim; uniform float uFlash;
  uniform vec3 uKey; uniform float uShade;
  varying vec2 vUv; varying float vDepth; varying vec3 vN;
  void main() {
    if (vUv.x > uClip || 1.0 - vUv.y > uClipY) discard;
    vec4 c = texture2D(map, vUv);
    // 주광을 등진 면은 회청색으로 조금 가라앉는다(면의 방향 = 깊이 단서)
    c.rgb *= mix(vec3(1.0), mix(vec3(0.87, 0.895, 0.925), vec3(1.0), dot(normalize(vN), uKey) * 0.5 + 0.5), uShade);
    float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
    c.rgb = mix(c.rgb, vec3(mix(l, 0.92, 0.6)), uFade);
    if (uScan > 0.0 && uScan < 1.0) {
      float y = 1.0 - uScan; float d = vUv.y - y;
      c.rgb = mix(c.rgb, uGlow, exp(-d * d * 700.0) * 0.9 * c.a);
      c.rgb = mix(c.rgb, uG, step(y, vUv.y) * 0.07 * c.a);
    }
    if (uClipY < 1.0) { float d = (1.0 - vUv.y) - uClipY; c.rgb = mix(c.rgb, uGlow, exp(-d * d * 4000.0) * 0.8 * c.a); }
    vec2 e = min(vUv, 1.0 - vUv); float rim = 1.0 - smoothstep(0.0, 0.022, min(e.x, e.y * 1.25));
    c.rgb = mix(c.rgb, uG, rim * max(uRim, uFlash) * c.a);
    c.rgb = mix(c.rgb, uGlow, uFlash * 0.14 * c.a);
    float fog = smoothstep(uFog.x, uFog.y, vDepth) * 0.7;
    c.rgb = mix(c.rgb, uFogC, fog);
    c.a *= uOpacity;
    if (c.a < 0.004) discard;
    gl_FragColor = c;
    ${OUT}
  }`;
function cardMat(map, o = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, uKey: LIGHT.uKey, uShade: LIGHT.uShade, uOpacity: { value: o.opacity ?? 1 }, uG: { value: GREEN.clone() }, uGlow: { value: GLOW.clone() }, uFogC: { value: FOGC.clone() },
      uClip: { value: 1.01 }, uClipY: { value: 1.01 }, uFog: { value: new THREE.Vector2(...(o.fog || [22, 60])) }, uFade: { value: 0 }, uScan: { value: 0 }, uRim: { value: 0 }, uFlash: { value: 0 } },
    vertexShader: cardVS, fragmentShader: cardFS, transparent: true, depthWrite: o.depthWrite ?? true, side: THREE.FrontSide,
  });
}
// 카드: 앞면(그림) + 옆·뒷면(얇은 판 두께) — 빛과 그림자를 받는다
const sideMat = new THREE.MeshStandardMaterial({ color: 0xE3E7EB, roughness: 0.8, metalness: 0, transparent: true });
function plane(cv, h, o = {}) {
  const src = cv.c || cv, w = h * (cv.w || src.width) / (cv.h || src.height), d = o.depth ?? 0.022;
  const g = new THREE.Group();
  const front = new THREE.Mesh(new THREE.PlaneGeometry(w, h), cardMat(tex(src), o));
  front.position.z = d / 2 + 0.0005; front.castShadow = o.shadow ?? true;
  g.add(front);
  let body = null;
  if (d > 0) {
    body = new THREE.Mesh(new THREE.BoxGeometry(w * 0.985, h * 0.985, d), sideMat.clone());
    body.castShadow = false; g.add(body);
  }
  g.userData = { w, h, front, body, mu: front.material.uniforms };
  return g;
}
const setOpacity = (g, a) => { g.userData.mu.uOpacity.value = a; if (g.userData.body) { g.userData.body.material.opacity = a; g.userData.body.visible = a > 0.98; } g.visible = a > 0.003; };

const ribVS = `attribute float aT; attribute float aS; varying float vT; varying float vS;
  void main(){ vT = aT; vS = aS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const ribFS = `uniform vec3 uC; uniform vec3 uCore; uniform float uA; uniform float uBeam; uniform float uPulse;
  varying float vT; varying float vS;
  void main(){
    float across = 1.0 - vS * vS;
    float pk = exp(-pow((vT - uPulse) * 8.0, 2.0));
    float along = uBeam > 0.5 ? (0.4 + 0.6 * pk) : pow(1.0 - vT, 1.5);
    float a = across * along * uA;
    if (a < 0.004) discard;
    gl_FragColor = vec4(mix(uC, uCore, pow(across, 5.0) * (uBeam > 0.5 ? pk : 1.0 - vT)), a);
    ${OUT}
  }`;
function ribbon(N, width, beam = false) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3));
  g.setAttribute('aT', new THREE.BufferAttribute(Float32Array.from({ length: N * 2 }, (_, i) => Math.floor(i / 2) / (N - 1)), 1));
  g.setAttribute('aS', new THREE.BufferAttribute(Float32Array.from({ length: N * 2 }, (_, i) => (i % 2 ? 1 : -1)), 1));
  const idx = []; for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { uC: { value: GLOW.clone() }, uCore: { value: new THREE.Color('#F2FFF6') }, uA: { value: 1 }, uBeam: { value: beam ? 1 : 0 }, uPulse: { value: 0.5 } },
    vertexShader: ribVS, fragmentShader: ribFS, transparent: true, depthWrite: true, side: THREE.DoubleSide,
  }));
  m.frustumCulled = false; m.renderOrder = 20;
  const pts = Array.from({ length: N }, () => new THREE.Vector3());
  const t = new THREE.Vector3(), v = new THREE.Vector3(), s = new THREE.Vector3();
  return {
    mesh: m, pts,
    update(cam, wFn) {
      const a = g.attributes.position;
      for (let i = 0; i < N; i++) {
        const p = pts[i];
        t.subVectors(pts[Math.max(0, i - 1)], pts[Math.min(N - 1, i + 1)]);
        if (t.lengthSq() < 1e-10) t.set(1, 0, 0);
        v.subVectors(cam.position, p);
        s.crossVectors(t, v).normalize().multiplyScalar(wFn ? wFn(i / (N - 1)) * width : width);
        a.setXYZ(i * 2, p.x - s.x, p.y - s.y, p.z - s.z); a.setXYZ(i * 2 + 1, p.x + s.x, p.y + s.y, p.z + s.z);
      }
      a.needsUpdate = true;
    },
  };
}

/* ───────── 배경 ───────── */
function sky() {
  return new THREE.Mesh(new THREE.SphereGeometry(180, 48, 24), new THREE.ShaderMaterial({
    uniforms: { uL: { value: new THREE.Vector3(0.32, 0.5, -0.8).normalize() }, uDeep: { value: 0 }, uClean: { value: 0 }, uT: { value: 0 },
      uHi: { value: new THREE.Color('#FFFFFF') }, uLo: { value: new THREE.Color('#DCE2E9') }, uHor: { value: FOGC.clone() } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uL; uniform float uDeep; uniform float uClean; uniform float uT; uniform vec3 uHi; uniform vec3 uLo; uniform vec3 uHor; varying vec3 vP;
      float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
      float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * n3(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
      void main(){
        vec3 d = normalize(vP); float k = dot(d, uL);
        float haze = fbm(d * 2.6 + vec3(uT * 0.012, 0.0, uT * 0.008));
        float v = clamp(smoothstep(-0.75, 0.95, k) * 0.78 + (haze - 0.5) * 0.3, 0.0, 1.0);   // 한쪽이 조금 더 밝은 대기 + 느린 안개 결
        vec3 c = mix(uLo, uHi, v);
        c = mix(c, uHor, uClean * smoothstep(0.16, 0.0, abs(d.y)) * 0.55);   // 스튜디오로 돌아오면 지평선 띠
        c = mix(uHi, c, uDeep);
        gl_FragColor = vec4(c, 1.0); ${OUT} }`,
    side: THREE.BackSide, depthWrite: false,
  }));
}
function floorGrid() {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(360, 360), new THREE.ShaderMaterial({
    uniforms: { uFogC: { value: FOGC.clone() }, uHiK: { value: 0 }, uClean: { value: 0 }, uFloorA: { value: 0 }, uDeep: { value: 0 } },
    vertexShader: `varying vec3 vW; varying float vD; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW=w.xyz; vec4 mv=viewMatrix*w; vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uFogC; uniform float uHiK; uniform float uClean; uniform float uFloorA; uniform float uDeep; varying vec3 vW; varying float vD;
      float grid(vec2 p, float s, float w){ vec2 q = p/s; vec2 g = abs(fract(q - 0.5) - 0.5) / (fwidth(q) * w); return 1.0 - min(min(g.x, g.y), 1.0); }
      void main(){
        float a = grid(vW.xz, 1.0, 1.0) * 0.45 + grid(vW.xz, 5.0, 1.4) * 0.55;
        float near = 1.0 - smoothstep(4.0, 90.0, vD);
        vec3 line = vec3(0.70, 0.73, 0.77);
        float hi = exp(-dot(vW.xz, vW.xz) * 0.06) * uHiK;
        line = mix(line, vec3(0.06, 0.45, 0.2), hi);
        float pool = exp(-dot(vW.xz * vec2(0.16, 0.2), vW.xz * vec2(0.16, 0.2)));           // 주광이 떨어지는 자리
        vec3 base = mix(vec3(1.0), mix(vec3(0.83, 0.86, 0.9), vec3(1.04), pool), uDeep);
        vec3 c = mix(base, line * base, a * near * (0.8 + hi) * (1.0 - 0.6 * uClean) * (1.0 - uClean * smoothstep(8.0, 30.0, vD)));
        c = mix(c, uFogC, smoothstep(14.0, 110.0, vD));
        gl_FragColor = vec4(c, uFloorA); ${OUT} }`,
    transparent: true, depthWrite: false,
  }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = -10; return m;
}
function dust(n) {
  const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), s = new Float32Array(n);
  for (let i = 0; i < n; i++) { const u = rr(-1, 1), t = rr(0, 6.283), r = rr(5, 42), q = Math.sqrt(1 - u * u); p[i * 3] = Math.cos(t) * q * r; p[i * 3 + 1] = u * r + 2.2; p[i * 3 + 2] = Math.sin(t) * q * r; s[i] = rr(0.5, 1.6); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uPR: { value: 1 }, uC: { value: new THREE.Color('#9AA4AE') } },
    vertexShader: `attribute float aS; uniform float uT; uniform float uPR; varying float vA;
      void main(){ vec3 p = position; p.y += sin(uT * 0.3 + p.x * 0.7) * 0.25; p.x += sin(uT * 0.2 + p.z) * 0.3;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = aS * uPR * 26.0 / -mv.z; vA = smoothstep(60.0, 8.0, -mv.z) * smoothstep(0.5, 2.5, -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uC; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.15, d) * vA * 0.55; if (a < 0.01) discard; gl_FragColor = vec4(uC, a); ${OUT} }`,
    transparent: true, depthWrite: false,
  }));
  m.frustumCulled = false; return m;
}
// 단어 떼: 카메라를 향한 판 N개(인스턴스). 위치·크기·투명도·색은 매 프레임 CPU 에서 넣는다
function wordSwarm(N, atlasTex, rects) {
  const base = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
  const P = new Float32Array(N * 3), S = new Float32Array(N * 2), R = new Float32Array(N * 4), A = new Float32Array(N), G = new Float32Array(N);
  g.setAttribute('aP', new THREE.InstancedBufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aS', new THREE.InstancedBufferAttribute(S, 2).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aR', new THREE.InstancedBufferAttribute(R, 4));
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 1).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aG', new THREE.InstancedBufferAttribute(G, 1).setUsage(THREE.DynamicDrawUsage));
  g.instanceCount = N;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { map: { value: atlasTex }, uGlow: { value: GLOW.clone() }, uFogC: { value: FOGC.clone() } },
    vertexShader: `attribute vec3 aP; attribute vec2 aS; attribute vec4 aR; attribute float aA; attribute float aG;
      varying vec2 vUv; varying float vA; varying float vG; varying float vD;
      void main(){
        vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 p = aP + r * position.x * aS.x + u * position.y * aS.y;
        vUv = aR.xy + uv * aR.zw; vA = aA; vG = aG;
        vec4 mv = viewMatrix * vec4(p, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 uGlow; uniform vec3 uFogC; varying vec2 vUv; varying float vA; varying float vG; varying float vD;
      void main(){ vec4 c = texture2D(map, vUv); c.rgb = mix(c.rgb, uGlow, vG); c.a *= vA; c.rgb = mix(c.rgb, uFogC, smoothstep(20.0, 60.0, vD) * 0.8); if (c.a < 0.02) discard; gl_FragColor = c; ${OUT} }`,
    transparent: true, depthWrite: true,
  }));
  m.frustumCulled = false; m.renderOrder = 15;
  return { mesh: m, P, S, R, A, G, g };
}

/* ═════════════════════════════════════════════ */
export function mount(el) {
  const cv = document.createElement('canvas'); cv.className = 'fg-cv'; el.prepend(cv);
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: false, powerPreference: 'high-performance' }); }
  catch { cv.remove(); el.classList.add('fg-nogl'); return { set() {}, destroy() {} }; }
  const PR = Math.max(1, Math.min(devicePixelRatio || 1, 2));   // 화면을 축소해 봐도(배율 1 미만) 장면이 뭉개지지 않게
  renderer.setPixelRatio(PR); renderer.setClearColor(0xffffff, 1);
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
  // 후처리(심도 · 블룸 · 광선 · 비네트). 실수 렌더 타깃을 못 쓰는 기기는 예전처럼 바로 그린다
  let post = null;
  if (!/[?&]fgpost=0/.test(location.search)) { try { post = createPost(renderer); renderer.toneMapping = THREE.NoToneMapping; } catch { post = null; } }
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(FOGC, 30, 170);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const sun = new THREE.DirectionalLight(0xffffff, post ? 1.75 : 1.5); sun.position.set(7, 14, 9); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 50 });
  sun.shadow.radius = 6; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(0xffffff, post ? 0xC4CCD6 : 0xE6E9ED, post ? 0.42 : 0.6));
  const rim = new THREE.DirectionalLight(0xF2F6FF, 1.1); rim.position.set(-8, 6, -7); scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffffff, post ? 0.25 : 0.45); fill.position.set(-4, 3, 9); scene.add(fill);

  const cam = new THREE.PerspectiveCamera(34, 1, 0.1, 400);
  const img = {};
  const loadImg = (n) => new Promise((res) => { const i = new Image(); i.decoding = 'async'; i.onload = () => res(i); i.onerror = () => res(null); i.src = new URL(`../assets/hero/slides/${n}.webp`, import.meta.url).href; });

  const state = { target: 0, p: 0, prevP: 0, vel: 0, mx: 0, my: 0, tmx: 0, tmy: 0, t: 0, on: false, ready: false };
  const W0 = { pages: [], snips: [], rings: [], rows: [] }, car = { ready: false };
  const ai = {}, beams = [];
  let badgeTex, shadowTex, floor, dustPts, swarm, wordsSt;
  const focusPt = V(0, 2.2, 9), fwd = V(0, 0, -1), fx = { focus: 5, far: 1, near: 1, ca: 0, vig: 0, t: 0 };
  const ORIGIN = V(0, 2.2, -0.2);
  const OUTLINE_POS = V(1.0, 2.0, 0.4), OUTLINE_AWAY = V(-4.6, 2.4, -3.2);

  /* ── 파일 나무(DOM): 단계가 남기는 파일이 생기는 순간 초록으로 ── */
  const TREE = [
    ['deck/', -1, 0], ['brief.md', 0.058, 1], ['STATE.md', 0.064, 1], ['research/', 0.13, 1], ['ev-구조.md', 0.2, 2], ['evidence/', 0.23, 1],
    ['range.json', null, 2], ['battery.json', null, 2], ['thermal.json', null, 2], ['inverter.json', null, 2],
    ['outline.md', 0.36, 1], ['assets/3d/', 0.49, 1], ['ioniq6.glb', 0.63, 2], ['slides/', 0.655, 1], ['01-구조.md', 0.7, 2], ['web/slides/', 0.78, 1], ['01-구조.html', 0.83, 2],
  ];
  const treeEl = document.createElement('ol'); treeEl.className = 'fg-tree'; treeEl.setAttribute('aria-label', '스킬이 만드는 파일');
  treeEl.innerHTML = TREE.map(([n, , d]) => `<li style="--d:${d}"><span>${n}</span></li>`).join('');
  const SHOW_TREE = false;   // 왼쪽 파일 나무는 보이지 않게(장면에 집중). 켜려면 true
  if (SHOW_TREE) el.append(treeEl);
  const treeLis = SHOW_TREE ? [...treeEl.children] : [];

  function build() {
    seed = 11;
    badgeTex = tex(badgeCanvas()); shadowTex = tex(softShadow());
    W0.sky = sky(); scene.add(W0.sky); floor = floorGrid(); scene.add(floor);
    const sf = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.ShadowMaterial({ color: 0x19202A, opacity: 0.16 }));
    sf.material.opacity = post ? 0.3 : 0.16; sf.rotation.x = -Math.PI / 2; sf.position.y = 0.002; sf.receiveShadow = true; sf.renderOrder = -9; scene.add(sf); W0.sf = sf;
    dustPts = dust(520); scene.add(dustPts);
    const im = (n) => img[n] || null;

    // ── Claude 입력창: 사용자가 한 줄을 보낸다 ──
    const cmp = plane(composerCanvas(), 0.78, { depth: 0.035 }); cmp.position.set(0, 2.2, 9); scene.add(cmp); W0.cmp = cmp;
    const cq = plane(textCanvas('/tuk-ppt 전기차 구조 발표, 10분', { size: 88, weight: 600 }), 0.2, { depth: 0, shadow: false });
    cq.position.set(-cmp.userData.w / 2 + 0.12 + cq.userData.w / 2, 0.05, 0.03); cmp.add(cq); W0.cq = cq;
    // ── 코드 세상: 차 둘레에 흘러내리는 코드(흰 바탕에 맞춘 옅은 회색 + 초록 머리) ──
    {
      const cvR = document.createElement('canvas'); cvR.width = 2048; cvR.height = 1024;
      const cx = cvR.getContext('2d'); cx.font = '600 15px ui-monospace, "SF Mono", Menlo, monospace'; cx.textBaseline = 'top';
      const CH = 'constletasyncawait=>{}()[];.=+*/<>01mesh.glbloadscene.addmatrixuvnormalvertexshaderdraw';
      const cols = Array.from({ length: 380 }, (_, i) => ({ x: (i % 190) * 10.78, y: rr(-1024, 1024), sp: rr(150, 420), L: 0, ry: -99 }));
      const rt = new THREE.CanvasTexture(cvR); rt.colorSpace = THREE.SRGBColorSpace; rt.wrapS = THREE.RepeatWrapping; rt.repeat.set(-3, 1);   // 원통 안쪽에서 보므로 좌우를 뒤집어 글자가 바로 읽히게
      // 원통 두 겹(가까운 겹은 또렷하고 성기게, 먼 겹은 옅게). 위아래 가장자리와 먼 쪽은 대기색으로 녹아 공간 안에 있게 한다
      const rainMat = (rep, a, fade) => new THREE.ShaderMaterial({
        uniforms: { map: { value: rt }, uA: { value: 0 }, uRep: { value: rep }, uK: { value: a }, uFade: { value: fade }, uFogC: { value: FOGC.clone() } },
        vertexShader: 'uniform float uRep; varying vec2 vUv; varying float vY; varying float vD; void main(){ vUv = vec2(-uv.x * uRep, uv.y); vY = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
        fragmentShader: `uniform sampler2D map; uniform float uA; uniform float uK; uniform float uFade; uniform vec3 uFogC; varying vec2 vUv; varying float vY; varying float vD;
          void main(){ vec4 c = texture2D(map, vUv); float edge = smoothstep(0.1, 0.34, vY) * smoothstep(1.0, 0.55, vY);   // 바닥에서 솟아 위로 사라진다
            c.rgb = mix(c.rgb, uFogC, uFade); c.a *= uA * uK * edge * smoothstep(44.0, 14.0, vD); if (c.a < 0.004) discard; gl_FragColor = c; ${OUT} }`,
        transparent: true, side: THREE.BackSide, depthWrite: false,
      });
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 9.5, 12, 96, 1, true), rainMat(2, 0.9, 0.1));
      cyl.position.set(0, 4.8, -0.6); cyl.renderOrder = -6; scene.add(cyl);
      const cyl2 = new THREE.Mesh(new THREE.CylinderGeometry(17, 17, 18, 96, 1, true), rainMat(4, 0.55, 0.45));
      cyl2.position.set(0, 7.2, -0.6); cyl2.rotation.y = 1.3; cyl2.renderOrder = -7; scene.add(cyl2);
      W0.rain = { cyl, cyl2, cx, cvR, rt, cols, CH, last: 0 };
    }
    // ── 브라우저 창(문): 빛점과 카메라가 이 창을 지나 인터넷으로 들어간다 ──
    const reply = plane(replyCanvas(), 0.34, { depth: 0, shadow: false, fog: [60, 120] }); reply.position.set(-0.35 + 0, 2.88, 9); reply.position.x = -cmp.userData.w / 2 + reply.userData.w / 2; setOpacity(reply, 0); scene.add(reply); W0.reply = reply;
    {
      const NS = 320, sp = new Float32Array(NS * 6), sc = new Float32Array(NS * 2);
      for (let i = 0; i < NS; i++) {
        const a = rr(0, 6.283), r = rr(0.9, 7), x = Math.cos(a) * r, y = Math.sin(a) * r + 2.4, z = rr(-60, 8), L = rr(0.6, 3.2);
        sp.set([x, y, z, x, y, z - L], i * 6); const g = rnd() < 0.25 ? 1 : 0; sc[i * 2] = g; sc[i * 2 + 1] = g;
      }
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('aG', new THREE.BufferAttribute(sc, 1));
      W0.streaks = new THREE.LineSegments(sg, new THREE.ShaderMaterial({
        uniforms: { uOff: { value: 0 }, uA: { value: 0 }, uG: { value: GLOW.clone() } },
        vertexShader: 'attribute float aG; uniform float uOff; varying float vG; varying float vZ; void main(){ vec3 p = position; p.z = mod(p.z + 60.0 + uOff, 68.0) - 60.0; vG = aG; vZ = p.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
        fragmentShader: `uniform float uA; uniform vec3 uG; varying float vG; varying float vZ; void main(){ vec3 c = mix(vec3(0.62, 0.66, 0.71), uG, vG); gl_FragColor = vec4(c, uA * smoothstep(-60.0, -20.0, vZ) * (0.5 + 0.5 * vG)); ${OUT} }`,
        transparent: true, depthWrite: false,
      }));
      W0.streaks.frustumCulled = false; scene.add(W0.streaks);
    }
    // ── 페이지 도시: 지평선까지 쌓인 웹 페이지 탑들(인스턴스 1장 = 미니 페이지) ──
    {
      const AC = 4, AW = 400, AH = 290, [ac, ax] = canvas(AC * AW, 2 * AH);
      const kinds = [['news.naver.com', '전기차 판매 급증', 0, 'ev-2'], ['ko.wikipedia.org', '전기 자동차', 2], ['youtube.com', '분해 영상', 0, 'ev-5'], ['blog.naver.com', '시승기', 0, 'ev-6'],
        ['reddit.com', 'EV thread', 2], ['iea.org', 'Outlook 2026', 3], ['kia.com', '제원표', 1], ['x.com', '타임라인', 2]];
      kinds.forEach((k, i) => { const cvs = webCard(k[0], k[1], im(k[3]), k[2]); ax.drawImage(cvs.c, (i % AC) * AW, Math.floor(i / AC) * AH, AW, AH); });
      const atex = tex(ac); atex.anisotropy = 4;
      const N = 1600, geo = new THREE.PlaneGeometry(1.6 * 400 / 290, 1.6);
      const cell = new Float32Array(N * 4), lit = new Float32Array(N);
      const mat = new THREE.ShaderMaterial({
        uniforms: { map: { value: atex }, uP: { value: 0 }, uK: { value: 1 }, uFogC: { value: FOGC.clone() } },
        vertexShader: `attribute vec4 aCell; attribute float aLit; uniform float uP; varying vec2 vUv; varying float vA; varying float vD;
          void main(){ vUv = aCell.xy + uv * aCell.zw; float on = smoothstep(aLit, aLit + 0.03, uP);
            vec3 p = position * mix(vec3(1.0, 0.02, 1.0), vec3(1.0), on);
            vec4 mv = modelViewMatrix * instanceMatrix * vec4(p, 1.0); vD = -mv.z; vA = on; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform sampler2D map; uniform float uK; uniform vec3 uFogC; varying vec2 vUv; varying float vA; varying float vD;
          void main(){ vec4 c = texture2D(map, vUv); float f = smoothstep(40.0, 190.0, vD); c.rgb = mix(c.rgb, uFogC, f * 0.5); c.a *= vA * uK * (1.0 - f * 0.25); if (c.a < 0.01) discard; gl_FragColor = c; ${OUT} }`,
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
      });
      const city = new THREE.InstancedMesh(geo, mat, N); city.frustumCulled = false;
      const dm2 = new THREE.Object3D(); let n = 0;
      // 은하처럼: 덩어리(성단) 중심을 사방에 두고, 그 둘레에 페이지가 모인다
      const cl = Array.from({ length: 160 }, () => { const u = rr(-1, 1), t = rr(0, 6.283), q = Math.sqrt(1 - u * u), r = rr(24, 120); return V(Math.cos(t) * q * r, u * r, Math.sin(t) * q * r).add(ORIGIN); });
      const ptsL = [];
      while (n < N) {
        // 덩어리 없이 공간 전체에 고르게(가까운 곳 ~ 아주 먼 곳)
        { const u = rr(-1, 1), t = rr(0, 6.283), q = Math.sqrt(1 - u * u), r = 16 + Math.pow(rnd(), 0.75) * 120; dm2.position.set(Math.cos(t) * q * r, u * r, Math.sin(t) * q * r).add(ORIGIN); }
        if (dm2.position.distanceTo(ORIGIN) < 15 || (dm2.position.z > 6 && Math.abs(dm2.position.x) < 8 && Math.abs(dm2.position.y - 2.4) < 6)) continue;
        dm2.lookAt(ORIGIN); dm2.rotateZ(rr(-0.2, 0.2)); dm2.updateMatrix(); city.setMatrixAt(n, dm2.matrix);
        const k = Math.floor(rnd() * 8); cell.set([(k % AC) / AC, 1 - (Math.floor(k / AC) + 1) / 2, 1 / AC, 1 / 2], n * 4);
        lit[n] = T.enter + 0.005 + (dm2.position.distanceTo(ORIGIN) / 110) * 0.06; ptsL.push(dm2.position.clone()); n++;
      }
      // 정보끼리 이어진 실: 가까운 이웃과 한 줄씩
      const lp = [];
      for (let i = 0; i < 520; i++) { const a = ptsL[i]; let best = null, bd = 1e9; for (let j = 0; j < ptsL.length; j++) { if (j === i) continue; const d = a.distanceToSquared(ptsL[j]); if (d < bd) { bd = d; best = ptsL[j]; } } if (best) lp.push(a.x, a.y, a.z, best.x, best.y, best.z); }
      for (let i = 0; i < 70; i++) { const a = ptsL[Math.floor(rnd() * ptsL.length)], b = ptsL[Math.floor(rnd() * ptsL.length)]; lp.push(a.x, a.y, a.z, b.x, b.y, b.z); }
      const lg2 = new THREE.BufferGeometry(); lg2.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
      W0.threads = new THREE.LineSegments(lg2, new THREE.LineBasicMaterial({ color: 0x98A3AF, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); scene.add(W0.threads);
      city.count = n;
      geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 4)); geo.setAttribute('aLit', new THREE.InstancedBufferAttribute(lit, 1));
      scene.add(city); W0.city = city;
    }
    // ── 웹 기호: 링크·와이파이·커서·@·#·www·https://·재생·하트·말풍선·로딩·</>·404… ──
    {
      const ia = iconAtlas(), itex = tex(ia.c);
      W0.icons = Array.from({ length: 30 }, (_, i) => {
        const k = i % ICONS.length, m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
          uniforms: { map: { value: itex }, uCell: { value: new THREE.Vector4((k % 4) / 4, 1 - (Math.floor(k / 4) + 1) / 4, 0.25, 0.25) }, uA: { value: 0 }, uFogC: { value: FOGC.clone() } },
          vertexShader: 'uniform vec4 uCell; varying vec2 vUv; varying float vD; void main(){ vUv = uCell.xy + uv * uCell.zw; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
          fragmentShader: `uniform sampler2D map; uniform float uA; uniform vec3 uFogC; varying vec2 vUv; varying float vD; void main(){ vec4 c = texture2D(map, vUv); c.rgb = mix(c.rgb, uFogC, smoothstep(18.0, 70.0, vD) * 0.85); c.a *= uA; if (c.a < 0.01) discard; gl_FragColor = c; ${OUT} }`,
          transparent: true, depthWrite: false, side: THREE.DoubleSide,
        }));
        let pos, tries = 0;
        do { const u = rr(-0.95, 0.95), th = rr(0, Math.PI * 2), q = Math.sqrt(1 - u * u), r = rr(6.5, 16); pos = V(Math.cos(th) * q * r, u * r, Math.sin(th) * q * r).add(ORIGIN); tries++; }
        while (tries < 80 && ((pos.z > 3 && Math.abs(pos.x) < 4.5 && Math.abs(pos.y - 2.4) < 3.5) || W0.pages.some((g) => g.position.distanceTo(pos) < 1.6)));
        const sz = rr(0.45, 0.95); m.scale.setScalar(sz); m.position.copy(pos); m.renderOrder = 3;
        m.userData = { home: pos.clone(), ph: rr(0, 6.28), sp: rr(0.3, 0.8), lit: T.wave[0] + (pos.length() / 17) * 0.06 };
        scene.add(m); return m;
      });
    }
    // ── 검색창 + 입력 글자 ──
    const bar = plane(searchBar(), 0.46, { depth: 0.03 }); bar.position.set(0, 2.3, 0); scene.add(bar); W0.bar = bar;
    const q = plane(textCanvas('전기차 구조 발표', { size: 96, weight: 600 }), 0.26, { depth: 0, shadow: false });
    q.position.set(-1.55 + 0, 2.3, 0.03); bar.add(q); q.position.set(-bar.userData.w / 2 + 0.5 + 0, 0, 0.03); W0.q = q;
    q.position.x += q.userData.w / 2;

    // ── 인터넷: 둘레의 웹 창들 ──
    const PAGES = [
      ['hyundai.com', '전기차 플랫폼 구조', 0, 'ev-2'], ['ko.wikipedia.org', '리튬 이온 배터리', 0, 'ev-4'], ['me.go.kr', '전기차 인증 주행거리', 1],
      ['kia.com', '배터리 냉각 방식', 0, 'ev-7'], ['caranddriver.com', 'EV Teardown', 0, 'ev-3'], ['electrive.com', '800V 아키텍처', 2],
      ['motorgraph.com', '구동 모터 비교', 3], ['blog.naver.com', '충전 속도 후기', 0, 'ev-6'], ['reddit.com', 'EV range test', 2],
      ['youtube.com', '전기차 분해 영상', 0, 'ev-5'], ['iea.org', 'Global EV Outlook', 3], ['news.naver.com', '충전 인프라 확대', 0, 'route-1'],
      ['namu.wiki', '전기 자동차', 2], ['sae.org', 'Thermal management', 3], ['tistory.com', '전비 측정 기록', 2], ['bloomberg.com', 'Battery prices', 3],
      ['ev.or.kr', '충전소 지도', 0, 'route-0'], ['autoview.co.kr', '차체 경량화', 2], ['x.com', '전기차 썰', 2], ['ieee.org', 'SiC inverter', 3],
      ['danawa.com', '전기차 비교', 0, 'scene-0'], ['wikipedia.org', 'Regenerative braking', 2],
    ];
    const pdfs = [['배터리 열관리', '한국전기연구원 · 2025'], ['충전 인프라 현황', '환경부 · 2026'], ['차체 구조 해석', '학술지 논문'], ['모터 효율 지도', '학회 발표 자료']];
    const all = [...PAGES.map((p) => ({ cv: webCard(p[0], p[1], im(p[3]), p[2]), h: 1.15, d: p[0], t: p[1] })), ...pdfs.map((p) => ({ cv: pdfCard(p[0], p[1]), h: 1.3, d: p[1], t: p[0] }))];
    const homes = [];
    all.forEach((pg, i) => {
      const g = plane(pg.cv, pg.h, { fog: [34, 90] });   // 조사 박자의 주인공: 둘레의 웹 창은 읽힐 만큼 또렷하게
      let pos, tries = 0;
      do {
        // 처음 여섯은 검색 결과: 카메라가 보는 앞쪽 반원에 둔다
        // 위·아래·앞·뒤 사방(구 껍질). 처음 여섯(검색 결과)은 앞쪽 반구
        const u = i < 6 ? rr(-0.35, 0.45) : rr(-0.95, 0.95), t = i < 6 ? rr(-Math.PI * 0.85, -Math.PI * 0.15) : rr(0, Math.PI * 2), q = Math.sqrt(1 - u * u);
        const r = i < 6 ? rr(8.5, 10.5) : rr(9.5, 19);
        pos = V(Math.cos(t) * q * r, u * r, Math.sin(t) * q * r).add(ORIGIN); tries++;
      } while (tries < 500 && (homes.some((qq) => qq.distanceTo(pos) < 4.2) || (pos.z > 3 && Math.abs(pos.x) < 4.5 && Math.abs(pos.y - 2.4) < 3.5)));
      homes.push(pos); g.position.copy(pos);
      g.lookAt(ORIGIN); g.rotateY(rr(-0.18, 0.18)); g.rotateZ(rr(-0.035, 0.035));
      Object.assign(g.userData, { ph: rr(0, 6.28), home: pos.clone(), q0: g.quaternion.clone(), d: pg.d, t: pg.t });
      setOpacity(g, 0); scene.add(g); W0.pages.push(g);
    });
    W0.fg = [[V(2.05, 3.45, 5.5), 0, 'ev-3', 'hyundai.com', 'E-GMP 플랫폼'], [V(2.25, 1.25, 4.7), 1, null, 'me.go.kr', '인증 주행거리'], [V(-0.35, 3.95, 6.1), 3, null, 'iea.org', 'EV Outlook'], [V(3.6, 2.6, 2.8), 0, 'ev-6', 'kia.com', '냉각 회로']].map(([pos, kind, im2, d, t], i) => {
      const g = plane(webCard(d, t, im(im2), kind), 1.0, { fog: [60, 120] });
      g.position.copy(pos); g.lookAt(V(0.4, 2.5, 9.5)); g.rotateY((i % 2 ? -1 : 1) * 0.38); g.rotateZ(rr(-0.06, 0.06));
      Object.assign(g.userData, { home: pos.clone(), q0: g.quaternion.clone(), ph: rr(0, 6.28), lit: T.wave[0] + 0.012 + i * 0.012 });
      setOpacity(g, 0); scene.add(g); return g;
    });
    W0.pages.forEach((g, i) => { g.userData.lit = i < 6 ? T.launch[0] + 0.035 + i * 0.008 : T.wave[0] + (g.position.distanceTo(ORIGIN) / 18) * (T.wave[1] - T.wave[0]); });
    // 결과 목록 줄
    const dots = ['#0A5ED7', '#3366CC', '#1B8A4E', '#05141F', '#C23B22', '#2B2B2B'];
    W0.pages.slice(0, 6).forEach((pg, i) => {
      const r = plane(resultRow(pg.userData.t, pg.userData.d, dots[i]), 0.27, { depth: 0, shadow: false });
      r.userData.slot = V(-0.05, 1.86 - i * 0.33, 0.02); r.userData.page = pg; r.userData.i = i;
      setOpacity(r, 0); scene.add(r); W0.rows.push(r);
    });
    // 그물 + 데이터 빛
    const edges = [];
    homes.forEach((p, i) => homes.map((qq, j) => [j, p.distanceTo(qq)]).filter(([j]) => j !== i).sort((x, y) => x[1] - y[1]).slice(0, 2)
      .forEach(([j]) => { if (!edges.some(([x, y]) => (x === j && y === i) || (x === i && y === j))) edges.push([i, j]); }));
    W0.edges = edges.map(([i, j]) => [homes[i], homes[j], Math.max(W0.pages[i].userData.lit, W0.pages[j].userData.lit)]);
    const ep = new Float32Array(W0.edges.length * 6), et = new Float32Array(W0.edges.length * 2);
    W0.edges.forEach(([a, b, t], k) => { ep.set([a.x, a.y, a.z, b.x, b.y, b.z], k * 6); et[k * 2] = t; et[k * 2 + 1] = t; });
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(ep, 3)); eg.setAttribute('aT', new THREE.BufferAttribute(et, 1));
    W0.net = new THREE.LineSegments(eg, new THREE.ShaderMaterial({
      uniforms: { uP: { value: 0 }, uK: { value: 1 }, uC: { value: new THREE.Color('#8B96A3') } },
      vertexShader: 'attribute float aT; uniform float uP; varying float vA; void main(){ vA = smoothstep(aT, aT + 0.03, uP); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 uC; uniform float uK; varying float vA; void main(){ gl_FragColor = vec4(uC, vA * uK * 0.8); ${OUT} }`,
      transparent: true, depthWrite: false,
    }));
    scene.add(W0.net);
    // ── 인터넷: 점으로 된 지구 + 대륙 사이 빛 곡선 + 그 위를 나는 데이터 ──
    {
      const G = new THREE.Group(); G.position.set(0, 6.0, -34); scene.add(G); W0.globe = G;
      const RAD = 13, ND = 2600, gp = new Float32Array(ND * 3);
      for (let i = 0; i < ND; i++) { const y = 1 - (i + 0.5) / ND * 2, r = Math.sqrt(1 - y * y), th = i * 2.39996; gp.set([Math.cos(th) * r * RAD, y * RAD, Math.sin(th) * r * RAD], i * 3); }
      const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(gp, 3));
      W0.gDots = new THREE.Points(dg, new THREE.ShaderMaterial({
        uniforms: { uA: { value: 0 }, uPR: { value: PR }, uC: { value: new THREE.Color('#5C6876') } },
        vertexShader: `uniform float uPR; varying float vF; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(mat3(modelViewMatrix) * position); vF = smoothstep(-0.2, 0.6, n.z); gl_PointSize = uPR * 110.0 / -mv.z; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform vec3 uC; uniform float uA; varying float vF; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.2, d) * uA * (0.15 + 0.85 * vF); if (a < 0.01) discard; gl_FragColor = vec4(uC, a); ${OUT} }`,
        transparent: true, depthWrite: false,
      }));
      G.add(W0.gDots);
      // 위도·경도선
      const ll = [];
      for (let la = -60; la <= 60; la += 30) { const y = Math.sin(la * Math.PI / 180) * RAD, r = Math.cos(la * Math.PI / 180) * RAD; for (let k = 0; k < 72; k++) { const a1 = k / 72 * 6.283, a2 = (k + 1) / 72 * 6.283; ll.push(Math.cos(a1) * r, y, Math.sin(a1) * r, Math.cos(a2) * r, y, Math.sin(a2) * r); } }
      for (let lo = 0; lo < 180; lo += 30) { const a = lo * Math.PI / 180; for (let k = 0; k < 72; k++) { const b1 = k / 72 * 6.283, b2 = (k + 1) / 72 * 6.283; ll.push(Math.cos(a) * Math.cos(b1) * RAD, Math.sin(b1) * RAD, Math.sin(a) * Math.cos(b1) * RAD, Math.cos(a) * Math.cos(b2) * RAD, Math.sin(b2) * RAD, Math.sin(a) * Math.cos(b2) * RAD); } }
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(ll, 3));
      W0.gLines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x8F9AA7, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
      G.add(W0.gLines);
      // 빛 곡선: 표면 두 점을 잇고 가운데가 솟는다
      const pick = () => { const u = rr(-0.75, 0.95), t = rr(0, 6.283), r = Math.sqrt(1 - u * u); return V(Math.cos(t) * r, u, Math.sin(t) * r); };
      W0.arcs = Array.from({ length: 16 }, () => {
        const a = pick(), b = pick(), pts = [];
        const h = 1 + a.distanceTo(b) * 0.22;
        for (let k = 0; k <= 48; k++) { const t = k / 48; const v = a.clone().lerp(b, t).normalize().multiplyScalar(RAD * (1 + (h - 1) * Math.sin(Math.PI * t))); pts.push(v); }
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        const ln = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: GLOW, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
        G.add(ln); return { ln, pts, ph: rr(0, 1), sp: rr(0.25, 0.5), d: rr(0, 0.06) };
      });
      const ap = new THREE.BufferGeometry(); ap.setAttribute('position', new THREE.BufferAttribute(new Float32Array(W0.arcs.length * 3), 3));
      W0.arcPk = new THREE.Points(ap, W0.packets ? W0.packets.material : null);
      // 웹 창 → 지구: 각 창이 네트워크에 매달려 있다
      const hang = [];
      W0.pages.forEach((g) => { const dir = g.position.clone().sub(G.position).normalize(); const q = G.position.clone().addScaledVector(dir, RAD); hang.push(g.position.x, g.position.y, g.position.z, q.x, q.y, q.z); });
      const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hang, 3));
      W0.hang = new THREE.LineSegments(hg, new THREE.LineBasicMaterial({ color: 0xA9B2BD, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
      scene.add(W0.hang);
    }
    const PN = 90;
    const pgm = new THREE.BufferGeometry(); pgm.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PN * 3), 3));
    W0.packets = new THREE.Points(pgm, new THREE.ShaderMaterial({
      uniforms: { uC: { value: GLOW.clone() }, uA: { value: 0 }, uPR: { value: PR } },
      vertexShader: 'uniform float uPR; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = uPR * 90.0 / -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: `uniform vec3 uC; uniform float uA; void main(){ float d = length(gl_PointCoord - 0.5); float a = (smoothstep(0.5, 0.0, d) * 0.6 + smoothstep(0.18, 0.05, d)) * uA; if (a < 0.01) discard; gl_FragColor = vec4(mix(uC, vec3(1.0), smoothstep(0.15, 0.0, d) * 0.7), min(1.0, a)); ${OUT} }`,
      transparent: true, depthWrite: false,
    }));
    W0.packets.frustumCulled = false; W0.packets.userData.list = Array.from({ length: PN }, () => ({ e: Math.floor(rr(0, W0.edges.length)), ph: rr(0, 1), sp: rr(0.25, 0.6), dir: rnd() < 0.5 }));
    scene.add(W0.packets);
    W0.arcPk.material = W0.packets.material.clone(); W0.arcPk.material.uniforms.uPR.value = PR * 2.6; W0.arcPk.frustumCulled = false; W0.globe.add(W0.arcPk);
    const ringTex = tex(ringCanvas());
    for (let i = 0; i < 3; i++) {
      const r = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1, 2)), new THREE.LineBasicMaterial({ color: GLOW, transparent: true, depthWrite: false, opacity: 0, toneMapped: false }));
      r.renderOrder = 18; scene.add(r); W0.rings.push(r);
    }
    // ── 글 조각 ──
    const SN = [
      [0, quoteCard('전기차는 배터리·모터·인버터로 움직인다', 'hyundai.com'), true, 0],
      [2, statCard('1회 충전 주행거리', '520', 'km', '출처 · 환경부 인증'), true, 6],
      [4, quoteCard('배터리 팩은 차체 바닥 전체에 깔린다', 'caranddriver.com'), true, 7],
      [8, statCard('최고 출력', '239', 'kW', '출처 없음'), false, -1],
      [22, quoteCard('셀 온도는 20~40℃로 유지한다', '한국전기연구원'), true, 8],
      [18, quoteCard('전기차는 겨울에 절반만 간다', 'x.com'), false, -1],
      [5, quoteCard('800V 시스템은 충전 시간을 줄인다', 'electrive.com'), true, -1],
      [14, statCard('겨울 전비', '3.1', 'km/kWh', '출처 없음'), false, -1],
      [19, statCard('인버터 효율', '99', '%', '출처 · ieee.org'), true, 9],
      [3, quoteCard('냉각수가 배터리 아래를 흐른다', 'kia.com'), true, -1],
    ];
    SN.forEach(([pi, cvs, ok, file], k) => {
      const page = W0.pages[Math.min(pi, W0.pages.length - 1)];
      const g = plane(cvs, cvs.h > 140 ? 0.5 : 0.3, { fog: [24, 60], depth: 0.012 }); g.renderOrder = 4;
      const badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: badgeTex, transparent: true, depthWrite: false, opacity: 0, toneMapped: false }));
      badge.position.set(g.userData.w / 2 - 0.01, g.userData.h / 2 - 0.01, 0.03); badge.scale.setScalar(0); badge.renderOrder = 6; g.add(badge);
      const span = (T.collect[1] - T.collect[0] - 0.06) / SN.length;
      const t0 = T.collect[0] + k * span;
      const side = V(rr(-1, 1), rr(-0.1, 0.6), rr(-0.3, 1)).normalize();
      const rest = V((rnd() < 0.5 ? -1 : 1) * rr(3, 5.5), rr(-7, -5), rr(-6, -2.5));
      Object.assign(g.userData, { page, ok, badge, t0, side, rest, file, ph: rr(0, 6.28) });
      if (file >= 0) TREE[file][1] = t0 + 0.05;
      setOpacity(g, 0); scene.add(g); W0.snips.push(g);
    });

    // ── 기획 문서 ──
    const doc = plane(outlineCanvas(), 2.3, { depth: 0.03 }); doc.position.copy(OUTLINE_POS); setOpacity(doc, 0); scene.add(doc); W0.doc = doc;
    const K = 2.3 / 620, px = (X, Yp) => V((X - 260) * K, (310 - Yp) * K, 0.03);
    const dt = plane(textCanvas('전기차 구조 발표', { size: 90 }), 0.17, { depth: 0, shadow: false });
    dt.position.copy(px(26, 98)).add(V(dt.userData.w / 2, 0, 0)); doc.add(dt); W0.dtitle = dt;
    W0.drows = OUTLINE.map((t, i) => {
      const r = plane(textCanvas(`${String(i + 1).padStart(2, '0')}   ${t}`, { size: 66 }), 0.125, { depth: 0, shadow: false });
      r.position.copy(px(24, 196 + i * 82 - 7)).add(V(r.userData.w / 2, 0, 0)); doc.add(r); return r;
    });
    W0.caret = new THREE.Mesh(new THREE.PlaneGeometry(0.012, 0.13), new THREE.MeshBasicMaterial({ color: GLOW, transparent: true, toneMapped: false }));
    W0.caret.position.z = 0.035; doc.add(W0.caret);

    // ── 코드 패널: 에셋을 짜는 코드가 한 줄씩 써진다 ──
    const code = plane(codeCanvas(), 1.7, { depth: 0.03 }); code.position.set(2.4, 2.35, -2.9); code.lookAt(V(-1.0, 2.4, 9)); setOpacity(code, 0); scene.add(code); W0.code = code;
    // ── 단어 떼: 흡수된 조각에서 흩어졌다가 기획 문서 · 차로 다시 모인다 ──
    const wa = wordAtlas();
    const N = 120;
    swarm = wordSwarm(N, tex(wa.c), wa.rects);
    const okSn = W0.snips.filter((g) => g.userData.ok);
    wordsSt = Array.from({ length: N }, (_, i) => {
      const wi = i % WORDS.length, rc = wa.rects[wi];
      swarm.R.set([rc.u, rc.v, rc.du, rc.dv], i * 4);
      const src = okSn[i % okSn.length];
      const h = rr(0.075, 0.12);
      const toDoc = true;
      // 떨어져 나올 기사·문서와 그 표면 위 자리
      const page = W0.pages[Math.floor(rnd() * W0.pages.length)];
      const onPage = V(rr(-0.38, 0.38) * page.userData.w, rr(-0.3, 0.25) * page.userData.h, 0.03);
      const born = T.collect[0] - 0.01 + rr(0, 0.11);
      // 모일 자리: AI 바로 둘레(납작한 구름)
      const th = rr(0, Math.PI * 2), r = rr(0.55, 1.5);
      const scat = V(Math.cos(th) * r * 1.1 - 1.3, rr(-0.5, 0.7), Math.sin(th) * r * 0.5 - 0.9).add(ORIGIN);
      // 기획 문서 줄 자리(문서 로컬 → 월드는 매 프레임)
      const row = Math.floor(rnd() * OUTLINE.length);
      const frac = rnd();
      return { src, h, w: h * rc.aspect, scat, toDoc, frac, row, page, onPage, born, ph: rr(0, 6.28), sp: rr(0.4, 1.1), g: rnd() < 0.2 ? 1 : 0, target: null, arr: 1, dep: 1 };
    });
    scene.add(swarm.mesh);

    // ── AI ──
    ai.core = new THREE.Mesh(new THREE.SphereGeometry(0.07, 32, 20), new THREE.MeshBasicMaterial({ color: GLOW.clone(), toneMapped: false }));   // 후광 없이도 흰 바탕에서 보이게 초록 점
    ai.core.renderOrder = 23;
    const mkGlow = (size, stops, ro) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(radial(256, stops)), transparent: true, depthWrite: false, toneMapped: false })); s.scale.setScalar(size); s.renderOrder = ro; return s; };
    ai.glow1 = mkGlow(0.3, [[0, 'rgba(47,191,107,.9)'], [0.35, 'rgba(47,191,107,.45)'], [1, 'rgba(47,191,107,0)']], 22);   // 빛 효과는 두지 않는다: 점 둘레의 작은 테만
    ai.ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.007, 8, 96), new THREE.MeshBasicMaterial({ color: GLOW, transparent: true, opacity: 0, toneMapped: false }));
    ai.ring2 = new THREE.Mesh(ai.ring.geometry, ai.ring.material.clone()); ai.ring2.scale.setScalar(1.35);
    ai.grp = new THREE.Group(); ai.grp.add(ai.glow1, ai.core, ai.ring, ai.ring2); scene.add(ai.grp);
    ai.trail = ribbon(48, 0.022); scene.add(ai.trail.mesh);
    ai.pos = V(0, 2.3, 0.1); ai.vel = V(0, 0, 0); ai.trail.pts.forEach((qq) => qq.copy(ai.pos));
    for (let i = 0; i < 10; i++) { const r = ribbon(22, 0.012, true); r.mesh.visible = false; scene.add(r.mesh); beams.push(r); }
    ai.puffs = Array.from({ length: 4 }, () => { const r = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, depthWrite: false, opacity: 0, toneMapped: false })); r.renderOrder = 19; r.visible = false; scene.add(r); return r; });

    // ── 장(판) + 키프레임 줄 + 이름표 ──
    const board = plane(boardCanvas(), 4.05, { depth: 0.06 }); board.position.set(0, 2.03, -1.75); setOpacity(board, 0); scene.add(board); W0.board = board;
    const BW = board.userData.w, BH = board.userData.h, M = 0.36, L0 = -BW / 2 + M;
    const gmat = () => new THREE.MeshBasicMaterial({ color: GLOW, transparent: true, opacity: 0, toneMapped: false, depthWrite: false });
    // 16:9 테두리(네 변이 그려진다) · 비율 표기
    W0.frame = [[0, BH / 2, BW, 0.012], [BW / 2, 0, 0.012, BH], [0, -BH / 2, BW, 0.012], [-BW / 2, 0, 0.012, BH]].map(([x, y, w, h], i) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: 0x191F28, transparent: true, opacity: 0, toneMapped: false }));
      m.position.set(x, y, 0.05); m.userData.i = i; board.add(m); return m;
    });
    const ratio = plane(textCanvas('16 : 9', { size: 70, color: '#1B8A4E' }), 0.17, { depth: 0, shadow: false }); ratio.position.set(BW / 2 - ratio.userData.w / 2, -BH / 2 - 0.16, 0.04); board.add(ratio); W0.ratio = ratio;
    // 12단 격자 · 여백 표기
    W0.cols = Array.from({ length: 13 }, (_, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.008, BH - 2 * M), gmat()); m.position.set(L0 + i * (BW - 2 * M) / 12, 0, 0.045); board.add(m); return m; });
    W0.rows2 = [BH / 2 - M, -BH / 2 + M, 0.62].map((y) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(BW - 2 * M, 0.008), gmat()); m.position.set(0, y, 0.045); board.add(m); return m; });
    const gl = plane(textCanvas('12 col · 여백 64', { size: 56, weight: 600, color: '#1B8A4E' }), 0.13, { depth: 0, shadow: false }); gl.position.set(-BW / 2 + gl.userData.w / 2, BH / 2 + 0.12, 0.04); board.add(gl); W0.gridLabel = gl;
    // 레이아웃 요소
    const el2 = (cv, h, x, y) => { const p = plane(cv, h, { depth: 0, shadow: false }); p.position.set(x + p.userData.w / 2, y, 0.05); board.add(p); setOpacity(p, 0); return p; };
    W0.title = el2(textCanvas('전기차는 어떻게 움직이나', { size: 120 }), 0.42, L0 - 0.04, 1.36);
    W0.lsub = el2(textCanvas('바닥의 배터리, 뒤의 모터, 그리고 열을 다루는 회로', { size: 60, weight: 500, color: '#6B7684' }), 0.17, L0, 0.94);
    W0.lnum = el2(textCanvas('520 km', { size: 150 }), 0.56, L0 - 0.04, 0.2);
    W0.lnumL = el2(textCanvas('1회 충전 주행거리 · 환경부 인증', { size: 56, weight: 600, color: '#6B7684' }), 0.14, L0, -0.2);
    W0.lbul = ['배터리 팩 84 kWh', '후륜 모터 239 kW', '10→80% 급속 충전 18분'].map((t, i) => el2(textCanvas('·  ' + t, { size: 60, weight: 600, color: '#4E5968' }), 0.16, L0, -0.62 - i * 0.27));
    // 판 위에 놓인 차의 접지 그림자: 판 면에 바퀴 아래로 옅게 깔려, 차가 그림이 아니라 판 앞에 선 입체로 보이게
    W0.carShadow = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 0.36), new THREE.MeshBasicMaterial({ map: tex(softShadow(0.5)), transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    W0.carShadow.position.set(1.5, -1.36, 0.036); W0.carShadow.renderOrder = 2; board.add(W0.carShadow);   // 판(투명 재질) 다음에 그려야 보인다
    const hd = plane(holderCanvas(), 2.3, { depth: 0, shadow: false }); hd.position.set(1.42, -0.12, 0.045); board.add(hd); setOpacity(hd, 0); W0.holder = hd;
    const tl = plane(timelineCanvas(), 0.2, { depth: 0, shadow: false }); tl.position.set(1.55, 1.62, 0.04); board.add(tl); W0.tl = tl;
    W0.keys = [0.12, 0.35, 0.58, 0.82].map((k) => {
      const d = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.07), new THREE.MeshBasicMaterial({ color: 0xB0B8C1, transparent: true, toneMapped: false }));
      d.rotation.z = Math.PI / 4; d.position.set(tl.position.x - tl.userData.w / 2 + k * tl.userData.w, tl.position.y - 0.04, 0.05); d.userData.k = k; board.add(d); return d;
    });
    W0.head = new THREE.Mesh(new THREE.PlaneGeometry(0.012, 0.2), new THREE.MeshBasicMaterial({ color: GREEN, transparent: true, toneMapped: false }));
    W0.head.position.set(tl.position.x - tl.userData.w / 2, tl.position.y - 0.03, 0.06); board.add(W0.head);

    state.ready = true;
  }

  /* ── 차 ── */
  const SCANU = { value: -9 }, GLOWU = { value: GLOW.clone() };
  function sculptMat(m) {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uScan = SCANU; sh.uniforms.uGlowC = GLOWU;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform float uScan; uniform vec3 uGlowC;')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vWP.x > uScan) discard;')
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
          float dd = uScan - vWP.x;
          float band = exp(-dd * dd * 900.0) + 0.3 * exp(-dd * 9.0) * step(0.0, dd);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uGlowC * 1.1, clamp(band, 0.0, 1.0) * step(uScan, 3.5));`);
    };
    m.needsUpdate = true;
  }
  async function loadCar() {
    const draco = new DRACOLoader().setDecoderPath(new URL('../deck/vendor/three/addons/libs/draco/', import.meta.url).href);
    const gltf = await new GLTFLoader().setDRACOLoader(draco).loadAsync(new URL('../assets/forge/car.glb', import.meta.url).href);
    const root = gltf.scene;
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = false; o.receiveShadow = true;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      ms.forEach((m) => {
        // 무광: 도장·트림은 거칠게, 반사는 약하게(유리·등은 그대로)
        if (!/glass|lens|lamp/.test(m.name || '')) {
          if ('roughness' in m) m.roughness = /paint/.test(m.name) ? 0.48 : Math.max(m.roughness ?? 0.5, 0.5);
          if ('metalness' in m) m.metalness = /paint/.test(m.name) ? 0.15 : (m.metalness ?? 0) * 0.5;
          if ('clearcoat' in m) { m.clearcoat = /paint/.test(m.name) ? 0.25 : 0; m.clearcoatRoughness = 0.55; }
          if (/paint/.test(m.name) && m.color) m.color.set('#D5DADF');   // ev-anatomy 와 같은 밝은 은색
          if ('sheen' in m && /paint/.test(m.name)) { m.sheen = 0.25; m.sheenRoughness = 0.6; m.sheenColor = new THREE.Color('#ffffff'); }
        }
        m.envMapIntensity = /glass/.test(m.name || '') ? 1.2 : 1.0; sculptMat(m);
      });
    });
    const pivot = new THREE.Group(); pivot.add(root); scene.add(pivot); root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    root.position.y -= box.min.y; root.position.x -= (box.min.x + box.max.x) / 2; root.position.z -= (box.min.z + box.max.z) / 2;
    pivot.updateMatrixWorld(true);
    pivot.visible = false; car.pivot = pivot; car.box = new THREE.Box3().setFromObject(root);
    const csh = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.1), new THREE.MeshBasicMaterial({ map: tex(softShadow(0.5)), transparent: true, depthWrite: false, opacity: 0, toneMapped: false }));
    csh.rotation.x = -Math.PI / 2; csh.position.y = 0.004; csh.renderOrder = -4; pivot.add(csh); car.shadow = csh;
    // 와이어 틀
    const pos = [];
    root.traverse((o) => {
      if (!o.isMesh) return;
      const e = new THREE.EdgesGeometry(o.geometry, 32), a = e.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); pos.push(v.x, v.y, v.z); }
    });
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    car.cage = new THREE.LineSegments(cg, new THREE.ShaderMaterial({
      uniforms: { uScan: SCANU, uY: { value: -1 }, uA: { value: 0 }, uC: { value: new THREE.Color('#2E9E5E') } },
      vertexShader: 'varying vec3 vWP; void main(){ vWP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWP, 1.0); }',
      fragmentShader: `uniform float uScan; uniform float uY; uniform float uA; uniform vec3 uC; varying vec3 vWP;
        void main(){ if (vWP.x < uScan - 0.02) discard; float a = smoothstep(uY, uY - 0.08, vWP.y) * uA; float edge = exp(-pow((vWP.y - uY) * 14.0, 2.0));
          if (a + edge * uA < 0.01) discard; gl_FragColor = vec4(mix(uC, vec3(0.6, 1.0, 0.75), edge), min(1.0, a * 0.5 + edge * uA)); ${OUT} }`,
      transparent: true, depthWrite: false,
    }));
    car.cage.frustumCulled = false; car.cage.renderOrder = 5; scene.add(car.cage);
    // 이름표(차를 따라 돈다)
    const LB = [['배터리 팩', V(0.3, 0.32, 0.92), V(0.9, 2.05, 1.6), 0.875], ['후륜 모터', V(-1.5, 0.42, 0.7), V(-2.1, 1.95, 1.5), 0.905], ['충전구', V(-2.1, 0.88, 0.86), V(-3.2, 1.45, 1.4), 0.935]];
    car.labels = LB.map(([t, anc, at, time]) => {
      const p = plane(labelCanvas(t), 0.2, { depth: 0, shadow: false }); p.renderOrder = 12;
      const lg = new THREE.BufferGeometry().setFromPoints([anc, at]);
      const ln = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0x191F28, transparent: true, opacity: 0, toneMapped: false }));
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), new THREE.MeshBasicMaterial({ color: GREEN, transparent: true, opacity: 0, toneMapped: false }));
      dot.position.copy(anc);
      pivot.add(ln, dot); scene.add(p);
      setOpacity(p, 0);
      return { p, ln, dot, at, time };
    });
    await warm(pivot); await warm(car.cage);
    // 차 메시를 GPU 에 미리 올린다: 한 프레임에 조각 하나씩, 작은 버퍼에 그려서(화면에는 안 보임) 첫 등장 때 멈칫하지 않게
    {
      const tiny = new THREE.WebGLRenderTarget(8, 8), parts = [car.cage]; pivot.traverse((o) => { if (o.isMesh) parts.push(o); });
      const was = parts.map((o) => o.visible), keepScan = SCANU.value;
      for (let i = 0; i < parts.length; i += 3) {
        parts.forEach((o, k) => { o.visible = k >= i && k < i + 3; }); pivot.visible = true; SCANU.value = 99;
        try { renderer.setRenderTarget(tiny); renderer.render(scene, cam); } catch { /* 선택 */ }
        renderer.setRenderTarget(null); parts.forEach((o, k) => { o.visible = was[k]; }); pivot.visible = false; SCANU.value = keepScan;
        await new Promise((r) => requestAnimationFrame(r));
      }
      tiny.dispose();
    }
    car.ready = true;
  }

  /* ── 카메라 ── */
  const KEYS = [
    [0.00, V(0, 2.55, 13.6), V(0, 2.5, 9)],
    [0.046, V(0, 2.6, 14.0), V(0, 2.55, 9)],
    [0.06, V(0, 2.7, 14.2), V(0, 2.65, 9)],
    [0.1, V(0, 2.4, 6.6), V(0, 2.3, 0)],
    [0.128, V(0, 2.45, 5.2), V(0, 2.3, 0)],
    [0.152, V(0.25, 2.2, 5.9), V(0, 1.6, 0)],
    [0.2, V(-1.5, 2.85, 8.8), V(0, 2.3, -0.6)],
    [0.345, V(1.3, 2.4, 7.3), V(0, 2.2, -0.3)],
    [0.38, V(0.8, 2.3, 6.9), V(0.7, 2.0, 0)],
    [0.47, V(1.0, 2.25, 6.6), V(0.85, 2.0, 0.2)],
    [0.5, V(-3.4, 2.9, 9.8), V(0.4, 1.2, -0.6)],
    [0.645, V(-2.0, 2.5, 8.9), V(0.4, 1.1, -0.6)],
    [0.69, V(-0.4, 2.1, 12.8), V(0, 1.85, -0.8)],
    [1.0, V(-0.6, 2.0, 12.2), V(0, 1.8, -0.8)],
  ];
  const camAt = (p) => {
    let i = 0; while (i < KEYS.length - 2 && p > KEYS[i + 1][0]) i++;
    const t = s5(seg(p, KEYS[i][0], KEYS[i + 1][0]));
    return [KEYS[i][1].clone().lerp(KEYS[i + 1][1], t), KEYS[i][2].clone().lerp(KEYS[i + 1][2], t)];
  };
  const right = new THREE.Vector3(), up = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  function aimCam(pos, tgt, time) {
    // 손떨림 + 마우스 시차 + 스크롤 속도에 따른 기울임
    pos.x += noise1(time * 0.35) * 0.06; pos.y += noise1(time * 0.31 + 4) * 0.045;
    cam.position.copy(pos); cam.lookAt(tgt);
    right.set(1, 0, 0).applyQuaternion(cam.quaternion); up.set(0, 1, 0).applyQuaternion(cam.quaternion);
    cam.position.addScaledVector(right, state.mx * 0.62).addScaledVector(up, state.my * 0.34);
    cam.lookAt(tgt); cam.rotateZ(-state.mx * 0.012 + clamp(state.vel * 0.6, -0.025, 0.025));
    cam.updateMatrixWorld();
  }

  let beamN = 0;
  const bm = V(0, 0, 0);
  function beam(from, to, k, pulse, lift = 0.12) {
    if (k <= 0.01 || beamN >= beams.length) return;
    const r = beams[beamN++]; r.mesh.visible = true;
    bm.copy(from).lerp(to, 0.5); bm.y += from.distanceTo(to) * lift;
    for (let i = 0; i < r.pts.length; i++) bez(from, bm, to, i / (r.pts.length - 1), r.pts[i]);
    r.mesh.material.uniforms.uA.value = k; r.mesh.material.uniforms.uPulse.value = pulse;
    r.update(cam);
  }

  const nrm = V(0, 0, 0), q1 = V(0, 0, 0), q2 = V(0, 0, 0), tq = new THREE.Quaternion();
  let puffN = 0;
  function update(P, time) {
    beams.forEach((r) => { r.mesh.visible = false; }); beamN = 0;
    const [cp, ct] = camAt(P); aimCam(cp, ct, time);
    dustPts.material.uniforms.uT.value = time; dustPts.material.uniforms.uPR.value = PR;
    const clean = sstep(seg(P, T.away[0], T.cage[0] + 0.012));
    dustPts.visible = clean < 0.98; floor.material.uniforms.uClean.value = clean;
    // 바닥·지평선은 우주에서는 없고, 에셋 제작부터 스튜디오로 돌아온다
    const deep = sstep(seg(P, 0.03, 0.105)) * (1 - 0.55 * sstep(seg(P, 0.9, 1)));   // 흰 첫 화면에서 대기 속으로, 끝에서 다시 밝게
    floor.material.uniforms.uFloorA.value = clean; floor.material.uniforms.uDeep.value = deep; W0.sf.visible = clean > 0.5;
    const su = W0.sky.material.uniforms; su.uDeep.value = post ? deep : 0; su.uClean.value = clean; su.uT.value = time;
    LIGHT.uShade.value = post ? deep : 0;
    renderer.shadowMap.needsUpdate = clean > 0.5;   // 바닥이 없는 우주 구간에서는 그림자 지도를 그리지 않는다
    const slideK0 = sstep(seg(P, T.board[0], T.board[1]));
    const rainA = clean * (1 - slideK0 * 0.85); W0.rain.cyl.material.uniforms.uA.value = W0.rain.cyl2.material.uniforms.uA.value = rainA; W0.rain.cyl.visible = W0.rain.cyl2.visible = rainA > 0.01;
    if (rainA > 0.01 && time - W0.rain.last > 0.04) {
      const Rn = W0.rain, x = Rn.cx, dtr = Math.min(0.08, time - Rn.last); Rn.last = time;
      x.globalCompositeOperation = 'destination-out'; x.fillStyle = 'rgba(0,0,0,0.03)'; x.fillRect(0, 0, 2048, 1024); x.globalCompositeOperation = 'source-over';
      Rn.cols.forEach((c) => {
        c.y += c.sp * dtr; if (c.y > 1100) { c.y = rr(-400, 0); c.sp = rr(90, 260); }
        const row = Math.floor(c.y / 17) * 17;
        if (row !== c.ry) { // 한 칸 내려갈 때마다: 앞 머리는 회색 글자로 남기고 새 머리는 초록
          if (c.ry > -99) { x.clearRect(c.x, c.ry, 10.5, 17); x.fillStyle = '#98A2AC'; x.fillText(Rn.CH[Math.floor(rnd() * Rn.CH.length)], c.x, c.ry); }
          x.fillStyle = '#1FA85A'; x.fillText(Rn.CH[Math.floor(rnd() * Rn.CH.length)], c.x, row); c.ry = row;
        }
      });
      Rn.rt.needsUpdate = true;
    }
    W0.rain.cyl.rotation.y = time * 0.03; W0.rain.cyl2.rotation.y = 1.3 - time * 0.012;   // 두 겹이 다른 속도로 돌아 시차가 생긴다
    const fgOff = sstep(seg(P, T.outline[0] - 0.02, T.outline[0] + 0.02));
    for (const g of W0.fg) {
      const u = g.userData, f = RM ? (P > u.lit ? 1 : 0) : seg(P, u.lit, u.lit + 0.035);
      g.position.copy(u.home); g.position.y += Math.sin(time * 0.5 + u.ph) * 0.07; g.position.x += Math.sin(time * 0.31 + u.ph) * 0.05;
      g.quaternion.copy(u.q0); g.rotateX(state.vel * 0.5); g.scale.setScalar(Math.max(0.001, outC(f)) * (1 - fgOff * 0.3));
      setOpacity(g, post ? Math.min(1, f * 2) * (1 - fgOff) : 0);
    }
    const topY = car.box ? car.box.max.y : 1.5;
    const tilt = clamp(state.vel * 0.8, -0.12, 0.12);   // 빠르게 내리면 떠 있는 것들이 살짝 기운다

    // 파일 나무
    treeLis.forEach((li, i) => { const t = TREE[i][1]; const on = t !== null && P >= t; li.classList.toggle('on', on); li.classList.toggle('new', on && P < t + 0.05); });

    // ⓪ Claude 입력창: 한 줄 입력 → 보내기 → 빛점이 창에서 나와 인터넷으로
    const cmp = W0.cmp, cIn0 = outBack(seg(P, ...T.composer)), cGone = s5(seg(P, T.fly[0], T.fly[0] + 0.012));
    cmp.scale.set(1, Math.max(0.001, cIn0), 1); setOpacity(cmp, Math.min(1, cIn0 * 1.5) * (1 - cGone));
    cmp.position.y = 2.2 - cGone * 1.8;
    const rk = outC(seg(P, ...T.chip)); W0.reply.position.y = 2.88 - (1 - rk) * 0.12 + cGone * 1.2; setOpacity(W0.reply, rk * (1 - cGone));
    W0.cq.userData.mu.uClip.value = RM ? 1.01 : 0.02 + seg(P, ...T.ctype) * 0.99; setOpacity(W0.cq, (cIn0 > 0.5 ? 1 : 0) * (1 - cGone));
    const sendK = bump(P, T.send - 0.004, T.send + 0.01); cmp.userData.mu.uFlash.value = sendK;
    const ccaret = cmp.localToWorld(V(W0.cq.position.x - W0.cq.userData.w / 2 + W0.cq.userData.w * Math.min(1, W0.cq.userData.mu.uClip.value) + 0.04, W0.cq.position.y, 0.1));
    const chipDot = W0.reply.localToWorld(V(-W0.reply.userData.w / 2 + 32 / 760 * W0.reply.userData.w, -0.03, 0.05));
    if (P >= T.fly[0] && !W0.sentPuff) { W0.sentPuff = true; const r = ai.puffs[puffN++ % ai.puffs.length]; r.userData.t = T.fly[0]; r.userData.at = chipDot.clone(); }
    if (P < T.fly[0]) W0.sentPuff = false;
    // 뛰어드는 빛줄기
    const dv = bump(P, T.fly[0], T.fly[1] + 0.01); W0.streaks.material.uniforms.uA.value = dv * 0.85; W0.streaks.material.uniforms.uOff.value = seg(P, T.fly[0], T.fly[1] + 0.01) * 140; W0.streaks.visible = dv > 0.01;
    const scaleOn = 1 - sstep(seg(P, T.away[0], T.cage[0] + 0.012));
    W0.city.material.uniforms.uP.value = P; W0.city.material.uniforms.uK.value = scaleOn;
    W0.threads.material.opacity = 0.55 * scaleOn * sstep(seg(P, T.enter, T.wave[1]));
    W0.icons.forEach((m) => {
      const u = m.userData, on = outBack(seg(P, u.lit, u.lit + 0.03));
      m.material.uniforms.uA.value = clamp(on) * scaleOn * (1 - sstep(seg(P, T.board[0], T.board[1])));
      m.visible = m.material.uniforms.uA.value > 0.01;
      m.position.copy(u.home); m.position.y += Math.sin(time * u.sp + u.ph) * 0.12;
      m.quaternion.copy(cam.quaternion); m.rotateZ(Math.sin(time * u.sp * 0.7 + u.ph) * 0.12);
      m.scale.setScalar(Math.max(0.001, on) * m.scale.x / Math.max(0.001, m.userData.lastOn || 1)); m.userData.lastOn = Math.max(0.001, on);
    });
    // ① 검색창: 나타남 → 타자 → 엔터 → 결과 뒤 위로 빠짐
    const bar = W0.bar, bIn = outBack(seg(P, ...T.bar)), bOut = s5(seg(P, T.launch[1] - 0.03, T.launch[1] + 0.02));
    bar.scale.set(1, Math.max(0.001, bIn), 1); bar.position.y = 2.3 + bOut * 1.2;
    setOpacity(bar, Math.min(1, bIn * 1.5) * (1 - bOut));
    W0.q.userData.mu.uClip.value = RM ? 1.01 : 0.02 + seg(P, ...T.type) * 0.99;
    setOpacity(W0.q, (bIn > 0.5 ? 1 : 0) * (1 - bOut));
    const enter = bump(P, T.enter - 0.004, T.enter + 0.012);
    bar.userData.mu.uFlash.value = enter;
    const caret = V(W0.q.position.x - W0.q.userData.w / 2 + W0.q.userData.w * Math.min(1, W0.q.userData.mu.uClip.value) + 0.06, bar.position.y, 0.12);

    // ② 결과 목록: 떨어짐 → 하나씩 눌림 → 웹 창으로 날아가 펼쳐짐
    let aiP = null;
    W0.rows.forEach((r) => {
      const u = r.userData, i = u.i, t0 = T.results[0] + i * 0.0045;
      const inn = outC(seg(P, t0, t0 + 0.016));
      const go0 = T.launch[0] + i * 0.009, go = s5(seg(P, go0, go0 + 0.035));
      const pg = u.page;
      const from = u.slot.clone(); from.y += (1 - inn) * 0.25;
      const mid = from.clone().lerp(pg.userData.home, 0.5); mid.y += 1.6;
      bez(from, mid, pg.userData.home, go, r.position);
      r.quaternion.copy(cam.quaternion).slerp(pg.userData.q0, go);
      r.scale.setScalar(lerp(1, 0.6, go));
      setOpacity(r, inn * (1 - seg(go, 0.8, 1)));
      r.userData.mu.uFlash.value = bump(P, go0 - 0.008, go0 + 0.004);
      if (go > 0 && go < 1) beam(from, r.position, Math.sin(Math.PI * go) * 0.8, go, 0.1);
    });
    // 물결
    W0.rings.forEach((r, i) => {
      const s = seg(P, T.wave[0] + i * 0.025, T.wave[0] + 0.1 + i * 0.025);
      r.visible = s > 0 && s < 1; r.position.copy(ORIGIN); r.scale.setScalar(0.5 + outC(s) * 20); r.material.opacity = (1 - s) * 0.1; r.rotation.set(time * 0.1, time * 0.07, 0);
    });
    W0.net.material.uniforms.uP.value = P;
    const sculpting = sstep(seg(P, T.cage[0] - 0.03, T.cage[1]));
    const slideK = sstep(seg(P, T.board[0], T.board[1]));
    W0.net.material.uniforms.uK.value = 1 - clean;
    for (const g of W0.pages) {
      const u = g.userData, f = RM ? (P > u.lit ? 1 : 0) : seg(P, u.lit, u.lit + 0.035);
      g.scale.set(1, Math.max(0.001, outBack(f, 2.2)), 1);
      g.position.y = u.home.y + Math.sin(time * 0.6 + u.ph) * 0.05;
      g.quaternion.copy(u.q0); g.rotateX(tilt);
      { const d = g.position.distanceTo(ORIGIN) / 16, cl = sstep(seg(P, T.away[0] + d * 0.02, T.away[0] + d * 0.02 + 0.03)); g.scale.multiplyScalar(Math.max(0.001, 1 - cl * 0.4)); setOpacity(g, Math.min(1, f * 3) * (1 - cl)); }
      u.mu.uFlash.value = bump(f, 0.0, 1.0) * 0.9;
    }
    const pk = W0.packets, pa = pk.geometry.attributes.position, flow = sstep(seg(P, T.wave[0], T.wave[1])) * (1 - 0.7 * sculpting) * (1 - slideK);
    pk.material.uniforms.uA.value = flow * (1 - clean);
    pk.userData.list.forEach((d, i) => {
      const [a, b] = W0.edges[d.e]; let t = (d.ph + time * d.sp * 0.25) % 1; if (d.dir) t = 1 - t;
      q1.copy(a).lerp(b, t); pa.setXYZ(i, q1.x, q1.y, q1.z);
    });
    pa.needsUpdate = true;
    // 지구: 검색이 시작되면 떠오르고, 3D 작업으로 넘어가면 옅어진다
    const gOn = sstep(seg(P, T.enter - 0.005, T.wave[0] + 0.02)) * (1 - clean);
    W0.globe.rotation.y = time * 0.04; W0.globe.position.y = 6.0 + Math.sin(time * 0.3) * 0.12;
    W0.gDots.material.uniforms.uA.value = 0.9 * gOn; W0.gLines.material.opacity = 0.35 * gOn; W0.hang.material.opacity = 0.5 * gOn * sstep(seg(P, T.wave[0], T.wave[1]));
    const apa = W0.arcPk.geometry.attributes.position;
    W0.arcs.forEach((A, i) => {
      const on = sstep(seg(P, T.enter + A.d, T.enter + A.d + 0.04)) * gOn;
      A.ln.material.opacity = 0.75 * on;
      const t = (A.ph + time * A.sp) % 1, f = t * 48, k = Math.floor(f), v = A.pts[k].clone().lerp(A.pts[Math.min(48, k + 1)], f - k);
      apa.setXYZ(i, v.x, v.y, v.z);
    });
    apa.needsUpdate = true; W0.arcPk.material.uniforms.uA.value = gOn;
    // ③ 수집 · 확인
    let charge = 0;
    for (const g of W0.snips) {
      const u = g.userData, mu = u.mu, pg = u.page;
      if (P < u.t0) { setOpacity(g, 0); u.puffed = false; continue; }
      nrm.set(0, 0, 1).applyQuaternion(pg.quaternion);
      const at = pg.position.clone().addScaledVector(nrm, 0.05);
      const pull = seg(P, u.t0, u.t0 + 0.012), fly = s5(seg(P, u.t0 + 0.008, u.t0 + 0.04));
      const ck = seg(P, u.t0 + 0.028, u.t0 + 0.04);
      const lifted = at.clone().addScaledVector(nrm, 0.5 * outC(pull));
      const near = ORIGIN.clone().addScaledVector(u.side, 0.95);
      const mid = lifted.clone().lerp(near, 0.5); mid.y += 1.2;
      bez(lifted, mid, near, fly, g.position);
      g.position.y += Math.sin(time * 1.4 + u.ph) * 0.02 * fly;
      g.quaternion.copy(pg.quaternion).slerp(cam.quaternion, fly); g.rotateX(tilt * 0.6);
      g.scale.setScalar(1);
      mu.uScan.value = ck > 0 && ck < 1 ? ck : 0; mu.uFade.value = 0; mu.uRim.value = 0;
      if (u.ok) {
        const bp = outBack(seg(P, u.t0 + 0.036, u.t0 + 0.046));
        u.badge.scale.setScalar(0.16 * Math.max(0, bp)); u.badge.material.opacity = clamp(bp * 2);
        mu.uRim.value = sstep(ck);
        const ab = s5(seg(P, u.t0 + 0.048, u.t0 + 0.058));
        g.position.lerp(ORIGIN, ab); g.scale.setScalar(Math.max(0.001, 1 - ab));
        setOpacity(g, ab >= 1 ? 0 : 1 - ab * 0.3);
        if (ab > 0 && !u.puffed) { u.puffed = true; const r = ai.puffs[puffN++ % ai.puffs.length]; r.userData.t = u.t0 + 0.048; r.userData.at = null; }
        if (ab <= 0) u.puffed = false;
        if (ab >= 1) charge++;
      } else {
        mu.uFade.value = sstep(ck);
        const dr = s5(seg(P, u.t0 + 0.042, u.t0 + 0.07));
        if (dr > 0) {
          g.position.lerpVectors(near, u.rest, dr * dr);
          g.quaternion.slerp(tq.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, u.ph)), dr);
        }
        setOpacity(g, (1 - dr * 0.45) * (1 - sstep(seg(P, T.cage[0] - 0.04, T.cage[0]))));
      }
      if (fly > 0 && fly < 1) beam(lifted, g.position, Math.sin(Math.PI * fly) * 0.9, fly, 0.2);
      if (ck > 0 && ck < 1) beam(ORIGIN, g.position, Math.sin(Math.PI * ck), ck, 0.02);
    }
    ai.puffs.forEach((r) => {
      const s = r.userData.t !== undefined ? seg(P, r.userData.t, r.userData.t + 0.025) : 1;
      r.visible = s > 0 && s < 1; r.position.copy(r.userData.at || ORIGIN); r.quaternion.copy(cam.quaternion); r.scale.setScalar(0.2 + s * 1.4); r.material.opacity = (1 - s) * 0.4;
    });

    // ④ 기획 문서: 펼쳐지고, 단어가 모여 줄이 써지고, 옆으로 비켜난다
    const doc = W0.doc, dIn = outBack(seg(P, T.outline[0], T.outline[0] + 0.02)), dAway = s5(seg(P, ...T.away));
    doc.position.lerpVectors(OUTLINE_POS, OUTLINE_AWAY, dAway); doc.scale.set(lerp(1, 0.7, dAway), Math.max(0.001, dIn) * lerp(1, 0.7, dAway), 1);
    doc.quaternion.setFromEuler(new THREE.Euler(tilt * 0.5, lerp(0, 0.55, dAway), 0));
    setOpacity(doc, Math.min(1, dIn * 1.5) * (1 - sstep(seg(P, T.away[1] - 0.01, T.cage[0] + 0.02))));
    // 제목 → 줄마다 한 글자씩. 초록 커서가 지금 쓰는 자리에 있다
    const tk = seg(P, ...T.dtitle); W0.dtitle.userData.mu.uClip.value = RM ? 1.01 : tk * 1.02; setOpacity(W0.dtitle, dIn > 0.5 ? 1 - slideK * 0.75 : 0);
    let cur = tk > 0 && tk < 1 ? [W0.dtitle, tk] : null;
    W0.drows.forEach((r, i) => { const k = seg(P, ROW_T(i), ROW_T(i) + ROW_D); r.userData.mu.uClip.value = RM ? 1.01 : k * 1.02; setOpacity(r, dIn > 0.5 ? 1 - slideK * 0.75 : 0); if (k > 0 && k < 1) cur = [r, k]; });
    const writing = P >= T.dtitle[0] && P < ROW_T(OUTLINE.length - 1) + ROW_D + 0.004;
    if (cur) W0.caret.position.set(cur[0].position.x - cur[0].userData.w / 2 + cur[0].userData.w * cur[0].userData.mu.uClip.value + 0.02, cur[0].position.y, 0.035);
    W0.caret.material.opacity = writing ? (Math.sin(time * 9) > -0.3 ? 1 : 0.2) : 0;
    const writeK = writing ? 0.5 : 0;
    doc.updateMatrixWorld();

    // ⑤ 단어 떼: 흡수된 조각에서 흩어져 떠돌다 → 문서 줄 / 차 표면으로 다시 모인다
    const S = swarm, n = wordsSt.length;
    for (let i = 0; i < n; i++) {
      const w = wordsSt[i], born = w.born;
      let a = 0, sz = 1;
      const pos = q1;
      if (P >= born && w.page.visible) {
        // 표면에서 살짝 떠오름 → 곡선으로 AI 근처까지 → 천천히 맴돎
        const peel = outC(seg(P, born, born + 0.008)), fly = s5(seg(P, born + 0.006, born + 0.045));
        nrm.set(0, 0, 1).applyQuaternion(w.page.quaternion);
        const start = w.onPage.clone().applyMatrix4(w.page.matrixWorld).addScaledVector(nrm, 0.25 * peel);
        const drift = V(Math.sin(time * w.sp * 0.6 + w.ph) * 0.12, Math.sin(time * w.sp * 0.5 + w.ph * 2) * 0.08, Math.cos(time * w.sp * 0.45 + w.ph) * 0.12);
        const floating = q2.copy(w.scat).add(drift);
        const mid = start.clone().lerp(floating, 0.5); mid.y += 0.9;
        bez(start, mid, floating, fly, pos);
        a = Math.min(1, peel * 1.5); sz = lerp(0.8, 1, fly);
        if (w.toDoc) {
          const rp = W0.drows[w.row], rowT = ROW_T(w.row) + w.frac * ROW_D;
          const g2 = s5(seg(P, rowT - 0.022, rowT));
          const tgt = V(rp.position.x - rp.userData.w / 2 + w.frac * rp.userData.w, rp.position.y, 0.06).applyMatrix4(doc.matrixWorld);
          const mid = pos.clone().lerp(tgt, 0.5); mid.y += 0.6;
          bez(pos.clone(), mid, tgt, g2, pos);
          sz = 1 - g2 * 0.7; a *= 1 - seg(g2, 0.7, 0.95);
          if (P < T.outline[0] - 0.02) a *= 1; // 떠도는 중
        } else if (P > T.cage[0]) a *= 1 - seg(P, T.cage[0], T.cage[0] + 0.05);
      }
      S.P[i * 3] = pos.x; S.P[i * 3 + 1] = pos.y; S.P[i * 3 + 2] = pos.z;
      S.S[i * 2] = w.w * sz; S.S[i * 2 + 1] = w.h * sz;
      S.A[i] = a; S.G[i] = w.g * 0.8;
    }
    S.g.attributes.aP.needsUpdate = true; S.g.attributes.aS.needsUpdate = true; S.g.attributes.aA.needsUpdate = true; S.g.attributes.aG.needsUpdate = true;
    if (writing) { const cy = W0.caret.getWorldPosition(V(0, 0, 0)).y; aiP = doc.localToWorld(V(doc.userData.w / 2 + 0.38, 0, 0.2)); aiP.y = cy; beam(aiP, W0.caret.getWorldPosition(V(0, 0, 0)), 0.7, (time * 2) % 1, 0.0); }

    // ⑥ 생성: 와이어 틀 → 단어가 내려앉으며 차체가 채워진다
    const scanX = P < T.scan[0] ? -9 : P >= T.scan[1] ? 9 : lerp(CAR_X0, CAR_X1, seg(P, ...T.scan));
    SCANU.value = scanX;
    floor.material.uniforms.uHiK.value = 0.35 * sculpting * (1 - 0.7 * slideK);
    if (car.ready) {
      car.cage.material.uniforms.uY.value = lerp(-0.1, topY + 0.12, sstep(seg(P, ...T.cage)));
      car.cage.material.uniforms.uA.value = sstep(seg(P, T.cage[0], T.cage[0] + 0.015)) * (1 - seg(P, T.scan[1] - 0.02, T.scan[1] + 0.02));
      car.shadow.material.opacity = 0.85 * seg(scanX, CAR_X0, CAR_X1) + 0.15 * sculpting;
      const built = P >= T.scan[1];
      if (car.cast !== built) { car.cast = built; car.pivot.traverse((o) => { if (o.isMesh && o !== car.shadow) o.castShadow = built; }); }
      car.pivot.visible = P >= T.cage[0] - 0.01;
      if (P >= T.scan[0] && P < T.scan[1]) {
        aiP = V(scanX - 0.2, topY + 0.8, Math.sin(time * 1.6) * 0.5);
        // 지금 써지는 코드 줄에서 AI 로, AI 에서 스캔 앞으로
        const line = clamp(Math.floor(seg(P, ...T.scan) * CODE.length), 0, CODE.length - 1);
        const lineP = W0.code.localToWorld(V(-W0.code.userData.w / 2 + 0.9, W0.code.userData.h / 2 - (84 + line * 36 - 6) / 420 * W0.code.userData.h, 0.05));
        beam(lineP, ai.grp.position, 0.85, (time * 1.6) % 1, 0.15);
        for (let k = 0; k < 3; k++) beam(ai.grp.position, V(scanX, 0.25 + ((time * 0.9 + k * 0.37) % 1) * (topY - 0.3), ((k * 0.61 + time * 0.3) % 1) * 1.6 - 0.8), 0.75, (time * 2 + k * 0.33) % 1, 0.0);
      }
      // ⑦ 장 + 모션: 판이 서고, 재생 머리가 지나가며 차가 돌고 이름표가 붙는다
      const play = seg(P, ...T.play);
      // 다 깎이면 옆모습에서 앞 3/4 쪽으로 천천히 돌아 입체가 드러난다(약 34°). 그 뒤로는 턴테이블처럼 ±6° 천천히 오간다
      const turn = s5(seg(P, T.scan[1] - 0.002, T.fitcar[0] + 0.01));
      const sway = (P >= T.scan[1] && !RM ? 1 : 0) * Math.sin(time * 0.38) * 0.1 * turn;
      const rotY = -0.6 * turn + sway + (P < T.play[0] ? 0 : -0.28 * s5(seg(play, 0.1, 0.4)) + 0.28 * s5(seg(play, 0.55, 0.85)));
      car.pivot.rotation.y = rotY;
      const fit = s5(seg(P, ...T.fitcar));
      car.pivot.scale.setScalar(lerp(1, 0.6, fit));
      car.pivot.position.set(lerp(0, 1.42, fit), lerp(0, 0.86, fit), lerp(0, -1.08, fit) + 0.36 * turn * fit);   // 돌아도 뒤꽁무니가 판에 묻히지 않게 살짝 앞으로
      W0.carShadow.material.opacity = 0.75 * fit * sstep(seg(P, T.board[0], T.board[1]));
      if (fit > 0 && fit < 1) beam(ai.grp.position, car.pivot.position.clone().add(V(0, 0.4, 0)), Math.sin(Math.PI * fit), fit, 0.05);
      car.pivot.updateMatrixWorld(true);
      car.labels.forEach((L) => {
        const k = outBack(seg(P, L.time, L.time + 0.02));
        const wp = L.at.clone().applyMatrix4(car.pivot.matrixWorld);
        L.p.position.copy(wp); L.p.quaternion.copy(cam.quaternion); L.p.position.add(right.clone().multiplyScalar(L.p.userData.w / 2 + 0.04));
        L.p.scale.setScalar(Math.max(0.001, k)); setOpacity(L.p, clamp(k));
        L.ln.material.opacity = 0.7 * clamp(k); L.dot.material.opacity = clamp(k);
        L.ln.geometry.attributes.position.setXYZ(1, ...lerpArr(L.dot.position, L.at, clamp(k))); L.ln.geometry.attributes.position.needsUpdate = true;
      });
    }
    const code = W0.code, cIn = outBack(seg(P, T.cage[0], T.cage[0] + 0.02)), cOut = s5(seg(P, T.scan[1], T.board[0] + 0.02));
    code.scale.set(1, Math.max(0.001, cIn), 1); setOpacity(code, Math.min(1, cIn * 1.5) * (1 - cOut));
    code.userData.mu.uClipY.value = RM ? 1.01 : lerp(0.12, 1.01, seg(P, T.cage[0] + 0.01, T.scan[1] - 0.01));
    { const ky = Math.min(1, code.userData.mu.uClipY.value), b = code.userData.body; b.scale.y = ky; b.position.y = code.userData.h * 0.985 / 2 * (1 - ky); }   // 판 두께도 써진 줄까지만
    const board = W0.board, bk = outC(seg(P, ...T.board));
    board.position.y = lerp(-2.1, 2.03, outC(seg(P, T.frame[0] - 0.012, T.frame[0] + 0.004)));
    // 테두리: 네 변이 차례로 그려지고, 판(흰 면)이 채워진다
    const fr = seg(P, ...T.frame), frOut = seg(P, ...T.guidesOut);
    W0.frame.forEach((m) => { const k = outC(seg(fr, m.userData.i * 0.22, m.userData.i * 0.22 + 0.34)); m.scale.set(m.userData.i % 2 ? 1 : Math.max(0.001, k), m.userData.i % 2 ? Math.max(0.001, k) : 1, 1); m.material.opacity = k > 0 ? 0.9 * (1 - frOut * 0.85) : 0; });
    setOpacity(board, sstep(seg(P, T.frame[0] + 0.01, T.frame[1] + 0.008)));
    setOpacity(W0.ratio, bump(P, T.frame[0] + 0.008, T.grid[1]));
    // 12단 격자 · 여백
    const gk = seg(P, ...T.grid);
    W0.cols.forEach((m, i) => { const k = outC(seg(gk, i * 0.05, i * 0.05 + 0.35)); m.scale.y = Math.max(0.001, k); m.material.opacity = 0.55 * k * (1 - frOut); });
    W0.rows2.forEach((m, i) => { const k = outC(seg(gk, 0.3 + i * 0.12, 0.65 + i * 0.12)); m.scale.x = Math.max(0.001, k); m.material.opacity = 0.55 * k * (1 - frOut); });
    setOpacity(W0.gridLabel, sstep(seg(gk, 0.2, 0.6)) * (1 - frOut));
    // 요소가 격자에 맞춰 들어온다: 제목 타자 → 부제 → 큰 숫자(되튐) → 글머리 → 그림 자리
    const typeEl = (p, a, b) => { const k = seg(P, a, b); p.userData.mu.uClip.value = RM ? 1.01 : k * 1.02; setOpacity(p, k > 0 ? 1 : 0); return k; };
    const lt = typeEl(W0.title, ...T.ltitle), ls = typeEl(W0.lsub, ...T.lsub);
    const nk = outBack(seg(P, ...T.lnum)); W0.lnum.scale.setScalar(Math.max(0.001, nk)); setOpacity(W0.lnum, clamp(nk * 1.5));
    setOpacity(W0.lnumL, sstep(seg(P, T.lnum[0] + 0.008, T.lnum[1])));
    W0.lbul.forEach((p, i) => { const a = T.lbul[0] + i * 0.009; typeEl(p, a, a + 0.012); });
    const hk = outC(seg(P, ...T.holder)), hOut = seg(P, T.fitcar[1] - 0.012, T.fitcar[1] + 0.006);
    W0.holder.scale.set(Math.max(0.001, hk), Math.max(0.001, hk), 1); setOpacity(W0.holder, hk * (1 - hOut));
    // 요소마다 붙는 순간 격자에 초록 테
    [[W0.title, T.ltitle], [W0.lnum, T.lnum], [W0.holder, T.holder]].forEach(([p, t]) => { p.userData.mu.uFlash.value = bump(P, t[1] - 0.006, t[1] + 0.01) * 0.6; });
    const tlk = outC(seg(P, ...T.tl)), play = seg(P, ...T.play);
    setOpacity(W0.tl, tlk);
    W0.head.material.opacity = tlk; W0.head.position.x = W0.tl.position.x - W0.tl.userData.w / 2 + play * W0.tl.userData.w;
    W0.keys.forEach((d) => { const on = play >= d.userData.k; d.material.opacity = tlk; d.material.color.set(on ? '#1B8A4E' : '#B0B8C1'); d.scale.setScalar(on ? 1 + bump(play, d.userData.k, d.userData.k + 0.06) * 0.6 : 1); });
    const cursorOn = (p, k) => board.localToWorld(V(p.position.x - p.userData.w / 2 + p.userData.w * k + 0.25, p.position.y + 0.25, 0.4));
    if (P >= T.frame[0] && P < T.grid[1]) aiP = board.localToWorld(V(-3.6 + seg(P, T.frame[0], T.grid[1]) * 7.2, 2.3, 0.5));
    else if (P >= T.ltitle[0] && P < T.ltitle[1]) aiP = cursorOn(W0.title, lt);
    else if (P >= T.lsub[0] && P < T.lnum[0]) aiP = cursorOn(W0.lsub, ls);
    else if (P >= T.lnum[0] && P < T.lbul[0]) aiP = board.localToWorld(V(W0.lnum.position.x + 0.9, 0.7, 0.5));
    else if (P >= T.lbul[0] && P < T.holder[0]) aiP = board.localToWorld(V(-1.4, -0.62 - Math.min(2, Math.floor(seg(P, ...T.lbul) * 3)) * 0.27 + 0.25, 0.5));
    else if (P >= T.holder[0] && P < T.fitcar[1]) aiP = board.localToWorld(V(1.4, 1.3, 0.6));
    if (P >= T.play[0]) aiP = board.localToWorld(W0.head.position.clone().add(V(0, 0.35, 0.3)));
    if (P >= T.chip[0] && P < T.fly[0]) aiP = chipDot;
    if (P >= T.fly[0] && P < T.bar[0]) aiP = chipDot.clone().lerp(V(0, 2.35, 0.3), s5(seg(P, ...T.fly)));

    // AI: 스프링으로 따라간다(되튐이 있는 관성)
    let want;
    if (P < T.send) want = ccaret;
    else if (P < T.chip[0]) want = ccaret;
    else if (P >= T.bar[0] && P < T.enter) want = caret;
    else if (P >= T.scan[1] && P < T.board[0]) want = V(CAR_X1 + 0.6, topY + 1.2, 0.4);
    else want = aiP || (P >= T.cage[0] ? V(CAR_X0 - 0.3, topY + 0.8, 0) : ORIGIN.clone().add(V(Math.sin(time * 0.5) * 0.12, Math.sin(time * 0.8) * 0.08, 0)));
    if (P < T.chip[0]) { ai.pos.copy(want); ai.vel.set(0, 0, 0); }
    else { const k = 70, d = 2 * Math.sqrt(k) * 0.85, dt = 1 / 60; ai.vel.addScaledVector(q1.copy(want).sub(ai.pos), k * dt).multiplyScalar(1 - d * dt); ai.pos.addScaledVector(ai.vel, dt); }
    const blink = (P < T.ctype[1] || (P >= T.bar[0] && P < T.type[1])) ? 0.65 + 0.35 * (Math.sin(time * 7) > 0 ? 1 : 0.3) : 1;
    const energy = 1 + enter * 0.5 + sendK * 0.4 + charge * 0.04;
    const work = sstep(seg(P, T.cage[0], T.scan[0])) * (1 - seg(P, T.scan[1], T.scan[1] + 0.03));
    ai.grp.position.copy(ai.pos);
    ai.grp.scale.setScalar(blink * Math.min(1.2, energy) * (1 + Math.sin(time * 3.2) * 0.05));
    ai.ring.material.opacity = 0.85 * work; ai.ring2.material.opacity = 0.45 * work;
    ai.ring.rotation.set(Math.PI / 2 + Math.sin(time) * 0.2, time * 1.3, 0); ai.ring2.rotation.set(Math.PI / 2.4, -time * 0.9, time * 0.4);
    const TP = ai.trail.pts; TP[0].copy(ai.pos);
    for (let i = 1; i < TP.length; i++) TP[i].lerp(TP[i - 1], 0.42);
    ai.trail.update(cam, (t) => 1 - t); ai.trail.mesh.material.uniforms.uA.value = 0.55;
    // 초점은 지금 일하는 자리를 따라간다
    const want2 = P < T.fly[0] ? cmp.position : P < T.outline[0] ? ORIGIN : P < T.away[1] ? doc.position : P < T.board[0] ? q1.set(0, 0.8, 0) : board.position;
    focusPt.lerp(want2, P < T.fly[0] || RM ? 1 : 0.07);
    fwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
    fx.focus = Math.max(1.5, q2.copy(focusPt).sub(cam.position).dot(fwd));
    const inNet = 1 - sstep(seg(P, T.outline[0] - 0.02, T.outline[0] + 0.03));   // 인터넷 세상(조사 · 확인): 배경이 주인공이라 뒤는 흐리지 않는다
    fx.far = lerp(1, 0.12, inNet) * (1 - 0.55 * slideK); fx.near = 1 - 0.55 * slideK; fx.vig = deep * (1 - 0.5 * inNet); fx.t = time;
    fx.ca = Math.min(0.02, Math.abs(state.vel) * 0.06);   // 빠르게 내릴 때만 가장자리가 아주 조금 갈라진다
  }
  const lerpArr = (a, b, t) => [lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t)];

  // 숨은 것(아직 등장 전)까지 셰이더를 미리 만들고, 텍스처를 한 장씩 나눠 올린다 → 스크롤 중 첫 등장에서 멈칫하지 않게
  async function warm(root) {
    const hid = []; root.traverse((o) => { if (!o.visible) { hid.push(o); o.visible = true; } });
    let pr = null; try { pr = renderer.compileAsync(root, cam, scene); } catch { /* 선택 */ }
    hid.forEach((o) => { o.visible = false; });
    try { await pr; } catch { /* 선택 */ }
    // 그림자 지도용 셰이더까지: 캔버스가 아직 투명할 때 전부 켠 채로 한 번 그려 둔다
    if (root === scene && !el.classList.contains('fg-ready')) {
      hid.forEach((o) => { o.visible = true; }); renderer.shadowMap.needsUpdate = true;
      try { if (post) post.render(scene, cam, fx); else renderer.render(scene, cam); } catch { /* 선택 */ }
      hid.forEach((o) => { o.visible = false; });
    }
    const texs = new Set();
    root.traverse((o) => { (Array.isArray(o.material) ? o.material : o.material ? [o.material] : []).forEach((m) => {
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap']) if (m[k]?.isTexture) texs.add(m[k]);
      if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u.value?.isTexture) texs.add(u.value);
    }); });
    for (const t of texs) { try { renderer.initTexture(t); } catch { /* 선택 */ } await new Promise((r) => setTimeout(r, 0)); }
  }

  let W = 1, H = 1;
  function resize() {
    const r = el.getBoundingClientRect(); W = Math.max(2, r.width); H = Math.max(2, r.height);
    renderer.setSize(W, H, false);
    if (post) { try { post.setSize(W, H, PR); } catch { post = null; renderer.toneMapping = THREE.NeutralToneMapping; } }
    // 화각: 16:10 기준 가로 화각을 지킨다 → 세로 · 좁은 화면에서도 차와 판이 잘리지 않는다(세로 화각은 넓어진다)
    const a = W / H, hHalf = Math.tan(THREE.MathUtils.degToRad(34 / 2)) * (a >= 1 ? 1.6 : 1.3);   // 세로 화면은 양옆을 조금 잘라 차를 크게
    cam.aspect = a; cam.fov = a >= 1.6 ? 34 : Math.min(78, THREE.MathUtils.radToDeg(2 * Math.atan(hHalf / a)));
    // 왼쪽 아래 박자 글을 비우려고 투영 중심을 조금 오른쪽 · 위로
    if (a >= 1.2) cam.setViewOffset(W, H, -W * 0.035, H * 0.03, W, H); else cam.setViewOffset(W, H, 0, H * 0.06, W, H);
    cam.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize); ro.observe(el);

  let last = performance.now(), raf = 0;
  function tick(now) {
    raf = state.on ? requestAnimationFrame(tick) : 0;
    const dt = Math.min(0.05, (now - last) / 1000); last = now; state.t += dt;
    if (!state.ready) return;
    state.prevP = state.p;
    state.p += (state.target - state.p) * (RM ? 1 : 1 - Math.exp(-dt * 3.2));
    if (Math.abs(state.target - state.p) < 1e-5) state.p = state.target;
    state.vel = lerp(state.vel, (state.p - state.prevP) / Math.max(dt, 1e-3), 0.1);
    state.mx = lerp(state.mx, state.tmx, 1 - Math.exp(-dt * 3.5)); state.my = lerp(state.my, state.tmy, 1 - Math.exp(-dt * 3.5));
    const t0 = DBG ? performance.now() : 0;
    update(state.p, state.t);
    const t1 = DBG ? performance.now() : 0;
    if (post) post.render(scene, cam, fx); else renderer.render(scene, cam);
    if (DBG) { DBG.upd += t1 - t0; DBG.rnd += performance.now() - t1; DBG.n++; }
  }
  // 측정용(?fgdebug): 프레임마다 update · render 에 쓴 시간과 그리기 호출 수를 모은다
  const DBG = /[?&]fgdebug/.test(location.search) ? (window.__fg = { upd: 0, rnd: 0, n: 0, renderer, scene, reset() { this.upd = this.rnd = this.n = 0; } }) : null;
  const start = () => { if (!state.on) { state.on = true; last = performance.now(); raf = requestAnimationFrame(tick); } };
  const stop = () => { state.on = false; cancelAnimationFrame(raf); raf = 0; };
  const io = new IntersectionObserver(([e]) => (e.isIntersecting && !document.hidden ? start() : stop()), { rootMargin: '20% 0px' });
  io.observe(el);
  const onVis = () => { if (document.hidden) stop(); else { const r = el.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) start(); } };
  document.addEventListener('visibilitychange', onVis);
  const onMove = (e) => { state.tmx = (e.clientX / innerWidth) * 2 - 1; state.tmy = -((e.clientY / innerHeight) * 2 - 1); };
  addEventListener('pointermove', onMove, { passive: true });

  const ready = (async () => {
    try { await Promise.all([document.fonts.load('700 84px Pretendard'), document.fonts.load('600 14px Pretendard')]); } catch { /* 대체 글꼴 */ }
    const ims = await Promise.all(IMGS.map(loadImg));
    IMGS.forEach((n, i) => { if (ims[i]) img[n] = ims[i]; });
    build(); resize();
    await warm(scene);
    el.classList.add('fg-ready');
  })();
  // 차는 장면을 만든 뒤 바로 불러온다(페이지 첫 로딩 화면이 이것까지 기다린다 → 스크롤 중에 차를 올리느라 멈칫하지 않는다)
  const loaded = ready.then(loadCar).catch((err) => console.warn('forge car', err));

  return {
    set(p) { state.target = clamp(p); if (RM) state.p = state.target; },
    get progress() { return state.p; },
    ready, loaded,
    destroy() { stop(); io.disconnect(); ro.disconnect(); document.removeEventListener('visibilitychange', onVis); removeEventListener('pointermove', onMove); post?.dispose(); renderer.dispose(); treeEl.remove(); cv.remove(); },
  };
}
