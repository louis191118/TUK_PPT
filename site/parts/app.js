// Claude Code 데스크탑 앱 재현 창. 실제 HTML로 돈다(이미지·영상 아님). 대본: work/copy.md v7 「③ 사용법」 챕터 1~4
// mount(el, opts) → { show(i), play, stop, destroy, chapters, root }
// 창 하나를 챕터마다 다시 쓴다: show(i) 는 그 챕터 장면만 처음부터 되풀이한다.
// 창은 기준 크기(opts.width × opts.height)로 그린 뒤 상자 너비에 맞춰 통째로 축소한다.
// 사용자가 입력하는 말풍선과 명령 줄에는 「복사하기」 버튼이 붙는다(창 안에서 이 버튼만 누를 수 있다).
// 창 상태: .pa-win[data-ch] = 티노가 읽는 분위기 0~3(0 인사 · 1 입력 · 2 결정 카드 · 3 브라우저), [data-step] = 지금 챕터 번호
import { css, h, esc, sleep, watch, fit, RM, revealOf, DECK_SRC } from './util.js';

const REPO = 'https://github.com/louis191118/TUK_PPT';
const KIT = '~/.claude/skills/tuk-ppt';

/* 창 틀 문구 — 바꿀 때는 여기만 (대본은 아래 SCRIPT) */
export const TEXT = {
  title: '발표 덱 만들기', folder: 'esg-발표', placeholder: 'Claude에게 부탁하기',
  label: 'Claude 데스크탑 앱에서 TUK_PPT를 설치하고 덱을 만들고 배포하는 재현 화면',
  modes: ['Chat', 'Cowork', 'Code'], newSession: '새 세션', search: '검색', scheduled: '예약 작업',
  today: '오늘', sessions: ['기획서 요약', '데이터 정리'], skillsLabel: '스킬', skill: 'tuk-ppt', skills: ['pdf', 'docx'],
  me: '내 작업 공간', permission: '편집 자동 허용', model: 'Opus', thinking: '생각 중',
  recommended: '(추천)', own: '직접 입력', deckTitle: 'TUK_PPT 예시 덱',
  copy: '복사하기', copied: '복사했어요',
  auth: { h: 'Vercel CLI 로그인', p: '가입하거나 로그인한 뒤, 이 기기의 요청을 승인해 주세요.', btn: '승인', done: '승인했어요' },
};

