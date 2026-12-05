// "숫자마다 출처" — 실제 덱의 한 장(formula) 옆에 기획 한 줄과 근거 장부를 두고, 화면의 글자·숫자까지 선을 잇는다.
// 선의 끝점은 같은 출처 iframe 안의 실제 요소 위치를 읽어 계산한다(그림이 아니라 진짜 연결).
// mount(el, opts) → { go(i), destroy }   i = 0 헤드라인 · 1 근거 숫자 · 2 계산 결과
import { css, h, esc, watch, fit, revealOf, sleep, DECK_SRC, RM } from './util.js';

const SLIDE = 10; // deck.json 순서의 formula
/* 근거: examples/gallery/deck/evidence/demo.json, 파생값: site/deck/data/derived.js. 값은 iframe 화면에서 그대로 읽는다 */
const ROWS = [
  { id: 'km-b', claim: '경로 B 거리', how: '예시' },
  { id: 'factor', claim: '1km당 배출 계수', how: '예시' },
  { id: 'eq-kg', claim: '거리 × 1km당 계수', how: '계산' },
];

export function mount(el, opts = {}) {
  const o = { src: DECK_SRC, auto: true, note: '값은 예시입니다.', plan: '기획', ledger: '근거', css: true, ...opts };
  if (o.css) css('./proof.css', import.meta.url);
  el.classList.add('pp');
  el.innerHTML = `
    <div class="pp-side">
      <div class="pp-g pp-plan"><p class="pp-k">${esc(o.plan)}</p><p class="pp-row" data-r="h"><span class="pp-head">1km 덜 달리면 0.23kg 덜 배출</span></p></div>
      <div class="pp-g"><p class="pp-k">${esc(o.ledger)}</p>
        ${ROWS.map((r, i) => `<p class="pp-row" data-r="${i}"><code>${esc(r.id)}</code><span class="pp-c">${esc(r.claim)}</span><b class="pp-v"></b><em>${esc(r.how)}</em></p>`).join('')}
      </div>
      ${o.note ? `<p class="pp-note">${esc(o.note)}</p>` : ''}
    </div>
    <div class="pp-screen"><span class="pp-load"><i></i></span></div>
    <svg class="pp-lines" aria-hidden="true"></svg>`;
  const screen = el.querySelector('.pp-screen'), svg = el.querySelector('.pp-lines');
  const ifr = h('<iframe tabindex="-1" aria-hidden="true" title="덱 한 장"></iframe>');
  screen.prepend(ifr);
  let k = 1, R = null, doc = null, cur = -1, run = 0, seen = false;
  const offs = [fit(screen, 1920, (v) => { k = v; ifr.style.transform = `scale(${v})`; draw(); })];

  const targets = () => {
    const sec = doc?.querySelector('#s-formula');
    if (!sec) return null;
    const ns = [...sec.querySelectorAll('.eq .n')].filter((n) => n.textContent.trim());
    return { h: sec.querySelector('.head'), n: ns };
  };
  /* 행 오른쪽 끝 → 화면 속 요소 왼쪽(숫자는 위쪽) */
  const path = (row, tgt, side) => {
    const E = el.getBoundingClientRect(), S = screen.getBoundingClientRect();
    const a = row.getBoundingClientRect(), b = tgt.getBoundingClientRect();
    const x1 = a.right - E.left + 10, y1 = a.top + a.height / 2 - E.top;
    let x2, y2;
    if (side === 'left') { x2 = S.left - E.left + b.left * k - 10; y2 = S.top - E.top + (b.top + b.height / 2) * k; }
    else { x2 = S.left - E.left + (b.left + b.width / 2) * k; y2 = S.top - E.top + b.bottom * k + 10; }
    const mx = (x1 + x2) / 2;
    return side === 'left' ? `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}` : `M${x1},${y1} C${x2},${y1} ${x2},${y1} ${x2},${y2}`;
  };
  function draw(animate) {
    const t = targets();
    const E = el.getBoundingClientRect();
    svg.setAttribute('viewBox', `0 0 ${E.width} ${E.height}`);
    if (!t || cur < 0) { svg.innerHTML = ''; return; }
    const rows = [...el.querySelectorAll('.pp-row')];
    const lines = [];
    lines.push([rows[0], t.h, 'left', 0, '']);
    if (cur >= 1 && t.n[0]) lines.push([rows[1], t.n[0], 'below', 1, ''], [rows[2], t.n[1], 'below', 1, '']);
    if (cur >= 2 && t.n[2]) lines.push([rows[3], t.n[2], 'below', 2, 'ac']);
    svg.innerHTML = lines.map(([r, tg, side, st, cls]) => `<path class="${cls}${animate && st === cur ? ' draw' : ''}" d="${path(r, tg, side)}" pathLength="1"/><circle class="${cls}" r="3.5" cx="0" cy="0"/>`).join('');
    // 끝점 점
    svg.querySelectorAll('path').forEach((p, i) => { const L = p.getTotalLength(), e = p.getPointAtLength(L); const c = svg.querySelectorAll('circle')[i]; c.setAttribute('cx', e.x); c.setAttribute('cy', e.y); if (p.classList.contains('draw')) c.classList.add('late'); });
  }
  const readValues = () => {
    const t = targets(); if (!t) return;
    const units = [...doc.querySelectorAll('#s-formula .eq .u')].filter((u) => u.textContent.trim());
    el.querySelectorAll('.pp-v').forEach((v, i) => { const n = t.n[i]; if (n) v.textContent = `${n.textContent.trim()} ${units[i]?.textContent.trim() || ''}`; });
  };

  const go = (i) => {
    if (!R) { cur = i; return; }
    i = Math.max(0, Math.min(2, i));
    const back = i < cur;
    cur = i;
    if (back || i === 0) R.slide(SLIDE, 0, i - 1); else while ((R.getIndices().f ?? -1) < i - 1) R.nextFragment();
    el.dataset.step = i;
    el.querySelectorAll('.pp-row').forEach((r) => { const n = r.dataset.r === 'h' ? 0 : r.dataset.r === '2' ? 2 : 1; r.classList.toggle('on', n <= i); r.classList.toggle('now', n === i); });
    setTimeout(() => draw(!RM), 60); // 숫자가 자리를 잡은 뒤
  };
  async function loop() {
    const r = ++run;
    for (;;) {
      for (const [i, ms] of [[0, 1800], [1, 2400], [2, 3600]]) { if (r !== run) return; go(i); await sleep(ms); }
    }
  }

  ifr.addEventListener('load', () => revealOf(ifr).then((r) => {
    R = r; doc = ifr.contentDocument;
    R.slide(SLIDE, 0, -1);
    el.classList.add('ready'); readValues();
    if (o.auto && seen) loop(); else go(Math.max(0, cur));
  }).catch(() => el.classList.add('fail')));
  offs.push(watch(el, (v) => { if (v && !ifr.src) ifr.src = `${o.src}#/${SLIDE}`; }, 0, '120% 0px'));
  offs.push(watch(el, (v) => { seen = v; if (!o.auto || !R) return; if (v) loop(); else run++; }, 0.3));
  const ro = new ResizeObserver(() => draw()); ro.observe(el); offs.push(() => ro.disconnect());

  return { root: el, iframe: ifr, go: (i) => { o.auto = false; run++; go(i); }, destroy() { run++; offs.forEach((f) => f()); el.innerHTML = ''; el.classList.remove('pp', 'ready'); } };
}
