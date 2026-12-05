// 아무 페이지나 단계별로 찍는다: 기준 페이지(참고 사례·목표 수준)와 내 실험 페이지를 같은 크기·같은 단계로 찍어 나란히 비교하려고.
// 덱 검수(capture)와 달리 reveal 덱이 아니어도 된다. 폴더를 주면 그 폴더를 잠깐 띄워서 연다.
//   deck.mjs shoot <URL | 폴더[/페이지.html]> [--steps 3] [--key ArrowRight] [--first 4000] [--wait 2500]
//                  [--hash '#/0/0/1'] [--out dir] [--name ref] [--size 1920x1080] [--jpeg 85] [--gpu] [--eval 'js 식']
// - steps: 첫 장면을 찍은 뒤 key를 눌러 다음 단계로 가며 N장 더 찍는다(0이면 첫 장면만)
// - first: 처음 연 뒤 기다림(불러오기·오프닝), wait: 단계마다 기다림(감쇠·카메라 이동이 끝나게)
// - gpu: 헤드리스에서도 하드웨어 GPU를 쓰려고 해 본다(무거운 3D 장면이 소프트웨어 WebGL로는 너무 느릴 때). 실패하면 그대로 소프트웨어
// - eval: 찍을 때마다 페이지에서 돌린 값(예: 'JSON.stringify(window.__inspect3d?.perf)')을 줄로 남긴다
// 결과: <out>/<name>-s0.png … + shots.md(파일·eval 값·콘솔 오류). 성능(fps)은 헤드리스로 재지 않는다 — 실제 브라우저에서 잰다.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { serve } from './serve.mjs';
import { today } from './util.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].filter(Boolean);

async function chrome(W, H, gpu) {
  const bin = CANDIDATES.find((p) => fs.existsSync(p));
  if (!bin) throw new Error('Chrome을 찾지 못했다. CHROME_PATH 환경 변수로 경로를 알려 준다.');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tuk-ppt-shoot-'));
  const gl = gpu
    ? ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])]
    : ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'];
  const proc = spawn(bin, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check',
    '--hide-scrollbars', '--force-device-scale-factor=1', `--window-size=${W},${H}`, '--autoplay-policy=no-user-gesture-required', ...gl, 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(dir, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
  if (!fs.existsSync(portFile)) { proc.kill(); throw new Error('Chrome 디버그 포트를 열지 못했다'); }
  await sleep(100);
  return { proc, dir, port: Number(fs.readFileSync(portFile, 'utf8').split('\n')[0]) };
}

export async function shoot(target, opt = {}) {
  const [W, H] = String(opt.size || '1920x1080').split('x').map(Number);
  const steps = Number(opt.steps || 0), first = Number(opt.first ?? 3000), wait = Number(opt.wait ?? 2000);
  const key = opt.key || 'ArrowRight', name = opt.name || 'shot';
  const out = path.resolve(opt.out || path.join('shots', today()));
  fs.mkdirSync(out, { recursive: true });

  let url = target, server = null;
  if (!/^https?:\/\//.test(target)) {
    const p = path.resolve(target);
    const isFile = fs.existsSync(p) && fs.statSync(p).isFile();
    const root = isFile ? path.dirname(p) : p;
    if (!fs.existsSync(root)) throw new Error(`없는 경로: ${target}`);
    const s = await serve(root);
    server = s.server;
    url = `http://127.0.0.1:${s.port}/${isFile ? path.basename(p) : ''}`;
  }
  if (opt.hash) url += opt.hash;

  const c = await chrome(W, H, !!opt.gpu);
  const errs = [], rows = [];
  try {
    const t = await (await fetch(`http://127.0.0.1:${c.port}/json/new?about:blank`, { method: 'PUT' })).json();
    const ws = new WebSocket(t.webSocketDebuggerUrl);
    let id = 0; const pend = {};
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; }
      if (m.method === 'Runtime.exceptionThrown') errs.push('EXC ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push('ERR ' + m.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
    };
    const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
    const ev = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
    await new Promise((r) => (ws.onopen = r));
    await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
    await send('Page.enable'); await send('Runtime.enable');
    await send('Page.navigate', { url });
    await sleep(first);
    const renderer = await ev(`(() => { try { const g = document.createElement('canvas').getContext('webgl2'); const x = g.getExtension('WEBGL_debug_renderer_info'); return x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'webgl2'; } catch (e) { return 'WebGL 없음'; } })()`);
    for (let s = 0; s <= steps; s++) {
      if (s > 0) {
        await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key, windowsVirtualKeyCode: key === 'ArrowRight' ? 39 : key === ' ' ? 32 : 0 });
        await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode: key === 'ArrowRight' ? 39 : key === ' ' ? 32 : 0 });
        await sleep(wait);
      }
      const jpeg = opt.jpeg ? Number(opt.jpeg) : 0;
      const file = `${name}-s${s}.${jpeg ? 'jpg' : 'png'}`;
      const shot = await send('Page.captureScreenshot', jpeg ? { format: 'jpeg', quality: jpeg } : { format: 'png' });
      fs.writeFileSync(path.join(out, file), Buffer.from(shot.result.data, 'base64'));
      const val = opt.eval ? await ev(String(opt.eval)) : '';
      rows.push({ file, val });
      console.log(`✓ ${file}${val !== '' && val !== undefined ? '  ' + JSON.stringify(val) : ''}`);
    }
    const md = [`# ${name} — ${today()}`, '', `주소: ${opt.hash ? target + opt.hash : target} · ${W}×${H} · WebGL: ${renderer}`, '',
      '| 파일 | 값 |', '|---|---|', ...rows.map((r) => `| [${r.file}](${r.file}) | ${r.val === '' || r.val === undefined ? '—' : String(JSON.stringify(r.val)).replace(/\|/g, '/')} |`),
      '', errs.length ? `## 콘솔 오류\n${errs.map((e) => `- ${e}`).join('\n')}` : '콘솔 오류 없음'].join('\n');
    fs.writeFileSync(path.join(out, `${name}.md`), md + '\n');
    console.log(`\n${out}/${name}.md · WebGL ${renderer}${errs.length ? ` · 콘솔 오류 ${errs.length}` : ''}`);
    ws.close();
    return errs.length;
  } finally {
    c.proc.kill();
    server?.close();
    try { fs.rmSync(c.dir, { recursive: true, force: true }); } catch {}
  }
}
