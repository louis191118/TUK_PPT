// ev-anatomy 실제 페이지 임베드. 1920×1080 iframe을 축소하고, 단계는 postMessage(reveal.js API)로 넘긴다.
// mount(el, opts) → { go(i, progress, hold), setStep(i), link(pinEl), preload(), unload(), prewarm(on), cover(on, delayMs), get index, ready: Promise, destroy }
//   빠른 스크롤: cover(true) 로 iframe 을 포스터로 덮고 go(i, p, true)(hold) 로 단계만 따라간다(명령 안 보냄).
//   멈추면 go(i) 로 마지막 단계 하나만 보내고 cover(false, 전환 시간) → 3D 전환이 끝난 뒤 live 로 페이드
//   opts.manual = true 면 스스로 미리 불러오지 않는다(페이지가 preload()/unload() 로 수명을 정한다: 무거운 3D 는 한 번에 하나)
//   i = 0~8 (외관·투시·분해·배터리·구동·충전·열관리·섀시·조립) → reveal fragment f = i - 1
//
// 로딩 대처
//  - 포스터 먼저: iframe이 준비되기 전에는 지금 단계의 고화질 캡처(img/ev-s*.jpg)를 판 가득 보여 주고, 준비되면 0.4s 교차 전환한다.
//  - 미리 연결: 모듈을 불러오는 즉시 preconnect·dns-prefetch. 첫 화면이 그려진 뒤 유휴 시점에 iframe 로드를 시작한다(preloadIdle).
//  - 오프닝 건너뛰기: 그 페이지는 주소가 #/0/0/<숫자>면 7초짜리 오프닝 영상을 건너뛴다(js/ev-anatomy.js startFilm). 그래서 #/0/0/0으로 연다.
//  - 준비 판정: 다른 출처라 3D가 그려졌는지 직접 알 수 없다(Reveal postMessage 콜백도 꺼져 있음).
//    그래서 load 뒤 settle(3500ms) + 화면에 들어온 뒤 visibleFor(2500ms)를 기다린다. 그동안은 포스터가 보인다. 측정상 3D는 load 뒤 2~3초에 나타난다(다른 iframe과 겹치면 더 늦다). 그동안 들어온 단계는 마지막 것만 적용한다.
import { css, h, esc, watch, fit } from './util.js';

export const VER = '20261205d'; // ev.css 캐시 깨기용. 고치면 올린다
export const STATES = ['외관', '투시', '분해', '배터리', '구동', '충전', '열관리', '섀시', '조립'];
const IMG = new URL('../img/', import.meta.url).href;
const ORIGIN = 'https://ev-anatomy-eight.vercel.app';
/* 단계 → 캡처 번호. 아홉 단계 모두 실제 페이지 캡처(ev-p4·p6·p7·p8 은 2026-12-05 헤드리스로 추가) */
const POSTER_OF = [0, 1, 2, 3, 4, 5, 6, 7, 8];
export const POSTERS = POSTER_OF.map((n) => `${IMG}ev-p${n}.jpg`); // ev-s*.jpg를 1600×900으로 줄인 사본

/* 모듈을 불러오는 즉시 미리 연결 */
for (const rel of ['preconnect', 'dns-prefetch']) {
  if (!document.querySelector(`link[rel="${rel}"][href="${ORIGIN}"]`)) {
    const l = document.createElement('link'); l.rel = rel; l.href = ORIGIN; if (rel === 'preconnect') l.crossOrigin = '';
    document.head.append(l);
  }
}
/* 첫 그림의 포스터는 바로 받아 둔다 */
{ const l = document.createElement('link'); l.rel = 'preload'; l.as = 'image'; l.href = POSTERS[0]; document.head.append(l); }

