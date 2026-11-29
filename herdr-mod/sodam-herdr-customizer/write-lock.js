// write-lock.js — 이 도구의 쓰기 작업(쓰기 점검 · 테마 만들기)은 한 번에 하나만.
// 허더 안내서: 모듈 코드는 같은 소스 버전에서 한 번만 실행되고 모드의 모든 화면이 공유한다(화면 상태 this.* 는 화면마다 따로).
//   → 이 파일의 값 하나가 "같은 모드를 두 곳에 연 상태"에서도 공통 잠금이 된다. 진짜 허더에서 화면 두 개로 확인한 것은 아니다.
// 잠금을 쥔 구간에는 화면에 묶인 기능(cx.sleep 등)을 넣지 않는다. 화면이 닫혀 작업이 취소되면 finally 가 실행되지 않을 수 있기 때문이다.
// 그래도 풀리지 않는 경우에는 쓰기가 "막히는" 쪽으로 남는다(허더를 다시 시작하거나 모드가 다시 불리면 초기화).
let holder = null;

// 성공하면 { ok:true, release } , 이미 누가 쓰는 중이면 { ok:false, holder:"check"|"theme" }
export function acquireWriteLock(who) {
  if (holder !== null) return { ok: false, holder: holder.who };
  const mine = { who };
  holder = mine;
  return { ok: true, release: () => { if (holder === mine) holder = null; } };
}
