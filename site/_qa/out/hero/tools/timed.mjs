// node timed.mjs <URL> <out> <WxH> <ms,ms,...>  — 페이지를 연 뒤 지정 시각(ms)마다 찍는다
import fs from 'node:fs';
import { launchChrome } from '/Users/seoho/Desktop/GG/TUK_PPT/scripts/lib/capture.mjs';
const [url, out, size = '1440x900', list = '1000'] = process.argv.slice(2);
const [W, H] = size.split('x').map(Number);
fs.mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const c = await launchChrome(W, H); const errs = [];
try {
  const t = await (await fetch(`http://127.0.0.1:${c.port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const pend = {};
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push(m.params.args.map((a) => a.value || a.description).join(' ')); };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send('Page.enable'); await send('Runtime.enable'); if (process.env.RM) await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await send('Page.navigate', { url });
  const t0 = Date.now(); let n = 0;
  for (const p of list.split(',')) {
    const ms = +p; await sleep(Math.max(0, ms - (Date.now() - t0)));
    const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 });
    fs.writeFileSync(`${out}/${String(n++).padStart(2, '0')}-${ms}.jpg`, Buffer.from(s.result.data, 'base64'));
  }
  console.log(JSON.stringify({ shots: n, errors: errs }));
} finally { c.proc.kill(); }
