// TUK_PPT 가이드 — 페이지 조립. 모션은 parts/motion.js, 부품은 parts/*.js 가 맡고 여기서는 엮기만 한다.
import Motion from './parts/motion.js';
import * as Ev from './parts/ev.js';
import * as App from './parts/app.js';
import { mount as mountHero } from './parts/hero.js';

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
try {
  mountHero($('[data-hero]'), { onBeat: (n) => { if (n === 'land') $('.hx-h .l1').classList.add('in'); if (n === 'open') $('.hx-h .l2').classList.add('in'); } });
} catch { showLines(); }
// 움직임 줄이기·박자가 오지 않을 때(첫 화면 밖에서 열었거나 실패): 바로 보인다
if (matchMedia('(prefers-reduced-motion: reduce)').matches) showLines();
setTimeout(showLines, 2600);
// 첫 화면을 떠날 때 맨 앞 판이 섹션 경계에서 칼같이 잘리지 않게, 아래 가장자리를 스크롤만큼 흰 바탕으로 녹인다(--hx-fade, 상속 안 하는 등록 속성)
{
  const hx = $('#top'), art = hx;
  let fy = -1;
  const fade = () => { const p = Math.min(1, Math.max(0, scrollY / (hx.offsetHeight || 1))); const v = Math.round(p * 60);
    if (v !== fy) { fy = v; art.style.setProperty('--hx-fade', `${v}%`); art.classList.toggle('is-leaving', v > 0); } };
  addEventListener('scroll', fade, { passive: true }); fade();
}

