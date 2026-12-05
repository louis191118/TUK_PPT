// 약통 세 칸 (0 · 18장). 단계: 0 아침 완료·점심 지금·저녁 예정 → 1 점심까지 완료 → 2 모두 완료
// 칸을 누르면 그 칸이 완료로 바뀐다. opts: { step, loop(ms), intro(기본: loop 일 때 켬), stage }
// 모델: tray · well_floor (새로 만든 것) + 기존 삽화 pill-* · status-done 을 입체로 뽑은 것 (blender/build.py)
//
// 움직임(2026-11-21 강화, 표지용):
//  - 들어옴: 약통이 위에서 돌며 내려와 통통 자리 잡고, 칸 이름 · 알약 · 체크가 왼쪽부터 차례로 뜬다. 예정 칸 뚜껑은 탁 닫힌다.
//  - 지금 칸: 바닥이 노랗게 숨 쉬고, 위로 노란 빛이 번지며, 칸 테두리에서 노란 물결이 퍼진다. 알약 둘이 엇박자로 통통(눌렸다 늘어남).
//  - 완료: 알약이 돌며 튀어 올라 사라지고 → 초록 물결 + 작은 조각이 튀고 → 체크가 흔들리며 박힌다. 약통이 그 칸 쪽으로 살짝 기운다.
//  - 모두 완료: 약통이 한 번 뛰고, 체크 셋이 차례로 커졌다 돌아오며, 위에서 조각이 흩어지고 카메라가 살짝 다가간다.
//  - 되돌림(loop): 체크가 왼쪽부터 빠지고 알약이 위에서 떨어져 튀며 다시 담긴다. 예정 칸 뚜껑이 닫힌다.
//  - 늘: 약통이 천천히 둥실. 동작 줄이기에서는 상태만 바뀐다.
import { THREE, C, RM, createStage, model, label, rbox, rrShape, rrPath, canvasTex } from './kit.js';