/* 챕터 4개: 설치 · 주제 입력 · 수정 · 배포. mood = 티노 분위기(0~3) */
export const SCRIPT = [
  { t: 'chapter', i: 0, label: '설치', mood: 0 },
  { t: 'user', text: `이 저장소를 내 Claude Code 스킬로 설치해 줘: ${REPO}` },
  { t: 'think', ms: 600 },
  { t: 'tool', name: 'Bash', arg: `git clone ${REPO}.git ${KIT}`, ms: 1200 },
  { t: 'tool', name: 'Bash', arg: `node ${KIT}/scripts/deck.mjs doctor`, ms: 1000, out: 'Node · Chrome 확인' },
  { t: 'skill' },
  { t: 'say', html: '설치했어요. Node와 Chrome도 확인했어요. <code>/tuk-ppt</code>로 시작하면 돼요.' },
  { t: 'wait', ms: 3200 },

  { t: 'chapter', i: 1, label: '주제 입력', mood: 1 },
  { t: 'user', text: '/tuk-ppt init 대학 ESG 강의 팀 과제, 10분, 길찾기 탄소 비교 앱 아이디어' },
  { t: 'ask', q: '이미 있는 기획서·보고서·데이터가 있나요?', options: ['있음(파일 경로)', '없음, 조사로 시작'], hover: [1], pick: 0 },
  { t: 'user', text: '~/esg-발표/기획서.pdf', sm: true },
  { t: 'tool', name: 'Read', arg: '~/esg-발표/기획서.pdf', ms: 900, copy: false },
  { t: 'say', html: '기획서를 끝까지 읽었어요. 기획서에 있는 건 다시 묻지 않을게요.' },
  { t: 'ask', q: '발표 시간은? 넘으면 감점인가요?', options: ['10분 엄격', '대략'], pick: 0 },
  { t: 'say', html: '<code>deck/</code> 폴더를 만들었어요. 다음은 조사예요.' },
  { t: 'user', text: '/tuk-ppt research', sm: true },
  { t: 'agents', items: ['researcher', 'researcher', 'researcher', 'fact-checker'], ms: 1600 },
  { t: 'say', html: '기획서에 없는 숫자만 찾아 출처를 붙였어요.' },
  { t: 'mood', m: 2 },
  { t: 'user', text: '/tuk-ppt outline', sm: true },
  { t: 'say', html: '장마다 설명 목적을 정리했어요. 이 흐름으로 갈까요?' },
  { t: 'ask', options: ['승인', '고칠 장 지목'], pick: 0 },
  { t: 'user', text: '/tuk-ppt assets', sm: true },
  { t: 'ask', q: '장마다 쓸 사진·지도 후보예요.', options: ['추천 후보', '다른 후보'], hover: [1], pick: 0 },
  { t: 'user', text: '/tuk-ppt design', sm: true },
  { t: 'ask', q: '대표 장 1장이에요. 이 방향으로 전체를 만들까요?', options: ['승인', '색·글꼴 바꾸기'], pick: 0 },
  { t: 'mood', m: 1 },
  { t: 'user', text: '/tuk-ppt build', sm: true },
  { t: 'agents', items: ['slide-builder', 'slide-builder', 'slide-builder', 'scene-builder'], ms: 1500 },
  { t: 'user', text: '/tuk-ppt check', sm: true },
  { t: 'tool', name: 'Bash', arg: `node ${KIT}/scripts/deck.mjs capture --steps`, ms: 1300, out: '오류 0' },
  { t: 'user', text: '미리보기 열어 줘', sm: true },
  { t: 'tool', name: 'Bash', arg: `node ${KIT}/scripts/deck.mjs serve`, ms: 800, out: 'http://127.0.0.1:8800/' },
  { t: 'say', html: '웹 덱은 이 주소에서 볼 수 있어요. <b>F</b>는 전체 화면, <b>S</b>는 발표자 노트예요.' },
  { t: 'ask', q: 'PPT 파일(.pptx)로도 만들까요? 움직임은 같고, 글자는 그림이라 PPT에서 고칠 수 없어요.', options: ['만든다', '안 만든다'], pick: 0 },
  { t: 'tool', name: 'Bash', arg: `node ${KIT}/scripts/deck.mjs pptx`, ms: 1300, out: 'deck/pptx/<제목>.pptx', copy: false },
  { t: 'mood', m: 3 },
  { t: 'deck', slide: 1, url: ['127.0.0.1:8800', '/'], ms: 6000 },

  { t: 'chapter', i: 2, label: '수정', mood: 1 },
  { t: 'user', text: '/tuk-ppt 비교 장 막대를 더 굵게 고쳐 줘' },
  { t: 'tool', name: 'Agent', arg: 'slide-builder compare', ms: 1300, copy: false },
  { t: 'tool', name: 'Bash', arg: `node ${KIT}/scripts/deck.mjs lint`, ms: 700 },
  { t: 'say', html: '비교 장만 다시 만들었어요. 다른 장은 그대로예요.' },
  { t: 'user', text: '/tuk-ppt 강조색을 파란색으로 바꿔 줘' },
  { t: 'tool', name: 'Edit', arg: 'deck/web/css/theme.css  --c-accent', ms: 900, copy: false },
  { t: 'say', html: '테마 파일 하나만 바꿨어요. 모든 장에 같이 적용돼요.' },
  { t: 'mood', m: 2 },
  { t: 'user', text: '/tuk-ppt review', sm: true },
  { t: 'tool', name: 'Agent', arg: 'reviewer', ms: 1400, copy: false },
  { t: 'ask', q: '평가 개선안을 어떻게 반영할까요?', options: ['전부 반영', '골라서'], hover: [1], pick: 0 },
  { t: 'say', html: '반영할 장을 다시 만들게요.' },
  { t: 'wait', ms: 2400 },

  { t: 'chapter', i: 3, label: '배포', mood: 1 },
  { t: 'user', text: 'deck/web 폴더를 Vercel에 배포해 줘' },
  { t: 'tool', name: 'Bash', arg: 'npx vercel whoami', ms: 900, out: '로그인 안 됨', bad: true },
  { t: 'say', html: 'Vercel에 로그인되어 있지 않아요. 로그인 창을 열게요. 가입과 로그인은 직접 해 주세요.' },
  { t: 'mood', m: 3 },
  { t: 'login', arg: 'npx vercel login', url: ['vercel.com', '/login'] },
  { t: 'mood', m: 1 },
  { t: 'say', html: '로그인됐어요. 첫 배포 질문은 기본값으로 넘길게요.' },
  { t: 'tool', name: 'Bash', arg: 'npx vercel deploy deck/web --prod --yes', ms: 1700, out: 'Production: https://프로젝트이름.vercel.app' },
  { t: 'say', html: '배포했어요. 고친 뒤에는 같은 부탁을 한 번 더 하면 돼요.' },
  { t: 'mood', m: 3 },
  { t: 'deck', slide: 1, url: ['프로젝트이름.vercel.app', '/'], ms: 6000 },
];
export const CHAPTERS = SCRIPT.filter((s) => s.t === 'chapter').map((s) => s.label);

