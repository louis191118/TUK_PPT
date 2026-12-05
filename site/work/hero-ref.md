# 첫 화면(히어로) 비주얼 레퍼런스 — REA 실측 (2026-12-05)

모든 캡처는 REA `capture_browser_scenario`, Chrome 헤드리스, 1440×900, reduced_motion `no-preference`. 첫 장은 로드 후 4~9초, 둘째 장은 PageDown 한 번 뒤.
캡처: `site/_qa/ref/hero/<사이트>-1.png`(첫 화면), `-3.png`(스크롤 뒤), 묶음 `sheet-hero.jpg`, `sheet-more.jpg`.
표기: **[관찰]** = 캡처·네트워크·DOM·스크립트에서 직접 본 것, **[추정]** = 그로부터 짐작한 것.

## 1. 화면 캡처 9곳 요약

| 사이트 | Evidence | 히어로 비주얼의 정체 | 화면 비율 | 빛·재질 | 글과 비주얼의 위계 |
|---|---|---|---|---|---|
| Vercel | ev_72bd8730… | 흰 바탕 한가운데 검은 삼각형 하나, 아래로 번지는 부드러운 그림자·빛 | 오브젝트는 폭 약 15%지만 주위 빈 흰 면 전체가 무대 | 무광 검정 + 바닥에 떨어지는 GI 빛 | 왼쪽 큰 2줄 헤드라인, 오른쪽 작은 목록. 비주얼이 가운데를 잡는다 |
| Resend | ev_05dc02de… | 검은 유광 루빅스 큐브(3D) | 오른쪽 약 40% | 어두운 방, 큐브 모서리에만 하이라이트 | 왼쪽 세리프 헤드라인, 오른쪽 사물 |
| Raycast | ev_88117385… | 붉은 사선 슬랫이 화면을 가로지르는 3D 그래픽 | 화면 폭 약 70%, 글 뒤 | 빛나는 판 + 입자 결 | 글을 비주얼 한가운데에 얹음 |
| igloo.inc | ev_402416d8… | 이글루 블록이 흩어졌다 조립되는 실시간 3D 장면 | 화면 전체 | 눈·얼음 재질, 블록 이음새가 빛남 | 글은 작게, 장면이 전부 |
| Linear | ev_29e6d76b… | 제품 UI를 크게 확대한 화면 | 아래 절반 이상 | 어두운 UI, 얕은 그림자 | 위 헤드라인 2줄 → 아래 UI |
| Framer | ev_569ad636… | 제품 편집 화면 + 빛나는 파란 테두리 | 아래 절반 | 어두운 바탕, 네온 테두리 | 위 헤드라인 → 아래 UI |
| Clerk | ev_aeca886c… | 로그인 UI 카드 여러 장이 겹친 목업 | 아래 절반 | 흰 바탕, 옅은 그림자 | 위 헤드라인 → 아래 UI |
| Warp | ev_4de093a4… | 점 격자 "factory" 도식 | 아래 절반 | 흰 바탕, 파란 점 | 모노 헤드라인 → 도식 |
| Cursor | ev_ece56d27… | (캡처 시점) 안내 문구만, 비주얼 없음 | — | — | 참고 제외 |
| Lovable | ev_27f782d6… | 봇 확인 화면이 떠서 히어로를 못 봄(자동 통과 시도 안 함) | — | — | 참고 제외 |

모션(관찰): Raycast·igloo는 로드 직후 비주얼이 움직이며 나타남. Linear·Clerk·Framer는 글 페이드 + UI 정지. 스크롤 시 igloo는 장면이 다음 상태로 넘어가고(블록 분해), Raycast는 비주얼이 사라지고 제품 창이 올라옴.

## 2. 구현 방식 — 비주얼이 강한 4곳을 뜯어본 결과

### Vercel (네트워크·스크립트: ev_b4810105…)
- [관찰] 히어로 전용 청크에서 렌더러를 고른다: URL 인자 `heroRenderer` 값 `webgpu` | `webgl` | `static`. `navigator.gpu`가 있으면 WebGPU, 없으면 WebGL2(+ `EXT_color_buffer_float` 확장 필요), 둘 다 안 되면 `static`.
- [관찰] `OffscreenCanvas` + `Worker`로 그린다(“OffscreenCanvas is unavailable.”, “Worker is unavailable.” 메시지 존재) → 메인 스레드를 막지 않음.
- [관찰] 설정 이름에 `probeDensity`, `cascadeCount` → [추정] Radiance Cascades 방식의 2D 전역 조명. 삼각형 주위의 부드러운 빛 번짐이 이것.
- [관찰] `prefers-reduced-motion: reduce`이면 “Reduced motion is enabled.”로 실시간을 끄고 정지 화면. 좁은 화면(≤1023px)에서는 DPR을 1.5로 제한.
- [관찰] 폴백 이미지 `fallback-dark-glow-desktop/mobile` 요청.
- 에셋: 3D 모델·텍스처 없음, 셰이더로만.

### Resend (네트워크: ev_28789e84…)
- [관찰] `https://resend.com/static/cube.splinecode` → Spline 런타임으로 큐브를 그린다.
- [관찰] 같은 구도의 `cube-fallback.jpg`, `3d-*-fallback.jpg`를 먼저 받는다 → 포스터 이미지 → 실시간으로 바꾸는 로딩 전략.
- [관찰] 배경은 `bg-hero-1.jpg`(1920 폭, q=100) 이미지.
- [추정] 큐브의 유광 검정·모서리 하이라이트는 Spline의 환경맵 + 매트캡 계열 재질.

