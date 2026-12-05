// 로딩 화면이 걷힐 때까지 받은 것: 파일별 크기 · 받는 데 걸린 시간(페이지 · 같은 출처 iframe · ev 페이지 따로)  node weight.mjs <URL>
import { launchChrome } from '../../scripts/lib/capture.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const c = await launchChrome(1440, 900);
try {
  const t = await (await fetch(`http://127.0.0.1:${c.port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const pend = {}; const net = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; }
    if (m.method === 'Network.responseReceived') net.set(m.params.requestId, { url: m.params.response.url, t0: m.params.timestamp });
    if (m.method === 'Network.loadingFinished') { const x = net.get(m.params.requestId); if (x) { x.bytes = m.params.encodedDataLength; x.t1 = m.params.timestamp; } } };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (x) => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true });
  await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
  const T0 = Date.now(); await send('Page.navigate', { url: process.argv[2] });
  await sleep(800); for (let i = 0; i < 200; i++) { if (await ev(`!document.querySelector('.ld') ? document.readyState === 'complete' : !document.documentElement.classList.contains('ld-on')`)) break; await sleep(100); } await sleep(+(process.argv[3] || 0));
  console.log('loader', Date.now() - T0, 'ms');
  const rows = [...net.values()].filter((x) => x.bytes > 0);
  const grp = (u) => /ev-anatomy/.test(u) ? 'ev(외부)' : /ex\/sumgil/.test(u) ? '숨길 덱' : /assets\/forge|deck\/vendor\/three\/addons\/libs\/draco/.test(u) ? '사이장면 차' : /three\.module|deck\/vendor/.test(u) ? 'three' : /tino/.test(u) ? '티노' : /assets\/hero/.test(u) ? '첫화면' : /fonts/.test(u) ? '글꼴' : '기타';
  const by = {};
  for (const r of rows) { const g = grp(r.url); (by[g] ||= { kb: 0, n: 0 }); by[g].kb += r.bytes / 1024; by[g].n++; }
  console.log(Object.entries(by).sort((a, b) => b[1].kb - a[1].kb).map(([g, v]) => `${g.padEnd(8)} ${String(Math.round(v.kb)).padStart(6)} KB  ${v.n}개`).join('\n'));
  console.log('합계', Math.round(rows.reduce((a, r) => a + r.bytes, 0) / 1024), 'KB');
  console.log('\n큰 파일');
  rows.sort((a, b) => b.bytes - a.bytes).slice(0, 40).forEach((r) => console.log(String(Math.round(r.bytes / 1024)).padStart(6), 'KB ', r.url.replace(/^https?:\/\/[^/]+/, (h) => (/ev-anatomy/.test(h) ? '[ev]' : '')).slice(0, 90)));
} finally { try { c.proc.kill(); } catch {} process.exit(0); }
