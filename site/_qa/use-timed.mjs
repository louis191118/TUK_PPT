// ③ 한 챕터를 열고 지정 시각(ms)마다 찍는다: node use-timed.mjs <URL> <out> <WxH> <챕터> <ms,ms,...>
import fs from 'node:fs';
import { launchChrome } from '../../scripts/lib/capture.mjs';
const [url, out, size, ch, list] = process.argv.slice(2);
const [W, H] = size.split('x').map(Number);
fs.mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const c = await launchChrome(W, H); const errs = [];
try {
  const t = await (await fetch(`http://127.0.0.1:${c.port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const pend = {};
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (x) => (await send('Runtime.evaluate', { expression: x, returnByValue: true })).result?.result?.value;
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url }); await sleep(4000);
  await ev(`(() => { const el = document.querySelector('#use'); const top = el.getBoundingClientRect().top + scrollY; const span = el.offsetHeight - innerHeight; scrollTo({ top: Math.round(top + span * ((${ch} + 0.5) / 4)), behavior: 'instant' }); })()`);
  const t0 = Date.now(); let n = 0;
  for (const p of list.split(',')) { await sleep(Math.max(0, +p - (Date.now() - t0))); const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 75 }); fs.writeFileSync(`${out}/ch${ch}-${String(n++).padStart(2, '0')}-${p}.jpg`, Buffer.from(s.result.data, 'base64')); }
  console.log(JSON.stringify({ n, errors: errs }));
} finally { c.proc.kill(); }
