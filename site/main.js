// TUK_PPT 가이드 — 페이지 조립. 모션은 parts/motion.js, 부품은 parts/*.js 가 맡고 여기서는 엮기만 한다.
import Motion from './parts/motion.js';
import * as Ev from './parts/ev.js?v=20261205c';
import * as App from './parts/app.js';
import { mount as mountHero } from './parts/hero.js';
import { mount as mountForge, BEATS as FORGE_BEATS } from './parts/forge.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const REPO = 'https://github.com/louis191118/TUK_PPT';

/* ── ① 설치 탭 + 복사 ── */
const cmdT = $('.cmd-t'), ps = $('.cmd .ps'), cp = $('.cmd .cp');
for (const t of $$('.tabs button')) t.addEventListener('click', () => {
  $$('.tabs button').forEach((b) => b.setAttribute('aria-selected', String(b === t)));
  cmdT.classList.add('sw');
  setTimeout(() => { cmdT.textContent = t.dataset.cmd; ps.textContent = t.dataset.ps; cmdT.classList.remove('sw'); }, 180);
});
cp.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(cmdT.textContent.trim()); } catch { /* 권한 없음: 글자는 그대로 선택 가능 */ }
  cp.textContent = '복사했어요'; cp.classList.add('ok');
  setTimeout(() => { cp.textContent = '복사하기'; cp.classList.remove('ok'); }, 1600);
});

/* ── ① 첫 화면 비주얼 「펼쳐지는 덱」 v2 (CSS 3D). 헤드라인 두 줄은 판 박자(land·open)에 맞춰 올라온다 ── */
const hxLines = $$('.hx-h .l1, .hx-h .l2');
const showLines = () => hxLines.forEach((l) => l.classList.add('in'));
// 첫 화면 등장(장 넘기기 · 헤드라인 박자)은 로딩 화면이 걷힐 때 시작한다(가려진 채 지나가지 않게)
const startHero = () => {
  try {
    mountHero($('[data-hero]'), { onBeat: (n) => { if (n === 'land') $('.hx-h .l1').classList.add('in'); if (n === 'open') $('.hx-h .l2').classList.add('in'); } });
  } catch { showLines(); }
  // 움직임 줄이기·박자가 오지 않을 때(첫 화면 밖에서 열었거나 실패): 바로 보인다
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) showLines();
  setTimeout(showLines, 2600);
};
// 첫 화면을 떠날 때 맨 앞 판이 섹션 경계에서 칼같이 잘리지 않게, 아래 가장자리를 스크롤만큼 흰 바탕으로 녹인다(--hx-fade, 상속 안 하는 등록 속성)
{
  const hx = $('#top'), art = hx;
  let fy = -1;
  const fade = () => { const p = Math.min(1, Math.max(0, scrollY / (hx.offsetHeight || 1))); const v = Math.round(p * 60);
    if (v !== fy) { fy = v; art.style.setProperty('--hx-fade', `${v}%`); art.classList.toggle('is-leaving', v > 0); } };
  addEventListener('scroll', fade, { passive: true }); fade();
}

/* ── 스크롤 속도: 빠르게 넘길 때는 live 3D 에 단계 명령을 보내지 않고 포스터로 따라간다 ──
   fast() = 최근 속도가 임계값(화면 높이의 3배/초)을 넘음. 멈춤 = 120ms 동안 스크롤 없음 → onRest 콜백들 */
const SCR = { y: scrollY, t: performance.now(), v: 0, restT: 0, rest: [] };
addEventListener('scroll', () => {
  const now = performance.now(), dt = Math.max(1, now - SCR.t), v = Math.abs(scrollY - SCR.y) / dt;
  SCR.v = SCR.v * 0.6 + v * 0.4; SCR.y = scrollY; SCR.t = now;
  clearTimeout(SCR.restT); SCR.restT = setTimeout(() => { SCR.v = 0; SCR.rest.forEach((f) => f()); }, 120);
}, { passive: true });
const fast = () => SCR.v > innerHeight * 3 / 1000;   // 초당 3화면 넘게 휙 넘길 때만 포스터로 덮는다

