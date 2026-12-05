// 첫 로딩 화면이 걷히기까지 걸린 시간과 그 사이 오류  node loadtime.mjs <URL>
import fs from 'node:fs';
import { launchChrome } from '../../scripts/lib/capture.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const c = await launchChrome(1440, 900); const errs = [];
try {
  const t = await (await fetch(`http://127.0.0.1:${c.port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const pend = {};
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (x) => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
  await send('Page.enable'); await send('Runtime.enable');
  const t0 = Date.now(); await send('Page.navigate', { url: process.argv[2] });
  await sleep(700); const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 70 }); fs.mkdirSync('out/load', { recursive: true }); fs.writeFileSync('out/load/loader.jpg', Buffer.from(s.result.data, 'base64'));
  for (let i = 0; i < 150; i++) { if (await ev(`!document.documentElement.classList.contains('ld-on')`)) break; await sleep(100); }
  console.log('loader gone after', Date.now() - t0, 'ms');
  await sleep(1500); const s2 = await send('Page.captureScreenshot', { format: 'jpeg', quality: 70 }); fs.writeFileSync('out/load/after.jpg', Buffer.from(s2.result.data, 'base64'));
  console.log(await ev(`JSON.stringify({ fg: document.querySelector('.fg-pin').className, tino: !!document.querySelector('.tino-canvas'), ev: document.querySelector('#ev iframe').getAttribute('src')?.slice(0, 40), hero: document.querySelector('[data-hero]').className })`), errs.slice(0, 5));
} finally { try { c.proc.kill(); } catch {} process.exit(0); }
