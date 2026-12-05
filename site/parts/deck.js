// 갤러리 덱(../deck/index.html) — 실제 reveal.js 덱을 iframe으로 넣는다. 같은 출처라 Reveal을 직접 부른다.
// mount(el, { mode: 'player' }) → 목차 + 화면 + 단계 점 + 이전/멈춤/다음, 보이는 동안 자동 진행
// mount(el, { mode: 'grid' })   → 여러 장을 실시간 썸네일로 동시에. 하나씩 차례로 불러오고, 한 칸씩 돌아가며 단계를 연다
import { css, h, esc, watch, fit, revealOf, SLIDES, DECK_SRC, RM } from './util.js';

const IC = {
  prev: '<svg viewBox="0 0 16 16"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg>',
  next: '<svg viewBox="0 0 16 16"><path d="m6 3.5 4.5 4.5L6 12.5"/></svg>',
  pause: '<svg viewBox="0 0 16 16"><path d="M5.5 3.5v9M10.5 3.5v9"/></svg>',
  play: '<svg viewBox="0 0 16 16"><path d="M5 3.2v9.6L12.5 8z" fill="currentColor"/></svg>',
};

export function mount(el, opts = {}) {
  const o = { mode: 'player', src: DECK_SRC, slides: SLIDES, start: 1, autoplay: true, toc: 'dots', note: '값은 예시예요.', css: true, onChange: null, ...opts };
  if (o.css) css('./deck.css', import.meta.url);
  return o.mode === 'grid' ? grid(el, o) : player(el, o);
}

/* 1920×1080 iframe을 상자에 맞춰 축소 */
function frame(box, title) {
  const f = h(`<iframe tabindex="-1" title="${esc(title)}" aria-hidden="true"></iframe>`);
  box.append(f);
  const off = fit(box, 1920, (k) => { f.style.transform = `scale(${k})`; });
  return [f, off];
}

