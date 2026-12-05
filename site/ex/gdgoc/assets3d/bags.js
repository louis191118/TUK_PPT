// 13장 AI ① 약봉투 읽기 — 약국마다 양식이 달라도 같은 '뜻'을 찾아 읽는다.
// 단계: 0 양식이 다른 봉투 셋(한 장씩 내려놓음, 아래에 양식 이름)
//       → 1 스캔 빛이 훑고, 봉투마다 다른 자리에서 같은 네 가지(약 이름 · 1회 개수 · 회차 · 일수)가 표시됨
//           그 뒤 항목을 하나씩 돌며 세 봉투의 그 자리를 호로 잇는다(위 낱말 줄에서 지금 항목만 진하게) — '자리는 달라도 뜻은 같다'
//       → 2 한 봉투를 골라 읽은 값이 자리를 떠나 정해진 항목으로 줄 섬. 줄 서면 'field' 이벤트 → 덱이 옆 JSON 의 같은 줄을 켠다
// 봉투 속 약 이름 · 약국 이름은 지어낸 예시(○○)다. 모델: bag0~2 (blender/build2.py, 구김 · 말림이 있는 종이), 인쇄는 uv 에 캔버스로.
import { THREE, C, hex, FONT, MATS, RM, createStage, canvasTex, ease } from './kit2.js';

const BW = 2.7, BH = 3.5, TW = 1024, TH = 1328, INK = '#2e2e2e';
const base = (x, tint = '#fffdf8') => { x.fillStyle = tint; x.fillRect(0, 0, TW, TH); x.textBaseline = 'middle'; x.fillStyle = INK; };
const lines = (x, x0, y0, n, w, gap = 30, col = '#dcdcdc') => { x.fillStyle = col; for (let i = 0; i < n; i++) x.fillRect(x0, y0 + i * gap, w - ((i * 97) % (w * 0.4)), 11); x.fillStyle = INK; };
// 양식 셋. 돌려주는 값 = 네 항목이 인쇄된 자리 [x, y, w, h]
const LAYOUTS = [
  (x) => {   // 가: 표로 된 흔한 양식
    base(x); x.fillStyle = hex(C.pale); x.fillRect(0, 0, TW, 190); x.fillStyle = INK;
    x.font = `800 96px ${FONT}`; x.fillText('내복약', 64, 100); x.font = `600 38px ${FONT}`; x.textAlign = 'right'; x.fillText('○○약국', TW - 64, 100); x.textAlign = 'left';
    x.font = `700 58px ${FONT}`; x.fillText('김○○ 님', 64, 280);
    x.font = `700 44px ${FONT}`; x.fillText('1일 3회', 64, 380); x.fillText('7일분', 300, 380);
    ['아침', '점심', '저녁'].forEach((t, i) => { const bx = 64 + i * 210; x.lineWidth = 5; x.strokeStyle = INK; x.strokeRect(bx, 440, 48, 48); x.font = `600 42px ${FONT}`; x.fillText(t, bx + 62, 466); x.beginPath(); x.moveTo(bx + 9, 464); x.lineTo(bx + 21, 480); x.lineTo(bx + 42, 448); x.stroke(); });
    x.fillStyle = '#d9d9d9'; x.fillRect(64, 540, TW - 128, 3); x.fillStyle = INK;
    ['○○○○정 5mg', '△△△△서방정 500mg'].forEach((t, i) => { x.font = `600 36px ${FONT}`; x.fillText(t, 64, 600 + i * 64); x.fillText(i ? '1정씩' : '2정씩', 600, 600 + i * 64); x.fillStyle = '#8a8a8a'; x.fillText('식후', 820, 600 + i * 64); x.fillStyle = INK; });
    lines(x, 64, 770, 4, 880); lines(x, 64, 960, 8, 700, 34, '#e6e6e6');
    return { name: [52, 568, 400, 64], count: [588, 568, 150, 64], slots: [52, 432, 640, 68], days: [288, 348, 150, 64] };
  },
  (x) => {   // 나: 큰 숫자와 가로 띠
    base(x, '#fbfdff'); x.fillStyle = '#8db8ea'; x.fillRect(0, TH - 150, TW, 150); x.fillStyle = '#fff'; x.font = `800 60px ${FONT}`; x.fillText('△△온누리약국', 64, TH - 74); x.fillStyle = INK;
    x.font = `600 40px ${FONT}`; x.fillText('성명  김○○', 64, 96); x.textAlign = 'right'; x.fillText('조제 11. 20', TW - 64, 96); x.textAlign = 'left';
    x.fillStyle = '#d9d9d9'; x.fillRect(64, 150, TW - 128, 3); x.fillStyle = INK;
    x.font = `800 150px ${FONT}`; x.fillText('7', 80, 300); x.font = `700 52px ${FONT}`; x.fillText('일분', 180, 322);
    x.font = `800 150px ${FONT}`; x.fillText('2', 560, 300); x.font = `700 52px ${FONT}`; x.fillText('정씩', 650, 322);
    x.fillStyle = '#eef4fb'; x.fillRect(64, 430, TW - 128, 120); x.fillStyle = INK; x.font = `700 50px ${FONT}`; x.fillText('아침 ●   점심 ●   저녁 ●', 104, 492);
    x.font = `600 34px ${FONT}`; x.fillStyle = '#8a8a8a'; x.fillText('식후 30분에 복용하세요', 64, 610); x.fillStyle = INK;
    lines(x, 64, 700, 5, 860);
    x.font = `600 38px ${FONT}`; x.fillText('약품명', 64, 930); x.fillStyle = '#d9d9d9'; x.fillRect(64, 962, TW - 128, 3); x.fillStyle = INK;
    x.fillText('○○○○정 5mg', 64, 1010); x.fillText('△△△△서방정 500mg', 64, 1070);
    return { name: [52, 980, 400, 62], count: [540, 216, 290, 160], slots: [88, 446, 610, 90], days: [64, 216, 280, 160] };
  },
  (x) => {   // 다: 빈 봉투에 스티커를 붙인 양식
    base(x, '#fdfaf2'); x.font = `800 110px ${FONT}`; x.fillStyle = hex(C.green); x.fillText('약', 70, 130); x.font = `700 46px ${FONT}`; x.fillText('□□메디칼약국', 200, 138); x.fillStyle = INK;
    lines(x, 64, 240, 3, 700, 34, '#e9e4d6');
    x.save(); x.translate(110, 470); x.rotate(-0.035); x.fillStyle = '#fff'; x.shadowColor = 'rgba(0,0,0,.18)'; x.shadowBlur = 18; x.shadowOffsetY = 6; x.fillRect(0, 0, 800, 520); x.shadowColor = 'transparent'; x.fillStyle = INK;
    x.font = `600 34px ${FONT}`; x.fillText('김○○  (여/74)', 36, 56); x.fillStyle = '#d9d9d9'; x.fillRect(36, 92, 728, 3); x.fillStyle = INK;
    x.font = `700 40px ${FONT}`; x.fillText('△△△△서방정 500mg', 36, 150); x.fillText('○○○○정 5mg', 36, 214);
    x.font = `600 36px ${FONT}`; x.fillText('1회 2정', 36, 300); x.fillText('아침, 점심, 저녁 식후', 250, 300);
    x.font = `600 36px ${FONT}`; x.fillText('총 투약일수 7일', 36, 372);
    lines(x, 36, 430, 2, 700, 30);
    x.restore();
    lines(x, 64, 1090, 4, 620, 34, '#e9e4d6');
    return { name: [138, 648, 330, 62], count: [134, 736, 180, 62], slots: [350, 728, 420, 62], days: [132, 808, 330, 62] };
  },
];
const KEYS = ['name', 'count', 'slots', 'days'];