/* 복사: navigator.clipboard → 안 되면 textarea */
export async function copyText(text) {
  try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; } } catch { /* 아래로 */ }
  const ta = document.createElement('textarea');
  ta.value = text; ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
  document.body.append(ta); ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove();
  return ok;
}
/** 버튼을 누르면 text 를 복사하고 라벨을 1.5초간 바꾼다 */
export async function copyWithLabel(btn, text, label = TEXT.copy, done = TEXT.copied) {
  await copyText(text);
  btn.textContent = done; btn.classList.add('ok');
  clearTimeout(btn._t);
  btn._t = setTimeout(() => { btn.textContent = label; btn.classList.remove('ok'); }, 1500);
}

const I = {
  plus: '<svg viewBox="0 0 16 16"><path d="M8 3v10M3 8h10"/></svg>',
  side: '<svg viewBox="0 0 16 16"><rect x="1.5" y="2.5" width="13" height="11" rx="2"/><path d="M6 2.5v11"/></svg>',
  up: '<svg viewBox="0 0 16 16"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5"/></svg>',
  clock: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/><path d="M8 4.5V8l2.5 1.5"/></svg>',
  bolt: '<svg viewBox="0 0 16 16"><path d="M9 1.5 3.5 9H8l-1 5.5L12.5 7H8z"/></svg>',
  chev: '<svg viewBox="0 0 16 16"><path d="m6 4 4 4-4 4"/></svg>',
  dir: '<svg viewBox="0 0 16 16"><path d="M1.75 3.5h4.1l1.4 1.5h7a.75.75 0 0 1 .75.75v6.5a.75.75 0 0 1-.75.75H1.75a.75.75 0 0 1-.75-.75v-8a.75.75 0 0 1 .75-.75z"/></svg>',
  search: '<svg viewBox="0 0 16 16"><circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 3 3"/></svg>',
  lock: '<svg viewBox="0 0 16 16"><rect x="3.5" y="7" width="9" height="6.5" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg>',
};
const CURSOR = '<svg viewBox="0 0 20 24" width="20" height="24"><path d="M2 1.5v17.2l4.6-4.3 2.9 6.9 3.1-1.3-2.9-6.8h6.4z" fill="#191F28" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>';

