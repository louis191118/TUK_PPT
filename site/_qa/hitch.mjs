// 사이 장면을 처음부터 끝까지 일정 속도로 스크롤하며 긴 프레임(>24ms)이 어디서 나오는지 본다  node hitch.mjs <URL> [초=14]
import { launchChrome } from '../../scripts/lib/capture.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const [url, secs = '14'] = process.argv.slice(2);
const c = await launchChrome(1440, 900);
try {
  const t = await (await fetch(`http://127.0.0.1:${c.port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const pend = {};
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (x) => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url }); await sleep(3500);   // 첫 화면을 잠깐 본 뒤 바로 내려가는 사용자
  console.log(await ev(`new Promise((res) => { const s = document.querySelector('#forge'); const top = s.getBoundingClientRect().top + scrollY - innerHeight, len = s.offsetHeight; const D = ${secs} * 1000;
    const g = document.querySelector('.fg-cv')?.getContext('webgl2'); const long = []; let n = 0, t0 = performance.now(), last = t0;
    const f = () => { g && g.finish(); const now = performance.now(), dt = now - last; last = now; n++; const k = (now - t0) / D;
      if (dt > 24) long.push(((k * len - innerHeight) / (len - innerHeight)).toFixed(3) + ':' + Math.round(dt));
      scrollTo(0, top + k * len); if (k < 1) requestAnimationFrame(f); else res(JSON.stringify({ frames: n, fps: +(n / (D / 1000)).toFixed(1), longCount: long.length, long })); };
    requestAnimationFrame(f); })`));
} finally { try { c.proc.kill(); } catch {} process.exit(0); }
