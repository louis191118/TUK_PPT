# 예시 큐레이션 보고 (②예시 섹션, 2026-12-05)

## 고른 장
캡처 폴더: `site/_qa/out/ex-sumgil/`, `site/_qa/out/ex-gdgoc/`. 묶음 이미지는 `_qa/out/ex-sumgil-sheet.jpg`, `_qa/out/ex-gdgoc-sel-0.jpg`, `_qa/out/ex-gdgoc-sel-1.jpg`입니다. 모두 1920×1080이며 콘솔 오류와 네트워크 실패는 0건입니다.

**숨길 (`ex/sumgil/`, reveal.js, 3장 · 원본 `GG/ESG2/deck/web`)**
`examples/sumgil`에는 코드만 있고 에셋이 없습니다. 그래서 실제 덱이 있는 ESG2에서 복사했습니다. 3D가 들어 있는 장은 hero-map.js(three.js + city-gn.glb)를 쓰는 아래 3장이 전부입니다.
| h | 원본 | 화려한 점 | 단계(fragment) | 캡처 |
|---|---|---|---|---|
| 0 | cover | 3D 도식 도시를 띄웁니다. 두 길 위로 색 띠가 흐르고, 바닥은 파도처럼 일렁이며, 작은 차가 달립니다. 반복 재생합니다 | 없음 | 00-s0 |
| 1 | routes-gap | 3D 지도에 카메라가 다가가면서 회색 42km와 녹색 31km 경로를 차례로 그립니다. 오른쪽에서는 2.58kg이 카운트업됩니다 | f −1, 0, 1 | 01~03 |
| 2 | closing | 표지와 같은 도시에 흐름 띠를 겹치고 '다음 단계'가 나타납니다. 데모 앱 QR이 있습니다 | f −1, 0 | 04~05 |

**GDGoC Medi-Care (`ex/gdgoc/`, 자체 엔진, 5장 · 원본 23장 중 0·4·9·13·15)**
| i | 원본 | 화려한 점 | 단계 수 | 캡처 |
|---|---|---|---|---|
| 0 | 0 표지 | 3D 약통 세 칸에 체크가 차례로 채워집니다. 반복 재생합니다 | 1 | 00-s0-0 |
| 1 | 4 통계 | 3D 알약 더미, 시계, 사람 무리가 단계마다 하나씩 등장합니다 | 3 | 01~03 |
| 2 | 9 사진 인증 | 3D 폰 4대에 화면 영상이 돌아가고, 단계마다 한 대씩 앞으로 나옵니다 | 5 | 04~08 |
| 3 | 13 약봉투 AI | 3D 약봉투 3장에서 읽은 값이 호를 그리며 날아가 JSON 줄로 들어갑니다 | 3 | 09~11 |
| 4 | 15 응답 형식 | 3D 'Gemini' 링과 응답 형식 패널이 나옵니다. 칸이 고르고, 검사하고, 판정하고, 체크합니다 | 4 | 12~15 |

빠진 장: 영상 장(1)은 3D가 아니고 사진 실사 영상입니다. 구조도(17)는 다른 장보다 덜 화려합니다. 끝 장(22)에는 팀 이름과 저장소 주소가 있습니다.

## 진입점과 제어 (둘 다 같은 출처라 contentWindow로 바로 제어)
- 숨길: `/ex/sumgil/index.html?embed`
  - `?embed`가 붙으면 전체화면 버튼을 숨기고 hash 동기화를 끕니다.
  - 덱이 준비되면 `document.documentElement.dataset.ready === '1'`이 되고 `window.Reveal`이 생깁니다.
  ```js
  const R = ifr.contentWindow.Reveal;
  R.slide(h, 0, f);            // h = 0..2, f = -1(단계 없음)…마지막 단계
  R.nextFragment(); R.on('slidechanged', fn);
  R.configure({ keyboard: false });
  // 다른 출처일 때: ifr.contentWindow.postMessage({ method: 'slide', args: [1, 0, 1] }, '*')
  ```
- GDGoC: `/ex/gdgoc/index.html?embed`
  - `?embed`이거나 iframe 안이면 쪽 번호와 이전·다음 버튼을 숨기고 바탕을 #FAFAFA로 둡니다.
  ```js
  const D = ifr.contentWindow.__deck;   // 모듈 로드 뒤 생깁니다. load 이벤트 다음에 확인합니다
  D.go(i, step);               // i = 0..4, step = 0..단계 수−1. 3D는 그 단계로 애니메이션합니다
  D.next(); D.prev(); D.state(); // → {cur, step, steps, n:5}
  // 다른 출처일 때: postMessage({ method: 'go', args: [2, 3] }, '*')
  ```
