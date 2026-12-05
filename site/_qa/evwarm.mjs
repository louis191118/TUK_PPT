// 사이 장면 → ev 예시 도착 뒤 실제 3D 가 뜰 때까지 걸리는 시간  node evwarm.mjs <URL>
import { launchChrome } from '../../scripts/lib/capture.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const c = await launchChrome(1440, 900);
try {
  const t = await (await fetch(`http://127.0.0.1:${c.port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const pend = {}; const errs = [];
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (x) => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url: process.argv[2] }); await sleep(7000);
  const to = (p) => ev(`(() => { const s = document.querySelector('#forge'); scrollTo({ top: s.getBoundingClientRect().top + scrollY + (s.offsetHeight - innerHeight) * ${p}, behavior: 'instant' }); })()`);
  const st = () => ev(`(() => { const e = document.querySelector('#ev'), f = e.querySelector('iframe'), r = f.getBoundingClientRect(); return JSON.stringify({ cls: e.className, src: (f.getAttribute('src') || '').slice(0, 40), rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] }); })()`);
  await to(0.4); await sleep(6000); console.log('forge 0.4 :', await st());
  await to(0.9); await sleep(4500); console.log('forge 0.9 :', await st());
  console.log('fps@0.9  :', await ev(`new Promise((res) => { const ts = []; let last = performance.now(); const f = () => { const n = performance.now(); ts.push(n - last); last = n; if (ts.length < 60) requestAnimationFrame(f); else { ts.shift(); ts.sort((a, b) => a - b); res('avg ' + (ts.reduce((a, b) => a + b) / ts.length).toFixed(1) + ' p90 ' + ts[53].toFixed(1) + ' max ' + ts[58].toFixed(1)); } }; requestAnimationFrame(f); })`));
  console.log('arrive   :', await ev(`new Promise((res) => { const e = document.querySelector('#ev'); const s = document.querySelector('#examples'); scrollTo({ top: s.getBoundingClientRect().top + scrollY + 40, behavior: 'instant' }); const t0 = performance.now(); const f = () => { if (e.classList.contains('ready')) res('ready after ' + Math.round(performance.now() - t0) + 'ms'); else if (performance.now() - t0 > 12000) res('not ready in 12s: ' + e.className); else requestAnimationFrame(f); }; f(); })`));
  // 도착 0.6초 뒤 화면: 포스터가 아니라 실제 3D 가 떠 있어야 한다
  await sleep(600); { const fs = await import('node:fs'); const sh = await send('Page.captureScreenshot', { format: 'jpeg', quality: 70 }); fs.writeFileSync('out/v6/evarrive.jpg', Buffer.from(sh.result.data, 'base64')); }
  console.log(await st(), errs.slice(0, 5));
} finally { try { c.proc.kill(); } catch {} process.exit(0); }