/* ── ② A. ev-anatomy: pin 진행도 0~1 → 9단계 ── */
const evSec = $('#examples');
// pin 두 곳은 CSS 에서 --p·--pn 을 쓰지 않는다: 매 프레임 섹션 전체에 상속 변수를 써서 하위 스타일을 다시 계산하지 않게 끈다
Motion.pin(evSec, { css: false }); Motion.pin($('#more'), { css: false });
const ev = Ev.mount($('#ev'), {
  rail: 'names', link: '새 창에서 열기', manual: true, // 불러오기·비우기는 아래 「무거운 것 하나만」이 정한다
  loading: '3D 장면을 불러오고 있어요', failText: '3D를 불러오지 못해서 캡처로 보여 드려요.',
});
Motion.on(evSec, 'progress', ({ progress }) => {
  const pn = Math.min(8.999, progress * 9);
  ev.go(Math.floor(pn), pn);   // 막대를 연속으로 채우려고 ev.link 대신 진행도를 직접 넘긴다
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
const poster = Object.assign(document.createElement('img'), { className: 'poster', alt: '', src: items[0].poster });
reel.append(poster);
let cur = 0, sendT = 0;
const blank = (f) => !f.getAttribute('src') || f.getAttribute('src') === 'about:blank';
function send(now) {
  clearTimeout(sendT);
  const go = () => {
    const it = items[cur], G = GROUPS[it.g];
    Object.values(GROUPS).forEach((x) => x.ifr.classList.toggle('on', x === G && x.ok));
    if (!G.ok) return;
    const key = it.arg.join(',');
    if (G.sent === key) return;
    G.sent = key;
    try { G.go(G.ifr.contentWindow, it.arg); } catch { /* 제어 실패: 포스터가 남는다 */ }
  };
  if (now) go(); else sendT = setTimeout(go, 140);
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
      if (w && d && G.ready(w, d)) { try { G.init(w, d); } catch { /* 장식만 */ } G.ok = true; G.sent = null; send(true); return; }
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
const loadG = (G) => { if (blank(G.ifr)) { G.ok = false; G.sent = null; G.ifr.src = G.src; } };
const dropG = (G) => { if (!blank(G.ifr)) { G.ok = false; G.ifr.classList.remove('on'); G.ifr.src = 'about:blank'; } };
Motion.on(moreSec, 'progress', ({ progress }) => {
  const pn = Math.min(items.length - 0.001, progress * items.length), k = Math.floor(pn);
  bars.forEach((b, j) => b.style.setProperty('--f', Math.max(0, Math.min(1, pn - j)).toFixed(3)));
  if (k === cur && poster.dataset.k) return;
  cur = k; poster.dataset.k = k;
  if (!poster.src.endsWith(items[k].poster)) poster.src = items[k].poster;
  $$('.heads .hd').forEach((h) => h.classList.toggle('on', h.dataset.g === items[k].g));
  send(false);
});

/* ── ③ 사용법: 챕터 4개(copy.md v7). 재현 창 대본은 parts/app.js 의 SCRIPT, 바깥 문구는 여기 USE ──
   - 섹션은 pin 4화면, 스크롤 단계(m:step) = 챕터. 창·티노는 하나를 챕터마다 다시 쓴다
   - 왼쪽: 목차(누르면 그 챕터로 이동, motion.js 의 data-goto-step) + 그 챕터에서 입력할 문장과 「복사하기」 */
const KIT = '~/.claude/skills/tuk-ppt';
const USE = [
  { h: '저장소 주소 하나로 설치', line: '저장소 주소만 보내면 설치 끝이에요.',
    follow: [['앱에 부탁', `이 저장소를 내 Claude Code 스킬로 설치해 줘: ${REPO}`], ['터미널', `git clone ${REPO}.git ${KIT}`, 1], ['도구 확인', `node ${KIT}/scripts/deck.mjs doctor`, 1]],
    note: ['Node 22 이상과 Chrome·Chromium·Edge 중 하나만 있으면 돼요.'] },
  { h: '첫 줄 하나에서 완성된 덱까지', line: '주제랑 시간만 적어 주세요. 기획서가 있으면 먼저 읽어요.',
    follow: [['첫 줄', '/tuk-ppt init 대학 ESG 강의 팀 과제, 10분, 길찾기 탄소 비교 앱 아이디어'], ['기획서로', '/tuk-ppt init ~/esg-발표/기획서.pdf'],
      ['조사', '/tuk-ppt research', 1], ['이야기 승인', '/tuk-ppt outline', 1], ['에셋 고르기', '/tuk-ppt assets', 1], ['디자인 승인', '/tuk-ppt design', 1],
      ['제작', '/tuk-ppt build', 1], ['검수', '/tuk-ppt check', 1], ['미리보기', '미리보기 열어 줘'], ['PPT 파일', '/tuk-ppt pptx', 1]],
    note: ['단계 이름이 헷갈리면 <code>/tuk-ppt</code>만 써도 다음 단계로 이어 가요.'] },
  { h: '고칠 장과 바꿀 점만 한 줄로', line: '고칠 곳만 말해 주세요. 그 장만 다시 만들어요.',
    follow: [['장 하나', '/tuk-ppt 비교 장 막대를 더 굵게 고쳐 줘'], ['색·글꼴', '/tuk-ppt 강조색을 파란색으로 바꿔 줘'], ['평가받기', '/tuk-ppt review', 1], ['이어 하기', '/tuk-ppt', 1]],
    note: ['결정과 진행 상황이 <code>deck/</code> 폴더에 남아서, 새 세션에서도 <code>/tuk-ppt</code>로 이어서 고쳐요.', 'PPT 파일은 웹 덱을 고친 뒤 <code>/tuk-ppt pptx</code>로 다시 만들어요.'] },
  { h: '로그인부터 공개 주소까지', line: '가입과 로그인은 직접 해요. 브라우저에서 승인만 누르면 돼요.',
    follow: [['앱에 부탁', 'deck/web 폴더를 Vercel에 배포해 줘'], ['로그인 확인', 'npx vercel whoami', 1], ['로그인', 'npx vercel login', 1], ['배포', 'npx vercel deploy deck/web --prod', 1]],
    note: ['덱은 <code>deck/web</code> 폴더 하나로 된 웹 페이지라서, 스킬 밖의 Vercel CLI로 그대로 올려요.',
      '계정은 vercel.com에서 직접 만들어요. GitHub 계정으로도 가입할 수 있어요.',
      '고친 뒤에는 같은 부탁이나 배포 명령을 한 번 더 하면 돼요.',
      '계정 없이 쓰려면 <code>deck.mjs serve</code>로 내 컴퓨터에서 발표하거나 <code>deck/web</code>을 GitHub Pages에 올려요. 파일로 나눠 줄 때는 <code>/tuk-ppt pptx</code>예요.'] },
];

const useSec = $('#use'), appStage = $('#appStage'), appHost = $('#appHost'), say = $('.say');
const tocBtns = $$('.toc button'), followEl = $('.follow'), noteEl = $('.follow-note'), useH = $('.use-h');
Motion.pin(useSec, { css: false });
const app = App.mount(appHost, { layout: 'float', width: 1000, height: 633, loop: true });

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
  followEl.innerHTML = U.follow.map(([t, c, cmd]) => `<li data-copy="${escH(c)}"><span class="f-t">${t}</span><span class="f-c${cmd ? ' f-cmd' : ''}">${escH(c)}</span><button type="button" class="cp2">복사하기</button></li>`).join('');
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
new IntersectionObserver(([e], io) => {
  if (!e.isIntersecting) return;
  io.disconnect();
  getTino().then((T) => T.mount(appStage, { anchor: appHost, pose: 'front', side: 'left' })).catch(() => {});
}, { rootMargin: '100% 0px' }).observe(appStage);

/* ── 무거운 것 하나만: 3D iframe(ev · 숨길)과 ③(갤러리 덱 + 티노)은 한 번에 하나만 살아 있다 ──
   - 화면 가운데를 차지한 섹션이 주인. 가운데 주인이 없으면 앞(lead 화면 수) 안에 들어온 가장 가까운 것을 미리 불러온다
   - 주인이 아닌 것은 화면에서 완전히 벗어나면 비운다(about:blank → 포스터). 아직 보이는 동안은 남겨 두고, 새 주인은 그것이 빠진 뒤 불러온다
   - 첫 화면 등장(약 2.4초)이 끝나기 전에는 아무것도 불러오지 않는다 */
const HEAVY = [
  { el: evSec, lead: 1.2, load: () => ev.preload(), drop: () => ev.unload(), on: false },
  { el: moreSec, lead: 0.7, load: () => loadG(GROUPS.b), drop: () => dropG(GROUPS.b), on: false },
  { el: $('#use'), lead: 0.5, load: () => {}, drop: () => {}, on: false }, // ③ 은 스스로 보일 때만 돈다: 자리만 차지해 앞 iframe 을 비우게 한다
];
let conductOn = false, conductQ = 0;
function conduct() {
  conductQ = 0;
  // 첫 화면 등장(2.4초)이 끝나기 전이라도 ② ev 판에 가까이 오면 바로 켠다(일찍 도착하면 3D 요청이 늦지 않게)
  if (!conductOn && evSec.getBoundingClientRect().top < innerHeight * 1.2) conductOn = true;
  if (!conductOn) return;
  const vh = innerHeight;
  const st = HEAVY.map((H) => {
    const r = H.el.getBoundingClientRect();
    const vis = r.bottom > 0 && r.top < vh;
    const dist = vis ? 0 : r.top >= vh ? (r.top - vh) / vh : -r.bottom / vh;
    return { H, vis, dist, center: r.top <= vh / 2 && r.bottom >= vh / 2 };
  });
  const target = (st.find((x) => x.center) || st.filter((x) => x.dist <= x.H.lead).sort((a, b) => a.dist - b.dist)[0])?.H;
  for (const x of st) if (x.H.on && x.H !== target && !x.vis) { x.H.on = false; x.H.drop(); }
  if (target && !target.on && !st.some((x) => x.H.on && x.H !== target)) { target.on = true; target.load(); }
}
addEventListener('scroll', () => { if (!conductQ) conductQ = requestAnimationFrame(conduct); }, { passive: true });
addEventListener('resize', () => { if (!conductQ) conductQ = requestAnimationFrame(conduct); });
// 스크롤이 멈춰 있어도 비우기·불러오기가 끝나게 가끔 다시 본다(가벼움: 사각형 세 개)
setInterval(() => { if (!conductQ && !document.hidden) conductQ = requestAnimationFrame(conduct); }, 700);
const idle = (f, t) => (window.requestIdleCallback || ((g) => setTimeout(g, 200)))(f, { timeout: t });
addEventListener('load', () => {
  setTimeout(() => { conductOn = true; conduct(); }, 2400);
  setTimeout(() => idle(() => getTino().catch(() => {}), 4000), 3200);
}, { once: true });

Motion.refresh();
