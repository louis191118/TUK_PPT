// 첫 화면 비주얼 v4 「덱 넘기기 + 실제 덱 영상」
// 실제 예시 덱 장을 정면으로 평평하게 가로 한 줄에 둔다(글 열 오른쪽 40px 이상 띄운 창 안).
// 지금 장은 그 덱이 실제로 움직이는 모습을 녹화한 루프 영상을 재생하고(ev-anatomy 9단계 3D 카메라, 숨길 경로·카운트업, 갤러리 3D 도시),
// 한 바퀴 돌면 다음 장이 0.85초 ease-in-out 으로 미끄러져 들어온다. 장 아래 가는 선 n칸이 머무는 시간만큼 찬다.
//
// mount(el, opts) → { destroy() }
//   opts.base   : 영상·포스터 폴더(기본 '../assets/hero/video/' — 이 파일 기준). <이름>.webm / .mp4 / .webp(포스터 = 첫 프레임)
//   opts.onBeat : 'land'(첫 장 등장) · 'open' — 헤드라인 줄 리빌 박자(이전과 같음). el 의 'hero:beat' 이벤트로도 나간다
// 재생: 지금 장만 play(), 나머지 pause(). 다음 장은 넘기기 전에 preload="auto". 포스터를 먼저 보이고 canplay 뒤 영상으로 부드럽게 바꾼다.
//       자동재생이 막혀도 포스터가 남는다. 화면 밖·탭 숨김이면 모두 pause. reduced-motion 이면 포스터만(영상 없음).
// 성능: WebGL 0개, rAF 없음. 움직임은 CSS transition/animation(transform·opacity·clip-path)만.

const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;

function addCss(base) {
  const href = new URL('./hero.css', base).href;
  if (document.querySelector(`link[data-part="${href}"]`)) return;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.dataset.part = href; document.head.append(l);
}

// 실제 예시 덱 장(사람 이름·팀·학교가 보이는 장 없음, 갤러리 보조배터리 장은 사용자 결정으로 뺌)
const SLIDES = ['ev', 'route', 'scene', 'reward', 'cover'];
const SLIDE = 850;   // 넘김 시간(ms) — hero.css 와 같게
const MIN = 4200;    // 한 장 최소 머묾(ms)

export function mount(el, opts = {}) {
  const o = { css: true, ...opts };
  if (o.css) addCss(import.meta.url);
  const base = new URL(o.base || '../assets/hero/video/', import.meta.url).href;
  const beat = (n) => { o.onBeat?.(n); el.dispatchEvent(new CustomEvent('hero:beat', { detail: { name: n } })); };
  el.classList.add('hs', 'hs-carousel');

  const track = document.createElement('div'); track.className = 'hs-track';
  const cards = SLIDES.map((name, k) => {
    const c = document.createElement('div'); c.className = 'hs-card'; c.dataset.name = name; c.style.setProperty('--k', k);
    const poster = `${base}${name}.webp`;
    c.innerHTML = `<div class="hs-in"><img class="hs-poster" alt="" decoding="async" src="${poster}"${k ? ' loading="lazy"' : ' fetchpriority="high"'}>${RM ? '' :
      `<video muted playsinline loop preload="${k ? 'none' : 'auto'}" poster="${poster}" aria-hidden="true"><source src="${base}${name}.webm" type="video/webm"><source src="${base}${name}.mp4" type="video/mp4"></video>`}</div>`;
    track.append(c);
    const v = c.querySelector('video');
    if (v) { v.muted = true; v.addEventListener('canplay', () => c.classList.add('ready'), { once: true }); }
    return { el: c, v };
  });
  el.append(track);
  const prog = document.createElement('div'); prog.className = 'hs-prog';
  prog.innerHTML = SLIDES.map(() => '<i><b></b></i>').join(''); el.append(prog);
  const bars = [...prog.querySelectorAll('b')];
  function progress(k, dur) {
    bars.forEach((b, i) => { b.style.transition = 'none'; b.style.transform = `scaleX(${i < k ? 1 : 0})`; });
    if (!dur) return;
    requestAnimationFrame(() => requestAnimationFrame(() => { const b = bars[k]; if (b) { b.style.transition = `transform ${dur}ms linear`; b.style.transform = 'scaleX(1)'; } }));
  }

  let timers = [], on = false, cur = 0;
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const clear = () => { timers.forEach(clearTimeout); timers = []; };
  // 자리 번호: 지금 장 0, 오른쪽으로 1·2…, 방금 지나간 장 -1. 창 밖 끝에서 끝으로 건너뛰는 장은 이동 없이 바로 옮긴다
  function place() {
    cards.forEach((c, k) => {
      const d = (k - cur + cards.length) % cards.length, slot = d === cards.length - 1 ? -1 : d;
      const prev = +(c.el.dataset.slot ?? slot);
      c.el.classList.toggle('no-tr', Math.abs(slot - prev) > 1);
      c.el.dataset.slot = slot; c.el.style.setProperty('--slot', slot);
      c.el.classList.toggle('is-cur', slot === 0);
    });
  }
  const play = (c) => { if (!c.v) return; c.v.preload = 'auto'; const p = c.v.play(); p?.catch?.(() => {}); }; // 막혀도 포스터가 남는다
  const pauseAll = () => cards.forEach((c) => c.v && !c.v.paused && c.v.pause());

  function run() {
    const c = cards[cur];
    cards.forEach((x) => x !== c && x.v && !x.v.paused && x.v.pause());
    if (c.v) { try { c.v.currentTime = 0; } catch { /* 아직 메타데이터 없음 */ } }
    later(() => play(c), SLIDE * 0.5);                         // 넘김 중반부터 재생
    const nx = cards[(cur + 1) % cards.length];
    if (nx.v) nx.v.preload = 'auto';                           // 다음 장 영상은 미리 받아 둔다
    nx.el.querySelector('.hs-poster').decode?.().catch(() => {});
    const dur = c.v && isFinite(c.v.duration) && c.v.duration > 0 ? c.v.duration * 1000 : 6000;
    const stay = Math.max(MIN, SLIDE * 0.5 + dur);             // 영상 한 바퀴 보고 넘긴다
    progress(cur, stay);
    later(() => { cur = (cur + 1) % cards.length; place(); later(run, 0); }, stay);
  }

  function start() { if (on || RM) return; on = true; run(); }
  function stop() { on = false; clear(); pauseAll(); progress(cur, 0); }
  const onVis = () => (document.hidden ? stop() : visible && start());

  place();
  requestAnimationFrame(() => el.classList.add('is-in'));
  if (RM) { el.classList.add('is-static'); beat('land'); beat('open'); }
  else { setTimeout(() => beat('land'), 150); setTimeout(() => beat('open'), 650); }
  let visible = false;
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible && !document.hidden ? start() : stop(); }, { threshold: 0 });
  setTimeout(() => io.observe(el), RM ? 0 : 700);
  document.addEventListener('visibilitychange', onVis);

  return {
    destroy() { stop(); io.disconnect(); document.removeEventListener('visibilitychange', onVis); track.remove(); prog.remove(); el.classList.remove('hs', 'hs-carousel', 'is-in', 'is-static'); },
  };
}
