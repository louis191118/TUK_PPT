// 발표용 3D 에셋 공통 박자. kit.js · kit2.js 의 to()/after()/ticks 가 모두 이 값을 거친다.
// - TEMPO: 원래 움직임보다 몇 배 빠르게 (1.3 = 30% 빠르게). 에셋마다 흩어진 dur·delay 를 하나씩 고치지 않고 한 곳에서 조인다.
// - BEAT : 박자 한 칸(ms). 움직임의 길이와 시작 지연을 이 칸의 배수로 맞춰, 한 단계 안에서 여러 동작이 같은 박에 시작하고 같은 박에 끝난다.
// UI 화면을 보여 주는 에셋(phone.js)은 createStage 에 { tempo: 1 } 을 줘서 이 박자를 쓰지 않는다.
export const TEMPO = 1.3;
export const BEAT = 100;

// ms → 박자에 맞춘 ms. k = 빠르기(1 이면 그대로). 20ms 미만(즉시 값 세팅용)은 건드리지 않는다.
export function beat(ms, k = TEMPO) {
  if (k === 1 || !(ms >= 20)) return ms;
  return Math.max(BEAT, Math.round(ms / k / BEAT) * BEAT);
}