/* ── 플레이어 ── */
function player(el, o) {
  const N = o.slides.length;
  el.classList.add('pd', 'pd-player', o.toc === 'list' ? 'has-list' : 'has-dots');
  const tocHtml = o.toc === 'list'
    ? `<ol class="pd-toc">${o.slides.map(([, , hd], i) => `<li><button type="button" data-i="${i}"><span>${esc(hd)}</span><i></i></button></li>`).join('')}</ol>`
    : `<ol class="pd-toc pd-pips">${o.slides.map(([, , hd], i) => `<li><button type="button" data-i="${i}" aria-label="${esc(hd)}"><i></i></button></li>`).join('')}</ol>`;
  el.innerHTML = `
    ${o.toc === 'list' ? tocHtml : ''}
    <div class="pd-main">
      <div class="pd-screen"><div class="pd-load"><i></i></div></div>
      <div class="pd-bar">
        <p class="pd-now"></p>
        <span class="pd-dots" aria-hidden="true"></span>
        <div class="pd-ctl">
          <button type="button" data-go="prev" aria-label="이전">${IC.prev}</button>
          <button type="button" data-go="toggle" aria-label="멈추기">${IC.pause}</button>
          <button type="button" data-go="next" aria-label="다음">${IC.next}</button>
        </div>
      </div>
      ${o.toc === 'list' ? '' : tocHtml}
      ${o.note ? `<p class="pd-note">${esc(o.note)}</p>` : ''}
    </div>`;
  const toc = el.querySelector('.pd-toc'), screen = el.querySelector('.pd-screen'), dots = el.querySelector('.pd-dots'), tgl = el.querySelector('[data-go="toggle"]');
  const [ifr, offFit] = frame(screen, '갤러리 덱');
  let R = null, auto = o.autoplay, seen = false, pt = 0, rt = 0, dead = false;

  const sync = () => {
    if (!R) return;
    const { h: hi, f } = R.getIndices();
    const steps = o.slides[hi]?.[1] || 1;
    toc.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === hi));
    const on = toc.querySelector(`button[data-i="${hi}"]`);
    if (on && o.toc === 'list') { // 목차 안에서만 스크롤 (페이지는 건드리지 않는다)
      const top = on.offsetTop - toc.clientHeight / 2 + on.offsetHeight / 2;
      toc.scrollTo({ top, behavior: RM ? 'auto' : 'smooth' });
    }
    const now = el.querySelector('.pd-now');
    if (now.dataset.h !== String(hi)) { now.dataset.h = hi; now.classList.remove('sw'); void now.offsetWidth; now.textContent = o.slides[hi]?.[2] || ''; now.classList.add('sw'); }
    dots.innerHTML = Array.from({ length: steps }, (_, k) => `<i class="${k <= (f ?? -1) ? 'on' : ''}"></i>`).join('');
    o.onChange?.(hi, f ?? -1);
  };
  const step = () => {
    if (!R) return;
    const { h: hi, f } = R.getIndices();
    if ((f ?? -1) < (o.slides[hi]?.[1] || 1) - 1) R.nextFragment(); else R.slide((hi + 1) % N, 0, -1);
  };
  const schedule = () => {
    clearTimeout(pt);
    toc.querySelectorAll('i').forEach((x) => x.classList.remove('run'));
    if (!R || !auto || !seen || dead) return;
    const sec = R.getCurrentSlide();
    const dur = Math.max(1900, +(sec?.dataset.wait || 0) + 800);
    const tm = toc.querySelector('button.on i');
    if (tm) { tm.style.setProperty('--dur', dur + 'ms'); void tm.offsetWidth; tm.classList.add('run'); }
    pt = setTimeout(() => { step(); schedule(); }, dur);
  };
  const hold = (ms = 7000) => { clearTimeout(pt); clearTimeout(rt); toc.querySelectorAll('i').forEach((x) => x.classList.remove('run')); if (auto) rt = setTimeout(schedule, ms); };
  let stT = 0;
  const showStep = (hIdx) => {
    clearTimeout(stT);
    if (!R) { o.start = hIdx; return; }
    // 스크롤이 멈춘 뒤 0.5s 안에 끝나게: 장과 단계를 한 번에 연다(단계 페이드는 덱 CSS --d-frag 480ms)
    R.slide(hIdx, 0, (o.slides[hIdx]?.[1] || 1) - 1);
  };
  const setAuto = (v) => { auto = v; tgl.innerHTML = v ? IC.pause : IC.play; tgl.setAttribute('aria-label', v ? '멈추기' : '재생하기'); tgl.classList.toggle('paused', !v); schedule(); };

  ifr.addEventListener('load', () => revealOf(ifr).then((r) => {
    R = r; el.classList.add('ready');
    R.slide(o.start, 0, -1);
    ['slidechanged', 'fragmentshown', 'fragmenthidden'].forEach((e) => R.on(e, sync));
    sync(); schedule();
  }).catch(() => el.classList.add('fail')));
  const offLazy = watch(el, (v) => { if (v && !ifr.src) ifr.src = `${o.src}#/${o.start}`; }, 0, '120% 0px');
  const offSeen = watch(el, (v) => { seen = v; schedule(); }, 0.3);

  toc.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || !R) return; R.slide(+b.dataset.i, 0, -1); hold(); });
  el.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => {
    if (!R) return;
    const g = b.dataset.go;
    if (g === 'toggle') return setAuto(!auto);
    g === 'next' ? step() : R.prev();
    hold();
  }));

  return {
    root: el, iframe: ifr,
    get reveal() { return R; },
    go(i, f = -1) { if (R) { R.slide(i, 0, f); hold(); } },
    /** 스크롤 단계용: i번째 장으로 넘기고 단계를 차례로 연다. opts.order가 있으면 i → order[i] 장 */
    setStep(i) { setAuto(false); const hIdx = (o.order || [])[i] ?? i; showStep(hIdx); },
    /** Motion 라이브러리 [data-pin] 요소의 m:step 이벤트에 묶는다 */
    link(pinEl) { const f = (e) => this.setStep(e.detail.index); pinEl.addEventListener('m:step', f); },
    next() { step(); hold(); }, prev() { R?.prev(); hold(); },
    play() { setAuto(true); }, pause() { setAuto(false); },
    destroy() { dead = true; clearTimeout(pt); clearTimeout(rt); offFit(); offLazy(); offSeen(); el.innerHTML = ''; el.classList.remove('pd', 'pd-player', 'ready'); },
  };
}

