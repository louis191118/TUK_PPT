// parts 공용 도구. 의존성 없음.
export const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** 부품 css를 한 번만 붙인다. url은 import.meta.url 기준 상대 경로 */
export function css(rel, base) {
  const href = new URL(rel, base).href;
  if (document.querySelector(`link[data-part="${href}"]`)) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet'; l.href = href; l.dataset.part = href;
  document.head.append(l);
}

/** html 문자열 → 요소 하나 */
export function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

/** 보이는지 감시. cb(true|false). 해제 함수를 돌려준다 */
export function watch(el, cb, threshold = 0.3, rootMargin = '0px') {
  const io = new IntersectionObserver((es) => es.forEach((e) => cb(e.isIntersecting, e)), { threshold, rootMargin });
  io.observe(el);
  return () => io.disconnect();
}

/** 상자 너비에 맞춰 --k(배율)를 갱신. cb(k) */
export function fit(box, baseW, cb) {
  const ro = new ResizeObserver(() => { const k = box.clientWidth / baseW; if (k > 0) cb(k); });
  ro.observe(box);
  return () => ro.disconnect();
}

/** 같은 출처 iframe 안 Reveal이 준비될 때까지 기다림 */
export function revealOf(ifr, timeout = 20000) {
  return new Promise((res, rej) => {
    const t0 = performance.now();
    const tick = () => {
      let R = null;
      try { R = ifr.contentWindow && ifr.contentWindow.Reveal; } catch { /* 다른 출처 */ }
      if (R && R.isReady && R.isReady()) return res(R);
      if (performance.now() - t0 > timeout) return rej(new Error('Reveal 준비 안 됨'));
      setTimeout(tick, 120);
    };
    tick();
  });
}

/** 갤러리 덱 23장: [slug, 단계 수, 장 헤드라인]. deck.json 순서, steps = slides/*.md, 헤드라인 = work/copy.md 3절 */
export const SLIDES = [
  ['km-cells', 1, '한 칸 덜 달리면 그만큼 덜 배출'], ['scene3d', 2, '돌아가는 길이 조금 더 길다'], ['asset3d', 4, '보조배터리 안을 열어 보면'],
  ['compare', 2, '느린 길이 덜 배출'], ['flip', 2, '한계: 짧은 길이 연료를 더 쓸 때'], ['trend', 1, '다른 부문은 줄고 수송은 그대로'],
  ['share', 1, '수송 배출 대부분은 도로'], ['scale', 1, '한 번은 작아도 1년이면 520번'], ['history', 2, '정책은 2020년부터 쌓였다'],
  ['how', 2, '길찾기 흐름 그대로, 끝에 확인'], ['formula', 2, '1km 덜 달리면 0.23kg 덜 배출'], ['relation', 1, '이용자가 많을수록 감소폭도 컸다'],
  ['result', 1, '1년이면 이만큼 차이'], ['position', 1, '배출까지 비교하고 도착에 보상'], ['contrast', 1, '같은 길찾기, 끝에 확인 하나'],
  ['chain', 2, '보이면 고르고, 고르면 쌓인다'], ['tree', 1, '배출 계산은 세 갈래'], ['cycle', 1, '쓸수록 기준이 다듬어진다'],
  ['matrix', 1, '세 조건을 다 갖춘 건 하나'], ['gaps', 2, '아직 증명하지 못한 것 셋'], ['screen', 1, '실제 화면에서 고르고 확인'],
  ['filter', 3, '평균은 이렇게 정한다'], ['relations', 1, '누가 무엇을 주고받나'],
];
export const DECK_SRC = new URL('../deck/index.html', import.meta.url).href;
