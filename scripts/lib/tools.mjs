// 이 컴퓨터에서 쓸 수 있는 도구를 찾는다(doctor) · Blender 스크립트를 헤드리스로 돌린다(blender).
// 3D 품질 목표를 정할 때 에이전트가 먼저 본다(references/3d-quality.md "도구 확인").
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync, spawn } from 'node:child_process';

const which = (cmd) => {
  const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', [cmd], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.split('\n')[0].trim() : null;
};
const first = (list) => list.filter(Boolean).find((p) => fs.existsSync(p)) || null;

export function findBlender() {
  return first([
    process.env.BLENDER_PATH,
    '/Applications/Blender.app/Contents/MacOS/Blender',
    '/usr/bin/blender', '/usr/local/bin/blender', '/snap/bin/blender',
    'C:/Program Files/Blender Foundation/Blender/blender.exe',
  ]) || which('blender');
}
export function findChrome() {
  return first([
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome', '/usr/bin/chromium', 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  ]);
}
const ver = (bin, args, re) => {
  if (!bin) return null;
  const r = spawnSync(bin, args, { encoding: 'utf8', timeout: 20000 });
  const m = `${r.stdout || ''}${r.stderr || ''}`.match(re);
  return m ? m[1] : '있음';
};

export function doctor() {
  const blender = findBlender();
  const rows = [
    ['node', process.version, '덱 CLI'],
    ['chrome', findChrome() ? '있음' : null, '검수 캡처 · shoot · build3d(three.js 헤드리스)'],
    ['blender', blender ? ver(blender, ['-b', '--factory-startup', '--version'], /Blender (\d+\.\d+(?:\.\d+)?)/) : null, 'Cycles 굽기(AO·조명 HDR)·영상 렌더·모델 다듬기 — 없어도 덱은 된다'],
    ['ffmpeg', ver(which('ffmpeg'), ['-version'], /ffmpeg version (\S+)/), '렌더 프레임 → mp4(오프닝 영상)'],
    ['gltfpack', which('gltfpack') ? '있음' : null, 'GLB 줄이기(meshopt) — 없으면 Blender Draco로'],
    ['gltf-transform', which('gltf-transform') ? '있음' : null, 'GLB 검사·줄이기(선택)'],
  ];
  const w = Math.max(...rows.map((r) => r[0].length));
  for (const [k, v, use] of rows) console.log(`${v ? '✓' : '·'} ${k.padEnd(w)}  ${(v || '없음').padEnd(10)}  ${use}`);
  const has = Object.fromEntries(rows.map((r) => [r[0], !!r[1]]));
  console.log('\n쓸 수 있는 길(references/3d-quality.md "도구 확인"):');
  console.log(has.blender
    ? '- Blender 있음 → 빛·그늘을 Cycles로 구울 수 있다(AO 정점 색, 조명 리그 HDR). 시험 렌더 1장으로 시간을 재고 예산 안이면 영상도.'
    : '- Blender 없음 → three.js 안에서 해결한다(절차형 환경맵, 실시간 그늘·반사, build3d 굽기). 설치를 권하지 않고 그대로 진행.');
  if (has.blender && !has.ffmpeg) console.log('- ffmpeg 없음 → 영상은 만들지 않는다(실시간 오프닝으로).');
  return has;
}

// Blender 스크립트를 헤드리스로: deck.mjs blender <script.py> [-- 인자]
// 이름만 주면 스킬 scripts/blender/<이름>.py, 경로면 그 파일. 출력은 그대로 터미널에.
export function runBlender(script, pass, KIT) {
  const bin = findBlender();
  if (!bin) { console.error('Blender를 찾지 못했다(BLENDER_PATH로 지정 가능). Blender 없이 가는 길: references/3d-quality.md'); return Promise.resolve(2); }
  let file = path.resolve(script);
  if (!fs.existsSync(file)) {
    const k = path.join(KIT, 'scripts', 'blender', script.endsWith('.py') ? script : `${script}.py`);
    if (fs.existsSync(k)) file = k; else { console.error('스크립트 없음:', script); return Promise.resolve(2); }
  }
  const args = ['-b', '--factory-startup', '-P', file, '--', ...pass];
  console.log(`blender ${args.join(' ')}`);
  return new Promise((res) => {
    const p = spawn(bin, args, { stdio: 'inherit' });
    p.on('exit', (code) => res(code ?? 1));
  });
}
