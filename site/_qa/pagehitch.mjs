// 페이지 전체를 위에서 아래까지 일정 속도로 스크롤하며 긴 프레임이 어느 섹션에서 나오는지 본다  node pagehitch.mjs <URL> [초=40] [폭x높이=1440x900] [배율=2]
import { launchChrome } from '../../scripts/lib/capture.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const [url, secs = '40', size = '1440x900', dpr = '2', pause = '0'] = process.argv.slice(2);   // pause=1: 0.7초 내리고 0.4초 멈추기를 되풀이(휠 스크롤처럼)
const [W, H] = size.split('x').map(Number);
const c = await launchChrome(W, H);
try {
  const t = await (await fetch(`http://127.0.0.1:${c.port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const pend = {};
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (x) => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: +dpr, mobile: false });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url }); await sleep(5000);
  await ev(`(() => { window.__lt = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => __lt.push(Math.round(scrollY) + ':' + Math.round(e.duration) + ':' + (e.attribution?.[0]?.containerSrc || e.attribution?.[0]?.containerType || e.name)))).observe({ type: 'longtask', buffered: false });
    const L = []; window.__ev = L; const o = XMLHttpRequest; for (const f of document.querySelectorAll('iframe')) { new MutationObserver(() => L.push(Math.round(scrollY) + ' src=' + (f.getAttribute('src') || '').slice(0, 30))).observe(f, { attributes: true, attributeFilter: ['src'] }); } })()`);
  const r = await ev(`new Promise((res) => { const D = ${secs} * 1000, end = document.documentElement.scrollHeight - innerHeight;
    const secs = [...document.querySelectorAll('main > section, main > div[id]')];
    const where = () => { const m = innerHeight / 2; const s = secs.find((x) => { const r = x.getBoundingClientRect(); return r.top <= m && r.bottom >= m; }); return s ? (s.id || s.className.split(' ')[0]) : '?'; };
    const by = {}; let n = 0, t0 = performance.now(), last = t0;
    const P = ${pause === '1'}; let moved = 0, lastMove = t0;
    const f = () => { const now = performance.now(), dt = now - last; last = now; n++; const ph = (now - t0) % 1100; if (!P || ph < 700) moved += now - lastMove; lastMove = now; const k = moved / D; const w = where();
      const b = (by[w] ||= { n: 0, long: 0, worst: 0, sum: 0 }); b.n++; b.sum += dt; if (dt > 24) { b.long++; (b.at ||= []).push(Math.round(scrollY) + ':' + Math.round(dt)); } b.worst = Math.max(b.worst, Math.round(dt));
      scrollTo(0, Math.min(1, k) * end); if (k < 1) requestAnimationFrame(f); else { for (const v of Object.values(by)) { v.avg = +(v.sum / v.n).toFixed(1); delete v.sum; } res(JSON.stringify({ fps: +(n / (D / 1000)).toFixed(1), by }, null, 0)); } };
    requestAnimationFrame(f); })`);
  console.log(r); console.log('longtasks', await ev('JSON.stringify(__lt)')); console.log('iframes', await ev('JSON.stringify(__ev)'));
} finally { try { c.proc.kill(); } catch {} process.exit(0); }