function markup(o) {
  const T = o.text;
  return `
<div class="pa-box" style="width:${o.width}px;height:${o.height}px">
<div class="pa-win lay-${o.layout}" role="group" aria-label="${esc(T.label)}">
  <aside class="pa-side" aria-hidden="true">
    <div class="pa-lights"><i></i><i></i><i></i><span class="pa-ico">${I.side}</span></div>
    <div class="pa-new"><span class="pa-ico">${I.plus}</span>${esc(T.newSession)}</div>
    <p class="pa-row"><span class="pa-ico">${I.search}</span>${esc(T.search)}</p>
    <p class="pa-row"><span class="pa-ico">${I.clock}</span>${esc(T.scheduled)}</p>
    <p class="pa-lbl">${esc(T.today)}</p>
    <p class="pa-sess on"><i class="pa-st run"></i><span>${esc(T.title)}</span></p>
    ${T.sessions.map((x) => `<p class="pa-sess"><i class="pa-st"></i><span>${esc(x)}</span></p>`).join('')}
    <p class="pa-lbl">${esc(T.skillsLabel)}</p>
    <p class="pa-skill tuk"><i></i>${esc(T.skill)}</p>
    ${T.skills.map((x) => `<p class="pa-skill"><i class="on"></i>${esc(x)}</p>`).join('')}
    <div class="pa-me"><span class="pa-av">${esc(T.me.slice(0, 1))}</span><span>${esc(T.me)}</span><span class="pa-ico">${I.chev}</span></div>
  </aside>
  <div class="pa-main">
    <header class="pa-head" aria-hidden="true">
      <div class="pa-mode">${T.modes.map((m, i) => `<span${i === T.modes.length - 1 ? ' class="on"' : ''}>${esc(m)}</span>`).join('')}</div>
      <p class="pa-title">${esc(T.title)}</p>
      <span class="pa-chip"><span class="pa-ico">${I.dir}</span>${esc(T.folder)}</span>
    </header>
    <div class="pa-scroll"><div class="pa-feed"></div></div>
    <div class="pa-inbox" aria-hidden="true">
      <div class="pa-input">
        <div class="pa-typed"><span class="pa-txt"></span><i class="pa-caret"></i><span class="pa-ph">${esc(T.placeholder)}</span></div>
        <div class="pa-tools">
          <span class="pa-btn">${I.plus}</span>
          <span class="pa-pill"><span class="pa-ico">${I.bolt}</span>${esc(T.permission)}</span>
          <span class="pa-model">${esc(T.model)}<span class="pa-ico">${I.chev}</span></span>
          <span class="pa-send">${I.up}</span>
        </div>
      </div>
    </div>
  </div>
</div>
${o.layout === 'float' ? `<div class="pa-browser" aria-hidden="true">
  <div class="pa-bbar"><span class="pa-lights"><i></i><i></i><i></i></span><span class="pa-url"><span class="pa-ico">${I.lock}</span><span class="pa-host"></span><b class="pa-path"></b></span></div>
  <div class="pa-stage"><img class="pa-poster" alt="" decoding="async" loading="lazy" src="${esc(o.deckPoster)}">
    <div class="pa-auth"><p class="pa-auth-h">${esc(T.auth.h)}</p><p class="pa-auth-p">${esc(T.auth.p)}</p><span class="pa-auth-btn">${esc(T.auth.btn)}</span></div>
  </div>
</div>` : ''}
<div class="pa-cursor">${CURSOR}<i></i></div>
</div>`;
}