export function mount(el, opts = {}) {
  const o = {
    src: `${ORIGIN}/`,
    names: STATES,
    rail: 'bar',           // 'bar' = 판 아래 9칸 진행 막대 + 링크 · 'names' = 칸마다 단계 이름도 · false = 없음
    link: '새 창에서 열기',   // false면 숨김
    failText: '3D를 불러오지 못해서 캡처로 보여 드려요.',
    posters: POSTERS,      // 단계 i의 정지 그림
    settle: 2000,          // load 뒤 3D가 붙었다고 볼 때까지(ms)
    visibleFor: 1800,      // 판이 보이기 시작한 때부터 세는 최소 시간(ms). 화면 밖 iframe은 그리기를 멈추므로
    afterSend: 1600,       // 단계를 보낸 뒤 카메라가 자리 잡을 때까지(ms)
    loadingText: '3D 장면을 불러오고 있어요',
    readyText: '실제 3D예요 · 직접 스크롤해 보세요',
    timeout: 20000,
    preloadIdle: true,     // 첫 화면이 그려진 뒤 유휴 시점에 iframe 로드 시작
    lazyMargin: '300% 0px',// 그 전에 화면 3개 앞까지 오면 바로 로드
    auto: false, interval: 3200,
    manual: false,         // true: preloadIdle·lazyMargin 무시, preload()/unload() 로만 불러오고 비운다
    css: true, onChange: null,
    ...opts,
  };
  if (o.css) css(`./ev.css?v=${VER}`, import.meta.url);
  el.classList.add('pe');
  el.innerHTML = `
    <div class="pe-stage">
      ${[...new Set(o.posters)].map((u, k) => `<img class="pe-poster${k ? '' : ' on'}" alt="" decoding="async" ${k ? 'loading="lazy"' : 'fetchpriority="high"'} src="${esc(u)}">`).join('')}
      <i class="pe-shine" aria-hidden="true"></i>
      <div class="pe-loading" role="status">
        <span class="pe-cube" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span>
        <p class="pe-lt">${esc(o.loadingText)}<b class="pe-pct">0%</b></p>
      </div>
      <b class="pe-pb" aria-hidden="true"><i></i></b>
      <p class="pe-pill" aria-live="polite"><span class="pe-pt">${esc(o.readyText)}</span></p>
      <p class="pe-fail">${esc(o.failText)}</p>
    </div>
    ${o.rail ? `<div class="pe-cap">
      <ol class="pe-rail">${o.names.map((n, i) => `<li data-i="${i}" aria-label="${esc(n)}">${o.rail === 'names' ? `<span>${esc(n)}</span>` : ''}<b></b></li>`).join('')}</ol>
      ${o.link ? `<a class="pe-open" href="${esc(o.src)}" target="_blank" rel="noopener">${esc(o.link)} <span aria-hidden="true">↗</span></a>` : ''}
    </div>` : ''}`;
  const stage = el.querySelector('.pe-stage');
  const posters = [...stage.querySelectorAll('.pe-poster')];
  const ifr = h(`<iframe title="전기차 해부 3D 페이지" tabindex="-1" allow="fullscreen"></iframe>`);
  stage.prepend(ifr);
  const offs = [fit(stage, 1920, (k) => ifr.style.transform = `scale(${k})`)];
  let initState = 1, ok = false, want = 0, sent = null, failT = 0, autoT = 0, seen = false, shown = 0, dead = false;
  let resolveReady; const ready = new Promise((r) => (resolveReady = r));
  // 다른 포스터도 한가할 때 받아 둔다
  // 포스터는 고유 그림마다 <img> 한 장씩 겹쳐 두고, mount 때 모두 받아 decode()까지 끝낸다 → 단계 전환은 클래스만 바꾼다(기다림 없음)
  const byUrl = new Map(posters.map((im) => [im.getAttribute('src'), im]));
  const warm = () => posters.forEach((im) => { im.decode?.().catch(() => {}); });
  warm();

  const send = (force) => {
    if (!ok || (!force && sent === want)) return;
    sent = want;
    ifr.contentWindow.postMessage(JSON.stringify({ method: 'slide', args: [0, 0, want - 1] }), '*');
  };
  /* 준비 전: 포스터 두 장을 번갈아 0.4s 교차 */
  let covered = false, uncoverT = 0;
  const poster = () => {
    if (ok && !covered) return;
    const next = byUrl.get(o.posters[Math.min(want, o.posters.length - 1)]);
    if (!next || next.classList.contains('on')) return;
    posters.forEach((im) => im.classList.toggle('on', im === next));
  };
  const paint = (p = want) => {
    el.querySelectorAll('.pe-rail li').forEach((li, k) => {
      li.classList.toggle('on', k === want);
      li.classList.toggle('done', k < want);
      li.style.setProperty('--f', Math.max(0, Math.min(1, p - k)).toFixed(3));
    });
  };
  /** iframe 로드 시작. 여러 번 불러도 한 번만 */
  const preload = () => {
    const cur = ifr.getAttribute('src');
    if ((cur && cur !== 'about:blank') || dead) return;
    gen++;
    initState = Math.max(1, want);
    ifr.src = `${o.src}#/0/0/${initState - 1}`; // 숫자 단계 주소 = 오프닝 영상 건너뜀
    setPhase('req');
    failT = setTimeout(() => { if (!el.classList.contains('ready')) el.classList.add('fail'); }, o.timeout);
    warm();
  };
  // 주의: 3D가 붙기 전에 외관(f=-1)으로 보내면 그 페이지가 어두운 실시간 오프닝을 튼다. 그래서 준비 판정 뒤에만 보낸다.
  // 브라우저는 화면 밖 iframe의 그리기를 멈춘다(측정: 화면 밖에서 다 받아 두어도 첫 그림은 보인 뒤 0.5~1초).
  // 그래서 준비 = settle이 지났고 + 판이 화면에 visibleFor(ms) 이상 머문 때. 그 전까지는 포스터.
  let loaded = false, inView = false, visT = 0, visSince = 0, sentAt = 0, pillT = 0;
  /* 진행 표시: 정확한 퍼센트는 알 수 없어서 단계 기반 근사. 요청 → load → settle → 화면 유지, 구간 안에서는 지수적으로 천천히 찬다 */
  const pill = el.querySelector('.pe-pill'), bar = el.querySelector('.pe-pb i'), pct = el.querySelector('.pe-pct');
  let shownPct = -1;
  const PH = { idle: [0, .06, 1500], req: [.06, .35, 1800], settle: [.35, .7, 0], view: [.7, .96, 0] };
  let ph = 'idle', phT = performance.now(), raf = 0;
  const setPhase = (name, ms) => { ph = name; phT = performance.now(); if (ms != null) PH[name][2] = ms; if (!raf) raf = requestAnimationFrame(step); };
  const step = () => {
    raf = 0;
    if (dead || el.classList.contains('ready')) return;
    const [a, b, dur] = PH[ph], k = 1 - Math.exp(-(performance.now() - phT) / Math.max(300, dur * 0.6));
    const v = a + (b - a) * Math.min(.97, k);
    bar.style.transform = `scaleX(${v.toFixed(3)})`;
    const n = Math.round(v * 100); if (n !== shownPct) { shownPct = n; pct.textContent = `${n}%`; }
    raf = requestAnimationFrame(step);
  };
  setPhase('idle');
  const tryReady = () => {
    clearTimeout(visT);
    if (dead || !loaded || !inView || el.classList.contains('ready')) return;
    if (!ok) { ok = true; sentAt = performance.now(); send(true); } // 쌓인 단계 중 마지막 것만, 화면에 들어온 뒤 보낸다
    const now = performance.now();
    const wait = Math.max(0, o.visibleFor - (now - visSince), o.afterSend - (now - sentAt));
    if (ph !== 'view') setPhase('view', wait);
    visT = setTimeout(() => {
      if (dead || !inView) return;
      el.classList.add('ready'); resolveReady();   // iframe 0.4s 페이드 인
      bar.style.transform = 'scaleX(1)'; pct.textContent = '100%';
      pill.classList.add('done');
      clearTimeout(pillT); pillT = setTimeout(() => pill.classList.add('gone'), 1500);
    }, wait);
  };
  let gen = 0;
  ifr.addEventListener('load', () => { const g = gen; if (ifr.getAttribute('src') === 'about:blank') return; setTimeout(() => {
    if (dead || g !== gen) return;
    loaded = true; clearTimeout(failT); el.classList.remove('fail'); prime(); tryReady();
  }, o.settle); if (ph === 'req' || ph === 'idle') setPhase('settle', o.settle); });
  offs.push(watch(stage, (v) => { if (v && !inView && !warmOn) visSince = performance.now(); if (v) setWarm(false); inView = v; tryReady(); }, 0.05));
  /** 도착 전에 미리 그리게 한다. 화면 밖 iframe 은 브라우저가 그리지 않으므로, 잠깐 화면 안(보이지 않는 자리)에 두어 3D 가 첫 그림까지 끝내게 한다.
   *  판이 실제로 화면에 들어오면 제자리로 돌아가고, 미리 그린 시간만큼 기다림(visibleFor)이 줄어든다 */
  let warmOn = false;
  const setWarm = (on) => { warmOn = on; el.classList.toggle('warm', on); if (!on) ifr.style.translate = ''; };
  // 화면 왼쪽 위에 오도록 옮긴다(스크롤할 때마다 다시 맞춘다). 투명한 채라 보이지 않는다
  const place = () => { const r = ifr.getBoundingClientRect(), [x, y] = (ifr.style.translate || '0 0').split(' ').map((v) => parseFloat(v) || 0); ifr.style.translate = `${Math.round(x - r.left)}px ${Math.round(y - r.top)}px`; };
  const prime = () => { if (warmOn && loaded && !ok) { ok = true; sentAt = performance.now(); send(true); } };
  const prewarm = (on) => {
    if (dead || (on && (inView || el.classList.contains('ready')))) return;
    if (on && warmOn) { place(); return; }
    if (on === warmOn) return;
    const cur = ifr.getAttribute('src'); if (on && (!cur || cur === 'about:blank')) return;   // 아직 불러오기 전이면 할 일이 없다
    if (on) visSince = performance.now();
    setWarm(on); if (on) place(); prime();
  };

  if (!o.manual) offs.push(watch(el, (v) => v && preload(), 0, o.lazyMargin));
  /** iframe 을 비워 3D 를 멈춘다(포스터로 돌아감). 다시 preload() 하면 처음부터 불러온다 */
  const unload = () => {
    const cur = ifr.getAttribute('src');
    if (!cur || cur === 'about:blank') return;
    gen++; clearTimeout(failT); clearTimeout(visT);
    ok = false; loaded = false; sent = null; setWarm(false);
    el.classList.remove('ready', 'fail');
    clearTimeout(pillT); pill.classList.remove('done', 'gone'); shownPct = -1; setPhase('idle');
    ifr.src = 'about:blank';
    posters.forEach((im) => im.classList.remove('on')); poster();
  };
  if (o.preloadIdle && !o.manual) {
    const idle = () => (window.requestIdleCallback || ((f) => setTimeout(f, 300)))(preload, { timeout: 2500 });
    if (document.readyState === 'complete') idle(); else addEventListener('load', idle, { once: true });
  }

  /** 포스터로 덮기(on) / 걷기(off, delay ms 뒤). 덮인 동안 포스터는 지금 단계를 따른다 */
  const cover = (on, delay = 0) => {
    clearTimeout(uncoverT);
    if (on) { if (!covered) { covered = true; el.classList.add('cover'); } poster(); return; }
    if (!covered) return;
    uncoverT = setTimeout(() => { covered = false; el.classList.remove('cover'); }, delay);
  };
  const go = (i, progress, hold) => {
    const n = Math.max(0, Math.min(o.names.length - 1, Math.floor(i)));
    const changed = n !== want;
    want = n; if (!hold) send(); poster(); paint(progress ?? n + 1);
    if (changed) o.onChange?.(n, o.names[n]);
  };
  const tick = () => { clearTimeout(autoT); if (!o.auto || !seen) return; autoT = setTimeout(() => { go((want + 1) % o.names.length); tick(); }, o.interval); };
  offs.push(watch(el, (v) => { seen = v; tick(); }, 0.3));
  el.addEventListener('click', (e) => { const li = e.target.closest('.pe-rail li'); if (li) { go(+li.dataset.i); tick(); } });
  paint(1);

  return {
    root: el, iframe: ifr, ready, names: o.names,
    get index() { return want; },
    /** i: 0~8. progress(선택): 스크롤 진행 0~9 — 막대를 연속으로 채운다 */
    go, setStep: (i) => go(i), preload, unload, prewarm, cover,
    get live() { return ok; },
    /** Motion 라이브러리 [data-pin][data-steps="9"] 요소의 m:step 이벤트에 묶는다 */
    link(pinEl) { const f = (e) => go(e.detail.index); pinEl.addEventListener('m:step', f); offs.push(() => pinEl.removeEventListener('m:step', f)); },
    destroy() { dead = true; clearTimeout(uncoverT); cancelAnimationFrame(raf); clearTimeout(pillT); clearTimeout(visT); clearTimeout(failT); clearTimeout(autoT); offs.forEach((f) => f()); el.innerHTML = ''; el.classList.remove('pe', 'ready', 'fail'); },
  };
}
