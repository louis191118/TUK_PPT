// 9단계 흐름 + deck/ 파일 나무. 문구: work/copy.md 5절 표.
// mount(el, opts) → { go(i, p?), get index, destroy }   i = 0~8, p = 0~1 전체 진행(레일 선)
// 녹색은 승인 3곳(outline·assets·design)의 점에만 쓴다.
import { css, esc, RM } from './util.js';

export const STEPS = [ // [이름, 한 줄 결론, 명령, Claude가 하는 일, 내가 할 일, 승인]
  ['init', '시작. 무엇을, 누구에게, 몇 분.', '/tuk-ppt init <주제 한 줄>', '첫 줄을 정리하고 빈 칸만 묻습니다. 주제를 조사 질문 4~8개로 나눕니다.', '카드에 답합니다. 채점 기준은 원문 그대로.', 0],
  ['research', '조사. 숫자마다 출처.', '/tuk-ppt research', '질문마다 조사 에이전트가 동시에 움직이고, 장부를 원문과 다시 대조합니다.', '조사 질문을 빼거나 더합니다.', 0],
  ['outline', '이야기. 장마다 설명 목적.', '/tuk-ppt outline', '채점 기준마다 다룰 장을 정하고, 장마다 목적·근거·그림·시간을 표로 만듭니다.', '표를 보고 승인합니다.', 1],
  ['assets', '에셋. 보고 고르기.', '/tuk-ppt assets', '사진·지도·화면·글꼴 후보를 라이선스와 함께 한 페이지에 모읍니다.', '후보를 보고 고릅니다.', 1],
  ['design', '디자인. 대표 장 1장.', '/tuk-ppt design', '가장 복잡한 장 하나를 끝까지 만들고, 강조색과 밀도를 두세 안으로 보여 줍니다.', '시안을 보고 승인합니다.', 1],
  ['build', '제작. 장마다 직접 설계.', '/tuk-ppt build', '장마다 제작 에이전트가 기획·화면·그림을 만들고 조립해 검사합니다.', '처음부터 넘겨 보고 약한 장을 짚습니다.', 0],
  ['scene', '3D. 설명이 될 때만.', '/tuk-ppt scene <slug>', '도식 장면이나 분해 장면을 만들고, 같은 카메라의 평면 그림도 함께 만듭니다.', '움직임의 반복과 세기를 정합니다.', 0],
  ['check', '검수. 오류 0까지.', '/tuk-ppt check', '모든 장·모든 단계를 1920×1080으로 찍어 작은 글자·넘침·출처 없는 숫자를 고칩니다.', '결과 요약을 봅니다.', 0],
  ['review', '평가. 만든 과정을 모르는 눈.', '/tuk-ppt review', '새 평가자가 채점 기준으로만 점수와 개선안을 냅니다.', '반영할 개선안을 고릅니다.', 0],
];
/* deck/ 나무: [이름, 깊이, 생기는 단계]. 남는 파일 칸 = 그 단계에서 생기는 것 */
export const TREE = [
  ['STATE.md', 0, 0], ['brief.md', 0, 0], ['decisions.md', 0, 0], ['deck.json', 0, 0],
  ['research/', 0, 0], ['plan.md', 1, 0], ['summary.md', 1, 1],
  ['evidence/', 0, 1], ['*.json', 1, 1],
  ['outline.md', 0, 2], ['assets.json', 0, 3],
  ['slides/', 0, 5], ['<slug>.md', 1, 5],
  ['web/', 0, 0], ['index.html', 1, 0], ['css/theme.css', 1, 4], ['slides/<slug>.html', 1, 5], ['assets/3d/', 1, 6],
  ['reviews/<날짜>/', 0, 7], ['report.md', 1, 7], ['evaluation.md', 1, 8],
];
/* 남는 파일 칸에 쓰는 경로 (copy.md 표 그대로) */
export const OUT = [
  ['brief.md', 'STATE.md', 'decisions.md', 'deck.json', 'research/plan.md'], ['evidence/*.json', 'research/summary.md'], ['outline.md'], ['assets.json'],
  ['web/css/theme.css'], ['slides/<slug>.md', 'web/slides/<slug>.html'], ['web/assets/3d/'], ['reviews/<날짜>/report.md'], ['reviews/<날짜>/evaluation.md'],
];
const FI = {
  dir: '<svg viewBox="0 0 16 16"><path d="M1.75 3.5h4.1l1.4 1.5h7a.75.75 0 0 1 .75.75v6.5a.75.75 0 0 1-.75.75H1.75a.75.75 0 0 1-.75-.75v-8a.75.75 0 0 1 .75-.75z"/></svg>',
  file: '<svg viewBox="0 0 16 16"><path d="M3.5 1.5h6l3 3v9.25a.75.75 0 0 1-.75.75h-8.25a.75.75 0 0 1-.75-.75V2.25a.75.75 0 0 1 .75-.75z"/><path d="M9.5 1.5v3h3"/></svg>',
};

