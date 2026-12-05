// deck.mjs pptx — 웹 덱 → 애니메이션 PPTX (녹화 → 조각 → 조립). references/stages/pptx.md
//   녹화(record.mjs): 가상 시계로 장마다 들어올 때·단계마다 프레임을 찍는다 → deck/pptx/.rec
//   조각(analyze.py): 바뀐 픽셀만 투명 PNG(페이드) 또는 H.264 영상(움직임)으로 → deck/pptx/media
//   조립(build.mjs):  PowerPoint 기본 애니메이션(클릭·페이드·영상 재생·반복)으로 쌓는다 → deck/pptx/<제목>.pptx
// 결과는 매크로·HTML 없는 보통 .pptx 라 Windows·Mac PowerPoint에서 같게 돈다. 글자는 그림이라 PPT에서 고칠 수 없다.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { KIT, readJSON, exists } from './util.mjs';

const DIR = path.join(KIT, 'scripts', 'pptx');
const which = (b) => spawnSync(process.platform === 'win32' ? 'where' : 'which', [b], { encoding: 'utf8' }).status === 0;

export function pptxNeeds() {
  const miss = [];
  if (!['playwright-core', 'pptxgenjs', 'jszip'].every((m) => exists(path.join(DIR, 'node_modules', m)))) {
    miss.push({ what: 'npm 패키지(playwright-core·pptxgenjs·jszip, 이 스킬의 scripts/pptx 폴더에만)', fix: `npm install --prefix "${DIR}"` });
  }
  const py = spawnSync('python3', ['-c', 'import numpy, scipy, PIL'], { encoding: 'utf8' });
  if (py.status !== 0) miss.push({ what: 'Python 3 + numpy·scipy·Pillow', fix: 'python3 -m pip install --user numpy scipy pillow' });
  if (!which('ffmpeg')) miss.push({ what: 'ffmpeg (움직이는 부분을 영상으로)', fix: process.platform === 'darwin' ? 'brew install ffmpeg' : 'ffmpeg를 설치해 PATH에 둔다' });
  return miss;
}

function run(cmd, args, label) {
  const t0 = Date.now();
  console.log(`\n── ${label} ──`);
  const r = spawnSync(cmd, args, { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`${label} 실패 (종료 코드 ${r.status})`);
  console.log(`   ${label} ${Math.round((Date.now() - t0) / 1000)}초`);
}

// opt: only(a,b) · skipRecord · out · config(경로) · fps
export async function pptx(deck, opt = {}) {
  const miss = pptxNeeds();
  if (miss.length) {
    console.log('PPT를 만들려면 아래가 더 필요하다 (사용자에게 설치해도 되는지 묻고 실행한다):');
    for (const m of miss) console.log(`  - ${m.what}\n      ${m.fix}`);
    return 3;
  }
  const dj = readJSON(path.join(deck, 'deck.json'));
  let cfgPath = opt.config ? path.resolve(opt.config) : null;
  if (!cfgPath) {
    cfgPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tuk-pptx-')), 'pptx.json');
    fs.writeFileSync(cfgPath, JSON.stringify(dj.pptx || {}));
  }
  const work = path.join(deck, 'pptx');
  const rec = path.join(work, '.rec'), media = path.join(work, 'media');
  fs.mkdirSync(work, { recursive: true });
  const only = opt.only ? ['--only', String(opt.only)] : [];
  try {
    if (!opt.skipRecord) run(process.execPath, [path.join(DIR, 'record.mjs'), '--web', path.join(deck, 'web'), '--out', rec, '--config', cfgPath, '--fps', String(opt.fps || 30), ...only], '녹화 (장마다 수십 초~몇 분)');
    run('python3', [path.join(DIR, 'analyze.py'), rec, media, ...only], '조각 만들기');
    const outArgs = opt.out ? ['--out', path.resolve(opt.out)] : [];
    run(process.execPath, [path.join(DIR, 'build.mjs'), '--deck', deck, '--media', media, '--config', cfgPath, ...outArgs], 'PPTX 조립');
  } catch (e) {
    console.error(e.message);
    return 1;
  }
  return 0;
}
