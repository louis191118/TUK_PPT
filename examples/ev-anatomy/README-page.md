# 전기차 해부 — 아이오닉 6 · E-GMP

현대 아이오닉 6 차체와 E-GMP 내부 구조(배터리·구동·충전·열관리·섀시)를 외관 → 투시 → 분해 → 부품별 → 조립 순으로 보여 주는 three.js 단독 페이지입니다.
처음에는 숨길 발표 덱(`deck/`)의 숨김 장(Ctrl+Shift+8)이었고, 2026-11-19 덱에서 떼어 내 따로 배포했습니다.

## 조작
- → ← · 스페이스: 단계 / 아래 단계 이름 누르기: 그 단계로
- 드래그: 둘러보기 · 휠: 거리 · F: 전체화면

## 폴더
| 경로 | 내용 |
|---|---|
| `web/index.html`, `web/js/main.js` | 장 하나짜리 reveal 페이지(1920×1080, 덱과 같은 설정) |
| `web/js/ev-anatomy.js` | 장면·단계·카드·오프닝(조명이 층마다 켜짐)·공기 흐름·셀 384개 점등 |
| `web/js/fx.js` | 반사 바닥(반 해상도 거울) · 접촉 그림자 · 빛 번짐 스프라이트 |
| `web/assets/env/` | Blender Cycles로 구운 스튜디오 조명 HDR 세 층(top·side·full, `tools/blender/ev/studio_env.py`) |
| `web/css/` | 덱 테마(theme.css·base.css) 복사본 |
| `web/assets/ev/` | `ioniq6.ao.glb`(Car2022, CC BY 4.0) · `egmp.ao.glb`(자체 제작 어림 형상). Cycles AO를 정점 색에 구운 Draco 압축본(`bake_ao.py` → `to_draco.py`, 원본은 `tools/blender/ev/src/`) |
| `web/assets/film/intro.mp4` | 오프닝 영상(Cycles, 1600×900 30fps 7초). `tools/blender/ev/intro_film.py`가 프레임을 `intro_frames/`에 그리고 ffmpeg로 묶음. 마지막 프레임 = 외관 단계 카메라 → 실시간 3D로 겹쳐 넘어감 |
| `research/ioniq6_facts.md` | 아이오닉 6·E-GMP 사실 장부(출처·인용) |
| `web/vendor/` | reveal.js, three.js(필요한 addon만), Pretendard |
| `tools/blender/ev/` | GLB·조명·AO를 만드는 Blender 스크립트(README 참고) |

## 그래픽 구성(2026-11-19)
- 빛: Blender 조명 리그 HDR + AgX 톤매핑(Blender 기본 보기 변환), 방향광은 약하게
- 그늘: Cycles AO(정점 색) → 간접광에만 곱함 · 접촉 그림자(움직일 때만 갱신) · 반사 바닥(차체·바퀴 레이어만)
- 성능(M4·Aside, 해상도 1.39배): 모든 단계 60~120 fps

## 오프닝 영상 다시 만들기
```
cd ev-anatomy/tools/blender/ev
Blender -b --factory-startup -P intro_film.py -- --samples 32 --gpu        # 앞에서부터(GPU)
Blender -b --factory-startup -P intro_film.py -- --samples 32 --reverse    # 동시에 뒤에서부터(CPU)
ffmpeg -framerate 30 -i intro_frames/%04d.png -c:v libx264 -preset slow -crf 19 -pix_fmt yuv420p -movflags +faststart -an ../../../web/assets/film/intro.mp4
```
M4 기준 GPU 약 34초/프레임, CPU 약 68초/프레임 → 두 개 동시에 약 55분. 다시 그리려면 `intro_frames/`를 지운다.

## 실행·배포
```
cd ev-anatomy/web && python3 -m http.server 8080   # 로컬
bash ev-anatomy/tools/deploy.sh                    # Vercel 프로젝트 ev-anatomy 운영 배포
```
