// 화면 밖 숨길 덱 iframe 이 그리기를 쉬는지: 맨 위에 있을 때 그 안의 rAF 횟수(1초)  node raf.mjs <URL>
import { launchChrome } from '../../scripts/lib/capture.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const c = await launchChrome(1440, 900);
try {
  const t = await (await fetch(`http://127.0.0.1:${c.port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const pend = {};
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); return r.result?.result?.value ?? JSON.stringify(r.result?.exceptionDetails?.exception?.description || r.result); };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url: process.argv[2] }); await sleep(6000);
  console.log(await ev(`new Promise((res) => { const f = document.querySelector('.reel-stage iframe'), w = f.contentWindow; let n = 0; const loop = () => { n++; w.requestAnimationFrame(loop); }; w.requestAnimationFrame(loop); setTimeout(() => res(JSON.stringify({ rafPerSec: n, src: f.getAttribute('src') })), 1000); })`));
} finally { try { c.proc.kill(); } catch {} process.exit(0); }
