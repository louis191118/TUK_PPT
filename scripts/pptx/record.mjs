// 웹 덱(deck/web)을 가상 시계로 돌려 장마다 "들어올 때"와 "단계마다" 움직임을 프레임 단위로 녹화한다.
//   node record.mjs --web <deck/web> --out <dir> [--config <pptx.json>] [--only cover,car-five] [--fps 30] [--noloop]
// 출력: <out>/<NN>-<slug>/<seg>/f0000.png … + meta.json  (seg = enter, s1, s2, … · loop · pulse)
// 가상 시계: performance.now · Date.now · requestAnimationFrame · setTimeout/Interval 을 페이지 안에서 바꿔 치우고,
//   CSS 전환·애니메이션은 Web Animations API로 멈춰 두고 currentTime을 직접 맞춘다 → 느린 3D(소프트웨어 WebGL)도 프레임이 정확하다.
// 장별 특수 처리는 deck.json의 "pptx" 항목(references/stages/pptx.md):
//   special.<slug>.loop  { sel, period, xfade }    계속 흐르는 칸(3D 반복 등): 글자 층은 투명 배경으로, 그 칸만 따로 반복 영상
//   special.<slug>.pulse { css, delay, period }    0단계에서 끝없이 숨쉬는 것: 본 녹화에서는 css로 멈추고 한 주기만 따로
//   special.<slug>.app   { frame, ready, steps:[{sel,text?,max?}] }   iframe 앱을 발표 경로대로 눌러 가며 단계마다 녹화
//   pages: [{ name, slide, open, next?, count }]   장 안에서 여는 팝업 쪽들 → 정지 화면(숨김 슬라이드로 붙는다)
// 이식: 숨길 덱 deck/pptx/record.mjs (2026-11-19)를 덱 설정으로 일반화.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { serve } from '../lib/serve.mjs';
import { chromeBin } from '../lib/capture.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(path.join(HERE, 'package.json'))('playwright-core');
const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const WEB = path.resolve(arg('--web', 'deck/web'));
const OUT = path.resolve(arg('--out', 'deck/pptx/.rec'));
const CFG = arg('--config') ? JSON.parse(fs.readFileSync(arg('--config'), 'utf8')) : {};
const ONLY = arg('--only') ? arg('--only').split(',') : null;
const FPS = Number(arg('--fps', 30));
const HOLD = Number(arg('--hold', 0.6));   // 이만큼(초) 화면이 그대로면 멈춘 것으로 본다
const MAX = Number(arg('--max', 9));       // 한 구간 최대 길이(초)
const SPECIAL = CFG.special || {};

