// 사이 장면 박자별 프레임 시간(평균 · 최악)  node fps.mjs <URL> [진행도들]
import { launchChrome } from '../../scripts/lib/capture.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const [url, ps = '0.03,0.09,0.16,0.2,0.3,0.42,0.5,0.56,0.62,0.7,0.76,0.9'] = process.argv.slice(2);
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
  await send('Page.navigate', { url }); await sleep(5000);
  const out = [];
  for (const p of ps.split(',').map(Number)) {
    await ev(`(() => { const s = document.querySelector('#forge'); scrollTo({ top: s.getBoundingClientRect().top + scrollY + (s.offsetHeight - innerHeight) * ${p}, behavior: 'instant' }); })()`);
    await sleep(1500);
    // gl.finish 로 GPU 작업까지 포함한 프레임 시간을 잰다
    out.push(p + ': ' + await ev(`new Promise((res) => { const g = document.querySelector('.fg-cv').getContext('webgl2'); const ts = []; let last = performance.now(); const f = () => { g.finish(); const n = performance.now(); ts.push(n - last); last = n; if (ts.length < 50) requestAnimationFrame(f); else { ts.shift(); ts.sort((a, b) => a - b); res('avg ' + (ts.reduce((a, b) => a + b) / ts.length).toFixed(1) + '  p90 ' + ts[Math.floor(ts.length * 0.9)].toFixed(1) + '  max ' + ts[ts.length - 1].toFixed(1)); } }; requestAnimationFrame(f); })`));
  }
  console.log(out.join('\n'));
} finally { try { c.proc.kill(); } catch {} process.exit(0); }
