// 발표 덱 엔진. 장 = <section class="sl" data-steps="n">, 단계에 따라 [data-at] [data-only] 가 보이고 3D 에셋이 같이 넘어간다.
// 키: → Space 다음 단계 · ← 이전 · PageDown/PageUp 장 건너뛰기 · F 폰 정면/구조 평면도 · Shift+F 전체화면 · Home/End
import { DATA } from './data.js';
import { createTreeScene } from './asciitree.js';
import { beat } from './assets3d/tempo.js';   // 3D 에셋과 같은 박자(12장은 덱이 3D 단계를 직접 넘긴다)

const deck = document.querySelector('.deck');
const slides = [...document.querySelectorAll('.sl')];
const bar = document.querySelector('.prog i'), pageNo = document.querySelector('.pageno');
let cur = -1, step = 0;
const live = new Map();   // 지금 장에 올라가 있는 3D 에셋

/* 크기 맞춤: 1920×1080 을 창에 맞춘다 */
function fit() {
  const h = innerHeight - (window.__notesH || 0);   // 대본 띠(notes.js, N)가 켜져 있으면 그 위 공간에 맞춘다
  const k = Math.min(innerWidth / 1920, h / 1080);
  deck.style.top = h / 2 + 'px';
  deck.style.transform = `translate(-50%,-50%) scale(${k})`;
}
addEventListener('resize', fit); fit();

const stepsOf = (s) => +(s.dataset.steps || 1);

async function mountAssets(s) {
  for (const el of s.querySelectorAll('.a3d')) {
    if (live.has(el)) continue;
    try {
      const { default: mount } = await import(`./assets3d/${el.dataset.asset}.js`);
      if (slides[cur] !== s) return;   // 그 사이 장이 넘어갔으면 그만
      const a = mount(el, JSON.parse(el.dataset.opts || '{}'));
      live.set(el, a); syncAsset(el, a);
    } catch (e) { console.error('[deck] 에셋', el.dataset.asset, e); }
  }
}
function syncAsset(el, a) {
  if (el.dataset.sync === 'none') return;
  const off = +(el.dataset.offset || 0);
  a.go(Math.max(0, Math.min(a.steps - 1, step - off)));
}
function unmountAssets() { live.forEach((a) => a.dispose()); live.clear(); }

/* 화면 그림(.scr)은 목업 화면 영상으로: 사진을 먼저 두고 media/screens/<id>.mp4 가 불러와지면 그 위에 영상을 깐다.
   보이게 되는 순간(단계가 넘어가 .on 이 붙을 때)마다 처음부터 다시 틀어 들어오는 움직임이 보인다. */
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const scrOn = (scr) => !scr.matches('[data-at]:not(.on),[data-only]:not(.on),.verdict:not(.on)');
function setShot(img, src) {
  img.src = src;
  const scr = img.parentElement; scr.querySelectorAll('video').forEach((v) => v.remove());
  if (REDUCED || !src) return;
  const v = document.createElement('video');
  v.muted = v.loop = v.playsInline = true; v.preload = 'auto'; v.setAttribute('muted', '');
  v.addEventListener('loadeddata', () => { v.classList.add('ready'); syncShots(scr.closest('.sl'), true); }, { once: true });
  v.src = new URL(`media/screens/${src.split('/').pop().replace(/\.\w+$/, '')}.mp4`, location.href).href;
  scr.appendChild(v);
}
const shotTimers = new WeakMap();
function syncShots(s, soft) {
  if (!s) return;
  s.querySelectorAll('.scr video.ready').forEach((v) => {
    const scr = v.parentElement, on = scrOn(scr) && s === slides[cur];
    clearTimeout(shotTimers.get(v));
    if (on && (v.paused || !soft)) {
      const d = parseFloat(getComputedStyle(scr).transitionDelay) * 1000 || 0;   // 늦게 나타나는 화면은 나타난 뒤에 시작
      shotTimers.set(v, setTimeout(() => { v.currentTime = 0; v.play().catch(() => {}); }, d + 150));
    } else if (!on) v.pause();
  });
}
document.querySelectorAll('.scr img[src]').forEach((img) => setShot(img, img.getAttribute('src')));