/* ── 썸네일 격자: 같은 덱을 여러 개 띄운다 ──
   무게: iframe마다 덱 전체(reveal + three.js)를 불러온다. 그래서 (1) 화면 가까이 왔을 때만, (2) 한 칸씩 순서대로 불러오고,
   (3) 단계를 여는 칸은 한 번에 하나, (4) 화면 밖이면 순환을 멈춘다. 3D 장(1·2)은 기본 목록에서 뺐다. */
function grid(el, o) {
  const pick = o.pick || [0, 3, 10, 15, 8, 21, 12, 19];
  const cols = o.cols || 4;
  el.classList.add('pd', 'pd-grid');
  el.style.setProperty('--cols', cols);
  el.innerHTML = pick.map((i) => `<button type="button" class="pd-cell" data-i="${i}" aria-label="${esc(o.slides[i][2])}"><span class="pd-thumb"><span class="pd-load"><i></i></span></span></button>`).join('');
  const cells = [...el.querySelectorAll('.pd-cell')].map((c) => ({ c, i: +c.dataset.i, R: null, f: -1, box: c.querySelector('.pd-thumb') }));
  const offs = [];
  let started = false, seen = false, dead = false, cur = -1, t = 0;

  const loadNext = async () => {
    for (const cell of cells) {
      if (dead) return;
      const [f, off] = frame(cell.box, o.slides[cell.i][2]); offs.push(off);
      f.src = `${o.src}#/${cell.i}`;
      try {
        await new Promise((r) => f.addEventListener('load', r, { once: true }));
        cell.R = await revealOf(f);
        cell.R.slide(cell.i, 0, o.slides[cell.i][1] - 1); // 쉬는 칸은 단계를 다 연 모습
        cell.R.configure({ keyboard: false });
        cell.c.classList.add('ready');
      } catch { cell.c.classList.add('fail'); }
    }
  };
  const cycle = () => {
    clearTimeout(t);
    if (dead || !seen) return;
    const live = cells.filter((x) => x.R);
    if (live.length) {
      cur = (cur + 1) % live.length;
      const x = live[cur];
      const prev = cells.find((y) => y.c.classList.contains('on'));
      if (prev && prev !== x && prev.R) prev.R.slide(prev.i, 0, o.slides[prev.i][1] - 1);
      cells.forEach((y) => y.c.classList.toggle('on', y === x));
      const steps = o.slides[x.i][1];
      // 첫 단계부터 끝까지 열고, 다음 차례에 처음으로 되돌린다
      x.R.slide(x.i, 0, -1);
      let k = 0;
      const open = () => { if (dead || k >= steps) return; x.R.nextFragment(); k++; setTimeout(open, 700); };
      setTimeout(open, 400);
    }
    t = setTimeout(cycle, 2400);
  };
  offs.push(watch(el, (v) => {
    seen = v;
    if (v && !started) { started = true; loadNext(); }
    cycle();
  }, 0.15, '60% 0px'));
  el.addEventListener('click', (e) => { const b = e.target.closest('.pd-cell'); if (b) o.onPick?.(+b.dataset.i); });

  return {
    root: el,
    destroy() { dead = true; clearTimeout(t); offs.forEach((f) => f()); el.innerHTML = ''; el.classList.remove('pd', 'pd-grid'); },
  };
}
