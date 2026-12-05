// node perf.mjs <URL> <WxH> — 대기 4초 + 휠 스크롤 3초 동안 long task·프레임 간격·레이아웃 횟수를 잰다(CDP Performance + PerformanceObserver)
import { launchChrome } from '../../../../../scripts/lib/capture.mjs';
const [url, size = '1440x900'] = process.argv.slice(2); const [W, H] = size.split('x').map(Number);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const c = await launchChrome(W, H); const errs = [];
try {
  const t = await (await fetch(`http://127.0.0.1:${c.port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const pend = {};
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description); };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (x) => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send('Page.enable'); await send('Runtime.enable'); await send('Performance.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    window.__lt = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => __lt.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ type: 'longtask', buffered: true });
    window.__mark = (n) => { (window.__phase = window.__phase || {})[n] = performance.now(); };
    window.__fr = []; let last = 0; const f = (t) => { if (last) __fr.push([Math.round(t), +(t - last).toFixed(1)]); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f);` });
  await send('Page.navigate', { url }); await sleep(3500);
  const m = async () => Object.fromEntries((await send('Performance.getMetrics')).result.metrics.map((x) => [x.name, x.value]));
  const stat = (arr) => { const d = arr.map((x) => x[1]).sort((a, b) => a - b); const q = (p) => d[Math.min(d.length - 1, Math.floor(d.length * p))] || 0; return { frames: d.length, p50: q(0.5), p95: q(0.95), max: d.at(-1) || 0, over20: d.filter((x) => x > 20).length }; };
  // 대기
  const a0 = await ev('performance.now()'); const m0 = await m(); await sleep(4000); const a1 = await ev('performance.now()'); const m1 = await m();
  // 스크롤: 휠 이벤트 3초(첫 화면 → 다음 섹션)
  for (let k = 0; k < 30; k++) { await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: W / 2, y: H / 2, deltaX: 0, deltaY: 40 }); await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: W / 2 + k * 10, y: H / 2 }); await sleep(100); }
  const a2 = await ev('performance.now()'); const m2 = await m();
  const fr = await ev('__fr'), lt = await ev('__lt');
  const pick = (from, to) => fr.filter((x) => x[0] >= from && x[0] < to);
  const lts = (from, to) => lt.filter((x) => x[0] >= from && x[0] < to);
  const dm = (x, y) => ({ LayoutCount: y.LayoutCount - x.LayoutCount, RecalcStyleCount: y.RecalcStyleCount - x.RecalcStyleCount, TaskDurationMs: Math.round((y.TaskDuration - x.TaskDuration) * 1000), ScriptDurationMs: Math.round((y.ScriptDuration - x.ScriptDuration) * 1000) });
  console.log(JSON.stringify({ size, idle: { ...stat(pick(a0, a1)), longtasks: lts(a0, a1), ...dm(m0, m1) }, scroll: { ...stat(pick(a1, a2)), longtasks: lts(a1, a2), ...dm(m1, m2), scrollY: await ev('scrollY') }, loadLongtasks: lts(0, a0), webgl: await ev('document.querySelectorAll("canvas").length'), simple: await ev('!!document.querySelector(".is-simple")'), errors: errs }));
} finally { c.proc.kill(); }
