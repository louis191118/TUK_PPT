// 휴대폰 흉내(390×844 · 3배율 · CPU 4배 느리게 · 빠른 4G)로 첫 방문: 로딩 화면이 걷히는 시간, 받은 양, 메모리  node mobile.mjs <URL>
import { launchChrome } from '../../scripts/lib/capture.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const c = await launchChrome(390, 844);
try {
  const t = await (await fetch(`http://127.0.0.1:${c.port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const pend = {}; let bytes = 0; const errs = [];
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; }
    if (m.method === 'Network.loadingFinished') bytes += m.params.encodedDataLength;
    if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (x) => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
  await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
  await send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true });
  // 빠른 4G: 9 Mbps 내려받기, 지연 85ms
  await send('Network.emulateNetworkConditions', { offline: false, latency: 85, downloadThroughput: 9e6 / 8, uploadThroughput: 1.5e6 / 8 });
  const T0 = Date.now(); await send('Page.navigate', { url: process.argv[2] });
  await sleep(1500);
  let gone = 0; for (let i = 0; i < 400; i++) { if (await ev(`!!document.querySelector('.ld') && !document.documentElement.classList.contains('ld-on')`)) { gone = Date.now() - T0; break; } await sleep(100); }
  console.log('로딩 화면 걷힘', gone, 'ms · 그때까지 받은 양', Math.round(bytes / 1048576 * 10) / 10, 'MB');
  await sleep(20000);
  const mem = await send('Runtime.getHeapUsage');
  const gl = await ev(`document.querySelectorAll('canvas').length + ' canvas, iframes ' + [...document.querySelectorAll('iframe')].map((f) => (f.getAttribute('src') || '').slice(0, 30)).join(' | ')`);
  console.log('20초 뒤 받은 양', Math.round(bytes / 1048576 * 10) / 10, 'MB · JS 힙', Math.round((mem.result?.usedSize || 0) / 1048576), 'MB ·', gl, errs.slice(0, 3));
} finally { try { c.proc.kill(); } catch {} process.exit(0); }
