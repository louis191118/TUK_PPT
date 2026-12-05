// 숫자 셋을 물건으로 (4장). 글 세 칸 위에 칸마다 하나. 숫자의 뜻과 그림의 뜻을 맞춘다.
// 단계: 0 알약 더미 둘(5년 전 → 지금, 높이 비 1 : 1.82)
//       1 시계: 먹을 시각(먹 눈금) 하나에, 약통을 실제로 연 시각(노랑)이 날마다 늦고 들쭉날쭉 찍힘
//       2 사람 22명 중 3명만 알람(종)을 씀 — 14%, 22명 면담
// 모델: tablet · tablet_pale · caplet · clock · bell (blender/build.py)
import { THREE, C, createStage, model, label, M, RM } from './kit.js';

const D = 12, TAN = Math.tan((14 * Math.PI) / 180);
export default function mount(el, o = {}) {
  const st = createStage(el, { cam: [0, 0.6, D], target: [0, 0, 0], floor: -2.6, fitAspect: 0.4, sway: 0, yaw: 0.35, ...o.stage });
  const cols = o.cols || [0, 0.347, 0.694];
  const api = st.build(3, (lib) => {
    const G = [0, 1, 2].map(() => { const g = new THREE.Group(); g.visible = false; st.root.add(g); return g; });
    const tint = (m, c) => m.traverse((x) => { if (x.isMesh && !x.userData.outline) x.material.color.set(c); });
    const halo = (t, c = C.ink, h = 0.62) => label(t, { h, bg: c });

    /* 0 알약 더미: 5년 전 10알(회색) · 지금 18알(여러 색, 위로 갈수록 노랑) */
    const NOW = [C.white, 0xf4e0a0, C.white, 0x8db8ea, C.white, C.yellow];
    const stacks = [[10, 1.3, () => 0xdedede], [18, 4.1, (i) => (i >= 12 ? C.yellow : NOW[i % NOW.length])]].map(([n, x, col]) =>
      Array.from({ length: n }, (_, i) => {
        const t = model(lib, 'tablet', { line: 0.018 }); t.scale.setScalar(1.75);
        t.position.set(x + Math.sin(i * 2.1) * 0.06, -2.5 + i * 0.25, Math.cos(i * 1.7) * 0.05); t.rotation.y = i * 1.3;
        tint(t, col(i)); G[0].add(t); return t;
      }));
    const l0 = halo('5년 전', C.mid); l0.position.set(1.3, -2.5 + 10 * 0.25 + 0.45, 0.4); G[0].add(l0);
    const l1 = halo('지금'); l1.position.set(4.1, -2.5 + 18 * 0.25 + 0.5, 0.4); G[0].add(l1);

    /* 1 시계: 먹을 시각 8:00(먹 눈금) · 실제로 연 시각 7일(노랑 알, 늦고 들쭉날쭉) */
    const clock = model(lib, 'clock', { line: 0 }); clock.scale.setScalar(1.25); G[1].add(clock);
    const box = new THREE.Box3().setFromObject(clock), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    const CX = 2.6, CY = -1.0; clock.position.set(CX - mid.x, CY - mid.y, -mid.z);
    const R = Math.min(size.x, size.y) / 2, zf = size.z / 2 + 0.05;
    const hm = clock.getObjectByName('clock_m'), hh = clock.getObjectByName('clock_h');
    const at = (min) => -(min / 60) * Math.PI * 2;   // 분 → 바늘 각도 (12시가 0)
    if (hh) hh.rotation.z = -Math.PI * 0.42;
    const dial = new THREE.Group(); dial.position.set(CX, CY, zf); G[1].add(dial);
    const planned = M(new THREE.ConeGeometry(0.2, 0.34, 3), C.ink, { line: 0 }); planned.rotation.z = Math.PI; planned.position.set(0, R + 0.28, 0); dial.add(planned);
    const OPEN = [14, 41, 9, 52, 27, 47, 33];   // 일주일 동안 약통을 연 시각(8시 몇 분), 예시
    const marks = OPEN.map((m) => {
      const t = model(lib, 'tablet', { line: 0.014 }); tint(t, C.yellow); t.scale.setScalar(0.75); t.rotation.x = Math.PI / 2;
      const th = (m / 60) * Math.PI * 2; t.position.set(Math.sin(th) * R * 0.6, Math.cos(th) * R * 0.6, 0.02);
      dial.add(t); return t;
    });
    const lp = halo('복용 시각 8:00'); lp.position.set(CX, CY + R + 0.86, 0.6); G[1].add(lp);
    const lo = halo('실제로 연 시각', C.orange); lo.position.set(CX + R + 0.3, CY - R * 0.2, 0.6); lo.position.x += lo.userData.w / 2; G[1].add(lo);
    const dot = model(lib, 'tablet', { line: 0.014 }); tint(dot, C.yellow); dot.scale.setScalar(0.75); dot.rotation.x = Math.PI / 2; dot.position.set(CX + R + 0.1, CY - R * 0.2, 0.6); G[1].add(dot); lo.position.x += 0.25;
    let target = 0, k1 = 0, last = -9;
    if (hm) hm.rotation.z = 0;
    const setHour = (m) => { if (hh) hh.rotation.z = -((8 + m / 60) / 12) * Math.PI * 2; };
    setHour(0);

    /* 2 사람 22명: 3명만 머리 위에 종 */
    const people = Array.from({ length: 22 }, (_, i) => {
      const row = Math.floor(i / 11), c = i % 11, yes = row === 0 && (c === 1 || c === 5 || c === 8);
      const g = new THREE.Group();
      const col = yes ? C.yellow : 0xe6e6e6;
      const body = M(new THREE.CapsuleGeometry(0.24, 0.42, 6, 16), col, { line: 0.022 }); body.position.y = 0.45;
      const head = M(new THREE.SphereGeometry(0.21, 20, 14), col, { line: 0.022 }); head.position.y = 1.08;
      g.add(body, head);
      if (yes) { const b = model(lib, 'bell', { line: 0.014 }); b.scale.setScalar(0.36); b.position.y = 1.72; g.add(b); g.userData.bell = b; }
      g.position.set(0.3 + c * 0.74 + row * 0.37, -2.6, row ? -1.0 : 0.2);
      g.userData.yes = yes; G[2].add(g); return g;
    });
    const l3 = halo('22명 중 3명만 알람'); l3.position.set(4.2, 0.95, 0.5); G[2].add(l3);

    st.onTick((t) => {
      const W = 2 * D * TAN * st.camera.aspect;
      G.forEach((g, k) => (g.position.x = -W / 2 + W * cols[k]));
      if (G[1].visible && hm && !RM) {   // 분침이 약통을 연 시각으로 하나씩 들쭉날쭉 뛰어감
        if (t - last > 0.9) { last = t; target = at(OPEN[k1 % OPEN.length]); k1++; }
        hm.rotation.z += (target - hm.rotation.z) * 0.14; setHour((-hm.rotation.z / (Math.PI * 2)) * 60);
        marks.forEach((m, i) => { const on = i < Math.min(k1, OPEN.length) || k1 > OPEN.length; m.visible = on || RM; });
      }
      if (G[2].visible) people.forEach((p, i) => { if (p.userData.yes) { p.position.y = -2.6 + Math.abs(Math.sin(t * 2.4 + i)) * 0.16; p.userData.bell.rotation.z = Math.sin(t * 14 + i) * 0.25; } });
    });
    if (RM) marks.forEach((m) => (m.visible = true)); else marks.forEach((m) => (m.visible = false));

    const shown = [false, false, false];
    return (i) => G.forEach((g, k) => {
      const on = k <= i; if (on === shown[k]) return; shown[k] = on; g.visible = on;
      if (!on) return;
      if (k === 1) { k1 = 0; last = -9; }
      const parts = k === 0 ? [...stacks.flat(), l0, l1] : k === 2 ? [...people, l3] : [clock, lp, lo, dot, planned];
      parts.forEach((p, n) => { const s = p.scale.x; p.scale.setScalar(0.0001); st.pop(p, s, { delay: n * (k === 2 ? 30 : 40) }); });
    });
  }, o.step || 0);
  return api;
}
