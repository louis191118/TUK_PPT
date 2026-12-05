import { launchChrome } from '../../../../../scripts/lib/capture.mjs';
const [url, size, expr] = process.argv.slice(2); const [W, H] = size.split('x').map(Number);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const c = await launchChrome(W, H); const errs = [];
try {
  const t = await (await fetch(`http://127.0.0.1:${c.port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const pend = {};
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description); if (m.method === 'Runtime.consoleAPICalled') errs.push('log:' + m.params.args.map((a) => a.value).join(' ')); };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  if (process.env.RM) await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await send('Page.enable'); await send('Runtime.enable'); await send('Page.navigate', { url });
  for (let k = 0; k < 6; k++) { await sleep(1500); const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true }); console.log(k, JSON.stringify(r.result.result.value)); }
  console.log(errs);
} finally { c.proc.kill(); }
