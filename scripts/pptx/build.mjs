// media/<NN-slug>/manifest.json(analyze.py) → <덱>.pptx  (웹 덱과 같은 화면 + 클릭 단계 애니메이션)
//   node build.mjs --deck <deck 폴더> --media <media> --out <x.pptx> [--config <pptx.json>]
// 장 하나 = PPT 슬라이드 하나. 웹의 단계(→) 하나 = 클릭 하나.
//   들어올 때 움직임(enter): 슬라이드가 열리면 자동 재생 · 단계: 클릭하면 재생
//   페이드 → 바뀐 픽셀만 담은 투명 PNG를 같은 길이·지연으로 페이드 인
//   움직임 → 그 영역 영상(자동 재생) → 끝나는 순간 끝 상태 PNG가 덮음(선명한 정지 화면)
//   반복 장면(special.loop) → 맨 아래 반복 영상(멈출 때까지), 글자는 투명 PNG 층
// 발표자 노트 = deck/slides/<slug>.md의 "## 대본"([→] → [클릭 n]).
// 이식: 숨길 덱 deck/pptx/build.mjs (2026-11-19)를 덱 설정으로 일반화.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const req = createRequire(path.join(HERE, 'package.json'));
const pptxgenMod = req('pptxgenjs'), pptxgen = pptxgenMod.default || pptxgenMod;
const JSZip = req('jszip');
const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const DECK = path.resolve(arg('--deck', 'deck'));
const MEDIA = path.resolve(arg('--media', path.join(DECK, 'pptx', 'media')));
const deck = JSON.parse(fs.readFileSync(path.join(DECK, 'deck.json'), 'utf8'));
const CFG = arg('--config') ? JSON.parse(fs.readFileSync(arg('--config'), 'utf8')) : (deck.pptx || {});
const OUT = path.resolve(arg('--out', path.join(DECK, 'pptx', `${(deck.title || 'deck').split(/\s+[—-]\s+/)[0].replace(/[\\/:*?"<>|]/g, '')}.pptx`)));

const PX = 13.333333 / 1920; // px → inch
const box = (o) => ({ x: o.x * PX, y: o.y * PX, w: o.w * PX, h: o.h * PX });

