// 스크롤 성능 측정 (헤드리스 Chrome, 스킬의 launchChrome 사용)
// node perf.mjs <URL> [1440x900] [스크롤 초=24]
// 문서 맨 위→맨 아래를 일정 속도로 스크롤하며 구간(섹션)마다 FPS·긴 작업·살아 있는 WebGL·iframe 수를 잰다.
// 헤드리스는 소프트웨어 WebGL(SwiftShader)이라 GPU 부담이 곧 CPU·프레임 손실로 드러난다 → 전/후 비교용 지표.
import { launchChrome } from '../../scripts/lib/capture.mjs';
const [url, size = '1440x900', secs = '24'] = process.argv.slice(2);
const [W, H] = size.split('x').map(Number);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const c = await launchChrome(W, H); const errs = [];
// 문서마다 먼저 심는다: WebGL 컨텍스트 수·긴 작업·프레임 기록
const PROBE = `(() => {
  const P = window.__perf = { gl: 0, glLive: new Set(), long: [], frames: [] };
  const og = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (t, ...a) {
    const ctx = og.call(this, t, ...a);
    if (ctx && /webgl/.test(t) && !this.__gl) { this.__gl = 1; P.gl++; P.glLive.add(this); }
    return ctx;
  };
  try { new PerformanceObserver((l) => l.getEntries().forEach((e) => P.long.push([e.startTime, e.duration]))).observe({ type: 'longtask', buffered: true }); } catch {}
  if (window === top) { const f = (t) => { P.frames.push(t); requestAnimationFrame(f); }; requestAnimationFrame(f); }
})();`;
try {
  const t = await (await fetch(`http://127.0.0.1:${c.port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const pend = {};
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; }
    if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push(m.params.args.map((a) => a.value ?? a.description).join(' ')); };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (x) => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send('Page.enable'); await send('Runtime.enable'); await send('Performance.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: PROBE });
  // 브라우저 전체 프로세스 CPU 시간(렌더러·GPU·iframe 프로세스 합): 브라우저 대상에 따로 붙는다
  const bv = await (await fetch(`http://127.0.0.1:${c.port}/json/version`)).json();
  const bws = new WebSocket(bv.webSocketDebuggerUrl); let bid = 0; const bp = {};
  bws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && bp[m.id]) { bp[m.id](m); delete bp[m.id]; } };
  await new Promise((r) => (bws.onopen = r));
  const bsend = (method, params = {}) => new Promise((r) => { const i = ++bid; bp[i] = r; bws.send(JSON.stringify({ id: i, method, params })); });
  // 프로세스별 누적: 도중에 끝난 프로세스(비운 iframe)의 CPU 도 잃지 않게 pid 마다 마지막 값을 기억해 더한다
  const seen = new Map(), tot = {};
  const cpu = async () => { const r = (await bsend('SystemInfo.getProcessInfo')).result?.processInfo || [];
    r.forEach((x) => { const k = x.id; const prev = seen.get(k) || 0; tot[x.type] = (tot[x.type] || 0) + Math.max(0, x.cpuTime - prev); seen.set(k, x.cpuTime); });
    return { ...tot }; };
  const THR = +(process.env.THROTTLE || 1);
  if (THR > 1) await send('Emulation.setCPUThrottlingRate', { rate: THR });
  const t0 = Date.now();
  await send('Page.navigate', { url });
  await sleep(1500);
  const fcp = await ev(`(performance.getEntriesByName('first-contentful-paint')[0]||{}).startTime|0`);
  const mod0 = await ev(`performance.getEntriesByType('resource').filter(r=>/three|tino/.test(r.name)).map(r=>r.name.split('/').pop()+'@'+(r.startTime|0))`);
  await sleep(6500);
  const Ht = await ev('document.documentElement.scrollHeight - innerHeight');
  const secIds = await ev(`[...document.querySelectorAll('main > section')].map(s => [s.id, Math.round(s.getBoundingClientRect().top + scrollY), Math.round(s.offsetHeight)])`);
  // 일정 속도로 스크롤 (페이지 안 rAF 로 1:1)
  const dur = +secs * 1000;
  await ev(`window.__perf.frames.length = 0; window.__perf.long.length = 0; window.__perf.t0 = performance.now(); void 0`);
  const snaps = [];
  const metric = async () => Object.fromEntries((await send('Performance.getMetrics')).result.metrics.map((x) => [x.name, x.value]));
  const m0 = await metric(), c0 = await cpu(); let lastC = c0;
  ev(`new Promise((res) => { const t0 = performance.now(), D = ${dur}, Hh = ${Ht};
      const f = (now) => { const k = Math.min(1, (now - t0) / D); scrollTo(0, Hh * k); if (k < 1) requestAnimationFrame(f); else res(1); }; requestAnimationFrame(f); })`);
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    await sleep(dur / steps);
    const s = await ev(`(() => { const P = window.__perf; const ifr = [...document.querySelectorAll('iframe')];
      return { y: scrollY, glCreated: P.gl, glOnPage: [...P.glLive].filter(c => c.isConnected).length,
        ifrLive: ifr.filter(f => f.src && f.src !== 'about:blank' && getComputedStyle(f).display !== 'none').length,
        ifrInner: ifr.map(f => { try { return f.contentWindow.__perf?.gl || 0; } catch { return -1; } }) }; })()`);
    const m = (await send('Performance.getMetrics')).result.metrics; const g = (n) => m.find((x) => x.name === n)?.value;
    s.heapMB = +(g('JSHeapUsedSize') / 1048576).toFixed(1); s.nodes = g('Nodes'); s.frames = g('Frames');
    const cc = await cpu(); s.cpu = +(((cc.renderer || 0) + (cc.GPU || 0)) - ((lastC.renderer || 0) + (lastC.GPU || 0))).toFixed(2); lastC = cc;
    snaps.push(s);
  }
  await sleep(500);
  const m1 = await metric(), c1 = await cpu();
  const main = Object.fromEntries(['TaskDuration', 'ScriptDuration', 'LayoutDuration', 'RecalcStyleDuration'].map((k) => [k, +((m1[k] - m0[k]) * 1000).toFixed(0)]));
  const procCpu = Object.fromEntries(Object.keys(c1).map((k) => [k, +((c1[k] - (c0[k] || 0))).toFixed(2)]));
  // 머무르기: 섹션 한가운데에 4초씩 서 있을 때 렌더러+GPU CPU(초/초)
  const dwell = {};
  for (const [sid, top, hh] of secIds) {
    await ev(`scrollTo(0, ${Math.round(top + Math.max(0, hh - H) / 2)})`); await sleep(2500);
    const a = await cpu(); await sleep(4000); const b = await cpu();
    dwell[sid] = +((((b.renderer || 0) + (b.GPU || 0)) - ((a.renderer || 0) + (a.GPU || 0))) / 4).toFixed(2);
  }
  const raw = await ev(`({ frames: window.__perf.frames.map(t => t - window.__perf.t0), long: window.__perf.long.filter(l => l[0] >= window.__perf.t0).map(l => [l[0] - window.__perf.t0, l[1]]) })`);
  // 프레임 간격 → 구간별 FPS(스크롤 진행 = 시간 비율)
  const fr = raw.frames.filter((x) => x >= 0 && x <= dur);
  const gaps = fr.slice(1).map((x, i) => [x, x - fr[i]]);
  const secOf = (tm) => { const y = Ht * tm / dur + H / 2; let id = '-'; for (const [sid, top] of secIds) if (y >= top) id = sid; return id; };
  const per = {};
  for (const [x, gp] of gaps) { const k = secOf(x); (per[k] ||= { n: 0, ms: 0, jank: 0, worst: 0 }); per[k].n++; per[k].ms += gp; if (gp > 34) per[k].jank++; per[k].worst = Math.max(per[k].worst, gp); }
  for (const [x, d] of raw.long) { const k = secOf(x); (per[k] ||= { n: 0, ms: 0, jank: 0, worst: 0 }); per[k].long = (per[k].long || 0) + 1; per[k].longMs = (per[k].longMs || 0) + d; }
  const out = Object.fromEntries(Object.entries(per).map(([k, v]) => [k, { fps: +(v.n / (v.ms / 1000)).toFixed(1), jank: v.jank, worstMs: Math.round(v.worst), longTasks: v.long || 0, longMs: Math.round(v.longMs || 0) }]));
  const total = { fps: +(gaps.length / (gaps.reduce((a, b) => a + b[1], 0) / 1000)).toFixed(1), jank: gaps.filter((g) => g[1] > 34).length, longTasks: raw.long.length, longMs: Math.round(raw.long.reduce((a, b) => a + b[1], 0)) };
  console.log(JSON.stringify({ size, throttle: THR, fcp, mainThreadMs: main, processCpuSec: procCpu, dwellCpuPerSec: dwell, threeAtLoad: mod0, total, perSection: out,
    maxGlOnPage: Math.max(...snaps.map((s) => s.glOnPage)), maxIframesLive: Math.max(...snaps.map((s) => s.ifrLive)), maxHeapMB: Math.max(...snaps.map((s) => s.heapMB)),
    snaps: snaps.map((s) => `${Math.round(s.y)}: gl${s.glOnPage}/${s.glCreated} ifr${s.ifrLive}[${s.ifrInner}] ${s.heapMB}MB cpu${s.cpu}s`), errors: errs }, null, 1));
} finally { c.proc.kill(); }