function show() {
  const s = slides[cur];
  s.dataset.step = step;
  s.querySelectorAll('[data-at]').forEach((e) => e.classList.toggle('on', step >= +e.dataset.at && (e.dataset.until == null || step <= +e.dataset.until)));
  s.querySelectorAll('[data-only]').forEach((e) => e.classList.toggle('on', step === +e.dataset.only));
  live.forEach((a, el) => syncAsset(el, a));
  bar.style.width = ((cur + (step + 1) / stepsOf(s)) / slides.length) * 100 + '%';
  pageNo.textContent = `${cur} / ${slides.length - 1}`;
  history.replaceState(null, '', `#${cur}${step ? '.' + step : ''}`);
  s.dispatchEvent(new CustomEvent('deckstep', { detail: { step } }));
  syncShots(s);
  dispatchEvent(new CustomEvent('deck:show', { detail: { cur, step, steps: stepsOf(s), n: slides.length } }));   // 발표자 화면(notes.js)
}
function go(i, st = 0) {
  i = Math.max(0, Math.min(slides.length - 1, i));
  if (i !== cur) {
    if (cur >= 0) { slides[cur].classList.remove('act'); slides[cur].dispatchEvent(new CustomEvent('deckleave')); slides[cur].querySelectorAll('.scr video').forEach((v) => v.pause()); }
    unmountAssets();
    cur = i; slides[cur].classList.add('act');
    document.body.dataset.part = slides[cur].dataset.part || '';
    step = Math.min(st, stepsOf(slides[cur]) - 1);
    slides[cur].dispatchEvent(new CustomEvent('deckenter'));
    mountAssets(slides[cur]);
  } else step = Math.max(0, Math.min(stepsOf(slides[cur]) - 1, st));
  show();
}
const next = () => (step < stepsOf(slides[cur]) - 1 ? go(cur, step + 1) : cur < slides.length - 1 && go(cur + 1, 0));
const prev = () => (step > 0 ? go(cur, step - 1) : cur > 0 && go(cur - 1, 99));
window.__deck = { next, prev, go: (i, st) => go(i, st), state: () => ({ cur, step, steps: stepsOf(slides[cur]), n: slides.length }) };

addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (demoKey(e)) return;
  const k = e.key;
  if (k === 'ArrowRight' || k === ' ' || k === 'Enter') { e.preventDefault(); next(); }
  else if (k === 'ArrowLeft' || k === 'Backspace') { e.preventDefault(); prev(); }
  else if (k === 'PageDown' || k === 'ArrowDown') { e.preventDefault(); go(cur + 1); }
  else if (k === 'PageUp' || k === 'ArrowUp') { e.preventDefault(); go(cur - 1); }
  else if (k === 'Home') go(0); else if (k === 'End') go(slides.length - 1);
  else if ((k === 'f' || k === 'F') && e.shiftKey) toggleFull();
  else if (k === 'f' || k === 'F') live.forEach((a) => (a.front || a.flat)?.call(a));
});
document.querySelector('.nav .p').onclick = prev; document.querySelector('.nav .n').onclick = next;

/* 전체화면: Shift+F. 나갈 때는 Esc 나 Shift+F */
function toggleFull() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen().catch((e) => console.error('[deck] 전체화면', e));
}
addEventListener('fullscreenchange', fit);
const fsBtn = document.querySelector('.s0 .fs');
if (fsBtn) fsBtn.onclick = () => { fsBtn.blur(); toggleFull(); };

/* ---------- 1장: 영상 ---------- */
const vs = document.querySelector('.s-video');
if (vs) {
  const v = vs.querySelector('video');
  vs.addEventListener('deckenter', () => { v.currentTime = 0; v.play().catch(() => {}); });
  vs.addEventListener('deckleave', () => v.pause());
  v.addEventListener('ended', () => { if (slides[cur] === vs && step === 0) next(); });
}
/* 녹화 자리: 파일이 없으면 자리 표시를 남긴다 */
document.querySelectorAll('video[data-slot]').forEach((v) => {
  const s = v.closest('.sl');
  v.addEventListener('loadeddata', () => { v.parentElement.classList.add('has'); if (s.classList.contains('act') && v.paused && !v.currentTime) v.play().catch(() => {}); });   // 장에 먼저 들어온 뒤 불러와져도 튼다
  s.addEventListener('deckenter', () => { if (v.readyState >= 2) { v.currentTime = 0; v.play().catch(() => {}); } });
  s.addEventListener('deckleave', () => v.pause());
});

