// 숨길 덱 판(#more)에 내려가 실제 3D 가 그려지는지 찍는다  node moreshot.mjs <URL>
import fs from 'node:fs';
import { launchChrome } from '../../scripts/lib/capture.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const c = await launchChrome(1440, 900);
try {
  const t = await (await fetch(`http://127.0.0.1:${c.port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const pend = {};
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (x) => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url: process.argv[2] }); await sleep(5000);
  fs.mkdirSync('out/load', { recursive: true });
  for (const p of [0.05, 0.5]) {
    await ev(`(() => { const s = document.querySelector('#more'); scrollTo({ top: s.getBoundingClientRect().top + scrollY + (s.offsetHeight - innerHeight) * ${p}, behavior: 'instant' }); })()`);
    await sleep(2500);
    const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 70 }); fs.writeFileSync(`out/load/more${p * 100}.jpg`, Buffer.from(s.result.data, 'base64'));
    console.log(p, await ev(`document.querySelector('.reel-stage iframe').className`));
  }
} finally { try { c.proc.kill(); } catch {} process.exit(0); }
