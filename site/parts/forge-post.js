// 사이 장면 후처리: 깊이와 공간감만 만든다 (빛 효과 없음. 기준: Igloo 실측, work/interlude.md 1 · 6장)
//   장면(깊이 포함) → 심도 흐림(초점 앞·뒤) → 합성(약한 비네트 · 대각 감광 · 그늘 색 · 그레인, 빠른 스크롤에만 색수차)
//   흰색은 그대로 흰색으로 나온다.
// createPost(renderer) → { setSize(w, h, pr), render(scene, cam, o), dispose() }
import * as THREE from 'three';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const OUT = '\n#include <colorspace_fragment>\n';
const MAX_PX = 2.5e6;   // 장면 버퍼 화소 상한(MSAA 4배 · 반정밀 실수)

// 반 해상도로 줄이면서 흐림 반지름(CoC)을 알파에 담는다. 깊이에 따라 단조 증가: 음수 = 초점보다 앞
const cocFS = `
  uniform sampler2D tColor; uniform sampler2D tDepth; uniform vec2 uTexel; uniform float uNear; uniform float uFar;
  uniform float uFocus; uniform float uK; uniform float uKNear; uniform float uDead; varying vec2 vUv;
  float lin(float d){ return uNear * uFar / (uFar - d * (uFar - uNear)); }
  void main(){
    vec3 c = vec3(0.0); float dm = 1.0;
    for (int i = 0; i < 4; i++) { vec2 o = (vec2(float(i / 2), float(i - (i / 2) * 2)) - 0.5) * uTexel; c += clamp(texture2D(tColor, vUv + o).rgb, 0.0, 4.0); dm = min(dm, texture2D(tDepth, vUv + o).x); }
    float d = lin(dm);
    float s = (d - uFocus) / d;
    s *= s < 0.0 ? uKNear : uK;                            // 앞(카메라 쪽)과 뒤의 흐림 세기를 따로 준다
    s = sign(s) * max(abs(s) - uDead, 0.0);
    gl_FragColor = vec4(c * 0.25, clamp(s, -uKNear * 1.7, uK));
  }`;
const dofFS = `
  uniform sampler2D tA; uniform vec2 uTexel; uniform float uMax; varying vec2 vUv;
  float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
  void main(){
    vec4 c0 = texture2D(tA, vUv); float cc = c0.a;
    vec3 acc = c0.rgb; float w = 1.0, blur = abs(cc);
    float rot = ign(gl_FragCoord.xy) * 6.2831853;
    for (int i = 0; i < 28; i++) {
      float f = (float(i) + 0.5) / 28.0, r = sqrt(f) * uMax, a = float(i) * 2.39996323 + rot;
      vec4 s = texture2D(tA, vUv + vec2(cos(a), sin(a)) * r * uTexel);
      float e = s.a > cc ? min(abs(s.a), abs(cc)) : abs(s.a);   // 뒤의 것은 앞의 선명한 것 위로 번지지 않는다
      float k = smoothstep(r - 1.0, r + 1.0, e);
      acc += s.rgb * k; w += k; blur += e * k;
    }
    gl_FragColor = vec4(acc / w, blur / w);
  }`;
const finalFS = `
  uniform sampler2D tScene; uniform sampler2D tDof; uniform float uDofOn; uniform float uCA; uniform float uVig; uniform float uT; uniform float uGrain;
  varying vec2 vUv;
  vec3 at(vec2 uv){ vec3 s = clamp(texture2D(tScene, uv).rgb, 0.0, 4.0); vec4 d = texture2D(tDof, uv); return mix(s, d.rgb, smoothstep(0.35, 2.2, d.a) * uDofOn); }
  float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  void main(){
    vec2 c = vUv - 0.5; vec3 col;
    if (uCA > 0.0005) { vec2 o = c * dot(c, c) * uCA; col = vec3(at(vUv + o).r, at(vUv).g, at(vUv - o).b); } else col = at(vUv);
    float v = smoothstep(0.42, 1.08, length(c * vec2(1.12, 1.0)) * 1.42);
    col *= 1.0 - uVig * (0.2 * v + 0.045 * (1.0 - (vUv.x + vUv.y) * 0.5));   // 비네트 + 대각 감광(Igloo: 0.8 → 1.0 을 약하게)
    float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(col, col * vec3(0.955, 0.985, 1.035), clamp(1.0 - l, 0.0, 1.0) * 0.55 * uVig);   // 그늘은 조금 차갑게
    col += (hash(gl_FragCoord.xy + fract(uT) * 91.7) - 0.5) * uGrain;
    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    ${OUT}
  }`;

