// verdict.js — S3: 쓴 뒤 "허더가 이 파일을 받아들였나"를 기다려 판정한다. 이 파일은 읽기만 하고 아무것도 쓰지 않는다.
// 모드에는 setTimeout 이 없다 → 파일 변화 감시(watch = () => watchFolder(appHome()))와 대기(sleep = (ms) => cx.sleep(ms))를 밖에서 받는다.
// 허더는 잘못된 settings.json·keys.json 을 받으면 <이름>.error 를 만든다(안내서). 거절 신호는 이것뿐이고, "받아들였다"는 신호는 알려진 것이 없다.
// 그래서 결과는 셋이다:
//   { state: "error", text }   오류 파일이 있다 → 호출한 쪽이 원복한다
//   { state: "clear" }         오류 없음 + trustQuiet 가 true(허더가 오류를 알리는 데 걸리는 시간을 실측한 뒤에만 켠다)
//   { state: "unknown", why }  시간이 지나도 오류도 확인도 없다 → 원복하지 않고 사용자에게 알린다(확신 없이 되돌리면 멀쩡한 변경을 지울 수 있다)
// 오류 파일을 읽지 못했거나 감시를 못 썼으면 trustQuiet 여도 unknown 이다.
const TIMEOUT = Symbol("timeout");
const MAX_EMPTY = 50;      // 빈 결과만 계속 오면 감시가 고장난 것으로 본다(마이크로태스크만 돌아 타이머가 굶는 것을 막음)
const MAX_ROUNDS = 200;

export async function waitForVerdict({ watch, sleep, read, errorPath, before = null, timeoutMs = 3000, trustQuiet = false }) {
  let readFailed = false;
  const look = async () => {
    try {
      const t = await read(errorPath);
      return t !== null && t !== undefined && t !== before ? { state: "error", text: String(t) } : null;
    } catch { readFailed = true; return null; }
  };

  const first = await look();
  if (first) return first;

  const deadline = Promise.resolve().then(() => sleep(timeoutMs)).then(() => TIMEOUT, () => TIMEOUT);
  let watchBroken = false;
  let emptyStreak = 0;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    let w = null;
    let ev;
    try { w = watch(); ev = await Promise.race([w, deadline]); }
    catch { watchBroken = true; break; }
    finally { if (w && typeof w.cancel === "function") w.cancel(); }
    if (ev === TIMEOUT) break;
    emptyStreak = Array.isArray(ev) && ev.length === 0 ? emptyStreak + 1 : 0;
    const hit = await look();
    if (hit) return hit;
    if (emptyStreak >= MAX_EMPTY) { watchBroken = true; break; }
  }
  await deadline;                                   // 어떤 이유로 나왔든 정해진 시간은 기다린다(감시가 고장나도 그 사이 만들어진 오류 파일을 마지막에 읽는다)

  const last = await look();
  if (last) return last;
  if (readFailed) return { state: "unknown", why: "허더의 오류 파일을 읽지 못했습니다" };
  if (watchBroken) return { state: "unknown", why: "허더 파일 변화 감시를 쓸 수 없어 오류 여부를 확인하지 못했습니다" };
  return trustQuiet ? { state: "clear" } : { state: "unknown", why: `기다린 시간(${timeoutMs}ms) 안에 오류도, 받아들였다는 확인도 없었습니다` };
}
