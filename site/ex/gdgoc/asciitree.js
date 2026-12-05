// 마지막 장: ASCII 크리스마스 트리 + 눈사람.
// X 의 ASCII 트리 영상(@treecode · @manwon_man)의 코드 화면을 읽고 같은 방식으로 다시 짰다:
//   3D 입자(가지 층·늘어진 가지·속 원뿔·금 줄 장식·구슬·불빛·선물·별)를 흩뿌리고, 천천히 돌리며,
//   칸마다 가장 가까운 입자 하나를 골라 밝기(법선·빛 방향)에 따라 글자와 색을 정한다.
// 여기서는 흰 바탕이라 '밝은 쪽 = 옅고 성긴 글자, 그늘 = 짙고 빽빽한 글자'. 입자마다 나타나는 시각(t0)이 달라 조금씩 드러난다.
const COLS = 76, ROWS = 30, RPU = 10, CW = 0.552, CPU = RPU / CW, TILT = 0.26, CX = 29, GY = ROWS - 6;   // 단위당 줄·칸 수, 글자 가로세로비, 내려다보는 각, 나무 중심 칸, 땅 줄
const H = 2.05, Y0 = 0.16, NT = 6, TAU = Math.PI * 2, BG = [250, 250, 250];
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const q = (v) => Math.max(0, Math.min(255, Math.round(v / 6) * 6)).toString(16).padStart(2, '0');
const toHex = (c) => '#' + q(c[0]) + q(c[1]) + q(c[2]);
const ESC = { '<': '&lt;', '>': '&gt;', '&': '&amp;' };

const RAMP = {   // [그늘, 중간, 밝음] 글자 (그늘일수록 빽빽한 글자)
  needle: [['#', '%', '&', 'W', '@'], ['X', 'x', '*', '&', '%'], ['v', 'x', '^', '*', '+']],
  frost: [['*', '+'], ['*', '+', '.'], ['.', '*', '\'']],
  inner: [['#', '@'], ['%', '#'], ['&', '%']],
  trunk: [['#', 'H'], ['H', '#'], ['|', 'H']],
  garland: [['@', '8'], ['0', 'O', '&'], ['o', '*', ':']],
  bauble: [['@', '8'], ['O', '0'], ['o', '*']],
  gift: [['#', '%'], ['=', '#'], ['+', '=']],
  rib: [['#', '+'], ['+', '='], ['+', '*']],
  star: [['@', '#'], ['#', '&'], ['#', '*']],
  ball: [['@', '#'], ['O', 'o'], [':', '.']],
  hat: [['#', '@'], ['#', '%'], ['%', '#']],
  scarf: [['%', '#', '&'], ['=', '%', '#'], ['=', '+', '-']],
  ground: [['-', '_'], ['~', '-', ','], ['.', ',', '`', '\'']],
};

