// 무대 효과: 접촉 그림자 · 반사 바닥 · 빛 번짐 스프라이트. 후처리(EffectComposer) 없이 작은 렌더 타깃만 쓴다.
// 근거(2026-11-19 리서치): three.js 예제 webgl_shadow_contact(아래에서 깊이를 찍어 흐림), addons Reflector(거울 카메라 + 비스듬한 클립 평면).
// 이전 기록: 그림자 맵 + HDR 후처리 + 블룸 = M4에서 약 24fps → 이 파일은 전부 저해상 렌더 타깃 + 단순 셰이더.
import * as THREE from '../vendor/three/three.module.min.js';

const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const quadGeo = new THREE.PlaneGeometry(2, 2);
const QUAD_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

// 9탭 가우스 흐림(가로·세로 한 번씩)
function blurMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, dir: { value: new THREE.Vector2() } },
    vertexShader: QUAD_VS,
    fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 dir; varying vec2 vUv;
      void main(){
        vec4 s = texture2D(tDiffuse, vUv) * .2270270270;
        s += (texture2D(tDiffuse, vUv + dir * 1.3846153846) + texture2D(tDiffuse, vUv - dir * 1.3846153846)) * .3162162162;
        s += (texture2D(tDiffuse, vUv + dir * 3.2307692308) + texture2D(tDiffuse, vUv - dir * 3.2307692308)) * .0702702703;
        gl_FragColor = s; }`,
    depthTest: false, depthWrite: false,
  });
}

const keep = { c: new THREE.Color(), a: 1 };
function begin(renderer) {
  keep.t = renderer.getRenderTarget();
  renderer.getClearColor(keep.c); keep.a = renderer.getClearAlpha();
  keep.tm = renderer.toneMapping;
  renderer.setClearColor(0x000000, 0);
}
function end(renderer) {
  renderer.setRenderTarget(keep.t);
  renderer.setClearColor(keep.c, keep.a);
  renderer.toneMapping = keep.tm;
}

// ── 접촉 그림자: 바닥 아래 직교 카메라가 위를 보고 깊이(가까울수록 짙게)를 찍은 뒤 두 번 흐린다 ──
export function contactShadow(renderer, { w = 8, h = 4.4, res = 512, height = 0.75, darkness = 1.6, blur = 2.2, opacity = 0.9 } = {}) {
  const group = new THREE.Group();
  const rh = Math.round(res * h / w);
  const rtA = new THREE.WebGLRenderTarget(res, rh); rtA.texture.generateMipmaps = false;
  const rtB = new THREE.WebGLRenderTarget(res, rh); rtB.texture.generateMipmaps = false;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: rtA.texture, transparent: true, opacity, depthWrite: false, toneMapped: false }));
  plane.scale.y = -1;
  plane.renderOrder = -1;
  plane.raycast = () => {};
  group.add(plane);
  const cam = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 0, height);
  cam.rotation.x = Math.PI / 2;
  group.add(cam);

  const depthMat = new THREE.MeshDepthMaterial();
  const dk = { value: darkness };
  depthMat.onBeforeCompile = (sh) => {
    sh.uniforms.darkness = dk;
    sh.fragmentShader = 'uniform float darkness;\n' + sh.fragmentShader.replace(
      'gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );',
      'gl_FragColor = vec4( vec3( 0.0 ), ( 1.0 - fragCoordZ ) * darkness );');
  };
  depthMat.depthTest = false; depthMat.depthWrite = false;

  const bm = blurMaterial();
  const quad = new THREE.Mesh(quadGeo, bm);
  const pass = (from, to, dx, dy) => {
    bm.uniforms.tDiffuse.value = from.texture;
    bm.uniforms.dir.value.set(dx / res, dy / rh);
    renderer.setRenderTarget(to); renderer.clear(); renderer.render(quad, quadCam);
  };

  // hide(true/false): 그림자를 드리우면 안 되는 것(유령 껍데기·빛 스프라이트·바닥들)을 잠깐 숨긴다
  // mask: 그릴 레이어(비트). 기본 = 레이어 0(전부)
  const update = (scene, hide, mask = 1) => {
    cam.layers.mask = mask;
    begin(renderer);
    const bg = scene.background; scene.background = null;
    const ov = scene.overrideMaterial; scene.overrideMaterial = depthMat;
    plane.visible = false; hide?.(true);
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(rtA); renderer.clear(); renderer.render(scene, cam);
    scene.overrideMaterial = ov; scene.background = bg;
    plane.visible = true; hide?.(false);
    pass(rtA, rtB, blur, 0); pass(rtB, rtA, 0, blur);
    pass(rtA, rtB, blur * 0.45, 0); pass(rtB, rtA, 0, blur * 0.45);
    end(renderer);
  };
  return { group, plane, update, setOpacity: (o) => { plane.material.opacity = o; } };
}

// ── 반사 바닥: Reflector와 같은 거울 카메라(비스듬한 클립 평면). 반 해상도, 5탭으로 살짝 흐리고 가장자리로 사라진다 ──
export function mirrorFloor(renderer, { w = 40, h = 40, res = 0.5, strength = 0.2, fade = [4.6, 2.9] } = {}) {
  const rt = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType });
  rt.texture.generateMipmaps = false;
  const textureMatrix = new THREE.Matrix4();
  const mat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: rt.texture }, textureMatrix: { value: textureMatrix }, uStr: { value: strength },
      uPx: { value: new THREE.Vector2() }, uFade: { value: new THREE.Vector2(...fade) } },
    vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec2 vP;
      void main(){ vUv = textureMatrix * vec4(position, 1.); vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uStr; uniform vec2 uPx, uFade; varying vec4 vUv; varying vec2 vP;
      void main(){
        vec2 uv = vUv.xy / vUv.w;
        vec4 c = texture2D(tDiffuse, uv) * .36;
        c += texture2D(tDiffuse, uv + vec2(uPx.x, uPx.y) * 1.5) * .16;
        c += texture2D(tDiffuse, uv + vec2(-uPx.x, uPx.y) * 1.5) * .16;
        c += texture2D(tDiffuse, uv + vec2(uPx.x, -uPx.y) * 1.5) * .16;
        c += texture2D(tDiffuse, uv + vec2(-uPx.x, -uPx.y) * 1.5) * .16;
        float r = length(vP / uFade);
        float f = 1. - smoothstep(.25, 1., r);
        gl_FragColor = vec4(c.rgb / max(c.a, 1e-4), c.a * uStr * f);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = -2;
  mesh.raycast = () => {};

  const vcam = new THREE.PerspectiveCamera();
  const plane = new THREE.Plane(), normal = new THREE.Vector3(), rp = new THREE.Vector3(), cp = new THREE.Vector3();
  const rot = new THREE.Matrix4(), look = new THREE.Vector3(), view = new THREE.Vector3(), target = new THREE.Vector3();
  const clip = new THREE.Vector4(), q = new THREE.Vector4(), size = new THREE.Vector2();

  const update = (scene, camera, hide, mask = 1) => {
    vcam.layers.mask = mask;
    mesh.updateMatrixWorld();
    rp.setFromMatrixPosition(mesh.matrixWorld);
    cp.setFromMatrixPosition(camera.matrixWorld);
    rot.extractRotation(mesh.matrixWorld);
    normal.set(0, 0, 1).applyMatrix4(rot);
    view.subVectors(rp, cp);
    if (view.dot(normal) > 0) { mesh.visible = false; return; }
    view.reflect(normal).negate().add(rp);
    rot.extractRotation(camera.matrixWorld);
    look.set(0, 0, -1).applyMatrix4(rot).add(cp);
    target.subVectors(rp, look).reflect(normal).negate().add(rp);
    vcam.position.copy(view);
    vcam.up.set(0, 1, 0).applyMatrix4(rot).reflect(normal);
    vcam.lookAt(target);
    vcam.far = camera.far;
    vcam.updateMatrixWorld();
    vcam.projectionMatrix.copy(camera.projectionMatrix);
    textureMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse).multiply(mesh.matrixWorld);
    plane.setFromNormalAndCoplanarPoint(normal, rp).applyMatrix4(vcam.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e = vcam.projectionMatrix.elements;
    q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w;
    vcam.projectionMatrixInverse.copy(vcam.projectionMatrix).invert();

    renderer.getDrawingBufferSize(size);
    const rw = Math.max(16, Math.round(size.x * res)), rh = Math.max(16, Math.round(size.y * res));
    if (rt.width !== rw || rt.height !== rh) rt.setSize(rw, rh);
    mat.uniforms.uPx.value.set(1 / rw, 1 / rh);

    begin(renderer);
    mesh.visible = false; hide?.(true);
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, vcam);
    mesh.visible = true; hide?.(false);
    end(renderer);
  };
  return { mesh, update, setStrength: (s) => { mat.uniforms.uStr.value = s; } };
}

// 빛 번짐 스프라이트(블룸 대신): 부드러운 원판, 더하기 혼합
let glowTexCache = null;
export function glowTexture() {
  if (!glowTexCache) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,.55)');
    gr.addColorStop(0.45, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    glowTexCache = new THREE.CanvasTexture(c);
    glowTexCache.colorSpace = THREE.SRGBColorSpace;
  }
  return glowTexCache;
}
export function glowSprite(color = '#DCEBFF', size = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  s.scale.setScalar(size);
  s.raycast = () => {};
  s.renderOrder = 20;
  return s;
}
