// 목업 화면을 올린 폰 줄 (8 · 9 · 11장).
// 단계: 0 비스듬히 나란히 → 1..n 그 폰이 앞으로 나와 정면. 폰을 눌러도 같다(다시 누르면 제자리).
// 화면: ../shots/<id>.png 를 먼저 올리고, ../media/screens/<id>.mp4(목업 화면 움직임, 2배 해상도, tools/record-screens.js)가 불러와지면 그 영상으로 바꾼다.
//       앞으로 나온 폰은 영상을 처음부터 다시 틀어 들어오는 움직임이 보인다. 동작 줄이기에서는 사진만.
// opts: { screens: ['../shots/p01-scan.png', ...], captions: ['찍기', ...], gap }  api.front(bool) 로 전부 정면.
// 모델: phone (blender/build.py)
import { THREE, C, RM, createStage, model, rrPlane, label } from './kit.js';

export default function mount(el, o = {}) {
  const screens = o.screens || [], n = screens.length, gap = o.gap || 2.1;
  const span = (n - 1) * gap;
  // 폰을 최대한 크게: 보이는 높이 4.35(폰 3.5 + 이름 줄 + 앞으로 나온 폰 여유)에 맞추고, 너비가 모자랄 때만 물러난다
  const st = createStage(el, { cam: [0, 0.13, 8.72], target: [0, -0.22, 0], floor: -2.2, yaw: 0.6, sway: 0.04, fitAspect: Math.max(1.2, (span + 2.6) / 4.35), tempo: 1, ...o.stage });   // UI 화면을 보여 주는 에셋: 박자 조임 제외(tempo.js)
  const PW = 1.66, PH = 3.5, loader = new THREE.TextureLoader();
  let allFront = false;
  const vids = [];
  const api = st.build(n + 1, (lib) => {

  const phones = screens.map((src, k) => {
    const g = new THREE.Group(); g.position.x = -span / 2 + k * gap; st.root.add(g);
    g.add(model(lib, 'phone', { line: 0 }));
    const tex = loader.load(src); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const s = new THREE.Mesh(rrPlane(PW - 0.12, PH - 0.12, 0.2), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); s.position.z = 0.088; g.add(s);
    if (!RM) {   // 화면 움직임: 영상이 준비되면 사진 대신 영상을 입힌다
      const id = src.split('/').pop().replace(/\.\w+$/, '');
      const v = document.createElement('video');
      v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto'; v.setAttribute('muted', '');
      v.addEventListener('loadeddata', () => {
        const vt = new THREE.VideoTexture(v); vt.colorSpace = THREE.SRGBColorSpace; vt.minFilter = THREE.LinearFilter; vt.generateMipmaps = false;
        s.material.map = vt; s.material.needsUpdate = true; v.currentTime = 0; v.play().catch(() => {});
      }, { once: true });
      v.src = new URL(`../media/screens/${id}.mp4`, import.meta.url).href;
      vids[k] = v;
    }
    if (o.captions && o.captions[k]) { const c = label(o.captions[k], { h: 0.3, bg: C.ink }); c.position.set(0, -PH / 2 - 0.3, 0.3); g.add(c); g.userData.cap = c; }
    if (k < n - 1 && o.arrows !== false) { const a = label('→', { h: 0.4, color: C.mid }); a.position.set(g.position.x + gap / 2, 0, 0); st.root.add(a); }
    st.onClick(g, () => api.go(api.step === k + 1 ? 0 : k + 1));
    return g;
  });

  const replay = (k) => { const v = vids[k]; if (v && v.readyState >= 2) { v.currentTime = 0; v.play().catch(() => {}); } };
  const apply = (i, prev = -1) => {
    phones.forEach((g, k) => {
      const on = i === k + 1, idle = i === 0;
      st.to(g.rotation, { y: on || allFront ? 0 : -0.42, x: on || allFront ? 0 : 0.04 }, { dur: 700 });
      st.to(g.position, { z: on ? 0.5 : idle ? 0 : -0.6, y: on ? 0.02 : 0 }, { dur: 700 });
      const s = on ? 1 : idle ? 1 : 0.92;   // 앞으로 나온 폰이 가까워져 커지는 만큼 배율은 그대로: 더 키우면 윗변이 캔버스 밖으로 나간다
      st.to(g.scale, { x: s, y: s, z: s }, { dur: 700 });
      if (on && prev !== i) replay(k);   // 앞으로 나온 폰은 들어오는 움직임부터 다시
    });
    if (i === 0 && prev !== 0) vids.forEach((_, k) => replay(k));
  };
  return { apply, extra: { front(v = !allFront) { allFront = v; apply(api.step, api.step); return api; } } };
  }, o.step || 0);
  const dispose0 = api.dispose;
  api.dispose = () => { vids.forEach((v) => { v.pause(); v.removeAttribute('src'); v.load(); }); dispose0(); };
  return api;
}
