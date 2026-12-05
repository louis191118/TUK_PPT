// 여러 화면 비율에서 첫 화면 · 사이 장면 · ev 예시를 찍는다  node ratio.mjs <URL> <출력 폴더> [크기들 쉼표, 예 1280x720,2560x1080]
import fs from 'node:fs';
import { launchChrome } from '../../scripts/lib/capture.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const [url, out, sizes = '1280x720,1440x900,1920x1080,2560x1080,1024x768,1280x1024,820x1180,390x844'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const c = await launchChrome(1440, 900); const errs = [];
try {
  const t = await (await fetch(`http://127.0.0.1:${c.port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const pend = {};
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (x) => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
  await send('Page.enable'); await send('Runtime.enable');
  const shot = async (name) => { const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 72 }); fs.writeFileSync(`${out}/${name}.jpg`, Buffer.from(s.result.data, 'base64')); };
  for (const size of sizes.split(',')) {
    const [W, H] = size.split('x').map(Number), mob = W < 600;
    await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: mob });
    await send('Page.navigate', { url }); await sleep(4500);
    await shot(`${size}-a-hero`);
    for (const p of [0.25, 0.6]) {
      await ev(`(() => { const s = document.querySelector('#forge'); scrollTo({ top: s.getBoundingClientRect().top + scrollY + (s.offsetHeight - innerHeight) * ${p}, behavior: 'instant' }); })()`);
      await sleep(1800); await shot(`${size}-b-forge${p * 100}`);
    }
  }
  console.log(JSON.stringify({ errs: [...new Set(errs)].slice(0, 10) }));
} finally { try { c.proc.kill(); } catch {} process.exit(0); }