/* ── ①→② 사이 장면: pin 진행도를 3D 에 넘기고, 글 박자를 바꾼다(interlude.md 3절 구간) ── */
{
  const fgSec = $('#forge');
  Motion.pin(fgSec, { css: false });
  const forge = mountForge($('.fg-pin', fgSec));
  window.__forgeLoaded = forge.loaded;
  const beats = $$('.fg-beat', fgSec), CUT = FORGE_BEATS;
  let bk = 0;
  Motion.on(fgSec, 'progress', ({ progress }) => {
    forge.set(progress);
    const k = CUT.filter((c) => progress >= c).length;
    if (k === bk) return;
    beats.forEach((b, j) => { b.classList.toggle('out', j === bk); b.classList.toggle('on', j === k); });
    bk = k;
  });
}

/* ── ② A. ev-anatomy: pin 진행도 0~1 → 9단계 ── */
const evSec = $('#examples');
// pin 두 곳은 CSS 에서 --p·--pn 을 쓰지 않는다: 매 프레임 섹션 전체에 상속 변수를 써서 하위 스타일을 다시 계산하지 않게 끈다
Motion.pin(evSec, { css: false }); Motion.pin($('#more'), { css: false });
const ev = Ev.mount($('#ev'), {
  rail: 'names', link: '새 창에서 열기', manual: true, // 불러오기·비우기는 아래 「무거운 것 하나만」이 정한다
  loading: '3D 장면을 불러오고 있어요', failText: '3D를 불러오지 못해서 캡처로 보여 드려요.',
});
// 사이 장면의 마지막 박자(판 하나 · 가벼운 구간)부터 ev 3D 가 미리 첫 그림을 끝내게 한다 → 도착하면 포스터에서 기다리지 않는다
Motion.on($('#forge'), 'progress', ({ progress }) => ev.prewarm(progress > 0.8));
// 보통 속도: 단계가 바뀔 때 바로 보낸다(3D 전환이 그대로 보임). 아주 빠르게(초당 3화면 넘게): 포스터로 덮고 단계만 따라간다.
// 멈추면 마지막 단계 하나만 보내고, 3D 전환 시간(0.9초)이 지난 뒤 live 로 페이드. 중간 단계는 재생하지 않는다
const EV_T = 900;
let evPn = 0, evK = -1, evStepAt = 0, evHeld = false;
Motion.on(evSec, 'progress', ({ progress }) => {
  const pn = evPn = Math.min(8.999, progress * 9), k = Math.floor(pn), now = performance.now();
  if (k !== evK) {
    const rush = fast();   // 보통 속도면 단계가 바뀌는 즉시 3D 전환을 보낸다
    evK = k; evStepAt = now;
    if (rush || evHeld) { evHeld = true; ev.cover(true); ev.go(k, pn, true); return; }
  }
  ev.go(k, pn, evHeld);   // 막대를 연속으로 채우려고 진행도를 직접 넘긴다
});
SCR.rest.push(() => {
  if (!evHeld) return;
  evHeld = false; ev.go(Math.floor(evPn), evPn);   // 마지막 목표 단계 하나만
  ev.cover(false, ev.live ? EV_T : 0);
});

/* ── ② (b) 숨길 3D 장: 판 하나에서 pin 단계로 장을 넘긴다 (work/examples.md) ──
   - 덱은 1920×1080 iframe(같은 출처). GROUPS 에 묶음을 더하면 판 안에서 이어 붙는다. 가까이 오면 src를 넣고, 멀어지면 about:blank 로 비워 GPU를 쉬게 한다
   - 준비 전에는 그 단계의 정지 그림(포스터)을 보여 줘서 빈 화면이 없다
   - 단계 명령은 스크롤이 잠깐 멈췄을 때(140ms) 한 번만 보낸다. 3D 전환(0.6~1.5초)이 겹쳐 쌓이지 않게 */