/* ---------- 11장: 약봉투 읽기 ---------- */
const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const compact = (t) => t.replace(/\[\s+([^\[\]{}]*?)\s+\]/g, (m, x) => '[' + x.replace(/\s*\n\s*/g, ' ') + ']').replace(/\{\s+([^\[\]{}]*?)\s+\}/g, (m, x) => '{ ' + x.replace(/\s*\n\s*/g, ' ') + ' }');
const pretty = (o) => esc(compact(JSON.stringify(o, null, 2))).replace(/"([^"]+)":/g, '<b>"$1"</b>:');
const exTag = (d) => (d._example ? '<span class="ex">예시 응답</span>' : '<span class="ex real">실제 서버 응답 (저장본)</span>');
const strip = (d) => Object.fromEntries(Object.entries(d).filter(([k]) => !k.startsWith('_')));
const s11 = document.querySelector('.s-ai1');
if (s11) {
  // JSON 을 줄마다 감싸고, 첫 약의 네 항목 줄에 이름을 붙인다 (3D 에서 값이 줄 서면 그 줄이 켜진다)
  const pre = s11.querySelector('.json'), seen = new Set();
  pre.innerHTML = pretty(strip(DATA.analysis)).split('\n').map((l) => {
    const m = l.match(/<b>"(name|count_per_dose|slots|days)"<\/b>/), k = m && !seen.has(m[1]) ? (seen.add(m[1]), m[1]) : '', [, ind, rest] = l.match(/^(\s*)(.*)$/);
    return `${ind}<span class="ln"${k ? ` data-k="${k}"` : ''}>${rest}</span>`;
  }).join('\n');
  const clearHits = () => { pre.querySelectorAll('.hit').forEach((n) => n.classList.remove('hit')); s11.querySelectorAll('.fly').forEach((n) => n.remove()); };
  s11.addEventListener('deckstep', clearHits); s11.addEventListener('deckleave', clearHits);
  s11.querySelector('.a3d').addEventListener('field', (e) => {
    const ln = pre.querySelector(`[data-k="${e.detail.key}"]`); if (!ln || s11.dataset.step !== '2') return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return ln.classList.add('hit');
    const dr = deck.getBoundingClientRect(), k = dr.width / 1920, r = ln.getBoundingClientRect();
    const at = (x, y) => `translate(${(x - dr.left) / k}px,${(y - dr.top) / k}px)`;
    const d = document.createElement('i'); d.className = 'fly'; s11.appendChild(d);
    d.animate([{ transform: at(e.detail.x + 14 * k, e.detail.y) }, { transform: at(r.left - 16 * k, r.top + r.height / 2) + ' scale(.6)' }], { duration: 460, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'forwards' })
      .onfinish = () => { d.remove(); if (s11.dataset.step === '2') ln.classList.add('hit'); };
  });
  s11.querySelector('.tagline').innerHTML = exTag(DATA.analysis);
  const img = s11.querySelector('.photo img'); img.onerror = () => img.parentElement.classList.add('none'); img.src = DATA.analysis._photo || '';
}

