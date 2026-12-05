# 단계 `pptx` — PPT 파일로 내보내기 — 웹 덱을 녹화해 클릭 단계·움직임이 살아 있는 보통 `.pptx`를 만든다

부르는 법: `/tuk-ppt pptx` (또는 `review` 끝·웹 덱 주소를 줄 때 질문 **E1**에 "만든다"고 답했을 때)

CLI는 `node "$KIT/scripts/deck.mjs"`.

## 무엇이 나오나
- `deck/pptx/<제목>.pptx` — 장 하나 = 슬라이드 하나, 웹의 단계(→) 하나 = PowerPoint 클릭 하나. 화면은 웹 덱을 1920×1080으로 찍은 것과 같다.
- 움직임은 PowerPoint 기본 기능으로 다시 짠다: 색·투명도만 바뀌는 곳은 투명 PNG + 페이드, 막대가 자라고 숫자가 세고 3D가 도는 곳은 그 칸만 H.264 영상(끝나면 끝 화면 그림이 덮는다), 계속 흐르는 3D는 반복 영상.
- 발표자 노트 = `slides/<slug>.md`의 `## 대본`(`[→]`가 `[클릭 n]`으로).
- **매크로·HTML이 없는 보통 .pptx**라 Windows·Mac PowerPoint 어디서든 같게 돈다. 장 넘김도 PowerPoint 그대로라 끊기지 않는다.

## 한계 (E1을 물을 때 함께 말한다)
- 글자는 그림이다. PowerPoint에서 글자를 고칠 수 없다 → 웹 덱을 고치고 다시 만든다.
- 화면 속 앱(iframe)·입력·드래그·둘러보기 같은 상호작용은 녹화본이 된다(정해 둔 경로대로 눌러 가며 찍는다).
- 파일이 크다(숨길 12장 + 3D 반복 2장: 약 25 MB).

## 하는 일
1. 웹 덱이 최신인지: `deck.mjs assemble` → `deck.mjs lint`(오류 0). `check`를 지난 덱이 기준이다.
2. 필요한 것 확인: `deck.mjs pptx`가 먼저 검사한다. 빠진 것이 있으면 설치 명령을 보여 주고 종료 코드 3으로 멈춘다 → **사용자에게 설치해도 되는지 묻고** 그 명령을 실행한다.
   - npm 패키지 3개(playwright-core·pptxgenjs·jszip)는 스킬의 `scripts/pptx/` 폴더에만 깔린다(스킬 본체와 덱은 계속 의존성 없음).
   - Python 3 + numpy·scipy·Pillow, ffmpeg, Chrome(검수 캡처와 같은 것).
3. 처음 만드는 덱이면 계속 움직이는 장을 찾는다: `deck.mjs pptx`를 그대로 돌리면 녹화기가 `! NN-slug/enter: 9s 안에 멈추지 않음`을 알린다. 그런 장과, iframe 앱·눌러 여는 팝업이 있는 장을 `deck.json`의 `pptx`에 적는다(아래). 적은 뒤 그 장만 다시: `deck.mjs pptx --only <slug>`.
4. 전체: `deck.mjs pptx` (장마다 수십 초~몇 분, 12장이면 15~20분 → 뒤에서 돌리고 기다린다). 녹화를 다시 하지 않고 조각·조립만: `--skip-record`.
5. 결과를 확인한다: PowerPoint(또는 Keynote)로 열어 처음부터 넘겨 본다. 적어도 3D·반복 장, 단계가 많은 장, 마지막 장. 확인하지 못했으면 그렇게 말한다.
6. `STATE.md`에 파일 경로와 만든 날짜를 적는다. `deck/pptx/.rec`(녹화 프레임, 수백 MB)는 끝나면 지워도 된다(`media/`가 있으면 `--skip-record`로 다시 조립 가능).

## deck.json `pptx` (덱마다 다른 것만)
```json
"pptx": {
  "author": "팀 이름",
  "special": {
    "cover":   { "loop":  { "sel": "figure[data-module$=\"hero-map.js\"]", "period": 25.2, "xfade": 1.5 } },
    "annual":  { "pulse": { "css": "section[data-slug=\"annual\"] svg rect.one{animation:none!important}", "delay": 0.6, "period": 1.8 } },
    "demo":    { "app":   { "frame": "section[data-slug=\"demo\"] iframe", "ready": "#ui > *",
                            "steps": [{ "sel": "[data-act=\"dest\"]" }, { "sel": "[data-act=\"detail\"]", "text": "거리우선" }] } }
  },
  "pages": [
    { "name": "sources", "slide": "closing", "open": "section[data-slug=\"closing\"] .sig b", "next": "section[data-slug=\"closing\"] .src-pop",
      "count": 3, "link": { "x": 136, "y": 872, "w": 210, "h": 84 }, "tip": "출처 보기", "notes": ["1/3 …", "2/3 …", "3/3 …"] }
  ]
}
```
| 키 | 언제 | 어떻게 찍나 |
|---|---|---|
| `special.<slug>.loop` | 끝없이 흐르는 칸(3D 도시 반복 등) | 그 칸(`sel`)을 숨기고 나머지를 투명 배경으로 녹화 → 그 칸만 `period`초 + 이음 `xfade`초 반복 영상. `period`는 그 장면의 한 바퀴(코드의 반복 길이) |
| `special.<slug>.pulse` | 0단계에서 계속 숨쉬는 작은 것 | 본 녹화에서는 `css`로 멈추고, 들어온 뒤 한 주기만 따로 → 다음 클릭까지 반복 |
| `special.<slug>.app` | 화면 속 앱(같은 출처 iframe) | 실제 시간으로 앱이 뜰 때까지(`ready`) 기다린 뒤, `steps`를 차례로 눌러 단계마다 녹화(누르는 자리에 작은 원) |
| `pages` | 장 안에서 눌러 여는 팝업 쪽 | 정지 화면 → 숨김 슬라이드. `link` 자리를 누르면 첫 쪽, 쪽을 누르면 다음, 마지막은 원래 장으로 |

## 질문
- **E1** (웹 덱 주소를 줄 때): "PPT 파일로도 만들까요?" — 만든다 / 안 만든다. 한계 세 줄을 함께 말한다. `interview.md` 참고.

## 하지 않는 것
- 살아 있는 HTML을 PPT 안에 넣는 방식(PPHTML-BD `.pptm`)은 기본으로 쓰지 않는다. 2026-12 시험에서 PowerPoint for Mac 블록이 ES 모듈·`fetch(data:)`를 거절하고 문서가 4~6 MB를 넘으면 뜨지 않았으며, SVG 글자가 깨지고 장을 빨리 넘기면 로딩이 떴다. 사용자가 꼭 원할 때만 실험으로 하고, 그때도 PowerPoint에서 직접 넘겨 확인한다.
