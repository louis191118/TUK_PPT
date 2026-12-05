import fs from 'node:fs';
import { launchChrome } from '../../../../../scripts/lib/capture.mjs';
const [url, out] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const c = await launchChrome(800, 600);
try {
  const t = await (await fetch(`http://127.0.0.1:${c.port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const pend = {};
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Page.enable'); await send('Page.navigate', { url }); await sleep(4000);
  const r = await send('Runtime.evaluate', { expression: 'window.FACES', returnByValue: true });
  const arr = r.result.result.value; fs.mkdirSync(out, { recursive: true });
  arr.forEach((d, i) => fs.writeFileSync(`${out}/face-${String(i).padStart(2, '0')}.png`, Buffer.from(d.split(',')[1], 'base64')));
  console.log('faces', arr.length);
} finally { c.proc.kill(); }
