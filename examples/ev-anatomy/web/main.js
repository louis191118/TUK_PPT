// 전기차 해부 단독 페이지 진입점. 숨길 발표 덱(deck/web/js/main.js)의 reveal 설정·단계 동기화·전체화면 버튼을 그대로 따른다.
// → ← (또는 스페이스) = 단계, 아래 단계 이름 누르기 = 그 단계로, 드래그 = 둘러보기, 휠 = 거리, F = 전체화면.
import Reveal from '../vendor/reveal/reveal.esm.js';
import { createSection, mount, startFilm } from './ev-anatomy.js';

const sec = createSection();
sec.dataset.step = '0';
document.querySelector('.reveal .slides').append(sec);
startFilm(sec); // 오프닝 영상은 reveal·모델을 기다리지 않고 바로

await Reveal.initialize({
  width: 1920, height: 1080, margin: 0, minScale: 0.1, maxScale: 3,
  center: false, hash: true, controls: false, progress: false, slideNumber: false,
  transition: 'none', backgroundTransition: 'none',
});
window.Reveal = Reveal;

// 단계 동기화: section[data-step] = 보인 단계 수
const sync = () => { sec.dataset.step = String(sec.querySelectorAll('.fragment.step.visible').length); };
['ready', 'slidechanged', 'fragmentshown', 'fragmenthidden'].forEach((e) => Reveal.on(e, sync));
sync();

mount(sec, Reveal).catch((err) => console.error('장면 실패', err));

// 전체화면: F 키(reveal 기본) 또는 오른쪽 위 버튼. 버튼은 마우스를 움직일 때만 잠깐 보인다
{
  const root = document.documentElement;
  const isFs = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  const toggle = () => {
    const r = isFs() ? (document.exitFullscreen || document.webkitExitFullscreen).call(document)
      : (root.requestFullscreen || root.webkitRequestFullscreen).call(root);
    r?.catch?.((e) => console.warn('전체화면 전환 거절:', e.message));
  };
  const st = document.createElement('style');
  st.textContent = `.deck-fs{position:fixed;top:20px;right:20px;z-index:1000;width:48px;height:48px;padding:0;display:grid;place-items:center;
    border:1px solid rgba(0,0,0,.12);border-radius:10px;background:rgba(255,255,255,.92);color:#333;cursor:pointer;
    opacity:0;pointer-events:none;transition:opacity .2s}
  .deck-fs.on{opacity:1;pointer-events:auto}.deck-fs:hover{background:#fff;color:#000}
  .deck-fs svg{width:24px;height:24px}`;
  document.head.append(st);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'deck-fs';
  btn.title = btn.ariaLabel = '전체화면 (F)';
  btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>';
  btn.addEventListener('click', () => { toggle(); btn.blur(); btn.classList.remove('on'); });
  document.body.append(btn);
  let t;
  window.addEventListener('mousemove', () => {
    if (isFs()) return;
    btn.classList.add('on');
    clearTimeout(t);
    t = setTimeout(() => btn.classList.remove('on'), 2000);
  });
  const onFs = () => { if (isFs()) btn.classList.remove('on'); };
  document.addEventListener('fullscreenchange', onFs);
  document.addEventListener('webkitfullscreenchange', onFs);
}
document.documentElement.dataset.ready = '1';