const STEPS = [['done', 'now', 'plan'], ['done', 'done', 'now'], ['done', 'done', 'done']];
const NAMES = ['아침', '점심', '저녁'];
const ez = {
  out: (t) => 1 - Math.pow(1 - t, 3),
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  back: (t) => { const c = 2.2; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  spring: (t) => 1 - Math.exp(-6.5 * t) * Math.cos(11 * t),
  bounce: (t) => { const n = 7.5625, d = 2.75; return t < 1 / d ? n * t * t : t < 2 / d ? n * (t -= 1.5 / d) * t + 0.75 : t < 2.5 / d ? n * (t -= 2.25 / d) * t + 0.9375 : n * (t -= 2.625 / d) * t + 0.984375; },
};

export default function mount(el, o = {}) {
  const intro = !RM && (o.intro ?? !!o.loop);
  const st = createStage(el, o.loop   // 표지(loop)는 조금 더 가깝게 · 더 흔들리게, 18장 등은 예전 구도
    ? { cam: [0, 5.0, 8.6], target: [0, 0.2, 0], floor: -0.4, fitAspect: 1.7, sway: 0.1, ...o.stage }
    : { cam: [0, 5.2, 9.6], target: [0, 0.15, 0], floor: -0.4, fitAspect: 1.7, ...o.stage });
  const D = 2.1, FY = -0.255, PY = FY + 0.12, TOP = 0.42, xs = [-1.74, 0, 1.74];
  const DONE = new THREE.Color(0xe4efe8), NOW = new THREE.Color(C.yellow), PLAN = new THREE.Color(C.grey);

  const api = st.build(STEPS.length, (lib) => {
    const floatG = new THREE.Group(); st.root.add(floatG);      // 늘 둥실
    const box = new THREE.Group(); floatG.add(box);             // 들어옴 · 뛰기 · 기울기
    box.add(model(lib, 'tray'));

    /* 효과 재료 */
    const glowTex = canvasTex(256, 256, (x, w, h) => {
      const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255,196,33,0.85)'); g.addColorStop(0.45, 'rgba(255,196,33,0.32)'); g.addColorStop(1, 'rgba(255,196,33,0)');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
    });
    const rimShape = rrShape(1.66, 1.64, 0.2); rimShape.holes.push(rrPath(1.5, 1.48, 0.13));
    const rimGeo = new THREE.ShapeGeometry(rimShape, 12); rimGeo.rotateX(-Math.PI / 2);
    const bitGeo = [new THREE.IcosahedronGeometry(0.075, 0), new THREE.CapsuleGeometry(0.04, 0.1, 4, 8), new THREE.BoxGeometry(0.11, 0.11, 0.03)];
    const bitMat = [C.yellow, C.green, 0xffffff, C.pale].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, flatShading: true }));
    const bits = [];

    // 칸 테두리 물결 (노랑 = 지금, 초록 = 완료)
    function ripple(x, color, { delay = 0, to = 1.32, dur = 900, op = 0.7 } = {}) {
      if (RM) return;
      if (delay) return st.after(delay, () => ripple(x, color, { to, dur, op }));
      const m = new THREE.Mesh(rimGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, toneMapped: false }));
      m.position.set(x, TOP, 0); m.renderOrder = 4; box.add(m);
      st.to(m.scale, { x: to, y: 1, z: to }, { dur, ease: ez.out });
      st.to(m.material, { opacity: 0 }, { dur, ease: ez.out, onDone: () => { box.remove(m); m.material.dispose(); } });
    }
    // 작은 조각 튀기
    function burst(x, y, n, { spread = 1.6, up = 3.2, z = 0, w = 0.5 } = {}) {
      if (RM) return;
      for (let i = 0; i < n; i++) {
        const m = new THREE.Mesh(bitGeo[i % 3], bitMat[(i * 7 + n) % bitMat.length]);
        m.position.set(x + (Math.random() - 0.5) * w, y, z + (Math.random() - 0.5) * 0.5);
        m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        const a = Math.random() * Math.PI * 2, s = spread * (0.35 + Math.random() * 0.65);
        bits.push({ m, v: new THREE.Vector3(Math.cos(a) * s, up * (0.7 + Math.random() * 0.5), Math.sin(a) * s * 0.6), r: new THREE.Vector3(Math.random() * 9, Math.random() * 9, Math.random() * 9), life: 0, max: 1.0 + Math.random() * 0.5 });
        box.add(m);
      }
    }
    st.onTick((t, dt) => {
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i]; b.life += dt;
        b.v.y -= 7.5 * dt; b.m.position.addScaledVector(b.v, dt);
        b.m.rotation.x += b.r.x * dt; b.m.rotation.y += b.r.y * dt; b.m.rotation.z += b.r.z * dt;
        const k = Math.max(0, 1 - Math.max(0, b.life - b.max * 0.6) / (b.max * 0.4)); b.m.scale.setScalar(k || 0.0001);
        if (b.life > b.max) { box.remove(b.m); bits.splice(i, 1); }
      }
    });

    const cells = xs.map((x, k) => {
      const floor = model(lib, 'well_floor', { line: 0, shadow: false }); floor.position.set(x, FY + 0.025, 0); box.add(floor);
      floor.material.emissive = new THREE.Color(C.yellow); floor.material.emissiveIntensity = 0;
      const pills = new THREE.Group(); pills.position.set(x, PY, 0); box.add(pills);
      const a = model(lib, ['ill_pill_round', 'ill_pill_scored', 'ill_pill_round_blue'][k], { line: 0 }), b = model(lib, ['ill_pill_oblong', 'ill_pill_capsule', 'ill_pill_capsule_blue'][k], { line: 0 });
      a.position.set(-0.32, -0.06, 0.16); a.scale.setScalar(1.5); b.position.set(0.3, -0.06, -0.2); b.rotation.y = 0.5; b.scale.setScalar(1.5); pills.add(a, b);
      const kids = [a, b].map((m, j) => ({ m, p: m.position.clone(), r: m.rotation.clone(), ph: j * 1.9 + k }));
      const ck = model(lib, 'ill_status_done', { line: 0 }); ck.position.set(x, 0.32, 0.1); ck.rotation.x -= 0.6; ck.scale.setScalar(0.0001); ck.visible = false; box.add(ck);
      const name = label(NAMES[k], { h: 0.34 }); name.position.set(x, 0, D / 2 + 0.006); box.add(name);
      // 뚜껑: 아직 차례가 아닌 칸은 닫혀 있고, 차례가 오면 뒤로 열린다
      const hinge = new THREE.Group(); hinge.position.set(x, 0.39, -0.78); box.add(hinge);
      const lid = new THREE.Mesh(rbox(1.6, 0.06, 1.58, { r: 0.03, b: 0.02 }), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, roughness: 0.3 })); lid.position.set(0, 0, 0.79); hinge.add(lid);
      // 지금 칸 위로 번지는 노란 빛
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
      glow.position.set(x, 0.75, 0.15); glow.scale.set(2.7, 2.1, 1); glow.renderOrder = 3; box.add(glow);
      const cell = { k, x, floor, pills, kids, ck, hinge, lid, name, glow, glowOn: 0, state: null, ripT: 0 };
      const tap = () => { if (set(cell, 'done') && cells.every((c) => c.state === 'done')) celebrate(); };
      st.onClick(floor, tap); st.onClick(pills, tap);
      return cell;
    });

    const restKids = (c) => c.kids.forEach((q) => { q.m.position.copy(q.p); q.m.rotation.copy(q.r); q.m.scale.setScalar(1.5); });
    const tint = (c, col, d = 0) => st.to(c.floor.material.color, { r: col.r, g: col.g, b: col.b }, { dur: 520, delay: d });

    function set(c, s, d = 0) {
      if (c.state === s) return false;
      const was = c.state; c.state = s;
      c.glowOn = s === 'now' ? 1 : 0; c.ripT = 0.35;
      tint(c, s === 'now' ? NOW : s === 'done' ? DONE : PLAN, d);
      if (s !== 'now') st.to(c.floor.material, { emissiveIntensity: 0 }, { dur: 400, delay: d });

      // 뚜껑: 예정이면 닫힘(살짝 튐), 아니면 뒤로 열림(넘쳤다 자리)
      // 투명한 뚜껑이 선 채로 남아 판처럼 보이지 않게: 열리며 사라지고, 닫히며 나타난다
      const lm = c.lid.material, open = c.hinge.rotation.x < -1.9;
      if (s === 'plan') {
        c.hinge.visible = true;
        if (was && open) { lm.opacity = 0; st.to(lm, { opacity: 0.45 }, { dur: 260, delay: d + 60 }); }
        st.to(c.hinge.rotation, { x: 0 }, { dur: was ? 480 : 1, delay: d + 60, ease: ez.bounce });
      } else if (!open) {
        c.hinge.visible = true;
        st.to(lm, { opacity: 0 }, { dur: was ? 420 : 1, delay: d + 180 });
        st.to(c.hinge.rotation, { x: -1.95 }, { dur: was ? 620 : 1, delay: d, ease: ez.out, onDone: () => { if (c.state !== 'plan') c.hinge.visible = false; } });
      }

      if (s === 'done') {
        if (was) {
          // 알약이 돌며 튀어 올라 사라진다
          c.kids.forEach((q, j) => {
            st.to(q.m.position, { y: q.p.y + 1.35 + j * 0.25, x: q.p.x * 0.3 }, { dur: 430, delay: d + j * 60, ease: ez.out });
            st.to(q.m.rotation, { y: q.r.y + Math.PI * 2.5, z: (j ? -1 : 1) * 0.9 }, { dur: 430, delay: d + j * 60, ease: ez.out });
          });
          st.hide(c.pills, { delay: d + 280, dur: 220 });
          st.after(d + 330, () => { ripple(c.x, C.green, { to: 1.45, dur: 820, op: 0.8 }); burst(c.x, 0.55, 12, { spread: 1.5, up: 3.4 }); });
          st.after(d + 520, () => restKids(c));
          // 체크가 흔들리며 박힌다
          c.ck.rotation.z = -0.7;
          st.pop(c.ck, 1, { delay: d + 360, dur: 520, ease: ez.back });
          st.to(c.ck.rotation, { z: 0 }, { dur: 900, delay: d + 360, ease: ez.spring });
          // 약통이 그 칸 쪽으로 살짝 기울었다 돌아온다
          st.to(box.rotation, { z: -c.x * 0.03 }, { dur: 150, delay: d + 340, ease: ez.out, onDone: () => st.to(box.rotation, { z: 0 }, { dur: 900, ease: ez.spring }) });
          if (!RM) st.to(c.floor.material.color, { r: 0.75, g: 0.95, b: 0.82 }, { dur: 120, delay: d + 330, onDone: () => tint(c, DONE) });
        } else { c.pills.visible = false; c.pills.scale.setScalar(0.0001); c.ck.visible = true; c.ck.scale.setScalar(1); c.ck.rotation.z = 0; }
      } else {
        if (was === 'done' || !was) {
          st.hide(c.ck, { delay: d, dur: 240 });
          restKids(c);
          if (was && !RM) {   // 알약이 위에서 떨어져 튀며 담긴다
            c.pills.visible = true; c.pills.scale.setScalar(1); c.pills.position.y = PY + 2.4;
            st.to(c.pills.position, { y: PY }, { dur: 820, delay: d + 160, ease: ez.bounce });
          } else { c.pills.visible = true; c.pills.position.y = PY; c.pills.scale.setScalar(1); }
        }
        if (s === 'now' && was) ripple(c.x, C.yellow, { delay: d + 250 });
      }
      return true;
    }

    // 모두 완료: 한 번 뛰고, 체크 물결, 조각, 카메라가 살짝 다가감
    function celebrate() {
      if (RM) return;
      st.after(640, () => {
        st.to(box.position, { y: 0.42 }, { dur: 240, ease: ez.out, onDone: () => st.to(box.position, { y: 0 }, { dur: 760, ease: ez.bounce }) });
        st.to(box.rotation, { y: 0.18 }, { dur: 260, ease: ez.out, onDone: () => st.to(box.rotation, { y: 0 }, { dur: 1100, ease: ez.spring }) });
        cells.forEach((c, k) => {
          st.after(260 + k * 120, () => {
            st.to(c.ck.scale, { x: 1.35, y: 1.35, z: 1.35 }, { dur: 150, ease: ez.out, onDone: () => st.to(c.ck.scale, { x: 1, y: 1, z: 1 }, { dur: 700, ease: ez.spring }) });
            ripple(c.x, C.green, { to: 1.5, dur: 1000, op: 0.6 });
          });
        });
        st.after(330, () => { burst(0, 1.1, 34, { spread: 2.6, up: 4.2, w: 4.4 }); });
      });
      st.moveCam([0, 4.5, 7.7], [0, 0.3, 0], 1600);
    }

    /* 늘 움직이는 것 */
    st.onTick((t, dt) => {
      if (RM) return;
      floatG.position.y = Math.sin(t * 1.15) * 0.06;
      floatG.rotation.x = Math.sin(t * 0.8 + 1) * 0.02;
      cells.forEach((c) => {
        // 빛: 켜고 끄기를 부드럽게 + 숨쉬기
        const g = c.glow.material, target = c.glowOn * (0.55 + Math.sin(t * 3.2) * 0.2);
        g.opacity += (target - g.opacity) * Math.min(1, dt * 5);
        const sc = 1 + Math.sin(t * 3.2) * 0.07; c.glow.scale.set(2.7 * sc, 2.1 * sc, 1);
        if (c.state !== 'now') return;
        c.floor.material.emissiveIntensity = 0.18 + Math.sin(t * 3.2) * 0.14;
        c.ripT -= dt; if (c.ripT <= 0) { c.ripT = 1.35; ripple(c.x, C.yellow, { op: 0.55 }); }
        if (c.pills.scale.x < 0.9 || Math.abs(c.pills.position.y - PY) > 0.01) return;
        c.kids.forEach((q) => {   // 엇박자 통통: 바닥에서 눌리고 공중에서 늘어난다
          const u = Math.abs(Math.sin(t * 3.1 + q.ph)), hgt = u * 0.26, low = Math.min(1, hgt / 0.06);
          q.m.position.y = q.p.y + hgt;
          const sy = hgt < 0.06 ? 0.8 + 0.2 * low : 1.06, sx = hgt < 0.06 ? 1.12 - 0.12 * low : 0.97;
          q.m.scale.set(1.5 * sx, 1.5 * sy, 1.5 * sx);
          q.m.rotation.z = q.r.z + Math.sin(t * 3.1 + q.ph) * 0.22;
        });
      });
    });

    /* 들어옴 */
    if (intro) {
      box.position.y = 3.2; box.rotation.set(0.5, -1.1, 0.15); box.scale.setScalar(0.7);
      st.to(box.position, { y: 0 }, { dur: 1100, delay: 120, ease: ez.bounce });
      st.to(box.rotation, { x: 0, y: 0, z: 0 }, { dur: 1300, delay: 120, ease: ez.spring });
      st.to(box.scale, { x: 1, y: 1, z: 1 }, { dur: 900, delay: 120, ease: ez.back });
    }

    if (o.loop) {
      const hold = (i) => o.loop * (i === 2 ? 1.7 : 1);
      let acc = intro ? -1500 : 0;
      st.onTick((t, dt) => { acc += dt * 1000; if (acc > hold(api.step)) { acc = 0; api.go((api.step + 1) % api.steps); } });
    }

    return (i, prev) => {
      const reset = prev === 2 && i === 0;
      STEPS[i].forEach((s, k) => set(cells[k], s, reset ? k * 170 : 0));
      if (prev === 1 && i === 2) celebrate();
      if (reset) st.moveCam(null, null, 1400);
      if (prev === -1 && intro) {   // 칸 이름 · 알약 · 체크가 왼쪽부터 차례로
        cells.forEach((c, k) => {
          const d = 620 + k * 150;
          c.name.material.opacity = 0; st.to(c.name.material, { opacity: 1 }, { dur: 500, delay: d });
          const tgt = c.state === 'done' ? c.ck : c.pills; tgt.scale.setScalar(0.0001);
          st.pop(tgt, 1, { delay: d + 120, dur: 560, ease: ez.back });
          if (c.state === 'plan') { c.hinge.rotation.x = -1.95; c.lid.material.opacity = 0; st.to(c.lid.material, { opacity: 0.45 }, { dur: 260, delay: d + 420 }); st.to(c.hinge.rotation, { x: 0 }, { dur: 520, delay: d + 420, ease: ez.bounce }); }
          if (c.state === 'now') st.after(d + 500, () => ripple(c.x, C.yellow));
        });
      }
    };
  }, o.step || 0);
  return api;
}
