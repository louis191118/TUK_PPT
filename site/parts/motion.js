// TUK_PPT 가이드 — 스크롤 모션 공용 라이브러리. 의존성 없음, ES 모듈.
// <link rel="stylesheet" href="parts/motion.css"> + <script type="module" src="parts/motion.js"></script>
// 불러오면 자동으로 init() 된다(<html data-motion-manual> 이면 직접 부른다).
// 원칙: 스크롤 위치는 브라우저 네이티브(sticky·iframe 그대로), 관성 스크롤 기본 끔,
//       스크롤에 묶인 값은 그 프레임의 scrollY 로 바로 계산(지연·보간 없음, data-lag 기본 0),
//       rAF 한 루프, 할 일이 없으면 루프가 멈춘다,
//       화면 밖 요소는 계산하지 않는다, 쓰는 속성은 transform 계열(translate·scale)·opacity·CSS 변수.

const D = document, R = D.documentElement;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const num = (v, d) => (v === undefined || v === null || v === '' || isNaN(+v) ? d : +v);

/* ── 이징 (JS 쪽: scrub·카운트·scrollTo) ── */
export const EASE = {
  linear: (t) => t,
  cubic: (t) => 1 - (1 - t) ** 3,
  quart: (t) => 1 - (1 - t) ** 4,
  expo: (t) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t)),
  inout: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
};
/* CSS 쪽 이름 (data-ease="expo" 등) — motion.css 의 --m-ease 프리셋과 같은 곡선 */
const CSS_EASE = { expo: 'cubic-bezier(.16,1,.3,1)', quart: 'cubic-bezier(.25,1,.5,1)', cubic: 'cubic-bezier(.33,1,.68,1)', soft: 'cubic-bezier(.2,.7,.2,1)', inout: 'cubic-bezier(.76,0,.24,1)', linear: 'linear' };
const easeFn = (n, d = 'expo') => EASE[n] || EASE[d];

const RMQ = matchMedia('(prefers-reduced-motion: reduce)');
const TOUCH = matchMedia('(pointer: coarse), (hover: none)');

/* ── 설정 (html 데이터 속성 또는 init/set 로) ── */
const cfg = {
  smooth: false,       // 관성 스크롤 — 기본 끔(네이티브 1:1). <html data-smooth="on"> 이나 set({smooth:true}) 로만 켠다
  lerp: 0.1,           // 한 프레임(60fps 기준)에 남은 거리의 몇 할을 따라가나
  wheel: 1,            // 휠 배율
  offset: 0,           // 앵커·scrollTo 위쪽 여백(px). 떠 있는 헤더 높이
  anchorDur: 1.1,      // 앵커 이동 시간(초)
  navLine: 0.45,       // 섹션 머리가 화면 높이의 이 지점을 넘으면 활성
  scrolled: 40,        // 이만큼 내려가면 html.m-scrolled
};

let RM = RMQ.matches;
let vh = innerHeight, sy = scrollY, lastSy = -1, dir = 0;
let started = false;

/* ═════════ 1. 부드러운 스크롤 ═════════ */
const S = { on: false, active: false, cur: 0, target: 0, tw: null };
const maxY = () => Math.max(0, R.scrollHeight - innerHeight);

function smoothAllowed() { return cfg.smooth && !RM && !TOUCH.matches; }
function applySmooth() {
  S.on = smoothAllowed();
  R.classList.toggle('m-smooth', S.on);
  if (!S.on && !S.tw) S.active = false;
}

