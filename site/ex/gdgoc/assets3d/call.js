// 15장 Gemini 호출 한 번 — 두 번째 판 (첫 판은 _bak/before-call2/).
// 첫 판은 가로로 긴 띠 위를 카메라가 훑으며 '틀 · 렌즈 · 뚜껑'을 보였는데, 흰 물건이 흰 바탕에 묻히고 작아서 안 보였다.
// 이번 판은 카메라를 거의 고정하고 큰 무대 하나에서 '응답 양식 판' 을 주인공으로 둔다.
//   사진 · 지시문(왼쪽) → Gemini(떠 있는 구) → 응답 양식 판(오른쪽, 어두운 판 위에 항목마다 **정해진 칸(목록)** 이 있음)
// 단계: 0 보냄(사진 · 지시문 · 빈 양식)
//       1 Gemini 가 지시문을 읽고 사진을 훑으며 항목마다 칸 하나를 '고름' (글을 쓰는 게 아니라 목록에서 고른다)
//       2 서버 검사: 목록에 없는 값(자유 글)은 튕겨 나가고, 형식이 맞으면 항목마다 ✓
//       3 일정과 견줘 판정(선이 이어지고 도장이 쾅)
import { THREE, C, hex, FONT, MONO, createStage, canvasTex, ease, brackets } from './kit2.js';

const V = THREE.Vector3;
const BW = 3.6, BH = 3.8;                                   // 응답 양식 판 크기
const ROWS = [
  { key: 'bag_time', opts: ['MORNING', 'LUNCH', 'DINNER'], w: 0.98, pitch: 1.08, sel: 1 },
  { key: 'pills', opts: ['1', '2', '3', '4'], w: 0.74, pitch: 0.82, sel: 1 },
  { key: 'image_problem', opts: ['NONE', 'BLUR', 'DARK'], w: 0.98, pitch: 1.08, sel: 0 },
];
const ROW_Y = [0.86, -0.06, -0.98];                         // 항목 묶음의 기준 높이(판 안쪽 좌표)
const chipX = (k, j) => (j - (ROWS[k].opts.length - 1) / 2) * ROWS[k].pitch;
const chipY = (k) => ROW_Y[k] - 0.08;
const CH = 0.44;                                           // 칸(칩) 높이
const LABEL_DY = 0.4;
const LEFT = -1.57;

