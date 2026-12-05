// 파생값: 근거(E)에서 계산한 숫자. 화면에 쓰는 계산값은 여기서만 만든다.
// 형식: 'id': { value, unit, decimals, from: [근거 id...], note }
// 산식은 정본 기획서(부록 B·D·E)와 앱 prototype/sumgil/js/emissions.js와 같다. 검산: deck/tools/check-derived.mjs
//
// 자동차: 예상 배기관 CO₂(kg) = 표시 거리(km) ÷ 연비(km/L) × 휘발유 계수(kgCO₂/L)
//   휘발유 계수 = EPA 8,887 gCO₂/갤런 ÷ 3.7854 L/갤런 = 2.3477… → 기획서·앱과 같게 2.348(소수 3자리)로 쓴다
// 대중교통: 1인 배분(gCO₂e/인) = 전철 탑승분 ÷ 60 × 35 × 28.7 + 버스 탑승분 ÷ 60 × 35 × 29.1
// 적립: 유효 평균(15% 초과 후보 제외) 대비 저배출률(%) × 1%p당 100원, 최종 원 단위 반올림
export default (E) => {
  const v = (id) => E[id]?.value;
  const D = {};
  const put = (id, value, unit, decimals, from, note) => { D[id] = { value, unit, decimals, from, ...(note ? { note } : {}) }; };

  // ── 계수 ──
  const kgPerL = Math.round((v('epa-g-per-gal') / v('l-per-gal') / 1000) * 1000) / 1000; // 2.348
  put('car-kg-per-l', kgPerL, 'kgCO₂/L', 3, ['epa-g-per-gal', 'l-per-gal'], '8,887 ÷ 3.7854 = 2.3477… → 기획서·앱과 같게 2.348로 반올림해 사용(0.2348kg/km). 반올림 전 계수로 끝까지 계산하면 연 488.3kg, E−A 2.582kg — 화면 표기 2.58·0.94·534원·208L은 같음');
  const kgPerKm = kgPerL / v('car-km-per-l'); // 0.2348
  put('car-kg-per-km', kgPerKm, 'kgCO₂/km', 4, ['epa-g-per-gal', 'l-per-gal', 'car-km-per-l']);
  const cf = ['epa-g-per-gal', 'l-per-gal', 'car-km-per-l'];

  // ── 자동차 후보 ──
  const C = ['a', 'b', 'c', 'd', 'e'];
  const kg = {};
  for (const k of C) {
    kg[k] = v(`car-${k}-km`) * kgPerKm;
    put(`car-${k}-kg`, kg[k], 'kgCO₂', 2, [`car-${k}-km`, ...cf]);
    put(`car-${k}-kg-raw`, kg[k], 'kgCO₂', 4, [`car-${k}-km`, ...cf]);
  }
  // 거리우선(a) 대비
  for (const k of ['b', 'c', 'd', 'e']) {
    put(`car-${k}-vs-a-kg`, kg[k] - kg.a, 'kgCO₂', 2, [`car-${k}-km`, 'car-a-km', ...cf]);
    put(`car-${k}-vs-a-min`, v(`car-${k}-min`) - v('car-a-min'), '분', 0, [`car-${k}-min`, 'car-a-min']);
    put(`car-${k}-vs-a-toll`, v(`car-${k}-toll`) - v('car-a-toll'), '원', 0, [`car-${k}-toll`, 'car-a-toll']);
    put(`car-${k}-vs-a-km`, v(`car-${k}-km`) - v('car-a-km'), 'km', 0, [`car-${k}-km`, 'car-a-km']);
  }
  put('car-a-extra-min', v('car-a-min') - v('car-b-min'), '분', 0, ['car-a-min', 'car-b-min'], '거리우선이 실시간 추천보다 더 걸리는 시간');
  put('gap-all-kg', Math.max(...C.map((k) => kg[k])) - Math.min(...C.map((k) => kg[k])), 'kgCO₂', 2,
    C.flatMap((k) => [`car-${k}-km`]).concat(cf), '자동차 조회 5개 전체 최대 격차 (E − A)');

  // ── 고배출 후보 판정: 자기 제외 평균 대비 15% 초과면 제외 (정확히 15%는 포함) ──
  const sum = C.reduce((s, k) => s + kg[k], 0);
  const lim = v('exclude-pct') / 100;
  const excluded = {};
  for (const k of C) {
    const others = (sum - kg[k]) / (C.length - 1);
    const over = (kg[k] / others - 1) * 100;
    excluded[k] = kg[k] > others * (1 + lim) + 1e-9;
    put(`car-${k}-others-mean`, others, 'kgCO₂', 5, C.map((x) => `car-${x}-km`).concat(cf));
    put(`car-${k}-over-pct`, over, '%', 2, C.map((x) => `car-${x}-km`).concat(cf, ['exclude-pct']));
  }
  const kept = C.filter((k) => !excluded[k]);
  put('car-valid-count', kept.length, '개', 0, C.map((x) => `car-${x}-km`).concat(['exclude-pct']));
  put('car-all-mean', sum / C.length, 'kgCO₂', 5, C.map((x) => `car-${x}-km`).concat(cf));
  const mean = kept.reduce((s, k) => s + kg[k], 0) / kept.length;
  put('car-valid-mean', mean, 'kgCO₂', 2, C.map((x) => `car-${x}-km`).concat(cf, ['exclude-pct']), '유효 후보(A~D) 평균 7.6897');
  put('car-valid-mean-raw', mean, 'kgCO₂', 4, C.map((x) => `car-${x}-km`).concat(cf, ['exclude-pct']));
  put('gap-valid-kg', Math.max(...kept.map((k) => kg[k])) - Math.min(...kept.map((k) => kg[k])), 'kgCO₂', 2,
    kept.map((k) => `car-${k}-km`).concat(cf, ['exclude-pct']), '유효 후보 4개 최대 격차 (D − A)');

  // ── 모의 적립 ──
  for (const k of C) {
    const diff = ((mean - kg[k]) / mean) * 100; // 양수 = 평균보다 낮음
    const rate = excluded[k] ? 0 : Math.max(0, diff);
    const from = C.map((x) => `car-${x}-km`).concat(cf, ['exclude-pct', 'won-per-pp']);
    put(`car-${k}-vs-mean-pct`, diff, '%', 2, from);
    put(`car-${k}-vs-mean-abs-pct`, Math.abs(diff), '%', 2, from);
    put(`car-${k}-won`, Math.round(rate * v('won-per-pp')), '원', 0, from);
  }

  // ── 대중교통 1인 배분 ──
  const T = ['t1', 't2', 't3', 't4', 't9', 't11'];
  const tf = ['transit-speed-kmh', 'rail-g-per-pkm', 'bus-g-per-pkm'];
  const tg = {};
  for (const t of T) {
    const rail = (v(`tr-${t}-rail-ride`) / 60) * v('transit-speed-kmh') * v('rail-g-per-pkm');
    const bus = (v(`tr-${t}-bus-ride`) / 60) * v('transit-speed-kmh') * v('bus-g-per-pkm');
    tg[t] = rail + bus;
    const from = [`tr-${t}-rail-ride`, `tr-${t}-bus-ride`, ...tf];
    put(`tr-${t}-g`, tg[t], 'gCO₂e/인', 1, from);
    put(`tr-${t}-kg`, tg[t] / 1000, 'kgCO₂e/인', 3, from);
    put(`tr-${t}-rail-km`, (v(`tr-${t}-rail-ride`) / 60) * v('transit-speed-kmh'), 'km', 1, [`tr-${t}-rail-ride`, 'transit-speed-kmh']);
    put(`tr-${t}-bus-km`, (v(`tr-${t}-bus-ride`) / 60) * v('transit-speed-kmh'), 'km', 1, [`tr-${t}-bus-ride`, 'transit-speed-kmh']);
  }
  const tMin = Math.min(...T.map((t) => tg[t]));
  for (const t of T) {
    const from = T.flatMap((x) => [`tr-${x}-rail-ride`, `tr-${x}-bus-ride`]).concat(tf);
    put(`tr-${t}-vs-min-kg`, (tg[t] - tMin) / 1000, 'kgCO₂e/인', 3, from);
    put(`tr-${t}-vs-min-g`, tg[t] - tMin, 'gCO₂e/인', 1, from);
  }
  const tAllFrom = T.flatMap((x) => [`tr-${x}-rail-ride`, `tr-${x}-bus-ride`]).concat(tf);
  const tMax = Math.max(...T.map((t) => tg[t]));
  put('gap-transit-kg', (tMax - tMin) / 1000, 'kgCO₂e/인', 3, tAllFrom, '대중교통 6개 최대 1인 배분 차이 (T11 − T1)');
  put('gap-transit-g', tMax - tMin, 'gCO₂e/인', 0, tAllFrom);
  put('gap-transit-rel-pct', ((tMax - tMin) / tMax) * 100, '%', 1, tAllFrom, 'T11 기준 상대 차이');

  // ── 연간 시나리오: 기존 경로 → 거리우선, 편도 520회 ──
  const trips = v('days-per-week') * v('weeks-per-year') * v('trips-per-day');
  const tripFrom = ['days-per-week', 'weeks-per-year', 'trips-per-day'];
  put('trips-per-year', trips, '회', 0, tripFrom);
  for (const k of ['b', 'c', 'd']) {
    const dKm = v(`car-${k}-km`) - v('car-a-km');
    const from = [`car-${k}-km`, 'car-a-km', ...cf, ...tripFrom];
    put(`yr-${k}-km`, dKm * trips, 'km', 0, from);
    put(`yr-${k}-l`, (dKm / v('car-km-per-l')) * trips, 'L', 0, from);
    put(`yr-${k}-kg`, dKm * kgPerKm * trips, 'kgCO₂', 1, from);
    put(`yr-${k}-kg-raw`, dKm * kgPerKm * trips, 'kgCO₂', 3, from);
    put(`trip-${k}-l`, dKm / v('car-km-per-l'), 'L', 1, [`car-${k}-km`, 'car-a-km', 'car-km-per-l']);
  }
  return D;
};