// 안쪽에 스스로 스크롤되는 상자가 있고 그쪽으로 더 갈 수 있으면 네이티브에 맡긴다
function nestedCanScroll(t, dy) {
  for (let el = t; el && el !== D.body && el !== R; el = el.parentElement) {
    if (el.nodeType !== 1) continue;
    if (el.hasAttribute('data-smooth-ignore') || el.hasAttribute('data-lenis-prevent')) return true;
    if (el.scrollHeight > el.clientHeight + 1) {
      const oy = getComputedStyle(el).overflowY;
      if (oy === 'auto' || oy === 'scroll') {
        if (dy > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true;
        if (dy < 0 && el.scrollTop > 0) return true;
      }
    }
  }
  return false;
}

function onWheel(e) {
  if (!S.on || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
  let dy = e.deltaY, dx = e.deltaX;
  if (e.deltaMode === 1) { dy *= 16; dx *= 16; } else if (e.deltaMode === 2) { dy *= vh; dx *= vh; }
  if (Math.abs(dx) > Math.abs(dy) || !dy) return;
  if (nestedCanScroll(e.target, dy)) return;
  e.preventDefault();
  if (!S.active || S.tw) { S.cur = S.target = scrollY; S.tw = null; }
  S.target = clamp(S.target + dy * cfg.wheel, 0, maxY());
  S.active = true;
  wake();
}

function stepScroll(dt, now) {
  if (!S.active) return false;
  if (S.tw) {
    const k = clamp((now - S.tw.t0) / S.tw.dur);
    S.cur = S.tw.from + (S.tw.to - S.tw.from) * S.tw.ease(k);
    if (k >= 1) { S.active = false; S.tw = null; }
  } else {
    const a = 1 - Math.pow(1 - cfg.lerp, dt * 60);   // 프레임률과 무관한 lerp
    S.cur += (S.target - S.cur) * a;
    if (Math.abs(S.target - S.cur) < 0.4) { S.cur = S.target; S.active = false; }
  }
  window.scrollTo(0, S.cur);
  return S.active;
}

function onScroll() {
  // 우리가 쓴 값과 크게 다르면 사용자가 다른 방법(키보드·스크롤바·터치·찾기)으로 움직인 것 → 놓아 준다
  if (S.active && Math.abs(scrollY - S.cur) > 3) { S.active = false; S.tw = null; }
  wake();
}

/** 문서 안 위치로 이동. target: 숫자(px) | 요소 | 선택자. opts: {offset, duration(초), ease, immediate} */
export function scrollTo(target, opts = {}) {
  let y = target;
  if (typeof target === 'string') target = D.querySelector(target);
  if (target && target.nodeType === 1) y = target.getBoundingClientRect().top + scrollY;
  y = clamp(+y - num(opts.offset, cfg.offset), 0, maxY());
  if (opts.immediate || RM) { S.active = false; S.tw = null; window.scrollTo(0, y); wake(); return; }
  const from = scrollY;
  const dur = num(opts.duration, Math.min(1.6, Math.max(0.6, cfg.anchorDur * (0.6 + Math.abs(y - from) / (vh * 6))))) * 1000;
  S.tw = { from, to: y, t0: performance.now(), dur, ease: easeFn(opts.ease, 'inout') };
  S.cur = S.target = from; S.active = true;
  wake();
}

function onClick(e) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const go = e.target.closest('[data-goto-step]');
  if (go) { const pin = go.closest('[data-pin]'); const t = pin && tracks.find((x) => x.el === pin); if (t) { e.preventDefault(); scrollToStep(pin, +go.dataset.gotoStep); } return; }
  const a = e.target.closest('a[href^="#"]');
  if (!a || a.hasAttribute('data-no-smooth')) return;
  const id = decodeURIComponent(a.getAttribute('href').slice(1));
  const el = id ? D.getElementById(id) : null;
  if (!el && id) return;
  e.preventDefault();
  scrollTo(el || 0);
  if (history.replaceState) history.replaceState(null, '', id ? '#' + id : location.pathname + location.search);
}

/* ═════════ 2. 낱말·줄 나누기 ═════════ */
const KEEP = 'code, kbd, img, svg, video, canvas, iframe, [data-no-split]';
/** 요소의 글자를 낱말 마스크로 나눈다. mode: words | lines | chars. 이미 나눴으면 그대로 돌려준다 */
export function split(el, mode = 'words') {
  if (el._mw) return el._mw;
  const words = []; let ci = 0;
  const mk = (cls) => { const s = D.createElement('span'); s.className = cls; return s; };
  const wrap = (content) => {
    const m = mk('m-wm'), i = mk('m-wi');
    if (typeof content === 'string' && mode === 'chars') {
      for (const ch of content) { const c = mk('m-ch'); c.textContent = ch; c.style.setProperty('--m-c', ci++); i.append(c); }
    } else i.append(content);
    m.append(i); words.push(m); return m;
  };
  const walk = (node) => {
    for (const n of [...node.childNodes]) {
      if (n.nodeType === 3) {
        const parts = n.textContent.split(/(\s+)/);
        const frag = D.createDocumentFragment();
        for (const p of parts) { if (!p) continue; if (/^\s+$/.test(p)) frag.append(' '); else frag.append(wrap(p)); }
        n.replaceWith(frag);
      } else if (n.nodeType === 1) {
        if (n.tagName === 'BR') continue;
        if (n.matches(KEEP)) { const ph = D.createComment(''); n.replaceWith(ph); ph.replaceWith(wrap(n)); }
        else walk(n);
      }
    }
  };
  if (/^H[1-6]$/.test(el.tagName) && !el.querySelector('a, button') && !el.hasAttribute('aria-label')) el.setAttribute('aria-label', el.textContent.replace(/\s+/g, ' ').trim());
  walk(el);
  words.forEach((w, i) => w.style.setProperty('--m-i', i));
  el._mw = words;
  el.classList.add('m-split');
  return words;
}
// 줄 번호(--m-l): 낱말 마스크의 실제 위치로 묶는다. 글꼴 준비 뒤·크기 바뀔 때 다시
function lineIndex(el) {
  const ws = el._mw; if (!ws) return;
  let top = -1e9, l = -1;
  for (const w of ws) { const t = w.getBoundingClientRect().top; if (t > top + 4) { l++; top = t; } w.style.setProperty('--m-l', l); }
  el.style.setProperty('--m-lines', l + 1);
}

/* ═════════ 3. 들어올 때 한 번 (리빌·순차·카운트·선 긋기) ═════════ */
const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); enter(e.target); } }), { rootMargin: '0px 0px -12% 0px' }) : null;