- 축소: 두 덱 모두 1920×1080 무대를 창 크기에 맞춰 스스로 축소합니다. iframe을 1920×1080으로 두고 `transform: scale(k)`를 걸어도 되고, iframe을 상자 크기 그대로 두어도 됩니다. 1280×720에서도 오류 0건으로 확인했습니다. 마우스 휠은 덱이 먹지 않습니다. 다만 키보드가 iframe으로 들어가지 않게 `tabindex="-1"`과 `pointer-events:none`을 권합니다.
- 외부 CDN 없음: three.js, reveal, QR 라이브러리를 모두 복사본에 넣었습니다. 글꼴은 사이트의 `../../fonts/pretendard.css`를 씁니다.
- 숨길 마무리 장의 QR과 글자는 외부 데모 앱 주소(sumgil-liart.vercel.app)를 가리킵니다. 표시만 할 뿐 불러오지는 않습니다.

## 개인 정보 처리 (원본은 건드리지 않고 복사본만 고쳤습니다)
- 숨길 표지에서 팀 로고(팀 이름 워드마크), 팀원 이름 3명과 학번, 학교 이름이 든 행사명 줄을 지웠습니다.
- 숨길 마무리 장에서 '팀' 로고를 지웠습니다. 팀 이름이 든 CSS 주석도 지웠습니다.
- 숨길: 모든 장의 발표자 노트(대본, 담당)를 지웠습니다. Notes 플러그인 import도 뺐습니다. 출처 팝업은 임베드에서 쓰지 않으므로 뺐습니다.
- GDGoC 표지:
  - 팀원 4명의 이름과 역할을 지웠습니다.
  - "행사명(학교 약칭) · 주제 · 팀 이름" 줄을 "해커톤 발표 · 건강 정보 접근성"으로 바꿨습니다.
  - 전체화면 버튼을 지웠습니다.
- GDGoC: 모든 장의 `<aside>` 노트를 지웠습니다. notes.js, presenter.html, script.*는 복사하지 않았습니다.
- GDGoC: data.js의 없는 실제 약봉투 사진 경로를 비웠습니다. 이 사진이 있었다면 환자 이름이 보였을 수 있습니다. 화면의 약봉투 그림은 'OO 님' 같은 가림 표기라 그대로 두었습니다.
- 복사한 화면 이미지 5장과 영상 5개는 일러스트 목업입니다. 실제 얼굴, 이름표, 연락처는 없습니다(직접 확인).
- 복사본 전체를 이름, 학번, 이메일, 전화, 학교, 팀명으로 검색했고 0건입니다. GLB 문자열도 0건입니다.
- 보고만 하는 곳:
  - `site/deck`의 캡션, 출처 줄, credit에는 개인 정보가 없습니다.
  - ev-anatomy는 로컬 원본 `examples/ev-anatomy/web`을 검색해 0건입니다. 배포 URL은 열어 보지 않았습니다.
- 사용자 결정에 따라 설치 저장소 주소의 GitHub 아이디는 숨김 대상이 아닙니다. 복사본에는 해당 문자열이 없습니다.

## 복사한 용량
- 합계 약 21MB입니다.
- 숨길 7.5MB: GLB 1.7MB, 대체 PNG 3장 4.5MB, vendor 1.0MB.
- GDGoC 14MB: models.glb 7.9MB, models2.glb 2.1MB, 화면 영상 1.6MB, 화면 PNG 1.1MB.
- 숨길의 `assets/render/hero-gn-0.png`, `hero-gn-1.png`, `hero-gn.png`는 WebGL이 실패할 때만 씁니다. 빼면 약 4.5MB가 줄지만, 지우기 금지라 남겨 두었습니다.

## 레이아웃 담당에게 요청
1. iframe은 화면 가까이 왔을 때만 `src`를 넣어 주세요. 두 덱 모두 three.js와 GLB를 불러옵니다(GDGoC GLB 10MB). 화면 밖이면 iframe을 숨기거나 `about:blank`로 바꿔 GPU를 쉬게 해 주세요.
2. 스크롤 단계 표는 이렇게 쓰면 됩니다.
   - 숨길: `[0,-1] → [1,-1] → [1,0] → [1,1] → [2,-1] → [2,0]` (`R.slide(h,0,f)`)
   - GDGoC: `[0,0] → [1,0..2] → [2,0..4] → [3,0..2] → [4,0..3]` (`D.go(i,s)`)
   - 3D 전환은 단계마다 0.6~1.5초 걸립니다. 단계 사이를 1.2초 이상 띄워 주세요.
3. GDGoC 화면 위쪽의 "01 문제 · 02 기능 · 03 해결" 줄과 아래쪽 노란 진행선은 원본 디자인이라 남겨 두었습니다. 숨겨야 하면 알려 주세요. `html.embed .top, html.embed .prog { display:none }`으로 끌 수 있습니다.
4. 숨길 덱은 강조색이 녹색이라 사이트 토큰과 맞습니다. GDGoC는 노랑(#FFC421) 강조입니다. 다른 사람이 만든 예시라는 맥락으로 판 하나 안에 두기를 권합니다.
