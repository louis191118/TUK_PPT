// 빠른 스크롤 재현: pin 구간(ev·숨길)을 크게 휙 넘긴 뒤 멈추고, 100ms 간격으로 찍어 끊김·반쯤 그려진 장면·안착 단계를 본다
// node fast.mjs <URL> <출력 폴더> [1440x900]
import fs from 'node:fs';
import { launchChrome } from '../../scripts/lib/capture.mjs';
const [url, out, size = '1440x900'] = process.argv.slice(2);
const [W, H] = size.split('x').map(Number);
fs.mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const c = await launchChrome(W, H); const errs = []; const log = [];
try {
  const t = await (await fetch(`http://127.0.0.1:${c.port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const pend = {};
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; }
    if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push(m.params.args.map((a) => a.value ?? a.description).join(' ')); };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (x) => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url }); await sleep(4500);
  let n = 0;
  const shot = async (tag) => { const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 60 });
    fs.writeFileSync(`${out}/${String(n++).padStart(3, '0')}-${tag}.jpg`, Buffer.from(s.result.data, 'base64')); };
  // 지금 상태: ev(덮임·준비·막대 단계·기대 단계), 숨길(live·포스터 단계·기대 단계)
  const STATE = `(() => { const q = (s) => document.querySelector(s); const pe = q('.pe');
    const span = (el) => { const r = el.getBoundingClientRect(); return Math.max(0, Math.min(1, -r.top / (r.height - innerHeight))); };
    const lis = [...document.querySelectorAll('.pe-rail li')]; const ps = [...document.querySelectorAll('.reel-stage .poster')];
    return { y: scrollY, ev: { cover: pe.classList.contains('cover'), ready: pe.classList.contains('ready'), rail: lis.findIndex((l) => l.classList.contains('on')), want: Math.min(8, Math.floor(span(q('#examples')) * 9)) },
      more: { live: !!q('.reel-stage iframe.on'), poster: ps.findIndex((p) => p.classList.contains('on')), want: Math.min(5, Math.floor(span(q('#more')) * 6)) } }; })()`;
  const top = (s) => ev(`Math.round(document.querySelector('${s}').getBoundingClientRect().top + scrollY)`);
  const spanOf = (s) => ev(`document.querySelector('${s}').offsetHeight - innerHeight`);
  const evTop = await top('#examples'), evSpan = await spanOf('#examples'), moTop = await top('#more'), moSpan = await spanOf('#more');
  // 화면 안에서 rAF 로 dur 동안 from → to (사용자 휠처럼 1:1, 프레임마다 큰 이동)
  const fling = (from, to, dur) => ev(`new Promise((res) => { const t0 = performance.now(); const f = (now) => { const k = Math.min(1, (now - t0) / ${dur}); scrollTo(0, ${from} + (${to} - ${from}) * k); if (k < 1) requestAnimationFrame(f); else res(1); }; requestAnimationFrame(f); })`);
  const burst = async (tag, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { await shot(tag); await sleep(100); } };
  const note = async (tag) => { const s = await ev(STATE); log.push({ tag, ...s }); return s; };

  // 1) ev: 첫 단계에 머물러 live 로 만든 뒤 → 0.8초 만에 단계 1 → 7 로 휙 → 멈춤
  await ev(`scrollTo(0, ${evTop + 20})`); await sleep(9000); await note('ev-live');
  await shot('ev-before');
  const p1 = fling(evTop + 20, evTop + Math.round(evSpan * 0.82), 800);
  await burst('ev-fling', 900); await p1; await note('ev-stop');
  await burst('ev-settle', 2200); await note('ev-settled');
  // 2) ev 에서 숨길로 빠르게 넘어가 숨길 첫 단계에 멈춤 → 숨길이 live 가 될 때까지
  const p2 = fling(evTop + Math.round(evSpan * 0.82), moTop + 20, 600); await burst('to-more', 700); await p2;
  await sleep(9000); await note('more-live'); await shot('more-before');
  // 3) 숨길: 0.6초 만에 단계 0 → 4 로 휙 → 멈춤
  const p3 = fling(moTop + 20, moTop + Math.round(moSpan * 0.75), 600);
  await burst('more-fling', 700); await p3; await note('more-stop');
  await burst('more-settle', 2000); await note('more-settled');
  // 4) 느린 스크롤: 한 단계만 천천히(1.2초) → live 가 그대로 이어지는지
  const p4 = fling(moTop + Math.round(moSpan * 0.75), moTop + Math.round(moSpan * 0.92), 1200);
  await burst('more-slow', 1300); await p4; await note('more-slow-stop'); await sleep(1500); await note('more-slow-settled'); await shot('more-slow-end');
  console.log(JSON.stringify({ shots: n, log, errors: errs }, null, 1));
} finally { c.proc.kill(); }
