// 사이 장면(#forge) 박자별 캡처: 진행도 지점으로 스크롤 → 감쇠가 따라올 때까지 기다린 뒤 찍는다. 콘솔 오류도 모은다
// node forge.mjs <URL> <출력 폴더> [1440x900] [진행도들 쉼표]
import fs from 'node:fs';
import { launchChrome } from '../../scripts/lib/capture.mjs';
const [url, out, size = '1440x900', ps = '0,0.06,0.2,0.38,0.47,0.485,0.5,0.6,0.66,0.72,0.82,0.9,0.915,0.96,1'] = process.argv.slice(2);
const [W, H] = size.split('x').map(Number);
fs.mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const c = await launchChrome(W, H); const errs = [];
try {
  const t = await (await fetch(`http://127.0.0.1:${c.port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const pend = {};
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; }
    if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && (m.params.type === 'error' || m.params.type === 'warning')) errs.push(m.params.type + ': ' + m.params.args.map((a) => a.value ?? a.description).join(' ')); };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (x) => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url }); await sleep(4000);
  for (const p of ps.split(',').map(Number)) {
    await ev(`(() => { const s = document.querySelector('#forge'); const top = s.getBoundingClientRect().top + scrollY; scrollTo({ top: top + (s.offsetHeight - innerHeight) * ${p}, behavior: 'instant' }); })()`);
    await sleep(1600);
    const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 70 });
    fs.writeFileSync(`${out}/p${String(Math.round(p * 1000)).padStart(4, '0')}.jpg`, Buffer.from(s.result.data, 'base64'));
  }
  console.log(JSON.stringify({ errs: [...new Set(errs)].slice(0, 20) }, null, 1));
} finally { try { c.close?.(); c.kill?.(); c.proc?.kill?.(); } catch {} process.exit(0); }