function script(slug) {
  const f = path.join(DECK, 'slides', `${slug}.md`);
  if (!fs.existsSync(f)) return '';
  const md = fs.readFileSync(f, 'utf8');
  const m = md.match(/## 대본\s*\n([\s\S]*?)(?=\n## |\s*$)/);
  if (!m) return '';
  return m[1].trim().split(/\s*\[→\]\s*/).map((s, i) => (i ? `[클릭 ${i}] ` : '') + s).join('\n\n');
}
const dataUri = (f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');

const pres = new pptxgen();
pres.layout = 'LAYOUT_WIDE';
pres.title = deck.title || '';
pres.author = CFG.author || deck.author || deck.team || '';
const plans = []; // 슬라이드마다 애니메이션 계획 (이름으로 기록 → 저장 뒤 XML에서 id로 바꿈)

function addSlide(dir, notes, opt = {}) {
  const man = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  const s = pres.addSlide();
  s.background = { color: 'FFFFFF' };
  const plan = { groups: [], loops: [], hidden: !!opt.hidden, links: [] };
  let n = 0;
  const name = (p) => `${p}-${++n}`;
  const full = { x: 0, y: 0, w: 1920, h: 1080 };
  if (man.loop) {
    const L = man.loop, nm = name('loop');
    s.addMedia({ type: 'video', path: path.join(dir, L.file), cover: dataUri(path.join(dir, L.poster)), objectName: nm, ...box(L) });
    plan.loops.push({ name: nm, dur: L.dur });
  }
  s.addImage({ path: path.join(dir, man.base), objectName: name('base'), ...box(full) });
  let stopNext = null; // 다음 클릭에 감출 반복 조각(연간 장 숨쉬는 점)
  for (const g of man.segs) {
    if (g.kind === 'loopclip') {
      // 바로 앞 그룹(들어오기) 끝에 이어서 반복 재생, 다음 클릭에 감춤
      const prevG = plan.groups.at(-1) || (plan.groups.push({ click: false, fx: [] }), plan.groups.at(-1));
      const endT = Math.max(0, ...prevG.fx.map((f) => (f.delay || 0) + (f.dur || 0)));
      const nm = name('loop');
      s.addMedia({ type: 'video', path: path.join(dir, g.file), cover: dataUri(path.join(dir, g.poster)), objectName: nm, ...box(g) });
      prevG.fx.push({ type: 'appear', name: nm, delay: endT }, { type: 'play', name: nm, delay: endT, dur: g.dur });
      stopNext = nm;
      continue;
    }
    const group = { click: g.seg !== 'enter', fx: [] };
    if (stopNext && group.click) { group.fx.push({ type: 'hide', name: stopNext, delay: 0 }); stopNext = null; }
    if (!g.items) { if (group.click) plan.groups.push(group); continue; }
    for (const it of g.items) {
      if (it.kind === 'fade') {
        const nm = name(g.seg);
        s.addImage({ path: path.join(dir, it.file), objectName: nm, ...box(it) });
        group.fx.push({ type: 'fade', name: nm, delay: it.delay, dur: it.dur });
      } else if (it.kind === 'video') {
        const nm = name(g.seg + 'v');
        s.addMedia({ type: 'video', path: path.join(dir, it.file), cover: dataUri(path.join(dir, it.poster)), objectName: nm, ...box(it) });
        group.fx.push({ type: 'appear', name: nm, delay: it.delay }, { type: 'play', name: nm, delay: it.delay, dur: it.dur });
        if (it.end) {
          const en = name(g.seg + 'e');
          s.addImage({ path: path.join(dir, it.end.file), objectName: en, ...box(it.end) });
          group.fx.push({ type: 'appear', name: en, delay: it.delay + it.dur });
        }
      }
    }
    plan.groups.push(group);
  }
  // 장 끝 빈 클릭이 남지 않게: 끝의 빈 그룹 제거
  while (plan.groups.length && plan.groups.at(-1).click && !plan.groups.at(-1).fx.length) plan.groups.pop();
  if (man.final && plan.groups.length) {
    const last = plan.groups.at(-1), nm = name('final');
    const endT = Math.max(0, ...last.fx.map((f) => (f.delay || 0) + (f.dur || 0)));
    s.addImage({ path: path.join(dir, man.final), objectName: nm, ...box(full) });
    last.fx.push({ type: 'appear', name: nm, delay: endT + 0.05 });
  }
  for (const l of opt.links || []) {
    // 투명 사각형 → 다른 슬라이드로 가는 링크(출처 팝업 등)
    const nm = name('link');
    s.addShape(pres.ShapeType.rect, { ...box(l), fill: { color: 'FFFFFF', transparency: 100 }, line: { type: 'none' }, objectName: nm,
      hyperlink: { slide: l.slide, tooltip: l.tip || '' } });
  }
  if (notes) s.addNotes(notes);
  plans.push(plan);
  return s;
}

// 본편 + 덧붙임(설정 pages: 장 안에서 여는 팝업 쪽 → 숨김 슬라이드, 여는 자리·넘기는 자리는 링크)
const order = [];
deck.slides.forEach((slug, i) => order.push({ dir: path.join(MEDIA, `${String(i + 1).padStart(2, '0')}-${slug}`), slug }));
const LINKS = {};
for (const P of CFG.pages || []) {
  const n = P.count || 1, opener = `${String(deck.slides.indexOf(P.slide) + 1).padStart(2, '0')}-${P.slide}`;
  for (let k = 1; k <= n; k++) order.push({ dir: path.join(MEDIA, `x-${P.name}-${k}`), slug: P.name, hidden: true, notes: (P.notes || [])[k - 1] || '' });
  if (P.link) (LINKS[opener] ||= []).push({ ...P.link, to: `x-${P.name}-1`, tip: P.tip || '' });
  for (let k = 1; k <= n; k++) (LINKS[`x-${P.name}-${k}`] ||= []).push({ x: 0, y: 0, w: 1920, h: 1080, to: k < n ? `x-${P.name}-${k + 1}` : opener, tip: k < n ? '다음 쪽' : '돌아가기' });
}
const index = Object.fromEntries(order.map((o, i) => [o.dir.split('/').pop(), i + 1]));
let made = 0;
for (const o of order) {
  if (!fs.existsSync(path.join(o.dir, 'manifest.json'))) { console.warn('없음(건너뜀):', o.dir); continue; }
  const links = (LINKS[o.dir.split('/').pop()] || []).map((l) => ({ ...l, slide: index[l.to] }));
  addSlide(o.dir, o.notes ?? script(o.slug), { hidden: o.hidden, links });
  made++;
}
if (!made) { console.error('만들 슬라이드가 없다: ' + MEDIA); process.exit(1); }

// ── 저장 → 슬라이드 XML에 애니메이션(p:timing) 주입 ──
const buf = await pres.write({ outputType: 'nodebuffer' });
const zip = await JSZip.loadAsync(buf);

function timingXml(plan, ids) {
  let id = 2;
  const T = () => ++id;
  const sp = (nm) => `<p:tgtEl><p:spTgt spid="${ids[nm]}"/></p:tgtEl>`;
  const ms = (s) => Math.max(0, Math.round(s * 1000));
  const effect = (f, nodeType) => {
    if (f.type === 'play') {
      return `<p:par><p:cTn id="${T()}" presetID="1" presetClass="mediacall" presetSubtype="0" fill="hold" nodeType="${nodeType}"><p:stCondLst><p:cond delay="${ms(f.delay)}"/></p:stCondLst><p:childTnLst>`
        + `<p:cmd type="call" cmd="playFrom(0.0)"><p:cBhvr><p:cTn id="${T()}" dur="${ms(f.dur)}" fill="hold"/>${sp(f.name)}</p:cBhvr></p:cmd></p:childTnLst></p:cTn></p:par>`;
    }
    const set = `<p:set><p:cBhvr><p:cTn id="${T()}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn>${sp(f.name)}<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set>`;
    if (f.type === 'hide') {
      return `<p:par><p:cTn id="${T()}" presetID="1" presetClass="exit" presetSubtype="0" fill="hold" nodeType="${nodeType}"><p:stCondLst><p:cond delay="${ms(f.delay)}"/></p:stCondLst><p:childTnLst>${set.replace('"visible"', '"hidden"')}</p:childTnLst></p:cTn></p:par>`;
    }
    if (f.type === 'appear') {
      return `<p:par><p:cTn id="${T()}" presetID="1" presetClass="entr" presetSubtype="0" fill="hold" nodeType="${nodeType}"><p:stCondLst><p:cond delay="${ms(f.delay)}"/></p:stCondLst><p:childTnLst>${set}</p:childTnLst></p:cTn></p:par>`;
    }
    // fade (CSS ease-out에 가깝게 감속)
    return `<p:par><p:cTn id="${T()}" presetID="10" presetClass="entr" presetSubtype="0" fill="hold" nodeType="${nodeType}"><p:stCondLst><p:cond delay="${ms(f.delay)}"/></p:stCondLst><p:childTnLst>${set}`
      + `<p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="${T()}" dur="${Math.max(1, ms(f.dur))}" decel="60000"/>${sp(f.name)}</p:cBhvr></p:animEffect></p:childTnLst></p:cTn></p:par>`;
  };
  const groups = [];
  // 반복 영상: 슬라이드 시작과 함께 자동 재생(첫 자동 그룹에 넣는다)
  const auto = [];
  for (const L of plan.loops) auto.push({ type: 'play', name: L.name, delay: 0, dur: L.dur });
  let gs = plan.groups;
  if (gs.length && !gs[0].click) { auto.push(...gs[0].fx); gs = gs.slice(1); }
  const grp = (fx, click, first) => {
    const gid = T(), inner = T();
    const cond = click ? '<p:cond delay="indefinite"/>' : (first ? '<p:cond delay="indefinite"/><p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond>' : '<p:cond delay="0"/>');
    return `<p:par><p:cTn id="${gid}" fill="hold"><p:stCondLst>${cond}</p:stCondLst><p:childTnLst><p:par><p:cTn id="${inner}" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>`
      + fx.map((f, i) => effect(f, i === 0 ? (click ? 'clickEffect' : 'afterEffect') : 'withEffect')).join('')
      + '</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>';
  };
  if (auto.length) groups.push(grp(auto, false, true));
  // 화면을 안 바꾸는 단계(빈 클릭)는 넣지 않는다
  for (const g of gs) if (g.fx.length) groups.push(grp(g.fx, true));
  const body = groups.join('');
  if (!body) return '';
  const vids = Object.keys(ids).filter((k) => /^(loop|s\d+v|enterv)-/.test(k));
  const media = vids.map((v) => {
    const loop = v.startsWith('loop-');
    return `<p:video><p:cMediaNode vol="80000" mute="1"><p:cTn id="${T()}"${loop ? ' repeatCount="indefinite"' : ''} fill="hold" display="0"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst></p:cTn>${sp(v)}</p:cMediaNode></p:video>`;
  }).join('');
  // cTn id를 문서 순서대로 다시 매긴다(PowerPoint가 만드는 모양과 같게)
  let k = 0;
  const fix = (x) => x.replace(/<p:cTn id="\d+"/g, () => `<p:cTn id="${++k}"`);
  return fix(`<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>`
    + `<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>${body}</p:childTnLst></p:cTn>`
    + '<p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>'
    + '<p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq>'
    + media + '</p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>');
}

for (const [i, plan] of plans.entries()) {
  const f = `ppt/slides/slide${i + 1}.xml`;
  let xml = await zip.file(f).async('string');
  // pptxgenjs의 영상 id가 다른 개체 id와 겹칠 수 있다 → 차례대로 새 id
  let next = 2;
  const ids = {};
  xml = xml.replace(/<p:cNvPr id="\d+" name="([^"]*)"/g, (m, nm) => { const id = next++; ids[nm] = id; return `<p:cNvPr id="${id}" name="${nm}"`; });
  const timing = timingXml(plan, ids);
  // 슬라이드 전환 없음 + 애니메이션
  xml = xml.replace('</p:clrMapOvr>', `</p:clrMapOvr>${timing}`);
  if (plan.hidden) xml = xml.replace('<p:sld ', '<p:sld show="0" ');
  zip.file(f, xml);
}
const out = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, out);
console.log('저장:', OUT, (out.length / 1e6).toFixed(1) + 'MB', `${plans.length}장`);