/* ---------- 12장: 인증 판정 ---------- */
const s12 = document.querySelector('.s-ai2');
if (s12) {
  // 서버 판정 순서 그대로 (routers/verifications.py). 색·모양 대조는 판정을 바꾸지 않고 경고만 붙인다.
  const RULES = ['이미 완료한 회차인가', '사진을 읽을 수 있는가', '봉투의 시간 = 회차', '알약 수 = 예상 개수', '모두 통과 → 회차 완료'];
  const STOP = { ALREADY_TAKEN: 0, RETAKE: 1, WRONG_TIME: 2, COUNT_MISMATCH: 3, OK: 4 };
  const NAME = { OK: '정상', ALREADY_TAKEN: '이미 드신 약', RETAKE: '다시 찍기', WRONG_TIME: '다른 시간 약', COUNT_MISMATCH: '개수 다름' };
  const ol = s12.querySelector('.rules'); ol.innerHTML = RULES.map((r) => `<li>${r}</li>`).join('');
  const lis = [...ol.children], json = s12.querySelector('.json'), res = s12.querySelector('.result'), shot = s12.querySelector('.verdict img');
  const picks = [...s12.querySelectorAll('.pick button')];
  let timers = [];
  const later = (ms, f) => timers.push(setTimeout(f, beat(ms)));
  function run(i) {
    timers.forEach(clearTimeout); timers = [];
    const d = DATA.verify[i]; if (!d) return;
    picks.forEach((b, k) => b.setAttribute('aria-pressed', k === i));
    s12.querySelector('.tagline').innerHTML = exTag(d);
    lis.forEach((l) => (l.className = '')); res.className = 'result'; json.innerHTML = ''; shot.parentElement.classList.remove('on');
    const stop = STOP[d.result] ?? 4, pre = d.ai == null;   // 분석 전에 막힌 경우
    const art = () => {   // 3D 그림은 올라온 뒤에 맞춘다
      const a = [...live.values()][0];
      if (!a) return later(120, art);
      a.ready.then(() => { a.set({ pills: d._pills, time: d._time, expected: d.expected_pills, result: d.result }); a.go(0); if (!pre) { later(300, () => a.go(1)); later(1900, () => a.go(2)); later(2600, () => a.go(3)); } later(t0 + stop * 320 + 400, () => a.go(4)); });
    };
    const t0 = pre ? 900 : 3400;
    art();
    later(pre ? 500 : 2900, () => { json.innerHTML = pretty(strip(d)); });
    for (let k = 0; k < 5; k++) later(t0 + k * 320, () => {
      if (k < stop) lis[k].className = 'pass';
      else if (k === stop) lis[k].className = stop === 4 ? 'hit ok' : 'hit';
    });
    later(t0 + stop * 320 + 400, () => {
      res.innerHTML = `${NAME[d.result] || ''}<small>${d.result}</small>`; res.className = 'result on ' + (d.result === 'OK' ? 'ok' : 'bad');
      if (d._shot) { setShot(shot, d._shot); shot.parentElement.classList.add('on'); syncShots(s12); }
    });
  }
  s12.addEventListener('deckstep', (e) => run(e.detail.step));
  s12.addEventListener('deckleave', () => { timers.forEach(clearTimeout); });
  picks.forEach((b, k) => (b.onclick = () => go(cur, k)));
}

/* ---------- 마지막 장: 5초 뒤 ASCII 트리 + 눈사람이 서서히 드러남 (asciitree.js) ---------- */
const sEnd = document.querySelector('.s-end');
if (sEnd) {
  const scene = createTreeScene(sEnd.querySelector('.tree'));
  let t5;
  sEnd.addEventListener('deckenter', () => { clearTimeout(t5); scene.stop(); t5 = setTimeout(() => (REDUCED ? scene.still() : scene.start()), 3000); });
  sEnd.addEventListener('deckleave', () => { clearTimeout(t5); scene.stop(); });
}