### Raycast (DOM: ev_af96fe00…, 네트워크: ev_6f65d1e1…)
- [관찰] 히어로 배경에 `<canvas data-engine="three.js r186 webgpu" width="1200" height="954">` — three.js WebGPU 렌더러. 캔버스는 화면보다 작은 1200×954(=내부 해상도를 낮춰 성능 확보).
- [관찰] 히어로 영역 클래스 `heroBackground`(캔버스) 위에 `heroText fadeInUp`(글).
- [관찰] 3D 모델·텍스처 요청 없음(이미지 요청은 아래 확장 카드뿐) → [추정] 사선 슬랫은 코드로 만든 기하 + TSL 셰이더(입자 결은 노이즈).

### igloo.inc (네트워크: ev_8f0b6f4a…, 화면: ev_402416d8…)
- [관찰] `App3D-*.js` 한 묶음 + 워커 3개(`bitmapworker`, `exrworker`, `msdfworker`).
- [관찰] 기하는 전부 Draco(`*.drc`: igloo, igloo_cage, igloo_outline, mountain, ground, cubes …), 디코더 `draco_decoder.wasm`.
- [관찰] 텍스처는 전부 KTX2(Basis, `basis_transcoder.wasm`): `igloo_color`, `igloo_exploded_color`, `ground_glow`, `*_ao`, `caustics`, `bokeh`, 노이즈(`blue-8-128-rgb`, `perlin`, `wind_noise`, `clouds_noise`), 3D 볼륨(`volumes/*_64`).
- [관찰] 환경맵 `cubes_env.exr`, 글자는 MSDF(`IBMPlexMono-Medium.json` + `-datatexture.ktx2`).
- [추정] `igloo_color` / `igloo_exploded_color`처럼 **조립 상태와 분해 상태의 조명을 따로 구워(bake)** 색 텍스처에 넣었다. 실시간 조명 계산 없이 Cycles급 빛을 내는 핵심.
- [추정] 스크롤이 장면 상태(조립 → 분해 → 다음 장면)를 넘기는 스크럽.

## 3. 우리 히어로에 가져온 것

| 배운 것 | 우리 적용 |
|---|---|
| igloo: 빛을 Blender에서 굽고, 조립/분해 같은 상태를 미리 만든다 | Blender 5.3 Cycles(헤드리스, 새 장면)로 「펼쳐지는 덱」 20프레임을 구웠다. 판끼리 드리우는 그림자, 코팅 하이라이트, 흰 방 바운스가 그대로 들어간다 |
| Raycast: 같은 판을 사선으로 되풀이해 화면을 가른다, 캔버스를 글 뒤에 깐다 | 두꺼운 슬라이드 판 15장이 오른쪽 아래 축에서 부채처럼 펼쳐져 화면 오른쪽을 가른다. 캔버스는 첫 화면 전체에 깔고 글은 왼쪽에 얹는다 |
| Vercel: 흰 바탕, 단색 사물 하나, 동작 줄이기면 `static`, DPR 제한 | 흰 판 + 녹색 판 하나만. 동작 줄이기면 다 펼친 정지 프레임 한 장만 받는다. DPR ≤ 2 |
| Resend: 같은 구도의 포스터를 먼저 | 첫 프레임(맨 앞 장 뒤에 전부 포개진 묶음)을 먼저 그려 두고, 20장(합계 약 540KB, WebP 알파)을 다 받으면 뒤 장들이 부채처럼 일어선다 |
| Vercel·Raycast: 내부 해상도·스레드 관리 | 화면 밖이면 rAF 정지(IntersectionObserver), 프레임이 바뀔 때만 다시 그림 |

에셋은 전부 새로 만들었다: 판 얼굴은 갤러리 예시 덱의 헤드라인(`util.js SLIDES`)과 장 종류별 그림을 캔버스로 그린 것, 3D는 Blender 스크립트로 만든 판 15장. 레퍼런스의 코드·셰이더·모델·텍스처는 가져오지 않았다.

## 4. 시안 3안 비교 (캡처: `site/_qa/out/hero/`, 비교 묶음 `compare-vs-ref.jpg`)

| 안 | 방식 | 캡처 | 판정 |
|---|---|---|---|
| A | three.js 실시간(`mode:'gl'`). 같은 부채, 마우스로 판 전체가 3D로 돈다 | `A-gl-1440x900/`, `A-gl-1920x1080/`, `A-gl-1280x720/` | 움직임은 가장 살아 있지만 빛이 평평하다. 판 사이 그림자에 점선 같은 계단이 남는다. 레퍼런스 옆에서 밀린다 |
| B | Blender Cycles로 구운 20프레임(`mode:'seq'`, 기본). 로드 때 펼쳐지고, 스크롤하면 접히고, 마우스로 살짝 기운다 | `B-seq-1440x900/`, `B-seq-1920x1080/`, `B-seq-1280x720/`, 스크롤 `B-seq-scroll/` | **채택.** 판끼리 드리우는 부드러운 그림자, 코팅 모서리 하이라이트, 흰 방 바운스가 살아 Vercel·Resend 옆에서 밀리지 않는다. three.js를 받지 않아 가볍다 |
| C | B + 화면 폭을 채우는 큰 헤드라인(`.hx.is-type`) | `C-type-1440x900/`, `C-type-1920x1080/`, `C-type-1280x720/` | 가장 세지만 글이 주인공이 된다(지시 10 "비주얼이 크고 글은 밀려도 된다"와 반대). 판이 '성'의 받침을 가리면 '완서'로 읽혀 글자 크기를 줄여야 했다. 대안으로 남긴다 |

탐색 중 버린 배치: 사선으로 늘어선 판(`a-row*`), 비틀린 탑(`a-tower`), 손에 쥔 카드(`a-hand`), 판을 짧은 변 축으로 펼친 첫 부채(`a-fan*`).