export function createPost(renderer) {
  const gl = renderer.getContext();
  if (!renderer.capabilities.isWebGL2 && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('no float target');
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const quad = new THREE.Mesh(tri, null); quad.frustumCulled = false;
  const qs = new THREE.Scene(); qs.add(quad);
  const qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const mat = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false });
  const v2 = () => new THREE.Vector2();
  const M = {
    coc: mat(cocFS, { tColor: { value: null }, tDepth: { value: null }, uTexel: { value: v2() }, uNear: { value: 0.1 }, uFar: { value: 400 }, uFocus: { value: 8 }, uK: { value: 4 }, uKNear: { value: 4 }, uDead: { value: 0.6 } }),
    dof: mat(dofFS, { tA: { value: null }, uTexel: { value: v2() }, uMax: { value: 12 } }),
    fin: mat(finalFS, { tScene: { value: null }, tDof: { value: null }, uDofOn: { value: 1 }, uCA: { value: 0 }, uVig: { value: 0 }, uT: { value: 0 }, uGrain: { value: 0.011 } }),
  };
  const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, w), Math.max(2, h), { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o });
  let main, a, b, hw = 2, hh = 2, sh = 900;
  const drop = () => { [main, a, b].forEach((t) => { if (t) { t.depthTexture?.dispose(); t.dispose(); } }); };

  function setSize(w, h, pr) {
    drop();
    const k = Math.min(1, Math.sqrt(MAX_PX / (w * h * pr * pr)));
    const W = Math.round(w * pr * k), H = Math.round(h * pr * k);
    const depth = new THREE.DepthTexture(W, H); depth.type = THREE.UnsignedIntType; depth.minFilter = depth.magFilter = THREE.NearestFilter;
    main = rt(W, H, { depthBuffer: true, depthTexture: depth, samples: 4 });
    hw = Math.ceil(W / 2); hh = Math.ceil(H / 2); sh = H;
    a = rt(hw, hh); b = rt(hw, hh);
  }
  const pass = (m, target) => { quad.material = m; renderer.setRenderTarget(target); renderer.render(qs, qc); };

  // o: focus(초점 거리) · far / near(뒤 · 앞 흐림 세기 0~1) · ca(색수차) · vig(비네트 0~1) · t(시간)
  function render(scene, cam, o) {
    renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, cam);
    const px = sh / 900, far = o.far ?? 1, near = o.near ?? 1, on = Math.max(far, near) > 0.01;   // 900px 높이 기준 화소
    if (on) {
      const u = M.coc.uniforms; u.tColor.value = main.texture; u.tDepth.value = main.depthTexture; u.uTexel.value.set(1 / main.width, 1 / main.height);
      u.uNear.value = cam.near; u.uFar.value = cam.far; u.uFocus.value = o.focus; u.uK.value = 4.4 * px * far; u.uKNear.value = 4.4 * px * near; u.uDead.value = 0.55 * px;
      pass(M.coc, a);
      M.dof.uniforms.tA.value = a.texture; M.dof.uniforms.uTexel.value.set(1 / hw, 1 / hh); M.dof.uniforms.uMax.value = 4.4 * px * Math.max(far, near * 1.7);
      pass(M.dof, b);
    }
    const f = M.fin.uniforms;
    f.tScene.value = main.texture; f.tDof.value = b.texture; f.uDofOn.value = on ? 1 : 0; f.uCA.value = o.ca ?? 0; f.uVig.value = o.vig ?? 0; f.uT.value = o.t;
    pass(M.fin, null);
  }
  return { setSize, render, dispose() { drop(); Object.values(M).forEach((m) => m.dispose()); tri.dispose(); } };
}