/* 시작 · 주소의 #장.단계 로 바로 가기 */
const fromHash = () => { const m = location.hash.match(/^#(\d+)(?:\.(\d+))?/); go(m ? +m[1] : 0, m && m[2] ? +m[2] : 0); };
addEventListener('hashchange', fromHash);
fromHash();

/* ---------- 시연 영상: 유튜브처럼 5초 건너뛰기 ----------
   이 장에서만 ← → 가 5초 뒤로 · 앞으로, K 가 재생 · 멈춤. 장 넘기기는 Space · Enter · PageDown/Up.
   영상 파일 자체를 1.5배속으로 만들어 둠(media/demo.mp4). */
const demo = document.querySelector('.s-demo .slot.demo');
const SKIP = 5;
function demoKey(e) {
  if (!demo || slides[cur] !== demo.closest('.sl')) return false;
  const v = demo.querySelector('video'), k = e.key;
  if (!v.duration) return false;
  if (k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); demo.__seek(k === 'ArrowRight' ? SKIP : -SKIP); return true; }
  if (k === 'k' || k === 'K') { e.preventDefault(); demo.__toggle(); return true; }
  return false;
}
if (demo) {
  const v = demo.querySelector('video'), fill = demo.querySelector('.vfill'), track = demo.querySelector('.vtrack'),
    time = demo.querySelector('.vtime'), play = demo.querySelector('.vplay'), flash = demo.querySelector('.vflash'), ticks = demo.querySelector('.vticks');
  const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  let pokeT, flashT;
  const poke = () => { demo.classList.add('poke'); clearTimeout(pokeT); pokeT = setTimeout(() => demo.classList.remove('poke'), 1800); };
  const say = (txt, side) => {
    flash.textContent = txt; flash.style.left = side < 0 ? '12%' : side > 0 ? 'auto' : '50%'; flash.style.right = side > 0 ? '12%' : 'auto';
    flash.style.transform = side ? 'translateY(-50%)' : 'translate(-50%,-50%)';
    flash.classList.add('on'); clearTimeout(flashT); flashT = setTimeout(() => flash.classList.remove('on'), 500);
  };
  const paint = () => {
    const d = v.duration || 0;
    fill.style.width = d ? (v.currentTime / d) * 100 + '%' : 0;
    time.textContent = `${mmss(v.currentTime)} / ${mmss(d)}`;
    play.innerHTML = v.paused ? '&#9654;' : '&#10074;&#10074;';
    demo.classList.toggle('paused', v.paused);
  };
  demo.__seek = (dt) => { v.currentTime = Math.max(0, Math.min(v.duration - 0.05, v.currentTime + dt)); say(dt > 0 ? `${dt}초 ▶▶` : `◀◀ ${-dt}초`, Math.sign(dt)); poke(); paint(); };
  demo.__toggle = () => { if (v.paused) { if (v.ended) v.currentTime = 0; v.play().catch(() => {}); say('▶', 0); } else { v.pause(); say('❚❚', 0); } poke(); };
  v.addEventListener('loadedmetadata', () => {   // 5초마다 눈금
    ticks.innerHTML = '';
    for (let t = SKIP; t < v.duration; t += SKIP) { const i = document.createElement('i'); i.style.left = (t / v.duration) * 100 + '%'; ticks.appendChild(i); }
    paint();
  });
  ['timeupdate', 'play', 'pause', 'seeked', 'ended'].forEach((ev) => v.addEventListener(ev, paint));
  let raf; const loop = () => { paint(); raf = !v.paused && requestAnimationFrame(loop); };
  v.addEventListener('play', loop);
  v.addEventListener('click', demo.__toggle);
  demo.querySelector('[data-v=back]').onclick = () => demo.__seek(-SKIP);
  demo.querySelector('[data-v=fwd]').onclick = () => demo.__seek(SKIP);
  play.onclick = demo.__toggle;
  const seekTo = (e) => { const r = track.getBoundingClientRect(); v.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * v.duration; paint(); };
  track.addEventListener('pointerdown', (e) => { track.setPointerCapture(e.pointerId); seekTo(e); track.onpointermove = seekTo; });
  track.addEventListener('pointerup', () => { track.onpointermove = null; });
  demo.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => b.blur()));   // 누른 뒤 Space 가 버튼을 또 누르지 않게
  demo.addEventListener('mousemove', poke);
}

/* [site/ex] 임베드: 같은 출처면 iframe.contentWindow.__deck.go(i, step), 아니면 postMessage({method:'go', args:[i, step]}) */
addEventListener('message', (e) => {
  let m = e.data; try { if (typeof m === 'string') m = JSON.parse(m); } catch { return; }
  if (m && ['go', 'next', 'prev'].includes(m.method)) window.__deck[m.method](...(m.args || []));
});