function enter(el) {
  el.classList.add('is-in');
  if (el.hasAttribute('data-count') && !el.hasAttribute('data-count-scrub')) runCount(el);
  el.dispatchEvent(new CustomEvent('m:in', { bubbles: true }));
}

function setTiming(el) {
  const ds = el.dataset;
  if (ds.ease) el.style.setProperty('--m-ease', CSS_EASE[ds.ease] || ds.ease);
  if (ds.dur) el.style.setProperty('--m-dur', ds.dur + 's');
  if (ds.delay) el.style.setProperty('--m-delay', ds.delay + 's');
  if (ds.gap) el.style.setProperty('--m-gap', ds.gap + 'ms');
}

/** 다시 재생 (데모·탭 전환용) */
export function replay(el) {
  el.classList.remove('is-in'); void el.offsetWidth;
  if (el._count) el._count.done = false;
  requestAnimationFrame(() => enter(el));
}

/* 카운트업 — 글자 속 첫 숫자만 바꾸고 앞뒤 글자·소수 자릿수·천 단위 쉼표는 지킨다 */
const counts = new Set();
function parseCount(el) {
  if (el._count) return el._count;
  const txt = el.textContent, m = txt.match(/-?[\d,]*\.?\d+/);
  if (!m) return null;
  const raw = m[0], to = num(el.dataset.count, parseFloat(raw.replace(/,/g, '')));
  const dec = (raw.split('.')[1] || '').length;
  el._count = { pre: txt.slice(0, m.index), post: txt.slice(m.index + raw.length), to, from: num(el.dataset.countFrom, 0), dec, comma: raw.includes(','), done: false };
  return el._count;
}
const fmt = (c, v) => { let s = v.toFixed(c.dec); if (c.comma) s = Number(s).toLocaleString('en-US', { minimumFractionDigits: c.dec, maximumFractionDigits: c.dec }); return c.pre + s + c.post; };
function runCount(el) {
  const c = parseCount(el); if (!c) return;
  if (RM) { el.textContent = fmt(c, c.to); return; }
  c.t0 = performance.now() + num(el.dataset.delay, 0) * 1000;
  c.dur = num(el.dataset.dur, 1.2) * 1000;
  c.ease = easeFn(el.dataset.ease, 'quart');
  el.textContent = fmt(c, c.from);
  counts.add(el); wake();
}
function stepCounts(now) {
  for (const el of counts) {
    const c = el._count, k = clamp((now - c.t0) / c.dur);
    el.textContent = fmt(c, c.from + (c.to - c.from) * c.ease(k));
    if (k >= 1) { counts.delete(el); c.done = true; el.dispatchEvent(new CustomEvent('m:count-done', { bubbles: true })); }
  }
  return counts.size > 0;
}
/** 카운트 직접 시작 */
export function count(el) { runCount(el); }