export default function mount(el, o = {}) {
  const st = createStage(el, { cam: [0, 9.0, 5.9], target: [0, 0, 0.2], fov: 26, fitAspect: 3.0, yaw: 0.45, sway: 0.025, contact: { w: 14, d: 7, opacity: 0.5 }, shadowRange: 8, ...o.stage });
  const R = st.root, V = THREE.Vector3;
  const vals = o.values || { name: '○○○○정 5mg', count: '2', slots: '아침 · 점심 · 저녁', days: '7' };
  const KEYNAME = { name: 'name', count: 'count_per_dose', slots: 'slots', days: 'days' };
  const WORD = { name: '약 이름', count: '1회 개수', slots: '회차', days: '일수' };
  const FORM = ['표 양식', '큰 숫자 양식', '스티커 양식'];   // 봉투 k 의 양식 이름
  const MARK = 0.46;   // 형광펜 보통 진하기

  return st.build(3, (lib) => {
    const POSE0 = [[0, 0.07, 0.15, 0.03], [-2.75, 0.0, 0.1, 0.1], [2.75, 0.035, 0.25, -0.08]];           // 펼친 자리 [x, y, z, 돌림]
    const POSE2 = [[-1.75, 0.09, 0.15, 0.02], [-2.3, 0.0, -0.05, 0.2], [-1.3, 0.04, 0.4, -0.16]];        // 한 장을 고르고 나머지는 밑에 포갬
    const bags = LAYOUTS.map((draw, k) => {
      let f; const tex = canvasTex(TW, TH, (x) => { f = draw(x); }); tex.flipY = false;
      const m = MATS.paper(); m.map = tex;
      const g = st.model(lib, 'bag' + k, { over: { paper: m } });
      const [x, y, z, r] = POSE0[k]; g.position.set(x, y, z); g.rotation.y = r; R.add(g);
      // 형광펜 표시
      const marks = KEYS.map((key) => {
        const [px, py, pw, ph] = f[key];
        const q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: C.yellow, transparent: true, opacity: MARK, toneMapped: false, depthWrite: false }));
        q.rotation.x = -Math.PI / 2; q.position.set(((px + pw / 2) / TW - 0.5) * BW, 0.1, ((py + ph / 2) / TH - 0.5) * BH);
        q.userData.s = [pw / TW * BW, ph / TH * BH]; q.scale.set(0.0001, q.userData.s[1], 1); q.visible = false; g.add(q); st.noShadow(q);
        return q;
      });
      const cap = st.tag(FORM[k], { cls: 's' }).at([POSE0[k][0], 0.05, POSE0[k][2] + BH / 2 + 0.34]);
      return { g, marks, cap };
    });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.012, 4.6), new THREE.MeshBasicMaterial({ color: C.yellow, toneMapped: false })); bar.position.set(0, 0.2, 0.2); bar.visible = false; R.add(bar); st.noShadow(bar);
    st.onTick(() => { bar.visible = st.scan.gain.value > 0.02; bar.position.x = st.scan.pos.value; });
    const tags = KEYS.map((k) => st.tag(`<small>${KEYNAME[k]}</small>${vals[k]}`, { cls: 'l', anchor: 'l' }));
    const mark = (q, on, delay = 0) => { q.visible = true; st.to(q.scale, { x: on ? q.userData.s[0] : 0.0001 }, { dur: on ? 380 : 200, delay, ease: ease.out, onDone: () => { if (!on) q.visible = false; } }); };
    // 표시의 자리(무대 좌표): 봉투 자리 + 돌림
    const markAt = (pose, q, y = 0.13) => { const [x, , z, r] = pose, c = Math.cos(r), s = Math.sin(r); return new V(x + q.position.x * c + q.position.z * s, y, z - q.position.x * s + q.position.z * c); };

    /* 같은 뜻 잇기 (1단계): 항목 하나씩, 세 봉투의 서로 다른 자리를 호로 잇는다 */
    const ORDER = [1, 0, 2];   // 화면 왼쪽 → 오른쪽
    const arcs = KEYS.map((key, n) => {
      const pts = ORDER.map((k) => markAt(POSE0[k], bags[k].marks[n]));
      const path = new THREE.CurvePath();
      for (let s = 0; s < 2; s++) { const a = pts[s], b = pts[s + 1], m = a.clone().lerp(b, 0.5); m.y = 1.25; m.z -= 0.25; path.add(new THREE.QuadraticBezierCurve3(a, m, b)); }
      const geo = new THREE.TubeGeometry(path, 96, 0.014, 6, false), total = geo.index.count, u = { v: 0 };
      const mat = new THREE.MeshBasicMaterial({ color: C.ink, toneMapped: false, transparent: true, opacity: 0 });
      const mesh = new THREE.Mesh(geo, mat); mesh.visible = false; geo.setDrawRange(0, 0); R.add(mesh); st.noShadow(mesh);
      const dots = pts.map((p) => { const d = new THREE.Mesh(new THREE.CircleGeometry(0.05, 20), mat); d.rotation.x = -Math.PI / 2; d.position.copy(p); d.position.y += 0.01; mesh.add(d); return d; });
      let shown = false;
      return {
        draw(on) {
          if (on === shown) return; shown = on;
          if (on) { mesh.visible = true; u.v = 0; geo.setDrawRange(0, 0); mat.opacity = 1; st.to(u, { v: 1 }, { dur: 700, ease: ease.inOut, onUpdate: () => geo.setDrawRange(0, Math.floor(total * u.v / 36) * 36) }); }
          else st.to(mat, { opacity: 0 }, { dur: 240, onDone: () => { mesh.visible = false; } });
        },
      };
    });
    const legend = KEYS.map((k, n) => st.tag(WORD[k], { cls: 'k' }).at([-2.4 + n * 1.6, 0.05, -2.12]));
    const setField = (n) => {   // n < 0 이면 넷 다 보통으로
      bags.forEach((b) => b.marks.forEach((q, m) => st.to(q.material, { opacity: n < 0 ? MARK : m === n ? 0.82 : 0.15 }, { dur: 260 })));
      arcs.forEach((a, m) => a.draw(m === n));
      legend.forEach((t, m) => { t.el.classList.toggle('dim', n >= 0 && m !== n); t.el.classList.toggle('hot', m === n); });
    };
    const cycle = (n) => { setField(n); st.after(n < 0 ? 1100 : 1500, () => cycle(n >= KEYS.length - 1 ? -1 : n + 1)); };

    /* 값이 자리를 떠날 때(2단계) 잠깐 보이는 끈 */
    const trails = KEYS.map(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 1), new THREE.MeshBasicMaterial({ color: C.mid, transparent: true, opacity: 0, toneMapped: false })); m.visible = false; R.add(m); st.noShadow(m); return m; });
    const src = KEYS.map((k, n) => markAt(POSE2[0], bags[0].marks[n], 0.2));
    st.onTick(() => trails.forEach((m, n) => {
      if (!m.visible) return;
      const a = src[n], b = tags[n].pos, dx = b.x - 0.06 - a.x, dz = b.z - a.z;
      m.position.set(a.x + dx / 2, 0.2, a.z + dz / 2); m.rotation.y = Math.atan2(dx, dz); m.scale.z = Math.max(0.001, Math.hypot(dx, dz));
    }));
    const say = (key, on, t) => { const r = t && t.el.getBoundingClientRect(); el.dispatchEvent(new CustomEvent('field', { detail: { key: KEYNAME[key], on, x: r ? r.right : 0, y: r ? r.top + r.height / 2 : 0 } })); };

    return (i, prev) => {
      bags.forEach((b, k) => {
        const [x, y, z, r] = (i === 2 ? POSE2 : POSE0)[k];
        if (prev === -1 && i === 0 && !RM) {   // 처음 들어올 때: 한 장씩 내려놓는다
          b.g.position.set(x * 1.08, 0.8, z + 0.25);   // 높이 올리면 제목에 닿는다 b.g.rotation.y = r + (k === 1 ? 0.5 : k === 2 ? -0.5 : 0.3);
          st.to(b.g.position, { x, z }, { dur: 620, ease: ease.out, delay: 120 + ORDER.indexOf(k) * 170 }); st.to(b.g.position, { y }, { dur: 620, ease: ease.bounce, delay: 120 + ORDER.indexOf(k) * 170 });
          st.to(b.g.rotation, { y: r }, { dur: 620, ease: ease.out, delay: 120 + ORDER.indexOf(k) * 170 });
        } else {
          st.to(b.g.position, { x, y, z }, { dur: 900, ease: ease.inOut, delay: i === 2 ? k * 60 : 0 }); st.to(b.g.rotation, { y: r }, { dur: 900, ease: ease.inOut });
        }
        b.cap.show(i !== 2, prev === -1 && i === 0 ? 700 + ORDER.indexOf(k) * 170 : i !== 2 && prev === 2 ? 700 : 0);
        b.marks.forEach((q, n) => {
          const on = i === 1 || (i === 2 && k === 0);
          const d = i === 1 && prev !== 2 ? 1700 * ((b.g.position.x + q.position.x + 4.4) / 8.8) + 60 : 0;   // 스캔 띠가 지나는 순서대로
          mark(q, on, on ? d : 0);
        });
      });
      if (i === 1 && prev !== 2) st.sweep(-4.4, 4.4, { axis: [1, 0, 0], dur: 1700 }); else st.scan.gain.value = 0;
      setField(-1);
      legend.forEach((t, n) => t.show(i === 1, i === 1 ? (prev === 2 ? 600 : 1500) + n * 90 : 0));
      if (i === 1 && !RM) st.after(prev === 2 ? 1100 : 2300, () => cycle(0));
      trails.forEach((m) => { m.visible = false; m.material.opacity = 0; });
      tags.forEach((t, n) => {
        if (i === 2) {
          const q = src[n];
          t.pos.set(q.x, 0.25, q.z); t.show(true, 800 + n * 520);   // 하나가 자리를 뜬 뒤에 다음 것이 나온다(글자끼리 안 겹치게)
          st.after(950 + n * 520, () => { trails[n].visible = true; trails[n].material.opacity = 0.75; });
          st.to(t.pos, { x: 0.42, y: 0.25, z: -1.25 + n * 0.85 }, { dur: 750, delay: 950 + n * 520, ease: ease.inOut, onDone: () => {
            st.to(trails[n].material, { opacity: 0 }, { dur: 600, delay: 250, onDone: () => { trails[n].visible = false; } });
            say(KEYS[n], true, t);   // 덱이 옆 JSON 의 같은 줄을 켠다
          } });
        } else t.show(false);
      });
      st.moveCam(i === 2 ? [2.85, 9.0, 5.9] : i === 1 ? [0, 9.0, 5.9] : null, i === 2 ? [2.85, 0, 0.2] : i === 1 ? [0, 0, 0.05] : null);
    };
  }, o.step || 0);
}
