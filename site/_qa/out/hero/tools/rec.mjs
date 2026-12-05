// node rec.mjs <URL> <outDir> <WxH> <warmMs> <plan.json>  — 페이지를 열고 warm 후, plan([[ms, js], ...]) 대로 조작하며 화면을 screencast 로 녹화
// 프레임은 outDir/f00000.jpg + frames.txt(ffmpeg concat 목록, 실제 간격 그대로)
import fs from 'node:fs';
import { launchChrome } from '../../../../../scripts/lib/capture.mjs';
const [url, out, size, warm, planFile] = process.argv.slice(2); const [W, H] = size.split('x').map(Number);
const plan = JSON.parse(fs.readFileSync(planFile, 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(out, { recursive: true });
const c = await launchChrome(W, H);
try {
  const t = await (await fetch(`http://127.0.0.1:${c.port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const pend = {}; const frames = []; let rec = false;
  ws.onmessage = (e) => { const m = JSON.parse(e.data);
    if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; }
    if (m.method === 'Page.screencastFrame') { ws.send(JSON.stringify({ id: ++id, method: 'Page.screencastFrameAck', params: { sessionId: m.params.sessionId } }));
      if (rec) { const n = frames.length; fs.writeFileSync(`${out}/f${String(n).padStart(5, '0')}.jpg`, Buffer.from(m.params.data, 'base64')); frames.push(m.params.metadata.timestamp); } } };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send('Page.enable'); await send('Runtime.enable'); await send('Page.navigate', { url }); await sleep(+warm);
  await send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
  await sleep(300); rec = true; const t0 = Date.now();
  for (const [ms, js] of plan) { await sleep(Math.max(0, ms - (Date.now() - t0))); if (js) await send('Runtime.evaluate', { expression: js }); }
  rec = false; await send('Page.stopScreencast');
  let txt = ''; frames.forEach((ts, i) => { const d = i < frames.length - 1 ? frames[i + 1] - ts : 1 / 30; txt += `file 'f${String(i).padStart(5, '0')}.jpg'\nduration ${d.toFixed(4)}\n`; });
  txt += `file 'f${String(frames.length - 1).padStart(5, '0')}.jpg'\n`;
  fs.writeFileSync(`${out}/frames.txt`, txt);
  console.log(JSON.stringify({ frames: frames.length, secs: frames.length ? (frames.at(-1) - frames[0]).toFixed(2) : 0 }));
} finally { c.proc.kill(); }