/* ═════════ 4. 스크롤에 묶인 것 (pin·progress·tone·zoom·parallax·draw scrub) ═════════ */
const tracks = [];
const vio = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => { const t = e.target._mt; if (!t) return; for (const x of t) { x.vis = e.isIntersecting; x.dirty = true; } wake(); }), { rootMargin: '30% 0px 30% 0px' }) : null;

function addTrack(t) {
  t.vis = !vio; t.dirty = true; t.sp = null;
  tracks.push(t);
  (t.el._mt ||= []).push(t);
  if (vio) vio.observe(t.el);
  wake();
  return t;
}
const range = (el, d) => { const r = (el.dataset.range || d).split(/[\s,]+/).map(Number); return [r[0], r[1]]; };
// 보기 진행도: 요소 머리가 화면 높이의 s 지점일 때 0, e 지점일 때 1
const viewP = (top, s, e) => clamp((s * vh - top) / ((s - e) * vh || 1));

function emit(t, p) {
  if (t.lastP !== undefined && Math.abs(t.lastP - p) < 0.0004) return;
  t.lastP = p;
  if (t.css !== false) { t.el.style.setProperty('--p', p.toFixed(4)); if (t.steps) t.el.style.setProperty('--pn', (p * t.steps).toFixed(4)); }
  t.onProgress?.(p, t);
  t.el.dispatchEvent(new CustomEvent('m:progress', { detail: { progress: p } }));
  if (t.steps) {
    const i = Math.min(t.steps - 1, Math.floor(p * t.steps));
    if (i !== t.step) {
      const prev = t.step ?? -1; t.step = i;
      t.el.dataset.step = i;
      if (t.items) t.items.forEach((it, k) => { const at = it.dataset.stepItem === '' ? k : +it.dataset.stepItem; it.classList.toggle('is-on', at === i); it.classList.toggle('is-done', at < i); });
      t.onStep?.(i, prev, t);
      t.el.dispatchEvent(new CustomEvent('m:step', { detail: { index: i, prev, progress: p } }));
    }
  }
}

/** pin 구간 등록: 섹션 높이 안에서 sticky 자식이 붙어 있는 동안 0~1.
 *  opts: {steps, lag(초), onProgress(p), onStep(i, prev), css:false 면 --p 를 쓰지 않음} */
export function pin(el, opts = {}) {
  const old = tracks.find((t) => t.el === el && t.kind === 'pin'); if (old) return Object.assign(old, opts);
  const len = parseFloat(el.dataset.pin);
  if (len > 0) el.style.setProperty('--m-len', len);
  const steps = num(opts.steps, num(el.dataset.steps, 0));
  return addTrack({
    kind: 'pin', el, steps, lag: num(opts.lag, num(el.dataset.lag, 0)), ...opts, steps,
    items: [...el.querySelectorAll('[data-step-item]')],
    read(r) { return clamp(-r.top / ((r.height - vh) || 1)); },
  });
}
/** 아무 요소의 보기 진행도 0~1 (--p). opts: {range:[s,e], steps, lag, onProgress, onStep} */
export function track(el, opts = {}) {
  const [s, e] = opts.range || range(el, '0.9 0.3');
  const steps = num(opts.steps, num(el.dataset.steps, 0));
  return addTrack({ kind: 'progress', el, lag: num(opts.lag, num(el.dataset.lag, 0)), ...opts, steps, items: [...el.querySelectorAll('[data-step-item]')], read: (r) => viewP(r.top, s, e) });
}
/** pin 의 i 단계 한가운데로 이동 */
export function scrollToStep(el, i, opts) {
  const t = tracks.find((x) => x.el === el && x.steps); if (!t) return;
  const top = el.getBoundingClientRect().top + scrollY;
  const span = t.kind === 'pin' ? el.offsetHeight - vh : vh * 0.6;
  scrollTo(top + span * ((i + 0.5) / t.steps), { offset: 0, ...opts });
}