const POSTER = 'img/ex/'; // 단계별 정지 그림 (1280px)
const GROUPS = {
  b: { src: 'ex/sumgil/index.html?embed', title: '숨길 발표 덱의 3D 장',
    ready: (w, d) => d.documentElement.dataset.ready === '1' && w.Reveal,
    go: (w, [h, f]) => w.Reveal.slide(h, 0, f),
    init: (w) => { try { w.Reveal.configure({ keyboard: false }); } catch { /* 없음 */ } },
    steps: [[0, -1, 'ex-sumgil/00-s0'], [1, -1, 'ex-sumgil/01-s1-f-1'], [1, 0, 'ex-sumgil/02-s1-f0'], [1, 1, 'ex-sumgil/03-s1-f1'], [2, -1, 'ex-sumgil/04-s2-f-1'], [2, 0, 'ex-sumgil/05-s2-f0']] },
};
const moreSec = $('#more'), reel = $('.reel-stage'), bar = $('.reel-bar');
const items = Object.entries(GROUPS).flatMap(([g, G]) => G.steps.map(([a, b, p]) => ({ g, arg: [a, b], poster: `${POSTER}${p}.jpg` })));
moreSec.dataset.steps = items.length;
// 단계별 포스터를 모두 겹쳐 두고 미리 decode → 단계가 바뀌면 클래스만 바꿔 0.16s 교차(빠른 스크롤에도 빈 화면 없음)
const posters = items.map((it, k) => {
  const im = Object.assign(document.createElement('img'), { className: 'poster' + (k ? '' : ' on'), alt: '', decoding: 'async', src: it.poster });
  im.decode?.().catch(() => {}); reel.append(im); return im;
});
const poster = { dataset: {} };
let cur = 0, sendT = 0, liveT = 0, moreStepAt = 0, moreHeld = false;
const blank = (f) => !f.getAttribute('src') || f.getAttribute('src') === 'about:blank';
const SUMGIL_T = 800; // 덱 3D 전환이 끝날 때까지(측정 0.6~1.5초) 포스터가 덮는다
/** now: 바로 보내고 live 유지(느린 스크롤) / 아니면: 포스터로 덮은 채 보내고 SUMGIL_T 뒤 live 로 페이드 */
function send(now) {
  clearTimeout(sendT); clearTimeout(liveT);
  const it = items[cur], G = GROUPS[it.g];
  Object.values(GROUPS).forEach((x) => { if (x !== G || !x.ok) x.ifr.classList.remove('on'); });
  if (!G.ok) return;
  const key = it.arg.join(',');
  const fresh = G.sent !== key;
  if (fresh) { G.sent = key; try { G.go(G.ifr.contentWindow, it.arg); } catch { /* 제어 실패: 포스터가 남는다 */ } }
  if (now && G.ifr.classList.contains('on')) return;          // 이미 live: 전환이 그대로 보인다
  G.ifr.classList.remove('on');
  liveT = setTimeout(() => { if (items[cur].g === it.g && G.ok) G.ifr.classList.add('on'); }, fresh ? SUMGIL_T : 0);
}
for (const [g, G] of Object.entries(GROUPS)) {
  const f = document.createElement('iframe');
  f.title = G.title; f.tabIndex = -1; f.setAttribute('aria-hidden', 'true'); f.dataset.g = g;
  G.ifr = f; G.ok = false; reel.append(f);
  f.addEventListener('load', () => {
    if (blank(f)) return;
    const t0 = performance.now();
    const poll = () => {
      let w, d; try { w = f.contentWindow; d = f.contentDocument; } catch { return; }
      if (blank(f)) return;
      if (w && d && G.ready(w, d)) { try { G.init(w, d); } catch { /* 장식만 */ } nap(w); G.ok = true; G.sent = null; send(false); return; }
      if (performance.now() - t0 < 20000) setTimeout(poll, 150);
    };
    poll();
  });
}
items.forEach((it, k) => {
  const li = document.createElement('li'); li.innerHTML = '<i></i>';
  if (k > 0 && items[k - 1].g !== it.g) li.className = 'g';
  bar.append(li);
});
const bars = [...bar.children];
new ResizeObserver(() => { const k = reel.clientWidth / 1920; Object.values(GROUPS).forEach((G) => { G.ifr.style.transform = `scale(${k})`; }); }).observe(reel);
/* 화면 밖에서는 덱이 그리지 않게: 같은 출처 iframe 은 브라우저가 rAF 를 멈춰 주지 않는다(측정: 맨 위에서도 초당 60번).
   판이 화면 근처에 없으면 iframe 의 rAF 콜백을 모아 두었다가, 다시 가까워지면 한꺼번에 돌려준다. 보이는 동안의 그림은 그대로 */
