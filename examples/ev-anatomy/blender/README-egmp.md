# E-GMP 내부 구조 세트 (egmp.glb)

아이오닉 6 AWD 롱레인지 치수로 만든 전기차 내부 구조 세트입니다. 차체와 바퀴는 넣지 않았습니다(외부 Ioniq 6 모델을 씀). 단독 페이지 ev-anatomy(three.js 해부도)에서 씁니다.

## 실행
```
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P build_egmp.py            # GLB + 미리보기 3장(약 2분)
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P build_egmp.py -- --no-render   # GLB만(약 7초)
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P build_egmp.py -- --fast        # 저해상 미리보기
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P build_egmp.py -- --fit         # 차체 겹침 검사 + 겹친 렌더 overlay_side/top/front.png
```
- 차체 `ev-anatomy/web/assets/ev/ioniq6.glb`를 함께 불러와(내보내지 않음) 충전구 위치를 외판 레이캐스트로 정하고, 빌드마다 겹침 검사 결과를 `EGMP FIT` 줄로 출력한다(차체 밖으로 나간 정점·타이어와 겹친 정점 수).
- 출력: `ev-anatomy/web/assets/ev/egmp.glb`, 미리보기 `preview_front34.png`·`preview_under.png`·`preview_exploded34.png`(분해는 미리보기에서만, GLB는 조립 상태)

## 좌표계
- 미터. Blender +X 앞 · +Y 왼쪽 · +Z 위, 지면 z=0, 원점 = 앞뒤 차축 중간·차 중심선
- glTF는 +Y up으로 내보냄 → three.js에서 앞 +X, 위 +Y, 왼쪽 −Z
- 휠베이스 2.95(차축 x=±1.475), 바퀴 중심 y=±0.809, 차축 높이 0.343(ioniq6.glb 실측)
- 노드마다 원점 = 그 부품 경계상자 중심(강조·분해 애니메이션용)

## 노드(최상위 27개, extras `part`·`group`)
| group | part |
|---|---|
| battery | `pack_tray` `pack_cover` `cooling_plate` `modules`(자식 `module_00`~`module_31`, 같은 메시 공유, extras `index`) `bms` `pack_connector` |
| rear_pe | `rear_motor` `rear_reducer` `rear_inverter` `rear_driveshafts` |
| front_pe | `front_motor` `front_reducer` `front_inverter` `front_driveshafts` |
| charging | `iccu` `charge_port` `lv_battery` |
| hv | `hv_cables` |
| thermal | `radiator` `heat_pump` `coolant_lines` |
| chassis | `front_subframe` `rear_subframe` `front_suspension` `rear_suspension` `brakes` `steering_rack` |

- `bms`에는 BMS·PRA 박스 외에 감지 하네스(가운데 레일 위)와 모듈 사이 구리 버스바도 들어 있음
- `pack_connector`는 앞(앞 인버터·압축기용)과 뒤(뒤 인버터·ICCU용) HV 커넥터 두 덩어리
- 팩: x −1.046~+1.046(앞뒤 끝이 휠아치 가장자리 안쪽), 폭 1.49(실 바깥), 높이 0.15~0.29. 모듈 2열 × 16행, 베이 8개. 바닥은 차체 아랫면(z≈0.19)보다 낮지만 옆으로는 사이드 실 안쪽
- `charge_port`: 덮개 닫힘. 바깥면은 오른쪽 뒤 펜더 외판과 평행, 외판에서 최소 9 mm 안쪽(x≈−1.94, z≈0.83)
- `brakes`: 차체 모델 바퀴 속 디스크와 같은 치수·위치(반지름 0.164, 두께 0.024, 중심면 |y| 0.850), 캘리퍼는 앞뒤 모두 차축 앞쪽. 차체 모델에 이미 디스크·캘리퍼가 있으므로 분해 장면용
- 앞 스트럿 위끝 z≈0.94(후드 안쪽 아래), 라디에이터 z 0.26~0.64(낮은 앞 후드 아래)

## 재질
Principled BSDF만(텍스처·절차 노드 없음). `mat_alu_anodized` `mat_alu_cast` `mat_alu_pipe` `mat_cooling_plate` `mat_cover_pressed` `mat_steel_ecoat_black` `mat_steel_zinc` `mat_steel_chrome` `mat_copper_busbar` `mat_hv_orange`(#FF6A13) `mat_rubber_black` `mat_plastic_black` `mat_plastic_gray` `mat_module_case`(청회색) `mat_cast_iron_disc` `mat_caliper_paint` `mat_spring_paint` `mat_radiator_core` `mat_terminal_lead` `mat_cap_red` `mat_label_yellow` `mat_label_white`

## 규모
화면 기준 삼각형 약 57만(고유 메시 39만, 모듈 1개 5,684 × 32), GLB 약 10 MB(Draco 없음)
