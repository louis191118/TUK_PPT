// ③ 사용법 챕터마다 한 장씩 + 복사 버튼 클릭 확인
// node use-chapters.mjs <URL> <출력 폴더> <WxH> [챕터당 대기ms=9000]
import fs from 'node:fs';
import { launchChrome } from '../../scripts/lib/capture.mjs';
const [url, out, size = '1440x900', wait = '9000'] = process.argv.slice(2);
const [W, H] = size.split('x').map(Number);
fs.mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const c = await launchChrome(W, H); const errs = [];
try {
  const t = await (await fetch(`http://127.0.0.1:${c.port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const pend = {};
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; }
    if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push(m.params.args.map((a) => a.value || a.description).join(' ')); };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (x) => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true, userGesture: true })).result?.result?.value;
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'], origin: new URL(url).origin }).catch(() => {});
  await send('Page.navigate', { url }); await sleep(5000);
  const report = [];
  for (let k = 0; k < 4; k++) {
    // 챕터 k 한가운데로 (scrollToStep 과 같은 식)
    await ev(`(() => { const el = document.querySelector('#use'); const top = el.getBoundingClientRect().top + scrollY; const span = el.offsetHeight - innerHeight; scrollTo({ top: Math.round(top + span * ((${k} + 0.5) / 4)), behavior: 'instant' }); })()`);
    await sleep(+wait);
    const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 78 });
    fs.writeFileSync(`${out}/ch${k}.jpg`, Buffer.from(s.result.data, 'base64'));
    const info = await ev(`(() => ({ toc: [...document.querySelectorAll('.toc button.on')].map(b => b.textContent), h: document.querySelector('.use-h').textContent,
      follow: [...document.querySelectorAll('.follow li')].map(li => li.dataset.copy),
      useL: (() => { const l = document.querySelector('.use-l'), st = document.querySelector('.use-st'); return [Math.round(l.scrollHeight), Math.round(st.clientHeight)]; })(),
      winCp: document.querySelectorAll('#appHost .pa-cp').length }))()`);
    report.push({ k, ...info });
  }
  // 복사: 바깥 목록 첫 버튼, 창 안 첫 버튼을 실제 마우스로 누른다
  const clickAt = async (sel) => {
    const r = await ev(`(() => { const b = document.querySelector('${sel}'); if (!b) return null; const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    if (!r) return null;
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: r[0], y: r[1], button: 'left', clickCount: 1 });
    await sleep(200);
    const label = await ev(`document.querySelector('${sel}')?.textContent`);
    const clip = await ev(`navigator.clipboard.readText().catch(e => 'ERR ' + e.message)`);
    return { label, clip };
  };
  const outer = await clickAt('.follow li:last-child .cp2');
  const inner = await clickAt('#appHost .pa-cp');
  await sleep(1700);
  const after = await ev(`document.querySelector('.follow li:last-child .cp2').textContent`);
  // 휠: 창 위에서 굴리면 페이지가 내려가는가
  const y0 = await ev('scrollY');
  const c0 = await ev(`(() => { const r = document.querySelector('#appHost').getBoundingClientRect(); return [r.left + r.width * .6, r.top + r.height * .5]; })()`);
  await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: c0[0], y: c0[1], deltaX: 0, deltaY: -400 });
  await sleep(900);
  const y1 = await ev('scrollY');
  console.log(JSON.stringify({ report, outer, inner, afterLabel: after, wheel: [y0, y1], errors: errs }, null, 1));
} finally { c.proc.kill(); }