export function mount(el, opts = {}) {
  const o = { steps: STEPS, tree: TREE, out: OUT, labels: ['Claude가 하는 일', '내가 할 일', '남는 파일'], parts: ['rail', 'main', 'tree'], css: true, onChange: null, ...opts };
  if (o.css) css('./flow.css', import.meta.url);
  el.classList.add('pf');
  const has = (p) => o.parts.includes(p);
  el.innerHTML = `
    ${has('rail') ? `<ol class="pf-rail">${o.steps.map((s) => `<li class="${s[5] ? 'gate' : ''}"><span>${esc(s[0])}</span></li>`).join('')}</ol>` : ''}
    ${has('main') ? `<div class="pf-main">
      <p class="pf-name"><span></span><i class="pf-g" aria-label="승인"></i></p>
      <p class="pf-ko"></p>
      <p class="pf-cmd"><span>$</span><code></code></p>
      <dl class="pf-dl"><dt>${esc(o.labels[0])}</dt><dd class="pf-do"></dd><dt>${esc(o.labels[1])}</dt><dd class="pf-you"></dd><dt>${esc(o.labels[2])}</dt><dd class="pf-out"></dd></dl>
    </div>` : ''}
    ${has('tree') ? `<div class="pf-tree"><p class="pf-root"><span class="pf-fi">${FI.dir}</span>deck/</p><ul>${o.tree.map(([n, d]) => `<li style="--d:${d}"><span class="pf-fi">${n.endsWith('/') ? FI.dir : FI.file}</span><span>${esc(n)}</span></li>`).join('')}</ul></div>` : ''}`;
  const q = (s) => el.querySelector(s);
  const rail = q('.pf-rail'), main = q('.pf-main');
  let cur = -1, swT = 0;

  const paint = (i) => {
    const [id, ko, cmd, doo, you, gate] = o.steps[i];
    q('.pf-name span').textContent = id;
    q('.pf-ko').textContent = ko;
    q('.pf-cmd code').textContent = cmd;
    q('.pf-do').textContent = doo; q('.pf-you').textContent = you;
    q('.pf-out').innerHTML = (o.out[i] || []).map((f) => `<code>${esc(f)}</code>`).join('');
    main.classList.toggle('gate', !!gate);
  };
  const go = (i, p) => {
    i = Math.max(0, Math.min(o.steps.length - 1, i | 0));
    if (rail && p != null) rail.style.setProperty('--p', Math.max(0, Math.min(1, p)).toFixed(4));
    if (i === cur) return;
    const first = cur < 0; cur = i;
    rail?.querySelectorAll('li').forEach((li, k) => { li.classList.toggle('on', k === i); li.classList.toggle('done', k < i); });
    if (rail && p == null) rail.style.setProperty('--p', (i / (o.steps.length - 1)).toFixed(4));
    el.querySelectorAll('.pf-tree li').forEach((li, k) => { const at = o.tree[k][2]; li.classList.toggle('made', at <= i); li.classList.toggle('new', at === i); });
    if (main) {
      if (first || RM) paint(i);
      else { main.classList.add('sw'); clearTimeout(swT); swT = setTimeout(() => { paint(i); main.classList.remove('sw'); }, 200); }
    }
    o.onChange?.(i, o.steps[i][0]);
  };
  rail?.addEventListener('click', (e) => { const li = e.target.closest('li'); if (li) go([...rail.children].indexOf(li)); });
  go(opts.start || 0);

  return {
    root: el, steps: o.steps, go,
    get index() { return cur; },
    destroy() { clearTimeout(swT); el.innerHTML = ''; el.classList.remove('pf'); },
  };
}
