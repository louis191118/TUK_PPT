// 페이지를 스크롤 위치마다 찍는다 (헤드리스 Chrome, 스킬의 launchChrome 사용)
// node shoot.mjs <URL> <출력 폴더> [1440x900] [대기ms=2500] [위치 목록: 0,0.1,0.2... 문서 높이 비율 또는 #선택자]
import fs from 'node:fs';
import { launchChrome } from '../../scripts/lib/capture.mjs';
const [url, out, size = '1440x900', wait = '2500', list = '0,0.08,0.16,0.24,0.32,0.4,0.48,0.56,0.64,0.72,0.8,0.88,1'] = process.argv.slice(2);
const [W, H] = size.split('x').map(Number);
fs.mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const c = await launchChrome(W, H); const errs = [];
try {
  const t = await (await fetch(`http://127.0.0.1:${c.port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const pend = {};
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (x) => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url }); await sleep(6000);
  const Ht = await ev('document.documentElement.scrollHeight - innerHeight');
  let n = 0;
  for (const p of list.split(',')) {
    // '#id' = 섹션 머리 - 80px, '#id@-150' = 섹션 머리 + 오프셋(px)
  const [sel, off = '-80'] = p.split('@');
  const y = sel.startsWith('#') || sel.startsWith('.') ? await ev(`Math.round(document.querySelector('${sel}').getBoundingClientRect().top + scrollY + (${+off}))`) : Math.round(Ht * +p);
    await ev(`scrollTo({top:${y - 150},behavior:'instant'})`); await sleep(100); await ev(`scrollTo({top:${y},behavior:'instant'})`); await sleep(+wait);
    const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 72 });
    fs.writeFileSync(`${out}/${String(n++).padStart(2, '0')}-${p.replace(/[^\w.]/g, '')}.jpg`, Buffer.from(s.result.data, 'base64'));
  }
  console.log(JSON.stringify({ scrollHeight: Ht + H, shots: n, errors: errs }));
} finally { c.proc.kill(); }
