// 사이 장면 박자별 비용: update(JS) · render 제출 시간, GPU 포함 프레임 시간, 그리기 호출 · 삼각형 수  node cost.mjs <URL ?fgdebug> [크기=1920x1080] [배율=2]
import { launchChrome } from '../../scripts/lib/capture.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const [url, size = '1920x1080', dpr = '2', ps = '0.03,0.12,0.2,0.3,0.42,0.5,0.56,0.62,0.7,0.8,0.93'] = process.argv.slice(2);
const [W, H] = size.split('x').map(Number);
const c = await launchChrome(W, H);
try {
  const t = await (await fetch(`http://127.0.0.1:${c.port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const pend = {};
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (x) => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: +dpr, mobile: false });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url }); await sleep(6000);
  let tot = [0, 0, 0];
  for (const p of ps.split(',').map(Number)) {
    await ev(`(() => { const s = document.querySelector('#forge'); scrollTo({ top: s.getBoundingClientRect().top + scrollY + (s.offsetHeight - innerHeight) * ${p}, behavior: 'instant' }); })()`);
    await sleep(1800);
    const r = JSON.parse(await ev(`new Promise((res) => { const F = __fg, g = document.querySelector('.fg-cv').getContext('webgl2'); F.renderer.info.autoReset = false; F.renderer.info.reset(); F.reset();
      const ts = []; let last = performance.now(); const f = () => { g.finish(); const n = performance.now(); ts.push(n - last); last = n; if (ts.length < 61) requestAnimationFrame(f); else { ts.shift(); ts.sort((a, b) => a - b);
        const i = F.renderer.info.render; res(JSON.stringify({ upd: F.upd / F.n, rnd: F.rnd / F.n, frame: ts[30], p90: ts[54], calls: Math.round(i.calls / F.n), tris: Math.round(i.triangles / F.n / 1000) })); F.renderer.info.autoReset = true; } }; requestAnimationFrame(f); })`));
    tot[0] += r.upd; tot[1] += r.rnd; tot[2] += r.frame;
    console.log(p.toFixed(2).padStart(5), ' upd', r.upd.toFixed(2).padStart(5), 'ms  submit', r.rnd.toFixed(2).padStart(5), 'ms  frame(med)', r.frame.toFixed(1).padStart(5), ' p90', r.p90.toFixed(1).padStart(5), ' calls', String(r.calls).padStart(4), ' ktris', r.tris);
  }
  const n = ps.split(',').length; console.log('avg   upd', (tot[0] / n).toFixed(2), ' submit', (tot[1] / n).toFixed(2), ' frame', (tot[2] / n).toFixed(1));
} finally { try { c.proc.kill(); } catch {} process.exit(0); }