export function createTreeScene(pre) {
  let seed = 11;
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const parts = [];
  const add = (x, y, z, n, t0, kind, c0, c1, o = {}) => parts.push({ x, y, z, nx: n[0], ny: n[1], nz: n[2], t0, kind, c0, c1, f: o.f || 1, rot: o.rot ?? 1, bill: o.bill || 0, tw: o.tw || 0, ph: o.ph || 0, s: (rnd() * 97) | 0, ch: o.ch || null, line: o.line || 0 });
  const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const fib = (n, f) => { for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996; f([r * Math.cos(a), y, r * Math.sin(a)], i); } };

  /* 가지 층: 층마다 아래가 넓고 위로 갈수록 좁아지다가 다음 층에서 바깥으로 다시 벌어진다 */
  const rTier = (y) => { const u = (y - Y0) / (H - Y0); if (u < 0 || u > 1) return 0; const f = u * NT, k = Math.min(NT - 1, Math.floor(f)), w = f - k; return 1.04 * (1 - k / NT) * (1 - 0.55 * w); };
  const cone = (y) => 1.04 * (1 - (y - Y0) / (H - Y0)) * 0.82;
  const P0 = hex('#0A4A2A'), P1 = hex('#14683C'), L0 = hex('#23844C'), L1 = hex('#44A96C');
  const tips = [];

  // 줄기
  for (let i = 0; i < 520; i++) { const a = rnd() * TAU, y = rnd() * 0.22; add(0.085 * Math.cos(a), y, 0.085 * Math.sin(a), [Math.cos(a), 0, Math.sin(a)], 0.6 + rnd() * 0.5, 'trunk', hex('#4A2E16'), hex('#9A6B3A')); }
  // 속 원뿔(안이 비어 보이지 않게)
  for (let i = 0; i < 6500; i++) { const y = Y0 - 0.04 + rnd() * (H - Y0 + 0.02), a = rnd() * TAU, r = cone(y) * Math.sqrt(rnd()), u = (y - Y0) / (H - Y0); add(r * Math.cos(a), y, r * Math.sin(a), norm([Math.cos(a), 0.4, Math.sin(a)]), 1.0 + u * 3.4 + rnd() * .8, 'inner', hex('#06301B'), hex('#1A5E37')); }
  // 늘어진 가지(바늘잎)
  const NW = 38;
  for (let j = 0; j < NW; j++) {
    const u = (j + 0.5) / NW, y = Y0 + 0.06 + u * (H - Y0 - 0.1), nb = Math.round(15 + 20 * (1 - u)), off = rnd() * TAU;
    for (let b = 0; b < nb; b++) {
      const a = off + (b / nb) * TAU + (rnd() - .5) * 0.25, L = rTier(y) * (0.93 + 0.14 * rnd()), n = Math.round(44 + 200 * L), sd = [-Math.sin(a), 0, Math.cos(a)], t0b = 1.4 + u * 4.0;
      for (let i = 0; i < n; i++) {
        const s = Math.pow(rnd(), 0.65), sp = (rnd() - .5) * 0.34 * s * (0.5 + L), px = L * s * Math.cos(a) + sd[0] * sp, pz = L * s * Math.sin(a) + sd[2] * sp, py = y - 0.42 * L * s * s + 0.035 + (rnd() - .5) * 0.05, m = rnd();
        const tip = s > 0.82 && rnd() < 0.035;
        add(px, py, pz, norm([Math.cos(a) * 0.7 + (rnd() - .5) * .4, 0.55 + (rnd() - .5) * .3, Math.sin(a) * 0.7 + (rnd() - .5) * .4]), t0b + rnd() * 1.2, tip ? 'frost' : 'needle', tip ? hex('#6F86A0') : lerp(P0, P1, m), tip ? hex('#C9D8E8') : lerp(L0, L1, m));
      }
      if (u < 0.93 && rnd() < 0.5) tips.push([L * Math.cos(a), y - 0.42 * L + 0.02, L * Math.sin(a), a]);
    }
  }
  // 금 줄 장식: 지그재그로 처지며 감긴다
  for (let i = 0; i < 1500; i++) {
    const v = i / 1500, th = v * TAU * 5.5, y = Y0 + 0.14 + v * (H - Y0 - 0.5) - 0.07 * Math.sin(Math.PI * ((v * 11) % 1)), r = Math.max(cone(y), rTier(y) * 0.9) + 0.075;
    add(r * Math.cos(th) + (rnd() - .5) * .012, y, r * Math.sin(th) + (rnd() - .5) * .012, norm([Math.cos(th), 0.3, Math.sin(th)]), 5.4 + v * 2.2 + rnd() * .3, 'garland', hex('#7A4F00'), hex('#F2B400'));
  }
  // 구슬 · 불빛
  const BALL = [[hex('#7A0F25'), hex('#E8405C')], [hex('#8A5A00'), hex('#F5B800')], [hex('#52607A'), hex('#C8D2DE')], [hex('#1B3E8A'), hex('#5B90EE')]];
  tips.sort(() => rnd() - .5);
  tips.slice(0, 44).forEach((tp, k) => { const t0 = 6.2 + rnd() * 2.4, [c0, c1] = BALL[k % 4], cx = tp[0] * 1.03, cy = tp[1] - 0.06, cz = tp[2] * 1.03; fib(30, (n) => add(cx + .05 * n[0], cy + .05 * n[1], cz + .05 * n[2], n, t0 + rnd() * .2, 'bauble', c0, c1)); });
  const LIGHTS = ['#E0A000', '#E8405C', '#2F7BE0', '#D94FA0', '#E0A000'];
  tips.slice(44, 190).forEach((tp) => { const c = hex(LIGHTS[(rnd() * LIGHTS.length) | 0]); add(tp[0] * 1.02, tp[1] + 0.03, tp[2] * 1.02, [0, 1, 0], 7 + rnd() * 2.5, 'light', c, c, { ch: rnd() < .5 ? '*' : 'o', tw: 1, ph: 2 + rnd() * 3 }); });
  // 선물 셋(리본 십자)
  [[1.16, 0.5, .36, .26, .32, '#8C1530', '#E8405C', '#B58400', '#F5B800'], [1.2, 2.6, .30, .36, .30, '#1B3E8A', '#5B90EE', '#52607A', '#C8D2DE'], [1.14, 4.5, .40, .22, .30, '#4B2C86', '#9B7AE0', '#B58400', '#F5B800']].forEach(([r, an, w, h, d, a0, a1, r0, r1], gi) => {
    const gx = r * Math.cos(an), gz = r * Math.sin(an), t0 = 4.2 + gi * .8;
    for (let i = 0; i < 700; i++) {
      const f = rnd(), u = rnd() * 2 - 1, v = rnd() * 2 - 1; let x, y, z, n;
      if (f < .3) { x = u * w / 2; z = v * d / 2; y = h; n = [0, 1, 0]; } else if (f < .55) { x = u * w / 2; y = (v + 1) * h / 2; z = d / 2; n = [0, 0, 1]; } else if (f < .7) { x = u * w / 2; y = (v + 1) * h / 2; z = -d / 2; n = [0, 0, -1]; } else if (f < .85) { z = u * d / 2; y = (v + 1) * h / 2; x = w / 2; n = [1, 0, 0]; } else { z = u * d / 2; y = (v + 1) * h / 2; x = -w / 2; n = [-1, 0, 0]; }
      const rib = Math.abs(x) < .035 || Math.abs(z) < .035;
      add(gx + x, y, gz + z, n, t0 + rnd() * .6, rib ? 'rib' : 'gift', hex(rib ? r0 : a0), hex(rib ? r1 : a1));
    }
  });
  // 별(항상 정면, 안쪽이 밝다)
  const SR = [], R0 = 0.23, R1 = 0.1, SYC = 2.16;
  for (let i = 0; i < 10; i++) { const an = Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? R1 : R0; SR.push([rr * Math.cos(an), rr * Math.sin(an)]); }
  const inside = (x, y) => { let c = false; for (let i = 0, j = 9; i < 10; j = i++) { const [xi, yi] = SR[i], [xj, yj] = SR[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  for (let k = 0; k < 3600; k++) { const x = (rnd() * 2 - 1) * R0, y = (rnd() * 2 - 1) * R0; if (!inside(x, y)) continue; const rr = Math.hypot(x, y) / R0; add(x, SYC + y, 0, [0, 0, 1 - rr * .6], 9.3 + rr * 0.9 + rnd() * .2, 'star', hex('#B87200'), hex('#FFC421'), { rot: 0, bill: 1, f: .5 }); }
  for (let k = 0; k < 9; k++) { const an = rnd() * TAU, rr = 0.3 + rnd() * 0.16; add(rr * Math.cos(an), SYC + rr * Math.sin(an) * 1.1, 0, [0, 0, 1], 10 + rnd(), 'star', hex('#E0A000'), hex('#F5B800'), { rot: 0, bill: 1, tw: 1, ph: 2 + rnd() * 3, ch: rnd() < .5 ? '+' : '*' }); }

  /* 눈사람: 나무 오른쪽, 나무 쪽을 바라봄 */
  const SX = 2.0, SZ = 0.18, SC = 1.22, YAW = -0.6, cy = Math.cos(YAW), sy = Math.sin(YAW);
  const W = (lx, ly, lz) => [SX + (lx * cy + lz * sy) * SC, ly * SC, SZ + (-lx * sy + lz * cy) * SC], N = (lx, ly, lz) => [lx * cy + lz * sy, ly, -lx * sy + lz * cy];
  const SN0 = hex('#3C4E63'), SN1 = hex('#9DAEC1');
  const ball = (c, r, n, t0) => fib(n, (v) => { const [x, y, z] = W(c[0] + r * v[0], c[1] + r * v[1], c[2] + r * v[2]); add(x, y, z, N(...v), t0 + rnd() * 1.1, 'ball', SN0, SN1, { rot: 0 }); });
  ball([0, .35, 0], .35, 2000, 4.6); ball([0, .88, 0], .26, 1400, 5.6); ball([0, 1.27, 0], .2, 1100, 6.5);
  const coal = hex('#1E1E1E'), CAR = hex('#E8590C');
  const dot = (p, t0, ch, c = coal, kind = 'ball') => { const [x, y, z] = W(...p); add(x, y, z, [0, 1, 0], t0, kind, c, c, { rot: 0, ch }); };
  const sph = (c, r, el, az, r2 = 1.04) => [c[0] + r * r2 * Math.cos(el) * Math.sin(az), c[1] + r * r2 * Math.sin(el), c[2] + r * r2 * Math.cos(el) * Math.cos(az)];
  const HC = [0, 1.27, 0], BC = [0, .88, 0];
  [-.4, .4].forEach((az) => dot(sph(HC, .2, .14, az), 8.2, '@'));                                      // 눈
  for (let k = 0; k < 5; k++) dot(sph(HC, .2, -.2 - .08 * (1 - ((k - 2) / 2) ** 2), (k - 2) * .15), 8.3, 'o');   // 웃는 입
  [0.62, 0.18, -0.26].forEach((el, k) => dot(sph(BC, .26, el, 0, 1.03), 8.4 + k * .1, 'O'));               // 단추
  for (let i = 0; i < 6; i++) { const s = i / 5; dot([0, 1.25, .2 + .15 * s], 8.2 + s * .3, '<', CAR); }                    // 당근 코(왼쪽을 향함)
  // 모자
  const HAT0 = hex('#1A1A1A'), HAT1 = hex('#5B5B5B');
  for (let i = 0; i < 900; i++) {
    const a = rnd() * TAU, brim = i < 420, rr = brim ? .21 * Math.sqrt(rnd()) + .02 : .13, y = brim ? 1.4 : 1.4 + rnd() * .17, top = !brim && rnd() < .12;
    const lx = (top ? rnd() * .125 : rr) * Math.cos(a), lz = (top ? rnd() * .125 : rr) * Math.sin(a), ly = top ? 1.57 : y, nv = top || brim ? [0, 1, 0] : [Math.cos(a), 0, Math.sin(a)], band = !brim && !top && y < 1.455;
    const [x, yy, z] = W(lx, ly, lz); add(x, yy, z, N(...nv), 7.3 + rnd() * .8, band ? 'scarf' : 'hat', band ? hex('#7A0F25') : HAT0, band ? hex('#E8405C') : HAT1, { rot: 0 });
  }
  // 목도리 고리와 늘어진 끝
  for (let i = 0; i < 520; i++) { const a = rnd() * TAU, b = rnd() * TAU, rr = .135 + .042 * Math.cos(b), lx = rr * Math.cos(a), lz = rr * Math.sin(a), ly = 1.1 + .042 * Math.sin(b), [x, y, z] = W(lx, ly, lz); add(x, y, z, N(Math.cos(a), Math.sin(b), Math.sin(a)), 8.3 + rnd() * .7, 'scarf', hex('#7A0F25'), hex('#E8405C'), { rot: 0 }); }
  for (let i = 0; i < 160; i++) { const lx = .06 + rnd() * .075, ly = 1.08 - rnd() * .3, lz = Math.sqrt(Math.max(0, .0676 - lx * lx - (ly - .88) ** 2)) + .028, [x, y, z] = W(lx, ly, lz); add(x, y, z, N(0, 0, 1), 8.6 + rnd() * .5, 'scarf', hex('#7A0F25'), hex('#E8405C'), { rot: 0 }); }
  // 나뭇가지 팔(선 방향에 맞는 글자)
  const twig = (a, b, t0) => { const n = 26; for (let i = 0; i <= n; i++) { const s = i / n, [x, y, z] = W(a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s), d = N(b[0] - a[0], b[1] - a[1], b[2] - a[2]); add(x, y, z, [0, 1, 0], t0 + s * .5, 'twig', hex('#5A3A1E'), hex('#5A3A1E'), { rot: 0, line: d }); } };
  twig([.24, .86, 0], [.6, .99, 0], 8.9); twig([.44, .93, 0], [.52, 1.12, 0], 9.2); twig([-.24, .86, 0], [-.6, .95, 0], 8.9); twig([-.44, .91, 0], [-.54, 1.1, 0], 9.2);
  // 눈 쌓인 땅: 나무와 눈사람 밑에 옅게
  for (let i = 0; i < 3000; i++) { const tr = rnd() < .68, rr = (tr ? 1.5 : .82) * Math.sqrt(rnd()), a = rnd() * TAU, x = (tr ? 0 : SX) + rr * Math.cos(a), z = (tr ? 0 : SZ) + rr * Math.sin(a) * (tr ? 1 : 1); add(x, 0, z, [0, 1, 0], 0.3 + Math.hypot(x - 1, z) * .7 + rnd() * .5, 'ground', hex('#98A6B5'), hex('#C9D2DC'), { rot: 0 }); }

  /* 내리는 눈(빈 칸에만) */
  const flakes = Array.from({ length: 42 }, () => ({ x: rnd() * COLS, y: rnd() * ROWS, v: 1.4 + rnd() * 2.6, ph: rnd() * 6, ch: ['.', '*', '+', '.'][(rnd() * 4) | 0] }));

  const depth = new Float32Array(COLS * ROWS), cell = new Array(COLS * ROWS), lumA = new Float32Array(COLS * ROWS), alA = new Float32Array(COLS * ROWS), lnA = new Array(COLS * ROWS);
  const LX = -0.45, LY = 0.62, LZ = 0.64, LL = Math.hypot(LX, LY, LZ);
  const bg = BG;
  function paint(t, ang, dt, still) {
    const ca = Math.cos(ang), sa = Math.sin(ang), cT = Math.cos(TILT), sT = Math.sin(TILT);
    depth.fill(-1e9); cell.fill(null);
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i]; let a = (t - p.t0) / p.f; if (a <= 0.02) continue;
      let x = p.x, z = p.z, nx = p.nx, nz = p.nz; const y = p.y, ny = p.ny;
      if (p.rot) { x = p.x * ca + p.z * sa; z = -p.x * sa + p.z * ca; nx = p.nx * ca + p.nz * sa; nz = -p.nx * sa + p.nz * ca; }
      let ys, zd, ny2, nz2;
      if (p.bill) { ys = y; zd = 9; ny2 = ny; nz2 = nz; } else { ys = y * cT - z * sT; zd = z * cT + y * sT; ny2 = ny * cT - nz * sT; nz2 = nz * cT + ny * sT; }
      const col = Math.round(CX + x * CPU), row = Math.round(GY - ys * RPU);
      if (col < 0 || col >= COLS || row < 0 || row >= ROWS) continue;
      const k = row * COLS + col; if (zd <= depth[k]) continue;
      depth[k] = zd; cell[k] = p; a = a > 1 ? 1 : a; alA[k] = a * a * (3 - 2 * a);
      lumA[k] = Math.max(0, Math.min(1, 0.5 + 0.5 * (nx * LX + ny2 * LY + nz2 * LZ) / LL + (p.s % 9 - 4) * 0.012));
      if (p.line) { const lx = p.line[0] * ca * 0 + p.line[0], ly = p.line[1] * cT - p.line[2] * sT, sdx = lx * CPU, sdy = -ly * RPU, ang2 = Math.atan2(sdy, sdx); lnA[k] = Math.abs(ang2) < 0.35 || Math.abs(ang2) > 2.8 ? '-' : (sdx * sdy > 0 ? '\\' : '/'); }
    }
    const lines = [];
    for (let r = 0; r < ROWS; r++) {
      let out = '', run = '', cur = null;
      for (let c = 0; c < COLS; c++) {
        const k = r * COLS + c, p = cell[k]; let chr = ' ', colr = null;
        if (p) {
          let a = alA[k]; const lum = p.kind === 'needle' ? lumA[k] * 0.82 : lumA[k];
          if (p.tw && !still) a *= 0.5 + 0.5 * Math.sin(t * p.ph + p.s);
          const rows = RAMP[p.kind];
          chr = p.line ? lnA[k] : p.ch || (rows ? rows[lum < .36 ? 0 : lum < .68 ? 1 : 2][p.s % rows[lum < .36 ? 0 : lum < .68 ? 1 : 2].length] : '*');
          colr = toHex(lerp(bg, lerp(p.c0, p.c1, p.kind === 'light' ? 1 : lum), a));
        } else {
          for (const f of flakes) if (((f.x + Math.sin(t * .8 + f.ph) * 1.5) | 0) === c && (f.y | 0) === r) { const fa = Math.max(0, Math.min(1, (t - .3) / 2)) * (0.55 + 0.4 * Math.sin(t * 2 + f.ph)); if (fa > .08) { chr = f.ch; colr = toHex(lerp(bg, hex('#9FB0C2'), fa)); } break; }
        }
        if (colr !== cur) { if (run) out += cur ? `<i style="color:${cur}">${run}</i>` : run; run = ''; cur = colr; }
        run += ESC[chr] || chr;
      }
      if (run) out += cur ? `<i style="color:${cur}">${run}</i>` : run;
      lines.push(out);
    }
    for (const f of flakes) { f.y += f.v * (dt || 0); if (f.y >= ROWS) { f.y -= ROWS; f.x = rnd() * COLS; } }
    pre.innerHTML = lines.join('\n');
  }

  let raf = 0, t00 = 0, last = 0, lastPaint = 0;
  const tick = (now) => {
    raf = requestAnimationFrame(tick);
    if (now - lastPaint < 40) return;
    const dt = (now - lastPaint) / 1000; lastPaint = now;
    const t = (now - t00) / 1000;
    paint(t, 0.6 + 0.33 * t, Math.min(dt, .1), false);
  };
  return {
    start() { cancelAnimationFrame(raf); t00 = performance.now(); lastPaint = 0; raf = requestAnimationFrame(tick); },
    still() { cancelAnimationFrame(raf); paint(30, 0.9, 0, true); },
    stop() { cancelAnimationFrame(raf); pre.innerHTML = ''; },
  };
}