/* ---------- 그림(캔버스) ---------- */
function photoTex() {   // 인증 사진: 식탁 · 접시의 알약 둘 · 뜯은 약포('점심')
  return canvasTex(800, 600, (x, W, H) => {
    x.fillStyle = '#c9a57c'; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 46; i++) { x.fillStyle = `rgba(120,84,50,${0.04 + (i % 5) * 0.012})`; x.fillRect(0, (i * 41) % H, W, 3 + (i % 4)); }
    x.fillStyle = 'rgba(60,40,20,.24)'; x.beginPath(); x.ellipse(534, 336, 222, 200, 0, 0, 7); x.fill();
    x.fillStyle = '#f0eee9'; x.beginPath(); x.ellipse(520, 318, 215, 196, 0, 0, 7); x.fill();
    x.fillStyle = '#e3e0da'; x.beginPath(); x.ellipse(520, 318, 150, 134, 0, 0, 7); x.fill();
    // 알약 둘: 하양 원형 · 노랑 장방형
    x.fillStyle = 'rgba(0,0,0,.18)'; x.beginPath(); x.ellipse(476, 330, 42, 38, 0, 0, 7); x.fill();
    x.fillStyle = '#fff'; x.beginPath(); x.arc(470, 316, 40, 0, 7); x.fill(); x.strokeStyle = '#d6d3cc'; x.lineWidth = 3; x.beginPath(); x.moveTo(444, 316); x.lineTo(496, 316); x.stroke();
    x.save(); x.translate(572, 306); x.rotate(-0.3); x.fillStyle = 'rgba(0,0,0,.18)'; x.beginPath(); x.roundRect(-52, -20, 112, 52, 26); x.fill(); x.fillStyle = '#f5c93c'; x.beginPath(); x.roundRect(-54, -26, 112, 52, 26); x.fill(); x.fillStyle = 'rgba(255,255,255,.4)'; x.beginPath(); x.roundRect(-40, -18, 80, 12, 6); x.fill(); x.restore();
    // 뜯은 약포(왼쪽): 윗부분이 찢긴 비닐 + 시간 인쇄
    x.save(); x.translate(160, 316); x.rotate(-0.1);
    x.fillStyle = 'rgba(40,28,16,.22)'; x.beginPath(); x.roundRect(-104, -138, 224, 292, 8); x.fill();
    x.fillStyle = 'rgba(255,255,255,.86)'; x.beginPath(); x.moveTo(-110, -140); for (let k = 0; k <= 11; k++) x.lineTo(-110 + k * 20, -140 + (k % 2 ? 12 : -4)); x.lineTo(110, 140); x.lineTo(-110, 140); x.closePath(); x.fill();
    x.fillStyle = '#2e2e2e'; x.beginPath(); x.roundRect(-84, -50, 168, 92, 12); x.fill();
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `800 64px ${FONT}`; x.fillText('점심', 0, -6);
    x.fillStyle = '#8a8a8a'; x.font = `700 28px ${FONT}`; x.fillText('식후 30분', 0, 92);
    x.restore();
  });
}
function sheetTex() {   // 지시문: 실제 지시문의 요지
  return canvasTex(560, 390, (x, W, H) => {
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#ffc421'; x.fillRect(0, 0, W, 16);
    x.textBaseline = 'middle'; x.fillStyle = '#8a8a8a'; x.font = `700 38px ${FONT}`; x.fillText('지시문', 38, 62);
    x.fillStyle = '#2e2e2e'; x.font = `800 80px ${FONT}`; x.fillText('보이는 것만', 38, 160); x.fillText('그대로 적기', 38, 252);
    x.fillStyle = '#b3123b'; x.font = `700 44px ${FONT}`; x.fillText('추측 · 판단 금지', 38, 337);
  });
}
function boardTex() {   // 응답 양식 판의 앞면: 제목 · 항목 이름 · 칸 자리
  const S = 400, tx = (lx) => (lx / 3.5 + 0.5) * 1400, ty = (ly) => (0.5 - ly / 3.7) * 1480;
  return canvasTex(1400, 1480, (x, W, H) => {
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#343434'); g.addColorStop(1, '#262626'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.font = `800 104px ${FONT}`; x.fillText('응답 형식', tx(LEFT), ty(1.66));
    x.fillStyle = '#8a8a8a'; x.font = `600 54px ${MONO}`; x.textAlign = 'right'; x.fillText('JSON', tx(1.57), ty(1.68)); x.textAlign = 'left';
    x.fillStyle = '#4a4a4a'; x.fillRect(tx(LEFT), ty(1.44), tx(1.57) - tx(LEFT), 5);
    ROWS.forEach((r, k) => {
      x.fillStyle = '#d4d4d4'; x.font = `600 70px ${MONO}`; x.fillText(r.key, tx(LEFT), ty(ROW_Y[k] + LABEL_DY));
      r.opts.forEach((_, j) => {                                   // 칸 자리(칩이 놓이는 홈)
        const w = (r.w + 0.1) * S, h = (CH + 0.1) * S; x.fillStyle = '#1b1b1b'; x.beginPath(); x.roundRect(tx(chipX(k, j)) - w / 2, ty(chipY(k)) - h / 2, w, h, 36); x.fill();
      });
    });
  });
}
function chipTex(txt, w, h, color, font = MONO) {
  const PX = 320, W = Math.round(w * PX), H = Math.round(h * PX);
  return canvasTex(W, H, (x) => {
    x.clearRect(0, 0, W, H); x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle';
    const fs = Math.min(H * 0.5, (W * 0.9) / (txt.length * (font === MONO ? 0.62 : 0.95)));
    x.font = `800 ${fs}px ${font}`; x.fillText(txt, W / 2, H / 2 + fs * 0.04);
  });
}
function iconTex(kind) {
  return canvasTex(256, 256, (x) => {
    x.clearRect(0, 0, 256, 256);
    if (kind === 'ok') { x.fillStyle = hex(C.green); x.beginPath(); x.arc(128, 128, 120, 0, 7); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 30; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(70, 134); x.lineTo(112, 176); x.lineTo(190, 86); x.stroke(); }
    else if (kind === 'seal') {
      x.fillStyle = hex(C.green); x.beginPath(); x.arc(128, 128, 124, 0, 7); x.fill(); x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 7; x.beginPath(); x.arc(128, 128, 104, 0, 7); x.stroke();
      x.strokeStyle = '#fff'; x.lineWidth = 26; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(72, 134); x.lineTo(112, 172); x.lineTo(186, 88); x.stroke();
    }
  });
}
function planTex() {
  return canvasTex(640, 384, (x, W, H) => {
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = '#ffc421'; x.fillRect(0, 0, W, 14);
    x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillStyle = '#8a8a8a'; x.font = `700 38px ${FONT}`; x.fillText('오늘 일정', 36, 60);
    x.fillStyle = '#e2e2e2'; x.fillRect(W / 2 - 2, 108, 4, 230);
    x.textAlign = 'center';
    x.fillStyle = '#8a8a8a'; x.font = `700 36px ${FONT}`; x.fillText('시간', W * 0.25, 150); x.fillText('알약', W * 0.75, 150);
    x.fillStyle = '#2e2e2e'; x.font = `800 110px ${FONT}`; x.fillText('점심', W * 0.25, 252); x.fillText('2알', W * 0.75, 252);
  });
}
function discTex() {
  return canvasTex(256, 256, (x) => { const g = x.createRadialGradient(128, 128, 20, 128, 128, 126); g.addColorStop(0, 'rgba(232,227,214,1)'); g.addColorStop(0.7, 'rgba(236,232,222,.85)'); g.addColorStop(1, 'rgba(240,236,228,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); });
}

/* ---------- 모양 ---------- */
function rbox(w, h, d, r, mat) {   // 모서리 둥근 판
  const b = Math.min(0.022, r * 0.4), x = -w / 2 + b, y = -h / 2 + b, ww = w - 2 * b, hh = h - 2 * b, rr = Math.max(0.01, r - b), s = new THREE.Shape();
  s.moveTo(x + rr, y); s.lineTo(x + ww - rr, y); s.absarc(x + ww - rr, y + rr, rr, -Math.PI / 2, 0, false);
  s.lineTo(x + ww, y + hh - rr); s.absarc(x + ww - rr, y + hh - rr, rr, 0, Math.PI / 2, false);
  s.lineTo(x + rr, y + hh); s.absarc(x + rr, y + hh - rr, rr, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + rr); s.absarc(x + rr, y + rr, rr, Math.PI, Math.PI * 1.5, false);
  const dep = d - 2 * b, g = new THREE.ExtrudeGeometry(s, { depth: dep, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 10 });
  g.translate(0, 0, -dep / 2);
  const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; return m;
}
const phys = (o) => new THREE.MeshPhysicalMaterial(o);
const basic = (o) => new THREE.MeshBasicMaterial({ toneMapped: false, ...o });

export default function mount(el, o = {}) {
  const st = createStage(el, { cam: [0.1, 4.8, 13.0], target: [0.1, 1.9, 0], fov: 24, fitAspect: 1.6, yaw: 0.3, pitch: 0.08, sway: 0.02, contact: { w: 14, d: 7, x: 0, z: 0.5, opacity: 0.55 }, shadowRange: 9, ...o.stage });
  const R = st.root;
  const UP = new V(0, 1, 0), tmp = new V();
  const wp = (obj, x = 0, y = 0, z = 0) => { R.updateMatrixWorld(true); return R.worldToLocal(obj.localToWorld(new V(x, y, z))); };

  return st.build(4, () => {
    let curI = -1, first = true;

    /* ----- 바닥: 옅은 원판(흰 물건이 흰 바탕에 묻히지 않게) ----- */
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(9.8, 5.4), basic({ map: discTex(), transparent: true, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2; disc.position.set(0.1, 0.003, 0.3); disc.renderOrder = -2; R.add(disc); st.noShadow(disc);

    /* ----- 사진 + 지시문 ----- */
    const photoG = new THREE.Group(); R.add(photoG);
    const frameM = phys({ color: 0xffffff, roughness: 0.5, clearcoat: 0.3 }); st.scannable(frameM);
    photoG.add(rbox(1.62, 1.24, 0.07, 0.05, frameM));
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.125), basic({ map: photoTex() })); pic.position.z = 0.037; photoG.add(pic);
    const foot = rbox(0.9, 0.2, 0.5, 0.05, phys({ color: 0xd9d6cf, roughness: 0.6 })); foot.position.set(0, -0.58, -0.12); photoG.add(foot);
    const band = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.09), basic({ color: C.yellow, transparent: true, opacity: 0.6, depthWrite: false })); band.position.z = 0.045; band.visible = false; photoG.add(band); st.noShadow(band);
    const frame = (w, h, cx, cy) => { const b = brackets(w, h, { len: Math.min(w, h) * 0.3, t: 0.03 }); b.rotation.x = Math.PI / 2; const g = new THREE.Group(); g.position.set(cx, cy, 0.05); g.add(b); g.visible = false; g.scale.setScalar(0.0001); return g; };
    const pxX = (u) => (u / 800 - 0.5) * 1.5, pxY = (v) => (0.5 - v / 600) * 1.125;
    const fPouch = frame(0.5, 0.58, pxX(160), pxY(316)), fPills = frame(0.52, 0.27, pxX(520), pxY(312)), fAll = frame(1.4, 1.04, 0, 0);
    photoG.add(fPouch, fPills, fAll);

    const sheetG = new THREE.Group(); R.add(sheetG);
    const sheetBody = rbox(1.4, 0.975, 0.04, 0.04, phys({ color: 0xffffff, roughness: 0.9 })); sheetG.add(sheetBody);
    const sheetFace = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 0.95), basic({ map: sheetTex() })); sheetFace.position.z = 0.022; sheetG.add(sheetFace);
    const fSheet = frame(1.24, 0.88, 0, 0); sheetG.add(fSheet);

    /* ----- 응답 양식 판 ----- */
    const boardG = new THREE.Group(); R.add(boardG);
    const plateM = phys({ color: 0x3a3a3a, roughness: 0.45, clearcoat: 0.35, clearcoatRoughness: 0.3 }); st.scannable(plateM);
    boardG.add(rbox(BW, BH, 0.2, 0.2, plateM));
    const face = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 3.7), basic({ map: boardTex() })); face.position.z = 0.101; boardG.add(face);
    const base = rbox(2.8, 0.22, 0.95, 0.08, phys({ color: 0x2a2a2a, roughness: 0.5, clearcoat: 0.3 })); base.position.set(0, -BH / 2 - 0.09, 0.32); boardG.add(base);
    const NORM = new THREE.Color(0xf3f0e8), YEL = new THREE.Color(C.yellow), DIM = new THREE.Color(0xa9a59b), GRN = new THREE.Color(C.green);
    const chips = ROWS.map((r, k) => r.opts.map((txt, j) => {
      const g = new THREE.Group(), mat = phys({ color: 0xf3f0e8, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.25 }); st.scannable(mat);
      const body = rbox(r.w, CH, 0.16, 0.12, mat); g.add(body);
      const fm = basic({ map: chipTex(txt, r.w, CH, '#2e2e2e'), transparent: true, depthWrite: false }), f = new THREE.Mesh(new THREE.PlaneGeometry(r.w * 0.96, CH * 0.9), fm); f.position.z = 0.084; g.add(f); st.noShadow(f);
      const f2 = new THREE.Mesh(new THREE.PlaneGeometry(r.w * 0.96, CH * 0.9), basic({ map: chipTex(txt, r.w, CH, '#ffffff'), transparent: true, depthWrite: false })); f2.position.z = 0.084; f2.visible = false; g.add(f2); st.noShadow(f2);
      const z0 = 0.18; g.position.set(chipX(k, j), chipY(k), z0); g.visible = false; g.scale.setScalar(0.0001); boardG.add(g);
      return { g, mat, fm, f, f2, z0, s: { t: 0 }, d: { t: 0 }, m: { t: 0 }, k, j };
    }));
    const paint = (c) => {
      const t = c.s.t, tc = Math.max(0, Math.min(1, t)), d = Math.max(0, Math.min(1, c.d.t));
      const m = Math.max(0, Math.min(1, c.m.t));
      c.mat.color.copy(NORM).lerp(DIM, d * 0.55).lerp(YEL, tc).lerp(GRN, m); c.fm.opacity = 1 - d * 0.5 * (1 - tc);
      c.f2.visible = m > 0.5; c.f.visible = !c.f2.visible;                       // 일정과 같으면 초록 칸 + 흰 글자
      c.g.position.z = c.z0 + t * 0.22; c.g.scale.setScalar(1 + t * 0.1);
    };
    const checks = ROWS.map((r, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), basic({ map: iconTex('ok'), transparent: true })); m.position.set(1.52, ROW_Y[k] + LABEL_DY, 0.14); m.visible = false; m.scale.setScalar(0.0001); boardG.add(m); st.noShadow(m); return m; });
    const server = brackets(4.0, 4.2, { len: 0.55, t: 0.06 }); server.rotation.x = Math.PI / 2; const serverG = new THREE.Group(); server.position.z = 0.16; serverG.add(server); serverG.visible = false; serverG.scale.setScalar(0.0001); boardG.add(serverG);
    const seal = new THREE.Group(); const sealBody = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.12, 56), phys({ color: C.green, roughness: 0.4, clearcoat: 0.5 })); sealBody.rotation.x = Math.PI / 2; sealBody.castShadow = true; seal.add(sealBody);
    const sealFace = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.84), basic({ map: iconTex('seal'), transparent: true })); sealFace.position.z = 0.062; seal.add(sealFace); st.noShadow(sealFace);
    seal.position.set(1.12, -1.62, 0.2); seal.visible = false; seal.scale.setScalar(0.0001); boardG.add(seal);
    const boardHome = new V(2.25, 2.1, 0); boardG.position.copy(boardHome);

    /* ----- 목록에 없는 값(자유 글): 서버가 튕겨 냄 ----- */
    const wrong = new THREE.Group();
    wrong.add(rbox(1.7, CH, 0.16, 0.12, phys({ color: 0xf7d9df, roughness: 0.4, clearcoat: 0.5 })));
    { const f = new THREE.Mesh(new THREE.PlaneGeometry(1.64, CH * 0.9), basic({ map: chipTex('아마 점심쯤?', 1.7, CH, '#b3123b', FONT), transparent: true, depthWrite: false })); f.position.z = 0.084; wrong.add(f); st.noShadow(f); }
    wrong.visible = false; wrong.scale.setScalar(0.0001); R.add(wrong);

    /* ----- 일정 카드 + 견주는 선 ----- */
    const planG = new THREE.Group(); planG.add(rbox(2.0, 1.2, 0.07, 0.07, phys({ color: 0xffffff, roughness: 0.6, clearcoat: 0.2 })));
    { const f = new THREE.Mesh(new THREE.PlaneGeometry(1.94, 1.164), basic({ map: planTex() })); f.position.z = 0.037; planG.add(f); }
    planG.position.set(-0.2, -1.4, 1.35); planG.rotation.x = -0.12; planG.visible = false; R.add(planG);
    const lines = [];

    /* ----- Gemini: 떠 있는 구(구슬 + 맴도는 고리) ----- */
    const orbG = new THREE.Group(); R.add(orbG);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.27, 32, 24), basic({ color: C.yellow })); orbG.add(core); st.noShadow(core);
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.46, 32, 24), basic({ color: 0xffd770, transparent: true, opacity: 0.25, depthWrite: false })); orbG.add(halo); st.noShadow(halo);
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.034, 14, 96), phys({ color: C.yellow, roughness: 0.25, clearcoat: 0.8 })), ringB = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.026, 14, 80), phys({ color: 0xffffff, roughness: 0.2, clearcoat: 0.8 }));
    ringA.rotation.x = 1.1; ringB.rotation.y = 1.2; orbG.add(ringA, ringB); ringA.castShadow = ringB.castShadow = true;
    const orb = { x: -2.55, y: 3.05, z: 0.5, s: 0.8, v: 0.5, glow: 0.3 };   // 상태(모두 부드럽게 바뀜)
    const CORE_OFF = new THREE.Color(0xe8d9a8), CORE_ON = new THREE.Color(C.yellow);
    st.onTick((t, dt) => {
      orbG.position.set(orb.x, orb.y + Math.sin(t * 1.4) * 0.07, orb.z); orbG.scale.setScalar(orb.s);
      ringA.rotation.z += dt * orb.v * 1.3; ringB.rotation.x += dt * orb.v; ringB.rotation.z += dt * orb.v * 0.6;
      core.scale.setScalar(1 + orb.glow * 0.16 * Math.sin(t * 9)); core.material.color.copy(CORE_OFF).lerp(CORE_ON, Math.min(1, orb.glow));
      halo.material.opacity = 0.12 + 0.2 * orb.glow; halo.scale.setScalar(0.9 + orb.glow * 0.25 + 0.05 * Math.sin(t * 6));
    });

    /* ----- 레이저(지시문 · 사진 위를 짚음) ----- */
    const laser = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 1, 8, 1, true), basic({ color: C.yellow, transparent: true, opacity: 0, depthWrite: false })); laser.visible = false; R.add(laser); st.noShadow(laser);
    const spot = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.115, 32), basic({ color: C.yellow, transparent: true, opacity: 0, depthWrite: false })); spot.visible = false; R.add(spot); st.noShadow(spot);
    const aim = { on: 0, p: new V(), tp: new V(), fresh: true };
    st.onTick((t) => {
      if (aim.on < 0.01) { laser.visible = spot.visible = false; aim.fresh = true; return; }
      if (aim.fresh) { aim.p.set(orb.x, orb.y, orb.z); aim.fresh = false; }
      laser.visible = spot.visible = true; aim.p.lerp(aim.tp, 0.2);
      tmp.copy(aim.p).sub(orbG.position); const len = tmp.length();
      laser.position.copy(orbG.position).addScaledVector(tmp, 0.5); laser.scale.set(1, len, 1); laser.quaternion.setFromUnitVectors(UP, tmp.normalize());
      laser.material.opacity = aim.on * 0.8; spot.position.copy(aim.p); spot.quaternion.copy(photoG.quaternion); spot.material.opacity = aim.on; spot.scale.setScalar(1 + 0.18 * Math.sin(t * 14));
    });
    const aimAt = (g, x, y) => { aim.tp.copy(wp(g, x, y, 0.06)); };

    /* ----- 알갱이 · 물결 · 날아가는 빛 ----- */
    const NP = 72, pm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.04, 8, 6), basic({ color: 0xffffff }), NP);
    pm.frustumCulled = false; pm.instanceMatrix.setUsage(THREE.DynamicDrawUsage); st.noShadow(pm); R.add(pm);
    const PA = Array.from({ length: NP }, () => ({ life: 0, v: new V(), p: new V() })); let pn = 0;
    const M4 = new THREE.Matrix4(), QI = new THREE.Quaternion(), SC = new V(), colA = new THREE.Color();
    for (let k = 0; k < NP; k++) { M4.makeScale(0, 0, 0); pm.setMatrixAt(k, M4); pm.setColorAt(k, colA.setHex(0xffffff)); }
    function burst(p, n = 14, color = C.yellow, speed = 2.4) {
      for (let k = 0; k < n; k++) {
        const a = PA[pn % NP]; const idx = pn % NP; pn++; a.life = 1; a.p.copy(p);
        const th = Math.random() * Math.PI * 2, ph = Math.random() * 1.2 + 0.2; a.v.set(Math.cos(th) * Math.cos(ph), Math.sin(ph) + 0.4, Math.sin(th) * Math.cos(ph) + 0.6).multiplyScalar(speed * (0.5 + Math.random() * 0.7));
        pm.setColorAt(idx, colA.setHex(color));
      }
      pm.instanceColor.needsUpdate = true;
    }
    st.onTick((t, dt) => {
      for (let k = 0; k < NP; k++) {
        const a = PA[k]; if (a.life <= 0) { if (!a.off) { M4.makeScale(0, 0, 0); pm.setMatrixAt(k, M4); a.off = true; } continue; }
        a.off = false; a.life -= dt * 1.5; a.v.y -= 5 * dt; a.v.multiplyScalar(1 - 1.8 * dt); a.p.addScaledVector(a.v, dt);
        const s = Math.max(0, a.life); M4.compose(a.p, QI, SC.set(s, s, s)); pm.setMatrixAt(k, M4);
      }
      pm.instanceMatrix.needsUpdate = true;
    });
    const rips = Array.from({ length: 5 }, () => { const m = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.24, 56), basic({ color: C.yellow, transparent: true, opacity: 0, depthWrite: false })); m.visible = false; R.add(m); st.noShadow(m); return m; }); let rn = 0;
    function ripple(p, color = C.yellow, size = 1.5, delay = 0) {
      const m = rips[rn++ % rips.length], u = { v: 0 }; m.position.copy(p); m.quaternion.copy(boardG.quaternion); m.material.color.setHex(color);
      st.to(u, { v: 1 }, { dur: 800, delay, ease: ease.out, onUpdate: () => { m.visible = true; m.scale.setScalar(0.4 + u.v * size); m.material.opacity = 0.9 * (1 - u.v); }, onDone: () => { m.visible = false; } });
    }
    const pulses = [0, 1, 2].map(() => {
      const g = new THREE.Group(), head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), basic({ color: 0xffd23a })); g.add(head);
      const tr = Array.from({ length: 9 }, (_, n) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.085 * (1 - n * 0.09), 10, 8), basic({ color: C.yellow, transparent: true, opacity: 0.7 * (1 - n / 9) })); g.add(m); return m; });
      g.visible = false; st.noShadow(g); R.add(g); return { g, head, tr, u: 0, busy: false };
    }); let pu = 0;
    function fire(a, b, dur, onArrive, color = 0xffd23a, trail = C.yellow) {
      const pr = pulses[pu++ % pulses.length], c = a.clone().add(b).multiplyScalar(0.5); c.y += 1.3; c.z += 1.2; pr.u = 0; pr.g.visible = true; pr.head.material.color.setHex(color); pr.tr.forEach((m) => m.material.color.setHex(trail));
      const at = (u) => { const w = 1 - u; return new V().copy(a).multiplyScalar(w * w).addScaledVector(c, 2 * w * u).addScaledVector(b, u * u); };
      const place = () => { pr.head.position.copy(at(pr.u)); pr.tr.forEach((m, n) => m.position.copy(at(Math.max(0, pr.u - (n + 1) * 0.03)))); };
      st.to(pr, { u: 1 }, { dur, ease: ease.inOut, onUpdate: place, onDone: () => { pr.g.visible = false; onArrive && onArrive(); } });
    }

    /* ----- 칸 고르기 · 되돌리기 ----- */
    const shake = { a: 0 };
    st.onTick((t) => { boardG.rotation.z = Math.sin(t * 46) * shake.a; boardG.position.x = boardHome.x + Math.sin(t * 52) * shake.a * 0.6; });
    const doShake = (a = 0.014) => { shake.a = a; st.to(shake, { a: 0 }, { dur: 480, ease: ease.out }); };
    const setChip = (c, t, animate) => { if (animate) st.to(c.s, { t }, { dur: 560, ease: ease.spring, onUpdate: () => paint(c) }); else { c.s.t = t; paint(c); } };
    const setDim = (c, t, animate) => { if (animate) st.to(c.d, { t }, { dur: 400, onUpdate: () => paint(c) }); else { c.d.t = t; paint(c); } };
    const chipPos = (k, j) => wp(boardG, chipX(k, j), chipY(k), 0.3);
    function pickRow(k, animate = true, fx = true) {
      const j = ROWS[k].sel; chips[k].forEach((c) => { if (c.j === j) setChip(c, 1, animate); else setDim(c, 1, animate); });
      if (fx) { const p = chipPos(k, j); burst(p, 16); ripple(p, C.yellow, 1.7); }
    }
    const clearRows = (animate) => chips.forEach((row) => row.forEach((c) => { setChip(c, 0, animate); setDim(c, 0, animate); c.m.t = 0; paint(c); }));
    function matchRow(k, animate = true) {
      const c = chips[k][ROWS[k].sel];
      if (animate) { st.to(c.m, { t: 1 }, { dur: 520, ease: ease.spring, onUpdate: () => paint(c) }); const p = chipPos(k, ROWS[k].sel); ripple(p, C.green, 1.8); burst(p, 12, C.green, 2.2); } else { c.m.t = 1; paint(c); }
    }
    const tickOn = (k, animate = true) => { const m = checks[k]; if (animate) { m.visible = true; st.to(m.scale, { x: 1, y: 1, z: 1 }, { dur: 520, ease: ease.spring }); } else { m.visible = true; m.scale.setScalar(1); } };
    const ticksOff = () => checks.forEach((m) => { m.visible = false; m.scale.setScalar(0.0001); });

    /* ----- 글자(HTML) ----- */
    const tPhoto = st.tag('사진', { cls: 'k' }).at([-3.35, -0.12, 0.75]);
    const tSheet = st.tag('지시문', { cls: 'k' }).at([-1.9, -0.12, 0.75]);
    const tBoard = st.tag('응답 형식', { cls: 'k' }).at([2.25, 4.55, 0]);
    const tEnum = st.tag('항목마다 <i>정해진 칸</i> 중에서만 고름', { cls: 's' }).at([2.25, -0.22, 1.0]);
    const tGem = st.tag('Gemini', { cls: 'k' }).at([-2.55, 4.0, 0.5]);
    const tRead = st.tag('<small>지시문 → 사진 → 칸 고르기</small>', { cls: 's' }).at([-2.55, 3.72, 0.5]);
    const tSrv = st.tag('서버가 형식을 다시 검사', { cls: 'k' }).at([2.25, 4.55, 0]);
    const tBad = st.tag('목록에 없는 값 → <span class="bad">거절</span>', { cls: 'k' }).at([-0.7, 3.25, 1.0]);
    const tRetake = st.tag('안 맞으면 <span class="bad">다시 찍기</span>', { cls: 's' }).at([2.25, -0.22, 1.0]);
    const tPlan = st.tag('서버 규칙', { cls: 'k' }).at([-0.45, 1.6, 1.35]);
    const tRes = st.tag('<span class="ok">정상 · 회차 완료</span>', { cls: '' }).at([2.25, 4.55, 0]);
    const allTags = [tPhoto, tSheet, tBoard, tEnum, tGem, tRead, tSrv, tBad, tRetake, tPlan, tRes];

    /* ================= 단계 ================= */
    const CAMS = [[[0.2, 4.8, 13.0], [0.2, 2.0, 0]], [[0.2, 4.7, 12.7], [0.2, 2.0, 0]], [[1.35, 4.6, 12.2], [1.5, 2.05, 0]], [[1.0, 4.5, 12.0], [1.15, 1.95, 0.2]]];
    return (i, prev) => {
      curI = i; first = prev < 0;
      const at = (ms, fn) => st.after(ms, () => { if (curI === i) fn(); });
      const snap = (g, v, vis) => { st.to(g.scale, { x: v, y: v, z: v }, { dur: 1 }); g.visible = vis; };
      const mv = (target, props, opt = {}) => { if (first) Object.keys(props).forEach((k) => (target[k] = props[k])); else st.to(target, props, { dur: 1000, ease: ease.inOut, ...opt }); };
      allTags.forEach((t) => t.show(false));
      st.moveCam(CAMS[i][0], CAMS[i][1], first ? 1 : 1400);
      st.scan.gain.value = 0;

      /* 사진 · 지시문 자리 */
      const out = i >= 2;
      mv(photoG.position, { x: out ? -5.4 : -3.35, y: 0.95, z: 0.1 }); mv(photoG.rotation, { x: -0.08, y: out ? 0.5 : 0.1 });
      mv(sheetG.position, { x: out ? -3.9 : -1.9, y: 0.78, z: 0.2 }); mv(sheetG.rotation, { x: -0.08, y: out ? 0.5 : 0.04, z: 0.02 });
      /* Gemini 구 */
      if (i === 0) mv(orb, { x: -2.55, y: 3.05, z: 0.5, s: 0.8, v: 0.5, glow: 0.3 });
      else if (i === 1) mv(orb, { x: -2.55, y: 3.05, z: 0.5, s: 1.05, v: 2.4, glow: 1 }, { dur: 700 });
      else mv(orb, { x: -4.6, y: 3.9, z: -0.8, s: 0.5, v: 0.6, glow: 0.2 });
      /* 판 · 칸 · 표시 초기화 */
      mv(boardG.position, { x: boardHome.x, y: boardHome.y });
      if (i === 0) {
        clearRows(!first); ticksOff(); st.hide(serverG, { dur: 200 }); st.hide(seal, { dur: 200 }); planG.visible = false; planG.position.y = -1.4; lines.forEach((m) => (m.visible = false));
        [fPouch, fPills, fAll, fSheet].forEach((f) => st.hide(f, { dur: 150 })); aim.on = 0;
        wrong.visible = false;
        tPhoto.show(true, first ? 900 : 0); tSheet.show(true, first ? 1100 : 0); tBoard.show(true, first ? 1000 : 0); tEnum.show(true, first ? 1900 : 300); tGem.show(true, first ? 1500 : 0);
        if (first) {                                                       // 처음 들어올 때 한 번: 떨어져 자리 잡고, 판 위 칸이 차례로 뜬다
          photoG.position.y = 3.6; sheetG.position.x = -4.6; boardG.scale.setScalar(0.0001); boardG.visible = true;
          st.to(photoG.position, { y: 0.95 }, { dur: 900, delay: 150, ease: ease.bounce }); st.to(sheetG.position, { x: -1.9 }, { dur: 800, delay: 450, ease: ease.spring });
          st.pop(boardG, 1, { delay: 500 }); chips.forEach((row, k) => row.forEach((c, j) => { c.g.visible = false; c.g.scale.setScalar(0.0001); st.after(1100 + k * 260 + j * 90, () => { c.g.visible = true; st.to(c.g.scale, { x: 1, y: 1, z: 1 }, { dur: 480, ease: ease.spring }); }); }));
        } else chips.flat().forEach((c) => { c.g.visible = true; c.g.scale.setScalar(1); });
      } else {
        boardG.visible = true; boardG.scale.setScalar(1); chips.flat().forEach((c) => { c.g.visible = true; c.g.scale.setScalar(1 + c.s.t * 0.1); });
      }

      if (i === 1) {
        wrong.visible = false; ticksOff(); st.hide(serverG, { dur: 200 }); st.hide(seal, { dur: 200 }); planG.visible = false; lines.forEach((m) => (m.visible = false));
        if (prev !== 0 || first) clearRows(!first);
        tPhoto.show(true); tSheet.show(true); tBoard.show(true); tEnum.show(true, 600); tGem.show(true); tRead.show(true, 400);
        const hit = (g, x, y) => { aimAt(g, x, y); };
        at(300, () => { st.to(aim, { on: 1 }, { dur: 400 }); hit(sheetG, 0, 0); st.pop(fSheet, 1, { dur: 500 }); });                        // ① 지시문을 먼저 읽는다
        at(1250, () => { st.hide(fSheet); band.visible = true; band.position.y = 0.56; st.to(band.position, { y: -0.56 }, { dur: 900, ease: ease.lin }); // ② 사진을 위에서 아래로 훑는다
          const sweepAim = { v: 0 }; st.to(sweepAim, { v: 1 }, { dur: 900, ease: ease.lin, onUpdate: () => aimAt(photoG, 0, 0.56 - 1.12 * sweepAim.v) }); });
        at(2300, () => { band.visible = false; aimAt(photoG, pxX(160), pxY(316)); st.pop(fPouch, 1); });                                         // ③ 약포 시간 → bag_time
        at(2750, () => fire(orbG.position.clone(), chipPos(0, ROWS[0].sel), 750, () => curI === 1 && pickRow(0)));
        at(3800, () => { st.hide(fPouch); aimAt(photoG, pxX(520), pxY(312)); st.pop(fPills, 1); });                                              // ④ 알약 → pills
        at(4250, () => fire(orbG.position.clone(), chipPos(1, ROWS[1].sel), 750, () => curI === 1 && pickRow(1)));
        at(5300, () => { st.hide(fPills); aimAt(photoG, 0, 0); st.pop(fAll, 1); });                                                              // ⑤ 사진 전체 상태 → image_problem
        at(5750, () => fire(orbG.position.clone(), chipPos(2, ROWS[2].sel), 750, () => curI === 1 && pickRow(2)));
        at(6900, () => { st.hide(fAll); st.to(aim, { on: 0 }, { dur: 400 }); st.to(orb, { glow: 0.5, v: 1.0 }, { dur: 800 }); });
      }

      if (i === 2) {
        for (let k = 0; k < 3; k++) { if (first || prev === 3 || prev === 0) { const j = ROWS[k].sel; chips[k].forEach((c) => { c.m.t = 0; setChip(c, c.j === j ? 1 : 0, false); setDim(c, c.j === j ? 0 : 1, false); }); } else pickRow(k, true, false); }
        ticksOff(); st.hide(seal, { dur: 200 }); planG.visible = false; lines.forEach((m) => (m.visible = false));
        snap(serverG, 0.0001, false); server.userData.mat.color.setHex(C.yellow);
        tBoard.show(false); tSrv.show(true, 300);
        // ① 자유 글이 날아와 판에 부딪혀 튕겨 나감
        at(900, () => { wrong.position.set(-0.9, 3.9, 1.4); wrong.rotation.set(0, 0, 0.4); wrong.scale.setScalar(0.0001); st.pop(wrong, 1, { dur: 420 });
          const tgt = wp(boardG, 0, chipY(0) + 0.12, 0.55);
          st.to(wrong.position, { x: tgt.x - 0.5, y: tgt.y, z: tgt.z }, { dur: 780, delay: 260, ease: (t) => t * t }); st.to(wrong.rotation, { z: 0 }, { dur: 780, delay: 260 }); });
        at(1980, () => { const p = wp(boardG, -0.3, chipY(0) + 0.12, 0.45); ripple(p, C.red, 2.2); burst(p, 14, C.red, 3); doShake(0.02); tBad.show(true);
          st.to(wrong.position, { x: -2.2, y: 1.2, z: 2.2 }, { dur: 900, ease: ease.out }); st.to(wrong.rotation, { z: -2.4, x: 1.0 }, { dur: 900, ease: ease.out }); });
        at(2900, () => { st.to(wrong.position, { y: 0.28 }, { dur: 420, ease: ease.bounce }); });
        at(3500, () => { st.hide(wrong, { dur: 300 }); tBad.show(false); });
        // ② 서버가 판에 맞는 틀을 씌우고 항목마다 ✓
        at(3300, () => { serverG.visible = true; serverG.scale.setScalar(1.5); st.to(serverG.scale, { x: 1, y: 1, z: 1 }, { dur: 600, ease: ease.back }); });
        at(4100, () => { st.sweep(boardHome.y + 1.8, boardHome.y - 1.8, { axis: [0, 1, 0], dur: 1500, gain: 0.55 }); });
        ROWS.forEach((_, k) => at(4300 + k * 480, () => { tickOn(k); const p = wp(boardG, 1.52, ROW_Y[k] + LABEL_DY, 0.2); burst(p, 8, C.green, 1.8); }));
        at(6000, () => { server.userData.mat.color.setHex(C.green); ripple(wp(boardG, 0, 0, 0.3), C.green, 4.2); tRetake.show(true, 200); });
      }

      if (i === 3) {
        wrong.visible = false;
        for (let k = 0; k < 3; k++) { const j = ROWS[k].sel; chips[k].forEach((c) => { setChip(c, c.j === j ? 1 : 0, false); setDim(c, c.j === j ? 0 : 1, false); c.m.t = 0; paint(c); }); }
        for (let k = 0; k < 3; k++) tickOn(k, false);
        snap(serverG, 1, true); server.userData.mat.color.setHex(C.green);
        snap(seal, 0.0001, false);
        planG.visible = true; planG.rotation.x = -0.12; planG.position.set(-0.45, first ? 0.7 : -1.4, 1.35);
        tPlan.show(true, 500);
        if (first) { matchRow(0, false); matchRow(1, false); snap(seal, 1, true); seal.position.set(1.12, -1.62, 0.2); tRes.show(true); return; }
        at(150, () => st.to(planG.position, { y: 0.7 }, { dur: 800, ease: ease.spring }));
        // ① 일정의 두 값이 날아가 판의 같은 칸을 초록으로 바꾼다 (시간 ↔ bag_time, 알약 ↔ pills)
        at(1100, () => fire(wp(planG, -0.5, 0.45, 0.06), chipPos(0, ROWS[0].sel), 900, () => curI === 3 && matchRow(0), 0x2f9e5f, C.green));
        at(2200, () => fire(wp(planG, 0.5, 0.45, 0.06), chipPos(1, ROWS[1].sel), 900, () => curI === 3 && matchRow(1), 0x2f9e5f, C.green));
        // ② 도장이 쾅
        at(3600, () => { seal.visible = true; seal.position.set(1.12, -1.62, 2.6); seal.scale.setScalar(2.4); seal.rotation.z = 0.5;
          st.to(seal.position, { z: 0.2 }, { dur: 340, ease: (t) => t * t * t }); st.to(seal.scale, { x: 1, y: 1, z: 1 }, { dur: 340, ease: (t) => t * t * t }); st.to(seal.rotation, { z: -0.12 }, { dur: 340, ease: (t) => t * t * t }); });
        at(3980, () => { const p = wp(boardG, 1.12, -1.62, 0.3); ripple(p, C.green, 3.6); ripple(p, C.green, 2.2, 150); burst(p, 26, C.green, 3.2); doShake(0.022); tRes.show(true); st.to(seal.rotation, { z: 0 }, { dur: 500, ease: ease.spring }); });
      }
    };
  }, o.step || 0);
}
