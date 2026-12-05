// 실연 장에 보여 주는 서버 응답. 모양(키 이름)은 서버 코드의 답 형식 그대로이고, 값은 지어낸 예시다
// (_example: true → 화면에 "예시 응답"이라고 뜬다). 실제 응답을 받아 붙여 넣고 _example 을 지우면 "실제 서버 응답 (저장본)"으로 바뀐다.
// _ 로 시작하는 키는 화면의 JSON 에 안 나온다: _photo 실제 사진 경로 · _pills _time 3D 그림 맞춤 · _shot 판정 화면.
// 색·모양 낱말은 서버의 목록(pill_appearance.COLORS · SHAPES)과 대조하지 않았다.
export const DATA = {
  analysis: {
    _example: true,
    _photo: '',
    drugs: [
      { name: '○○○○정 5mg', count_per_dose: 2, slots: ['MORNING', 'LUNCH', 'DINNER'], meal_timing: 'AFTER', days: 7 },   // 확인 화면(p23 아침 2 · 점심 2 · 저녁 3알)과 맞춤
      { name: '△△△△서방정 500mg', count_per_dose: 1, slots: ['DINNER'], meal_timing: 'AFTER', days: 7 },
    ],
    dispensed_date: '2026-11-20',
    confidence: 0.93,
    needs_retake: false,
  },
  verify: [
    { _example: true, _pills: 2, _time: '점심', _shot: '../shots/p07-ok.png',
      slot: 'LUNCH', expected_pills: 2,
      ai: { bag_time_text: '점심 식후 30분', bag_time: 'LUNCH', pills: [{ colors: ['하양'], shape: '원형', certain: true }, { colors: ['노랑'], shape: '장방형', certain: true }], image_problem: 'NONE' },
      result: 'OK' },
    { _example: true, _pills: 2, _time: '점심', _shot: '../shots/p09-already.png',
      slot: 'LUNCH', ai: null, result: 'ALREADY_TAKEN' },
    { _example: true, _pills: 1, _time: '저녁', _shot: '../shots/p10-count.png',
      slot: 'DINNER', expected_pills: 2,   // 판정 화면(p10 '드실 약 2알')과 맞춤
      ai: { bag_time_text: '저녁 식후 30분', bag_time: 'DINNER', pills: [{ colors: ['하양'], shape: '원형', certain: true }], image_problem: 'NONE' },
      result: 'COUNT_MISMATCH' },
  ],
};