function makeTone(el) {
  const words = el._mw || split(el, 'words');
  const [s, e] = range(el, '0.85 0.4');
  const from = num(el.dataset.toneFrom, 0.28), mode = el.dataset.tone || 'word';
  const ws = el.querySelectorAll('.m-wm');
  ws.forEach((w) => (w.style.opacity = from));
  return addTrack({ kind: 'tone', el, read: (r) => viewP(r.top, s, e), write(p) {
    if (RM) p = 1;
    const n = ws.length;
    ws.forEach((w, i) => {
      // word: 한 낱말씩 차례로 진해짐(앞 낱말이 반쯤 왔을 때 다음 시작) / block: 전부 함께
      const k = mode === 'block' ? p : clamp(p * (n * 0.5 + 0.5) - i * 0.5);
      const o = +(from + (1 - from) * k).toFixed(3);
      if (w._o !== o) { w._o = o; w.style.opacity = o; }
    });
  } });
}

function makeZoom(el) {
  const from = num(el.dataset.zoom, 0.92);
  const [s, e] = range(el, '1 0.25');
  const rad = el.dataset.radius ? el.dataset.radius.split(/[\s,]+/).map(Number) : null;
  const ez = easeFn(el.dataset.scrubEase, 'linear');   // 기본 linear: 스크롤 거리와 1:1
  return addTrack({ kind: 'zoom', el,
    // 가운데 기준 확대라 중심선은 scale 과 무관 → 자기 변형에 흔들리지 않는다
    read: (r) => viewP(r.top + r.height / 2 - el.offsetHeight / 2, s, e),
    write(p) {
      const k = RM ? 1 : ez(p);
      const sc = +(from + (1 - from) * k).toFixed(4);
      if (el._s !== sc) { el._s = sc; el.style.scale = sc; }
      if (rad) { const rr = +(rad[0] + (rad[1] - rad[0]) * k).toFixed(1); if (el._r !== rr) { el._r = rr; el.style.borderRadius = rr + 'px'; } }
    } });
}

function makeParallax(el) {
  const sp = num(el.dataset.parallax, 0.12);
  return addTrack({ kind: 'parallax', el, off: 0,
    read(r) { return r.top + r.height / 2 - this.off; },   // 자기 이동량을 빼서 원래 자리 기준
    write(c) {
      const y = RM ? 0 : +((vh / 2 - c) * sp).toFixed(2);
      if (y !== this.off) { this.off = y; el.style.translate = `0 ${y}px`; }
    } });
}

function prepDraw(el) {
  if (el instanceof SVGElement) {
    const geo = el.matches('path, line, polyline, polygon, circle, rect, ellipse') ? [el] : [...el.querySelectorAll('path, line, polyline, polygon, circle, rect, ellipse')];
    geo.forEach((g) => g.setAttribute('pathLength', '1'));
    el._geo = geo;
  }
  const tok = (el.dataset.draw || '').split(/\s+/);
  if (tok.includes('y')) el.classList.add('m-draw-y');
  if (tok.includes('scrub')) {
    const [s, e] = range(el, '0.85 0.35');
    el.classList.add('m-draw-scrub');
    addTrack({ kind: 'draw', el, read: (r) => viewP(r.top, s, e), write(p) {
      if (RM) p = 1;
      const v = +p.toFixed(4); if (el._d === v) return; el._d = v;
      if (el._geo) el._geo.forEach((g) => (g.style.strokeDashoffset = 1 - v));
      else el.style.scale = tok.includes('y') ? `1 ${v}` : `${v} 1`;
    } });
  } else io ? io.observe(el) : enter(el);
}