export function mount(el, opts = {}) {
  const o = {
    layout: 'float', // 'float'(브라우저 창이 창 위에 떠오름) | 'inline'(대화 안 미리보기)
    sidebar: true,   // false면 사이드바 없이 대화만 (좁은 화면)
    width: 1200, height: 760,
    script: SCRIPT, loop: true, autoplay: true, speed: 1,
    text: TEXT, // 창 틀 문구 덮어쓰기: { ...TEXT, title: '…' }
    chapter: 0,  // 처음 보여 줄 챕터
    deckSrc: DECK_SRC, css: true, onChapter: null, // (i, label) => {}
    deckPoster: new URL('../img/scene3d.jpg', import.meta.url).href, // 덱 iframe 이 준비되기 전·꺼진 동안 보이는 정지 그림
    ...opts,
  };
  if (!o.sidebar && !opts.width) o.width = 900;
  if (o.css) css('./app.css', import.meta.url);
  el.classList.add('pa');
  el.style.setProperty('--ar', `${o.width} / ${o.height}`);
  el.innerHTML = markup(o);
  const B = el.firstElementChild, W = B.querySelector('.pa-win');
  W.classList.toggle('no-side', !o.sidebar);
  const q = (s) => B.querySelector(s);
  const feed = q('.pa-feed'), scroller = q('.pa-scroll'), txt = q('.pa-txt'), input = q('.pa-input'), cursor = q('.pa-cursor');
  const offs = [fit(el, o.width, (k) => { B.style.transform = `scale(${k})`; })];

  /* 챕터 구간: [시작 index, 끝 index) */
  const CH = [];
  o.script.forEach((s, k) => { if (s.t === 'chapter') { if (CH.length) CH[CH.length - 1].end = k; CH.push({ ...s, start: k, end: o.script.length }); } });
  CH.forEach((c) => { c.needsDeck = o.script.slice(c.start, c.end).some((s) => s.t === 'deck'); });
  let chapter = Math.max(0, Math.min(CH.length - 1, o.chapter | 0));

  let run = 0, vis = false, deckIfr = null, R = null;
  const S = (ms) => sleep(RM ? 0 : ms / o.speed);
  const alive = (r) => r === run && vis && !document.hidden;

  const follow = () => requestAnimationFrame(() => scroller.scrollTo({ top: scroller.scrollHeight, behavior: RM ? 'auto' : 'smooth' }));
  const add = (html, cls) => {
    const d = h(`<div class="pa-m ${cls}">${html}</div>`);
    feed.append(d);
    while (feed.children.length > 18) feed.firstElementChild.remove();
    follow();
    return d;
  };
  const cpBtn = (text) => `<button type="button" class="pa-cp" data-copy="${esc(text)}">${esc(o.text.copy)}</button>`;
  const say = (type, text) => el.dispatchEvent(new CustomEvent('app:input', { bubbles: true, detail: { type, text } }));

  /* 창 안 복사 버튼: 창은 pointer-events 를 받지 않고 이 버튼만 받는다 */
  const onClick = (e) => {
    const b = e.target.closest('.pa-cp');
    if (!b || !el.contains(b)) return;
    e.preventDefault(); e.stopPropagation();
    copyWithLabel(b, b.dataset.copy, o.text.copy, o.text.copied);
  };
  el.addEventListener('click', onClick);

  /* 커서: 기준 좌표 */
  const at = (node, dx, dy) => {
    const a = B.getBoundingClientRect(), b = node.getBoundingClientRect(), s = a.width / o.width || 1;
    return [(b.left - a.left + b.width * dx) / s, (b.top - a.top + b.height * dy) / s];
  };
  const moveTo = async (node, r, dx = 0.3, dy = 0.55, ms = 600) => {
    const [x, y] = at(node, dx, dy);
    cursor.classList.add('on');
    cursor.style.transitionDuration = `${ms}ms, 350ms`;
    cursor.style.transform = `translate(${x}px, ${y}px)`;
    await S(ms + 60);
    return alive(r);
  };
  const click = async () => { cursor.classList.remove('down'); void cursor.offsetWidth; cursor.classList.add('down'); await S(200); };

  const typeIn = async (text, r) => {
    input.classList.add('focus', 'has');
    for (let i = 1; i <= text.length; i++) {
      if (!alive(r)) return false;
      txt.textContent = text.slice(0, i); txt.scrollLeft = 1e6;
      await S(text[i - 1] === ' ' ? 40 : 14 + Math.random() * 22);
    }
    await S(240);
    input.classList.add('push'); await S(160);
    input.classList.remove('push', 'has', 'focus'); txt.textContent = '';
    return alive(r);
  };
  const fmtUser = (t) => esc(t).replace(/^(\/[\w-]+(?: (?:init|research|outline|assets|design|build|check|review|scene|status))?)/, '<code>$1</code>').replace(/(https?:\/\/\S+)/, '<u>$1</u>');

  /* 브라우저 창 */
  const host = q('.pa-host'), path = q('.pa-path');
  const setUrl = (u) => { if (host && u) { host.textContent = u[0]; path.textContent = u[1]; } };
  const stageOf = () => q('.pa-browser .pa-stage') || feed.querySelector('.pa-inl .pa-stage');
  const ensureDeck = (stage) => {
    if (!stage) return;
    if (!deckIfr) {
      const f = deckIfr = h(`<iframe tabindex="-1" aria-hidden="true" title="${esc(o.text.deckTitle)}"></iframe>`);
      f.addEventListener('load', () => revealOf(f).then((r) => { if (deckIfr === f) { R = r; f.classList.add('on'); } }).catch(() => {}));
      f.src = `${o.deckSrc}#/1`;
    }
    if (deckIfr.parentNode !== stage) stage.prepend(deckIfr);
    const k = stage.offsetWidth / 1920; if (k) deckIfr.style.transform = `scale(${k})`;
  };
  const dropDeck = () => { if (deckIfr) { deckIfr.src = 'about:blank'; deckIfr.remove(); deckIfr = null; R = null; } };

  const STEP = {
    async chapter(s) {
      W.dataset.ch = s.mood ?? s.i; W.dataset.step = s.i;
      if (CH[s.i]?.needsDeck) ensureDeck(stageOf());
      o.onChapter?.(s.i, s.label);
      el.dispatchEvent(new CustomEvent('app:step', { bubbles: true, detail: { i: s.i, label: s.label } }));
    },
    async mood(s) { W.dataset.ch = s.m; },
    async user(s, r) {
      say('user', s.text);
      if (!await typeIn(s.text, r)) return;
      add(`<span class="pa-ut">${fmtUser(s.text)}</span>${cpBtn(s.text)}`, `pa-user${s.sm ? ' pa-sm' : ''}`);
      await S(380);
    },
    async think(s) { const d = add(`<span>${esc(o.text.thinking)}</span>`, 'pa-think'); await S(s.ms); d.remove(); },
    async say(s) { add(s.html, 'pa-say'); await S(700); },
    async wait(s) { await S(s.ms); },
    async skill() { W.classList.add('has-skill'); },
    async tool(s, r) {
      const cp = s.copy !== false && s.name === 'Bash';
      if (cp) say('tool', s.arg);
      const row = add(`<span class="pa-ts"><i></i></span><b>${esc(s.name)}</b><span class="pa-ta">${esc(s.arg)}</span>${cp ? cpBtn(s.arg) : ''}${s.out ? `<span class="pa-out">${esc(s.out)}</span>` : ''}`, `pa-tool${s.bad ? ' bad' : ''}`);
      await S(s.ms); if (!alive(r)) return;
      row.classList.add('ok'); await S(s.out ? 420 : 160);
    },
    async agents(s, r) {
      const box = add(s.items.map((it) => `<div class="pa-tool"><span class="pa-ts"><i></i></span><b>Agent</b><span class="pa-ta">${esc(it)}</span></div>`).join(''), 'pa-agents');
      const rows = [...box.children];
      rows.forEach((row, i) => setTimeout(() => alive(r) && row.classList.add('ok'), RM ? 0 : (s.ms * (0.45 + 0.55 * ((i * 3) % rows.length) / rows.length)) / o.speed));
      await S(s.ms + 250);
      if (alive(r)) { rows.forEach((x) => x.classList.add('ok')); box.classList.add('done'); }
      await S(250);
    },
    async ask(s, r) {
      const card = add(`${s.q ? `<p class="pa-qh">${esc(s.q)}</p>` : ''}<ol class="pa-opts">${s.options.map((l, i) =>
        `<li><b>${esc(l)}${i === 0 ? ` <em>${esc(o.text.recommended)}</em>` : ''}</b></li>`).join('')}<li class="own"><b>${esc(o.text.own)}</b></li></ol>`, `pa-ask${s.q ? '' : ' bare'}`);
      W.classList.add('asking');
      const lis = [...card.querySelectorAll('li')];
      await S(700); if (!alive(r)) return;
      for (const i of s.hover || []) { if (!await moveTo(lis[i], r, 0.4, 0.5)) return; lis.forEach((x) => x.classList.toggle('hov', x === lis[i])); await S(320); }
      if (!await moveTo(lis[s.pick], r, 0.28, 0.5, 480)) return;
      lis.forEach((x) => x.classList.toggle('hov', x === lis[s.pick]));
      await S(160); await click();
      lis[s.pick].classList.add('pick'); card.classList.add('answered');
      W.classList.remove('asking');
      await S(550);
      cursor.classList.remove('on');
      follow();
      await S(250);
    },
    /* 로그인: 명령 줄이 도는 동안 브라우저에 승인 화면이 뜨고, 사용자가 승인을 누르면 끝난다 */
    async login(s, r) {
      say('tool', s.arg);
      const row = add(`<span class="pa-ts"><i></i></span><b>Bash</b><span class="pa-ta">${esc(s.arg)}</span>${cpBtn(s.arg)}<span class="pa-out wait">브라우저에서 승인을 기다리는 중</span>`, 'pa-tool');
      await S(700); if (!alive(r)) return;
      setUrl(s.url); B.classList.add('auth-on', 'deck-on');
      await S(1500); if (!alive(r)) return;
      const btn = q('.pa-auth-btn');
      if (!await moveTo(btn, r, 0.5, 0.55, 700)) return;
      await S(200); await click();
      btn.textContent = o.text.auth.done; btn.classList.add('ok');
      await S(900); if (!alive(r)) return;
      cursor.classList.remove('on');
      B.classList.remove('deck-on');
      await S(450);
      B.classList.remove('auth-on'); btn.textContent = o.text.auth.btn; btn.classList.remove('ok');
      row.querySelector('.pa-out').textContent = '로그인됨'; row.querySelector('.pa-out').classList.remove('wait');
      row.classList.add('ok'); await S(400);
    },
    async deck(s, r) {
      if (o.layout === 'inline') add('<div class="pa-inl"><div class="pa-stage"></div></div>', 'pa-preview');
      setUrl(s.url);
      ensureDeck(stageOf());
      const t0 = performance.now();
      while (!R && performance.now() - t0 < 8000) { await S(150); if (!alive(r)) return; }
      if (R) R.slide(s.slide, 0, -1);
      B.classList.add('deck-on');
      follow();
      await S(900);
      if (R) { R.nextFragment(); await S(1700); R.nextFragment(); }
      await S(Math.max(0, s.ms - 2600));
    },
  };

  const reset = () => {
    feed.innerHTML = ''; txt.textContent = ''; input.className = 'pa-input';
    W.classList.remove('has-skill', 'asking'); B.classList.remove('deck-on', 'auth-on'); cursor.classList.remove('on');
    // 설치가 끝난 뒤 챕터는 스킬이 이미 들어 있는 상태
    if (chapter > 0) W.classList.add('has-skill');
  };

  /* 움직임 줄이기: 그 챕터의 마지막 장면을 정지 화면으로 */
  async function still() {
    const r = ++run; reset(); vis = true;
    const c = CH[chapter];
    for (let k = c.start; k < c.end; k++) { const s = o.script[k]; if (s.t !== 'wait' && s.t !== 'login') await STEP[s.t]?.(s, r); }
  }
  async function play() {
    if (RM) return still();
    const r = ++run;
    reset();
    for (;;) {
      const c = CH[chapter];
      if (!c.needsDeck) dropDeck();
      for (let k = c.start; k < c.end; k++) { if (!alive(r)) return; await STEP[o.script[k].t]?.(o.script[k], r); }
      if (!alive(r) || !o.loop) return;
      await S(1200); if (!alive(r)) return;
      B.classList.add('fade'); await S(600); if (!alive(r)) return;
      reset(); B.classList.remove('fade'); await S(350);
    }
  }
  const stop = () => { run++; dropDeck(); };
  /** 챕터 i 장면을 처음부터 (같은 챕터면 그대로 둔다, force 면 다시) */
  const show = (i, force) => {
    i = Math.max(0, Math.min(CH.length - 1, i | 0));
    if (i === chapter && !force && W.dataset.step === String(i)) return;
    chapter = i;
    if (vis) play();
  };

  if (o.autoplay) offs.push(watch(el, (v) => { const was = vis; vis = v; if (v && !was) play(); if (!v) stop(); }, 0.35));
  const onVis = () => { if (document.hidden) stop(); else if (vis) play(); };
  document.addEventListener('visibilitychange', onVis);

  return {
    root: el, chapters: CHAPTERS, show,
    get chapter() { return chapter; },
    play: () => { vis = true; play(); }, stop,
    destroy() { stop(); offs.forEach((f) => f()); el.removeEventListener('click', onClick); document.removeEventListener('visibilitychange', onVis); el.innerHTML = ''; el.classList.remove('pa'); },
  };
}
