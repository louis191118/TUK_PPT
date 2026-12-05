// 화면 비율별로 섹션마다 찍고, 화면 밖으로 나간 요소를 보고한다
// node clip.mjs <URL> <출력 폴더> <WxH,WxH,...>
import fs from 'node:fs';
import { launchChrome } from '../../scripts/lib/capture.mjs';
const [url, out, sizes] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = {};
const CHECK = `(() => { const W = innerWidth, H = innerHeight, bad = [];
  for (const el of document.querySelectorAll('h1,h2,h3,p,li,button,a,img,iframe,.board,.pe-stage,.reel-stage,.toc,.follow,.say,.pe-cap,.reel-bar,.app-stage,.hx-copy')) {
    const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    if (r.bottom < 0 || r.top > H) continue;
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || +cs.opacity === 0) continue;
    if (el.closest('[aria-hidden="true"], .pe-poster, .poster, header, nav')) continue;
    const o = Math.max(0, -r.top, r.bottom - H, -r.left, r.right - W);
    if (o > 4) bad.push(el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className ? '.' + el.className.split(' ')[0] : '') + ' y' + Math.round(r.top) + '..' + Math.round(r.bottom) + ' x' + Math.round(r.left) + '..' + Math.round(r.right));
  }
  return bad.slice(0, 12); })()`;
for (const size of sizes.split(',')) {
  const [W, H] = size.split('x').map(Number);
  fs.mkdirSync(`${out}/${size}`, { recursive: true });
  const c = await launchChrome(W, H);
  try {
    const t = await (await fetch(`http://127.0.0.1:${c.port}/json/new?about:blank`, { method: 'PUT' })).json();
    const ws = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const pend = {};
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } };
    await new Promise((r) => (ws.onopen = r));
    const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
    const ev = async (x) => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
    await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
    await send('Page.enable'); await send('Runtime.enable');
    await send('Page.navigate', { url }); await sleep(5000);
    // FIT=1: 운영 페이지에 새 화면 맞춤 식을 덮어써서 배포 전에 확인
    if (process.env.FIT) { await ev(`(() => { const R = document.documentElement, W = 1440, H = 900, MIN = 0.8; const f = () => { const iw = innerWidth, ih = innerHeight; if (!R.classList.contains('fit')) return;
      const s = Math.min(ih / H, iw / 1280); R.style.setProperty('--s', s.toFixed(5)); R.style.setProperty('--sw', Math.min(W, Math.floor(iw / s))); R.style.setProperty('--sh', Math.min(H, Math.floor(ih / s))); };
      f(); addEventListener('resize', f); dispatchEvent(new Event('resize')); })()`); await sleep(1500); }
    const at = (sel, k) => `(() => { const e = document.querySelector('${sel}'); return e.offsetTop + (e.offsetHeight - innerHeight) * ${k}; })()`;
    const spots = [['hero', '0'], ['ev', at('#examples', 0.3)], ['more', at('#more', 0.3)], ...[0, 1, 2, 3].map((k) => [`use${k}`, at('#use', (k + 0.5) / 4)])];
    report[size] = { fit: await ev('document.documentElement.classList.contains("fit")'), s: await ev('getComputedStyle(document.documentElement).getPropertyValue("--s")') };
    for (const [tag, y] of spots) {
      await ev(`scrollTo({top: ${y}, behavior: 'instant'})`); await sleep(1800);
      const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 60 });
      fs.writeFileSync(`${out}/${size}/${tag}.jpg`, Buffer.from(s.result.data, 'base64'));
      report[size][tag] = await ev(CHECK);
    }
    ws.close();
  } finally { c.proc.kill(); }
}
console.log(JSON.stringify(report, null, 1));
process.exit(0);