/* ═════════ 5. 활성 섹션 → 헤더 알약·진행선 ═════════ */
const navs = [];
/** 내비 등록. el 안의 a[href^="#"] 가 대상. [data-nav-pill] 이 활성 링크 밑으로 미끄러지고, [data-nav-progress] 가 문서 진행도 */
export function nav(el) {
  if (navs.some((n) => n.el === el)) return;
  const links = [...el.querySelectorAll('a[href^="#"]')].filter((a) => a.getAttribute('href').length > 1);
  const n = { el, links, targets: links.map((a) => D.getElementById(decodeURIComponent(a.getAttribute('href').slice(1)))), cur: -2,
    pill: el.querySelector('[data-nav-pill]'), bars: [...D.querySelectorAll('[data-nav-progress]')], line: num(el.dataset.navLine, cfg.navLine) };
  navs.push(n); wake();
}
function placePill(n) {
  if (!n.pill || n.cur < 0) return;
  const a = n.links[n.cur], base = (n.pill.offsetParent || n.el).getBoundingClientRect(), r = a.getBoundingClientRect();
  n.pill.style.translate = `${(r.left - base.left).toFixed(1)}px 0`;
  n.pill.style.width = r.width.toFixed(1) + 'px';   // 작은 절대 위치 상자 하나라 레이아웃 파급 없음
}
function stepNav(force) {
  const H = maxY();
  for (const n of navs) {
    let cur = -1;
    n.targets.forEach((t, i) => { if (t && t.getBoundingClientRect().top < vh * n.line) cur = i; });
    if (H > 0 && sy >= H - 2 && n.targets.length) { const last = n.targets.length - 1; if (n.targets[last] && n.targets[last].getBoundingClientRect().top < vh) cur = last; }
    if (cur !== n.cur || force) {
      const prev = n.cur; n.cur = cur;
      n.links.forEach((a, i) => { a.classList.toggle('is-on', i === cur); if (i === cur) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
      n.el.classList.toggle('has-active', cur >= 0);
      placePill(n);
      if (prev !== cur) n.el.dispatchEvent(new CustomEvent('m:section', { detail: { index: cur, prev, id: cur >= 0 ? n.targets[cur]?.id : null } }));
    }
    const p = H > 0 ? +(sy / H).toFixed(4) : 0;
    n.bars.forEach((b) => { if (b._p !== p) { b._p = p; b.style.scale = `${p} 1`; } });
  }
}

/* ═════════ 6. 한 루프 ═════════ */
let raf = 0, last = 0;
function wake() { if (!raf && started) raf = requestAnimationFrame(tick); }
function tick(now) {
  raf = 0;
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60; last = now;
  let more = stepScroll(dt, now);
  sy = scrollY;
  const moved = sy !== lastSy;
  if (moved) {
    dir = sy > lastSy ? 1 : -1; lastSy = sy;
    R.classList.toggle('m-scrolled', sy > cfg.scrolled);
    R.classList.toggle('m-up', dir < 0 && sy > cfg.scrolled);
  }
  // 읽기를 먼저 모두 하고 → 쓰기 (레이아웃 강제 재계산 방지)
  const live = [];
  for (const t of tracks) if (t.vis || t.dirty) live.push(t);
  const rects = live.map((t) => t.el.getBoundingClientRect());
  live.forEach((t, i) => {
    let v = t.read(rects[i]);
    if (!t.vis) v = t.kind === 'parallax' ? v : clamp(v);   // 화면을 막 벗어날 때 끝값으로 한 번 맞춘다
    t.dirty = false;
    if (t.lag && !RM && typeof v === 'number' && t.kind !== 'parallax') {
      if (t.sp === null) t.sp = v;
      t.sp += (v - t.sp) * (1 - Math.exp(-dt / t.lag));
      if (Math.abs(v - t.sp) > 0.0005) more = true; else t.sp = v;
      v = t.sp;
    }
    if (t.write) t.write(v); else emit(t, v);
  });
  if (navs.length && (moved || navForce)) { stepNav(navForce); navForce = false; }
  if (counts.size) more = stepCounts(now) || more;
  if (more) raf = requestAnimationFrame(tick); else last = 0;
}
let navForce = true;

/* ═════════ 7. 스캔·초기화 ═════════ */
function scan(root = D) {
  const q = (s) => [...(root.querySelectorAll ? root.querySelectorAll(s) : [])].concat(root !== D && root.matches?.(s) ? [root] : []);
  for (const el of q('[data-reveal]')) {
    if (el._mr) continue; el._mr = 1;
    const mode = el.dataset.reveal || 'up';
    if (mode === 'words' || mode === 'lines' || mode === 'chars') split(el, mode);
    setTiming(el); if (io) io.observe(el); else enter(el);
  }
  for (const el of q('[data-stagger]')) {
    if (el._ms) continue; el._ms = 1;
    if (el.dataset.stagger) el.style.setProperty('--m-gap', el.dataset.stagger + 'ms');
    [...el.children].forEach((c, i) => c.style.setProperty('--m-i', i));
    setTiming(el); if (io) io.observe(el); else enter(el);
  }
  for (const el of q('[data-count]')) {
    if (el._mc) continue; el._mc = 1;
    const c = parseCount(el); if (!c) continue;
    if (el.hasAttribute('data-count-scrub')) {
      const [s, e] = range(el, '0.9 0.4');
      addTrack({ kind: 'count', el, read: (r) => viewP(r.top, s, e), write(p) { const t = fmt(c, c.from + (c.to - c.from) * (RM ? 1 : p)); if (el._t !== t) { el._t = t; el.textContent = t; } } });
    } else {
      if (!RM) el.textContent = fmt(c, c.from);
      if (!el.hasAttribute('data-reveal') && io) io.observe(el);
    }
  }
  for (const el of q('[data-draw]')) { if (el._md) continue; el._md = 1; setTiming(el); prepDraw(el); }
  for (const el of q('[data-tone]')) { if (el._mt2) continue; el._mt2 = 1; makeTone(el); }
  for (const el of q('[data-zoom]')) { if (el._mz) continue; el._mz = 1; makeZoom(el); }
  for (const el of q('[data-parallax]')) { if (el._mp) continue; el._mp = 1; makeParallax(el); }
  for (const el of q('[data-pin]')) pin(el);
  for (const el of q('[data-progress]')) { if (el._mg) continue; el._mg = 1; track(el); }
  for (const el of q('[data-nav]')) nav(el);
}
/** 새로 넣은 DOM 을 등록(부품을 mount 한 뒤 부른다). 줄 번호·내비 위치도 다시 잰다 */
export function refresh(root = D) {
  scan(root);
  D.querySelectorAll('.m-split').forEach(lineIndex);
  tracks.forEach((t) => (t.dirty = true));
  navForce = true; vh = innerHeight; wake();
}

/** 설정 바꾸기: {smooth, lerp, wheel, offset, anchorDur, navLine, scrolled} */
export function set(o = {}) { Object.assign(cfg, o); applySmooth(); navs.forEach((n) => (n.line = num(n.el.dataset.navLine, cfg.navLine))); wake(); }
export const state = () => ({ smooth: S.on, lerp: cfg.lerp, reduced: RM, y: scrollY, animating: S.active });
/** el 의 m:* 이벤트 구독. type: progress | step | in | section | count-done. 해제 함수를 돌려준다 */
export function on(el, type, fn) { const h = (e) => fn(e.detail, e); el.addEventListener('m:' + type, h); return () => el.removeEventListener('m:' + type, h); }

export function init(o = {}) {
  if (started) return set(o);
  const ds = R.dataset;
  cfg.smooth = ds.smooth === 'on';
  if (ds.lerp) cfg.lerp = +ds.lerp;
  if (ds.scrollOffset) cfg.offset = +ds.scrollOffset;
  Object.assign(cfg, o);
  started = true;
  R.classList.add('m-js');
  R.classList.toggle('m-rm', RM);
  applySmooth();
  addEventListener('wheel', onWheel, { passive: false });
  addEventListener('scroll', onScroll, { passive: true });
  D.addEventListener('click', onClick);
  let rt = 0;
  addEventListener('resize', () => {
    vh = innerHeight; tracks.forEach((t) => (t.dirty = true)); navForce = true; wake();
    clearTimeout(rt); rt = setTimeout(() => { D.querySelectorAll('.m-split').forEach(lineIndex); navForce = true; wake(); }, 160);
  });
  const onRM = () => { RM = RMQ.matches; R.classList.toggle('m-rm', RM); applySmooth(); tracks.forEach((t) => (t.dirty = true)); wake(); };
  RMQ.addEventListener?.('change', onRM); TOUCH.addEventListener?.('change', applySmooth);
  scan();
  // 낱말 리빌은 글꼴이 준비된 뒤 줄을 재고 시작(늦어도 1.5초)
  const go = () => { if (R.classList.contains('m-ready')) return; D.querySelectorAll('.m-split').forEach(lineIndex); R.classList.add('m-ready'); navForce = true; wake(); };
  (D.fonts?.ready || Promise.resolve()).then(() => requestAnimationFrame(go)); setTimeout(go, 1500);
  wake();
}

const Motion = { init, set, refresh, scrollTo, scrollToStep, pin, track, split, replay, count, nav, on, state, EASE };
if (typeof window !== 'undefined') window.Motion = Motion;
export default Motion;
if (!R.hasAttribute('data-motion-manual')) init();