let reelNear = false;
const napQ = new Set();
function nap(w) {
  if (w.__nap) return; w.__nap = true;
  const raf0 = w.requestAnimationFrame.bind(w), caf0 = w.cancelAnimationFrame.bind(w);
  let fake = -1; const held = new Map();
  w.requestAnimationFrame = (cb) => { if (reelNear || reel.classList.contains('warm')) return raf0(cb); const id = fake--; held.set(id, cb); napQ.add(() => { const f = held.get(id); held.delete(id); if (f) raf0(f); }); return id; };
  w.cancelAnimationFrame = (id) => (id < 0 ? held.delete(id) : caf0(id));
}
new IntersectionObserver(([e]) => { reelNear = e.isIntersecting; if (reelNear) { const q = [...napQ]; napQ.clear(); q.forEach((f) => f()); } }, { rootMargin: '60% 0px' }).observe(reel);
const loadG = (G) => { if (blank(G.ifr)) { G.ok = false; G.sent = null; G.ifr.src = G.src; } };
const dropG = (G) => { if (!blank(G.ifr)) { G.ok = false; clearTimeout(liveT); G.ifr.classList.remove('on'); G.ifr.src = 'about:blank'; } };
Motion.on(moreSec, 'progress', ({ progress }) => {
  const pn = Math.min(items.length - 0.001, progress * items.length), k = Math.floor(pn);
  bars.forEach((b, j) => b.style.setProperty('--f', Math.max(0, Math.min(1, pn - j)).toFixed(3)));
  if (k === cur && poster.dataset.k) return;
  cur = k; poster.dataset.k = k;
  posters.forEach((im, j) => im.classList.toggle('on', j === k));
  $$('.heads .hd').forEach((h) => h.classList.toggle('on', h.dataset.g === items[k].g));
  // 아주 빠르게: 포스터로 덮고 명령은 멈춘 뒤 마지막 단계 하나만 / 느리게: 바로 live 로
  const now = performance.now(), rush = fast() || moreHeld;
  moreStepAt = now;
  if (rush) { moreHeld = true; clearTimeout(liveT); Object.values(GROUPS).forEach((x) => x.ifr.classList.remove('on')); return; }
  send(true);
});
SCR.rest.push(() => { if (moreHeld) { moreHeld = false; send(false); } });

/* ── ③ 사용법: 챕터 4개(copy.md v7). 재현 창 대본은 parts/app.js 의 SCRIPT, 바깥 문구는 여기 USE ──
   - 섹션은 pin 4화면, 스크롤 단계(m:step) = 챕터. 창·티노는 하나를 챕터마다 다시 쓴다
   - 왼쪽: 목차(누르면 그 챕터로 이동, motion.js 의 data-goto-step) + 그 챕터에서 입력할 문장과 「복사하기」 */