const VCLOCK = () => {
  const RP = performance.now.bind(performance), RD = Date.now;
  const RRAF = window.requestAnimationFrame.bind(window), RCAF = window.cancelAnimationFrame.bind(window);
  const RST = window.setTimeout.bind(window), RCT = window.clearTimeout.bind(window);
  const RSI = window.setInterval.bind(window), RCI = window.clearInterval.bind(window);
  let on = false, now = 0, dOff = 0, rid = 1e7, tid = 1e7;
  const raf = new Map(), timers = new Map(), anims = new Map();
  let log = [];
  const rectOf = (el) => { try { const r = el.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; } catch { return null; } };
  performance.now = () => (on ? now : RP());
  Date.now = () => (on ? dOff + now : RD());
  window.requestAnimationFrame = (cb) => { if (!on) return RRAF(cb); const id = ++rid; raf.set(id, cb); return id; };
  window.cancelAnimationFrame = (id) => { if (raf.has(id)) raf.delete(id); else RCAF(id); };
  window.setTimeout = (cb, ms = 0, ...a) => { if (!on || typeof cb !== 'function') return RST(cb, ms, ...a); const id = ++tid; timers.set(id, { t: now + Math.max(0, +ms || 0), cb, a }); return id; };
  window.clearTimeout = (id) => { if (timers.has(id)) timers.delete(id); else RCT(id); };
  window.setInterval = (cb, ms = 0, ...a) => { if (!on || typeof cb !== 'function') return RSI(cb, ms, ...a); const id = ++tid; const iv = Math.max(1, +ms || 0); timers.set(id, { t: now + iv, cb, a, iv }); return id; };
  window.clearInterval = (id) => { if (timers.has(id)) timers.delete(id); else RCI(id); };
  const syncAnims = () => {
    let pending = 0;
    for (const an of document.getAnimations()) {
      if (!anims.has(an)) {
        anims.set(an, now - (Number(an.currentTime) || 0)); an.pause();
        // 어떤 속성이 어디서 움직였나(분석에서 페이드/움직임 판정에 쓴다)
        let props = [];
        try { props = an.transitionProperty ? [an.transitionProperty] : [...new Set(an.effect.getKeyframes().flatMap((k) => Object.keys(k)))].filter((k) => !/^(offset|easing|composite|computedOffset)$/.test(k)); } catch { /* 무시 */ }
        const tg = an.effect?.target;
        log.push({ props, tg, r0: tg ? rectOf(tg) : null, inf: an.effect?.getComputedTiming().endTime === Infinity });
      }
      const t = now - anims.get(an);
      const end = an.effect?.getComputedTiming().endTime ?? 0;
      if (end !== Infinity && t >= end) { try { an.currentTime = end; an.finish(); } catch { /* 이미 끝남 */ } }
      else { an.currentTime = t; if (end !== Infinity) pending++; }
    }
    return pending;
  };
  window.__vt = {
    get on() { return on; },
    get now() { return now; },
    enable() { if (on) return; now = RP(); dOff = RD() - now; on = true; syncAnims(); },
    // ms만큼 시간을 보낸다: 타이머(시각 순) → rAF 한 번 → CSS 애니메이션 맞춤. 남은 유한 애니메이션 수를 돌려준다
    advance(ms) {
      const target = now + ms;
      for (let guard = 0; guard < 10000; guard++) {
        let best = null;
        for (const [id, t] of timers) if (t.t <= target && (!best || t.t < best[1].t)) best = [id, t];
        if (!best) break;
        const [id, t] = best;
        now = Math.max(now, t.t);
        if (t.iv) t.t += t.iv; else timers.delete(id);
        try { t.cb(...t.a); } catch (e) { console.error(e); }
      }
      now = target;
      const cbs = [...raf.values()]; raf.clear();
      for (const cb of cbs) { try { cb(now); } catch (e) { console.error(e); } }
      return syncAnims();
    },
    pending: () => syncAnims(),
    resetLog() { log = []; return 0; },
    takeLog() {
      const out = log.map((l) => ({ props: l.props, inf: l.inf, r: [l.r0, l.tg ? rectOf(l.tg) : null].filter(Boolean)
        .reduce((a, b) => (a ? [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])] : b), null) }));
      log = [];
      return out;
    },
    rafCount: () => raf.size,
  };
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const { server, port } = await serve(WEB);
  const browser = await chromium.launch({
    executablePath: chromeBin(),
    headless: true,
    args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--hide-scrollbars', '--force-device-scale-factor=1', '--autoplay-policy=no-user-gesture-required'],
  });
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, reducedMotion: 'no-preference' });
  await ctx.addInitScript(VCLOCK);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('  [pageerror]', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('  [console]', m.text().slice(0, 200)); });
  const ready = async () => {
    await page.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 60000 });
    await page.evaluate(() => document.fonts.ready.then(() => 1));
  };
  await page.goto(`http://127.0.0.1:${port}/index.html`);
  await ready();
  await sleep(1500);
  const info = await page.evaluate(() => [...document.querySelectorAll('.reveal .slides > section')].map((s) => ({ slug: s.dataset.slug, steps: s.querySelectorAll('.fragment.step').length })));
  console.log(info.map((s) => `${s.slug}:${s.steps}`).join(' '));
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'slides.json'), JSON.stringify(info.map((s, i) => ({ ...s, dir: `${String(i + 1).padStart(2, '0')}-${s.slug}` }))));

  // 모든 프레임(같은 출처 iframe 포함)에서 시간을 함께 보낸다
  const allFrames = () => page.frames().filter((f) => !f.isDetached());
  const vt = async (fn, ...a) => {
    let pending = 0;
    for (const f of allFrames()) {
      try { pending += (await f.evaluate(([fn, a]) => (window.__vt ? (window.__vt.on || fn === 'enable' ? window.__vt[fn](...a) : 0) : 0), [fn, a])) || 0; } catch { /* 떨어진 프레임 */ }
    }
    return pending;
  };

  const dt = 1000 / FPS;
  const endless = [];
  async function record(dir, action, o = {}) {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    await page.evaluate(() => window.__vt?.resetLog());
    await page.evaluate(action);
    await vt('pending');
    let prev = null, same = 0, n = 0, pending = 0;
    const frames = [];
    for (;;) {
      const buf = await page.screenshot({ type: 'png', omitBackground: !!o.transparent });
      const isSame = prev && buf.equals(prev);
      fs.writeFileSync(path.join(dir, `f${String(n).padStart(4, '0')}.png`), buf);
      frames.push(isSame ? 1 : 0);
      same = isSame ? same + 1 : 0;
      prev = buf;
      n++;
      if (o.frames ? n >= o.frames : same >= (o.hold || HOLD) * FPS && pending === 0) break;
      if (!o.frames && n >= (o.max || MAX) * FPS) {
        console.log(`  ! ${path.relative(OUT, dir)}: ${o.max || MAX}s 안에 멈추지 않음 (계속 움직이는 장면 → deck.json pptx.special에 loop·pulse를 정한다)`);
        endless.push(path.relative(OUT, dir));
        break;
      }
      if (o.realDelay) await sleep(o.realDelay); // 지도 타일 등 실제 시간으로 오는 것
      pending = await vt('advance', dt);
    }
    // 끝의 같은 프레임들은 하나만 남긴다
    let last = n - 1;
    while (!o.frames && last > 0 && frames[last]) { fs.rmSync(path.join(dir, `f${String(last).padStart(4, '0')}.png`)); last--; }
    const anims = await page.evaluate(() => window.__vt?.takeLog() || []);
    const meta = { fps: FPS, frames: last + 1, settled: n < (o.max || MAX) * FPS, anims, ...(o.meta || {}) };
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta));
    return meta;
  }

  const setStyle = (css) => page.evaluate((css) => {
    let st = document.getElementById('__rec');
    if (!st) { st = document.createElement('style'); st.id = '__rec'; document.head.append(st); }
    st.textContent = css;
  }, css);

  const failed = [];
  for (const [h, s] of info.entries()) {
    if (ONLY && !ONLY.includes(s.slug)) continue;
    try { await recordSlide(h, s); } catch (e) {
      console.log(`  ! ${s.slug}: 녹화 실패 → 이 장은 빠진다 (${String(e.message || e).split('\n')[0]})`);
      failed.push(s.slug);
    }
  }
  async function recordSlide(h, s) {
    const sp = SPECIAL[s.slug] || {};
    const base = path.join(OUT, `${String(h + 1).padStart(2, '0')}-${s.slug}`);
    fs.rmSync(base, { recursive: true, force: true });
    // 다른 장에서 실제 시간으로 출발 → 가상 시계 켜고 이 장으로 들어온다
    await page.reload();
    await ready();
    const sec = `section[data-slug="${s.slug}"]`;
    const css = [];
    if (sp.loop) css.push(`html,body,.reveal-viewport,.reveal,.reveal .slides,.reveal .slides>section{background:transparent!important} ${sec} ${sp.loop.sel}{visibility:hidden!important}`);
    if (sp.pulse) css.push(sp.pulse.css);
    await setStyle(css.join('\n'));
    const from = h === 0 ? Math.min(1, info.length - 1) : h - 1;
    await page.evaluate((f) => window.Reveal.slide(f, 0, 0), from);
    await sleep(2500);
    if (sp.app) {
      // 앱은 이 장에 들어올 때 열린다 → 실제 시간으로 들어와 앱이 다 뜰 때까지 기다린 뒤 가상 시계
      const A0 = sp.app;
      await page.evaluate((h) => window.Reveal.slide(h, 0, -1), h);
      await page.waitForFunction(([frame, ready]) => { const d = document.querySelector(frame)?.contentDocument; return !!(d && (ready ? d.querySelector(ready) : d.body?.children.length)); }, [A0.frame, A0.ready || ''], { timeout: 30000 });
      await sleep(A0.settle ?? 5000);
      await vt('enable');
      await record(path.join(base, 'enter'), '0', { frames: 1 });
      for (const [k, A] of (A0.steps || []).entries()) {
        const act = `(() => {
          const d = document.querySelector(${JSON.stringify(A0.frame)}).contentDocument, w = d.defaultView;
          const el = [...d.querySelectorAll(${JSON.stringify(A.sel)})].find((e) => ${JSON.stringify(A.text || '')} === '' || e.textContent.includes(${JSON.stringify(A.text || '')}));
          if (!el) throw new Error('앱에서 못 찾음: ' + ${JSON.stringify(A.sel)});
          el.scrollIntoView({ block: 'nearest' });
          const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
          if (!d.getElementById('__tapcss')) { const st = d.createElement('style'); st.id = '__tapcss';
            st.textContent = '@keyframes __tap{0%{transform:scale(.3);opacity:.55}100%{transform:scale(1.5);opacity:0}}.__tap{position:fixed;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:rgba(17,24,33,.35);pointer-events:none;z-index:99999;animation:__tap .5s ease-out forwards}';
            d.head.append(st); }
          const t = d.createElement('div'); t.className = '__tap'; t.style.left = cx + 'px'; t.style.top = cy + 'px'; d.body.append(t);
          w.setTimeout(() => el.click(), 160);
          w.setTimeout(() => t.remove(), 600);
        })()`;
        const m = await record(path.join(base, `s${k + 1}`), act, { realDelay: 40, max: A.max || 6, hold: 2 });
        console.log(`${s.slug} s${k + 1} ${m.frames}f`);
      }
      return;
    }
    await vt('enable');
    const t0 = Date.now();
    const o = { transparent: !!sp.loop };
    const m0 = await record(path.join(base, 'enter'), `window.Reveal.slide(${h}, 0, -1)`, o);
    console.log(`${s.slug} enter ${m0.frames}f ${(Date.now() - t0) / 1000 | 0}s`);
    if (sp.pulse) {
      // 숨쉬는 것: 멈춤을 풀면 애니메이션이 새로 시작 → 지연 + 한 주기 + 여유
      await setStyle('');
      const P = sp.pulse;
      await record(path.join(base, 'pulse'), '0', { frames: Math.ceil((P.delay + P.period) * FPS) + 1, meta: { delay: P.delay, period: P.period } });
      console.log(`${s.slug} pulse`);
      await setStyle(sp.pulse.css);
      await vt('advance', dt);
    }
    for (let k = 0; k < s.steps; k++) {
      const m = await record(path.join(base, `s${k + 1}`), `window.Reveal.slide(${h}, 0, ${k})`, o);
      console.log(`${s.slug} s${k + 1} ${m.frames}f`);
    }
    if (sp.loop && !args.includes('--noloop')) {
      // 반복 칸만 보이게(흰 바탕) → 반복 길이 + 이음 교차 길이만큼
      await setStyle(`${sec} > *:not(${sp.loop.sel}){visibility:hidden!important}`);
      await vt('advance', dt);
      const L = sp.loop;
      await record(path.join(base, 'loop'), '0', { frames: Math.ceil((L.period + (L.xfade ?? 1.5)) * FPS) + 1, meta: { period: L.period, xfade: L.xfade ?? 1.5 } });
      console.log(`${s.slug} loop ${(Date.now() - t0) / 1000 | 0}s`);
    }
  }
  // 장 안에서 여는 팝업 쪽 → 정지 화면
  for (const P of CFG.pages || []) {
    if (ONLY && !ONLY.includes(P.name)) continue;
    try {
    await page.reload();
    await ready();
    const h = info.findIndex((s) => s.slug === P.slide);
    if (h < 0) { console.log(`  ! pages.${P.name}: 장 ${P.slide} 없음`); continue; }
    await page.evaluate((h) => window.Reveal.slide(h, 0, 0), h);
    await sleep(3000);
    await page.evaluate((sel) => document.querySelector(sel).click(), P.open);
    for (let k = 1; k <= (P.count || 1); k++) {
      await sleep(900);
      const dir = path.join(OUT, `x-${P.name}-${k}`, 'enter');
      fs.rmSync(path.dirname(dir), { recursive: true, force: true });
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'f0000.png'), await page.screenshot({ type: 'png' }));
      fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ fps: FPS, frames: 1 }));
      console.log(P.name, k);
      if (k < (P.count || 1) && P.next) await page.evaluate((sel) => document.querySelector(sel).click(), P.next);
    }
    } catch (e) { console.log(`  ! pages.${P.name}: 녹화 실패 (${String(e.message || e).split('\n')[0]})`); failed.push(P.name); }
  }
  if (failed.length) console.log(`녹화 실패 ${failed.length}장: ${failed.join(', ')} (PPT에서 빠진다)`);
  if (endless.length) console.log(`멈추지 않은 구간 ${endless.length}개: ${endless.join(', ')}`);
  await browser.close();
  server.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