const KIT = '~/.claude/skills/tuk-ppt';
const USE = [
  { h: '저장소 주소 하나로 설치', line: '저장소 주소만 보내면 설치 끝이에요.',
    follow: [['앱에 부탁', `이 저장소를 내 Claude Code 스킬로 설치해 줘: ${REPO}`], ['터미널', `git clone ${REPO}.git ${KIT}`, 1], ['도구 확인', `node ${KIT}/scripts/deck.mjs doctor`, 1]],
    note: ['Node 22 이상과 Chrome·Chromium·Edge 중 하나만 있으면 돼요.'] },
  { h: '첫 줄 하나에서 완성된 덱까지', line: '주제랑 시간만 적어 주세요. 기획서가 있으면 먼저 읽어요.',
    // 사용자가 쓰는 것은 첫 줄과 이어 하기뿐. 나머지는 Claude 가 묻는 카드(SKILL.md 「부르면 할 일」, stages/*.md, interview.md)
    follow: [['첫 줄', '/tuk-ppt 대학 ESG 강의 팀 과제, 10분, 길찾기 탄소 비교 앱 아이디어'], ['기획서와', '/tuk-ppt 대학 ESG 강의 팀 과제, 기획서는 ~/esg-발표/기획서.pdf'], ['이어 하기', '/tuk-ppt', 1]],
    asks: ['기획서·보고서가 있나요?', '남은 빈 칸: 청중, 시간, 채점 기준', '장마다 설명 목적, 이 흐름으로 갈까요?', '장마다 쓸 사진·지도 고르기', '대표 장 1장, 이 방향으로 만들까요?', '웹 덱 주소, PPT 파일로도 만들까요?'],
    note: ['조사·제작·검수는 Claude가 해요. 단계가 끝나면 다음 단계를 알려 주고, <code>/tuk-ppt</code>만 쓰면 진행할지 물어요.'] },
  { h: '고칠 곳만 말로 부탁하기', line: '고칠 곳만 말해 주세요. 그 장만 다시 만들어요.',
    follow: [['장 하나', '/tuk-ppt 비교 장 막대를 더 굵게 고쳐 줘'], ['색·글꼴', '/tuk-ppt 강조색을 파란색으로 바꿔 줘'], ['이어 하기', '/tuk-ppt', 1]],
    note: ['요청에 맞는 단계를 Claude가 골라요. 결정과 진행 상황이 <code>deck/</code> 폴더에 남아서 새 세션에서도 이어서 고쳐요.', '처음 보는 눈으로 평가받으려면 <code>/tuk-ppt review</code>, PPT 파일은 고친 뒤 <code>/tuk-ppt pptx</code>로 다시 만들어요.'] },
  // 두 갈래: (가) PPT 파일 = 스킬 기능(stages/pptx.md, SKILL.md 필요 조건) · (나) 웹 주소 = 스킬 밖의 Vercel CLI(62.0.0 help 로 확인)
  { h: 'PPT 파일로, 웹 주소로', line: 'PPT로 받거나 주소로 올려요. 가입과 로그인은 직접 해요.',
    follow: [['#', 'PPT 파일로 받기'],
      ['PPT 만들기', '/tuk-ppt pptx', 1],
      ['n', '<code>deck/pptx/&lt;제목&gt;.pptx</code>가 나와요. 클릭 단계와 움직임은 같고, 글자는 그림이라 PPT에서 고칠 수 없어요.'],
      ['n', 'npm 패키지 3개·Python·ffmpeg가 필요해요. 없으면 명령이 알려 주고, 설치는 먼저 물어봐요.'],
      ['#', '웹 주소로 배포'],
      ['앱에 부탁', 'deck/web 폴더를 Vercel에 배포해 줘'], ['로그인 확인', 'npx vercel whoami', 1], ['로그인', 'npx vercel login', 1], ['배포', 'npx vercel deploy deck/web --prod', 1]],
    note: ['웹 배포는 스킬 밖의 Vercel CLI를 그대로 써요. 계정은 vercel.com에서 직접 만들어요(GitHub 계정으로 가입 가능).',
      '고친 뒤에는 같은 부탁을 한 번 더 해요. 계정 없이는 <code>deck.mjs serve</code>로 내 컴퓨터에서 발표하거나 GitHub Pages에 올려요.'] },
];

const useSec = $('#use'), appStage = $('#appStage'), appHost = $('#appHost'), say = $('.say');
const tocBtns = $$('.toc button'), followEl = $('.follow'), noteEl = $('.follow-note'), asksEl = $('.asks'), useH = $('.use-h');
Motion.pin(useSec, { css: false });
const app = App.mount(appHost, { layout: 'float', width: 880, height: 557, loop: true }); // 기준 폭을 줄여 1440 에서 창 글자 약 13px

const setSay = (txt) => {
  const s = say.querySelector('span');
  if (s.textContent === txt) return;
  say.classList.remove('pop'); void say.offsetWidth;
  s.textContent = txt; say.classList.add('pop');
};
const escH = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
let useCh = -1;
function setChapter(i) {
  if (i === useCh) return;
  const first = useCh < 0; useCh = i;
  const U = USE[i];
  tocBtns.forEach((b, k) => { b.classList.toggle('on', k === i); if (k === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
  useH.innerHTML = `<span>${U.h}</span>`;
  if (!first) { useH.classList.remove('sw'); void useH.offsetWidth; useH.classList.add('sw'); }
  // 줄 종류: ['#', 소제목] · ['n', 안내 한 줄(복사 없음)] · [이름, 복사할 입력문, 명령이면 1]
  followEl.innerHTML = U.follow.map(([t, c, cmd]) => t === '#' ? `<li class="fh">${c}</li>` : t === 'n' ? `<li class="fn">${c}</li>`
    : `<li data-copy="${escH(c)}"><span class="f-t">${t}</span><span class="f-c${cmd ? ' f-cmd' : ''}">${escH(c)}</span><button type="button" class="cp2">복사하기</button></li>`).join('');
  asksEl.innerHTML = U.asks ? `<li class="ah">Claude가 묻는 것</li>${U.asks.map((a) => `<li>${a}</li>`).join('')}` : '';
  noteEl.innerHTML = U.note.map((n) => `<span>${n}</span>`).join('');
  setSay(U.line);
  app.show(i);
}
followEl.addEventListener('click', (e) => {
  const b = e.target.closest('.cp2'); if (!b) return;
  App.copyWithLabel(b, b.closest('li').dataset.copy);
});
// 창에서 지금 입력하는 문장을 왼쪽 목록에서 진하게
appHost.addEventListener('app:input', (e) => {
  const t = e.detail.text || '';
  $$('li', followEl).forEach((li) => li.classList.toggle('now', li.dataset.copy === t || t === li.dataset.copy + ' --yes'));
});
Motion.on(useSec, 'step', ({ index }) => setChapter(index));
setChapter(0);

/* 티노: 창(anchor)을 스스로 읽어 단계·카드·덱에 반응한다. 파일·WebGL이 없어도 페이지는 그대로
   three.js·티노 모듈은 첫 화면이 그려지고 한가할 때 받아 두고(실행만, WebGL 은 아직), 섹션이 한 화면 앞에 오면 붙인다 */
let tinoMod = null;
const getTino = () => (tinoMod ||= import('./parts/tino.js'));
/* 프레임 끊김 방지: WebGL 을 새로 만들거나 같은 출처 덱을 불러오는 일(한 번에 0.1~0.2초 메인 스레드를 잡는다)은
   스크롤이 잠깐 멈췄을 때(250ms) 한다. must() 가 참이 되면(곧 화면에 보인다) 더 기다리지 않는다 */
let lastScrollT = 0;
addEventListener('scroll', () => { lastScrollT = performance.now(); }, { passive: true });
function whenCalm(fn, must = () => false) { const t = () => (performance.now() - lastScrollT > 250 || must() ? fn() : setTimeout(t, 120)); t(); }
// 티노는 화면 밖에서는 그리지 않으므로 일찍 붙여 둔다: 첫 화면이 한가할 때(스크롤이 멈춘 틈) 한 번. 그 전에 섹션에 가까워지면 그때 붙인다
let tinoOn = false;
const mountTino = () => { if (tinoOn) return; tinoOn = true; getTino().then((T) => T.mount(appStage, { anchor: appHost, pose: 'front', side: 'left' })).catch(() => {}); };
const tinoSoon = () => getTino().then(() => whenCalm(mountTino, () => appStage.getBoundingClientRect().top < innerHeight * 1.6)).catch(() => {});
new IntersectionObserver(([e], io) => { if (!e.isIntersecting) return; io.disconnect(); tinoSoon(); }, { rootMargin: '250% 0px' }).observe(appStage);

/* ── 무거운 것 하나만: 3D iframe(ev · 숨길)과 ③(갤러리 덱 + 티노)은 한 번에 하나만 살아 있다 ──
   - 화면 가운데를 차지한 섹션이 주인. 가운데 주인이 없으면 앞(lead 화면 수) 안에 들어온 가장 가까운 것을 미리 불러온다
   - 주인이 아닌 것은 화면에서 완전히 벗어나면 비운다(about:blank → 포스터). 아직 보이는 동안은 남겨 두고, 새 주인은 그것이 빠진 뒤 불러온다
   - 첫 화면 등장(약 2.4초)이 끝나기 전에는 아무것도 불러오지 않는다 */
const HEAVY = [
  { el: evSec, lead: 1.2, load: () => ev.preload(), drop: () => ev.unload(), on: false },
  // 숨길 덱(같은 출처)은 첫 로딩 화면에서 불러 두고 비우지 않는다(keep): 다시 불러오면 메인 스레드를 0.1초 넘게 잡아 스크롤이 끊긴다. 화면 밖에서는 브라우저가 그리기를 멈춘다
  { el: moreSec, lead: 0.7, keep: true, load: () => loadG(GROUPS.b), drop: () => dropG(GROUPS.b), on: false },
  { el: $('#use'), lead: 0.5, load: () => {}, drop: () => {}, on: false }, // ③ 은 스스로 보일 때만 돈다: 자리만 차지해 앞 iframe 을 비우게 한다
];
let conductOn = false, conductQ = 0;
function conduct() {
  conductQ = 0;
  // 첫 화면 등장(2.4초)이 끝나기 전이라도 ② ev 판에 가까이 오면 바로 켠다(일찍 도착하면 3D 요청이 늦지 않게)
  if (!conductOn && $('#forge').getBoundingClientRect().top < innerHeight) conductOn = true;
  if (!conductOn && evSec.getBoundingClientRect().top < innerHeight * 1.2) conductOn = true;
  if (!conductOn) return;
  const vh = innerHeight;
  const st = HEAVY.map((H) => {
    const r = H.el.getBoundingClientRect();
    const vis = r.bottom > 0 && r.top < vh;
    const dist = vis ? 0 : r.top >= vh ? (r.top - vh) / vh : -r.bottom / vh;
    return { H, vis, dist, center: r.top <= vh / 2 && r.bottom >= vh / 2 };
  });
  let target = (st.find((x) => x.center) || st.filter((x) => x.dist <= x.H.lead).sort((a, b) => a.dist - b.dist)[0])?.H;
  // 사이 장면(#forge)을 보는 동안 바로 아래 ev 3D 를 미리 불러 둔다
  // 첫 화면 · 사이 장면을 보는 동안(ev 가 아직 아래에 있을 때)도 ev 3D 를 살려 둔다(첫 로딩 화면에서 불러 둔 것)
  if (!target && st[0].dist > 0 && evSec.getBoundingClientRect().top >= vh) target = HEAVY[0];
  for (const x of st) if (x.H.on && !x.H.keep && x.H !== target && !x.vis) { x.H.on = false; x.H.drop(); }
  if (target && !target.on && !st.some((x) => x.H.on && !x.H.keep && x.H !== target)) { target.on = true; target.load(); }
}
addEventListener('scroll', () => { if (!conductQ) conductQ = requestAnimationFrame(conduct); }, { passive: true });
addEventListener('resize', () => { if (!conductQ) conductQ = requestAnimationFrame(conduct); });
// 스크롤이 멈춰 있어도 비우기·불러오기가 끝나게 가끔 다시 본다(가벼움: 사각형 세 개)
setInterval(() => { if (!conductQ && !document.hidden) conductQ = requestAnimationFrame(conduct); }, 700);
const idle = (f, t) => (window.requestIdleCallback || ((g) => setTimeout(g, 200)))(f, { timeout: t });
addEventListener('load', () => {
  setTimeout(() => { conductOn = true; conduct(); }, 2400);
  setTimeout(() => idle(tinoSoon, 4000), 3200);
}, { once: true });

Motion.refresh();

/* ── 첫 로딩 화면: 무거운 것을 미리 다 만들고 들어간다 ──
   글꼴 · 첫 장 그림 · 사이 장면(셰이더 미리 컴파일 + 차) · 티노(WebGL + 셰이더) · ev 3D 페이지(받기). 최대 9초, 넘으면 그냥 들어간다 */
{
  const root = document.documentElement, bar = $('.ld-bar'), pct = $('.ld-pct');
  const first = new Image(); first.src = 'assets/hero/slides/ev-0.webp';
  const evLoad = new Promise((res) => { const f = $('#ev iframe'); if (!f) return res(); f.addEventListener('load', res, { once: true }); setTimeout(res, 7000); });
  HEAVY[0].on = true; ev.preload();   // ev 는 「무거운 것 하나만」의 첫 주인으로 미리 불러 둔다(멀어지면 원래대로 비워진다)
  HEAVY[1].on = true; loadG(GROUPS.b);
  // 숨길 덱: 다 불러오면 로딩 화면 밑(화면 안)에서 잠깐 그리게 해 셰이더 · 텍스처를 GPU 에 올려 둔다 → 처음 볼 때 멈칫하지 않게
  const sgLoad = new Promise((res) => {
    const t0 = performance.now(), f = GROUPS.b.ifr;
    const k = () => {
      if (!GROUPS.b.ok && performance.now() - t0 < 8000) return setTimeout(k, 120);
      if (!GROUPS.b.ok) return res();
      reel.classList.add('warm'); f.style.translate = '0 0';
      const r = f.getBoundingClientRect(); f.style.translate = `${Math.round(-r.left)}px ${Math.round(-r.top)}px`;
      setTimeout(() => { reel.classList.remove('warm'); f.style.translate = ''; res(); }, 900);
    };
    k();
  });
  ev.prewarm(true);
  const jobs = [
    [1, document.fonts.ready],
    [1, first.decode().catch(() => {})],
    [4, window.__forgeLoaded || Promise.resolve()],
    [2, getTino().then(() => { mountTino(); })],
    [2, evLoad],
    [2, sgLoad],
  ];
  const total = jobs.reduce((a, [w]) => a + w, 0);
  let done = 0, shown = 0;
  const show = (v) => { shown = Math.max(shown, v); bar?.style.setProperty('--ld', shown.toFixed(3)); if (pct) pct.textContent = `${Math.round(shown * 100)}%`; };
  jobs.forEach(([w, p]) => Promise.resolve(p).catch(() => {}).then(() => { done += w; show(done / total); }));
  // 정확한 진척을 모르는 동안에도 막대가 멈춰 보이지 않게 아주 천천히 차오른다(다음 단계 직전까지만)
  const creep = setInterval(() => show(Math.min((done + 0.9) / total, shown + 0.006)), 120);
  let opened = false;
  const open = () => {
    if (opened) return; opened = true; clearInterval(creep); show(1);
    setTimeout(() => { ev.prewarm(false); reel.classList.remove('warm'); GROUPS.b.ifr.style.translate = ''; root.classList.remove('ld-on'); startHero(); Motion.refresh(); }, 220);
  };
  Promise.all(jobs.map(([, p]) => Promise.resolve(p).catch(() => {}))).then(open);
  setTimeout(open, 9000);
}
