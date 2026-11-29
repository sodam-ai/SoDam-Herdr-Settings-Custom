// safe-write.js — 1-3 (S1·S3·S4·S5): 설정 파일 하나를 "읽기 → 기대값 비교 → 백업 → 쓰기 → 다시 읽어 검증 → 실패하면 원복"으로 고친다.
// 파일 입출력(io)·"허더가 거절했나"(verdict)·"지금 써도 되나"(gate)는 밖에서 받는다 → Node 시험(가짜 파일)과 허더 모드가 같은 코드를 쓴다.
//   io.read(path) → 글자|null        io.write(path, text, expected) → expected 가 null 이면 새 파일만, 아니면 그 내용일 때만(안 맞으면 throw)
//   gate() → { ok, why }             S4(시작·검사 중 금지)·S5(자가점검 미통과 시 읽기 전용)를 호출하는 쪽이 판단해 넘긴다
//   verdict(errorPath, before) → Promise<판정>   쓴 뒤 허더가 <이름>.error 로 거절했는지. 모드에는 setTimeout 이 없어 watchFolder 로 기다리는 ./verdict.js 의 waitForVerdict 를 넘긴다. settings.json·keys.json 은 verdict 없이는 쓰지 않는다(stage "no-verdict")
//     판정: {state:"error",text} → 원복 / {state:"clear"} → 정상 / {state:"unknown",why} → 원복하지 않고 알림(stage "unconfirmed") / (옛 방식) 글자 = error, null = clear
// 예외를 던지지 않고 항상 { ok, changed, stage, msg, ... } 를 돌려준다. stage 로 어디서 멈췄는지 알 수 있다.
import { checkWritePath, homePath, backupRel } from "./paths.js";

const ERROR_FILE = { "settings.json": "settings.error", "keys.json": "keys.error" };   // 허더가 거절 이유를 적는 파일(안내서). 테마는 알려진 이름이 없어 검사하지 않는다

const done = (o) => ({ ok: false, changed: false, ...o });
const errText = (e) => String((e && e.message) || e).slice(0, 160);

function defaultValidate(rel, text) {
  if (!rel.endsWith(".json")) return null;
  try { JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text); return null; } catch (e) { return `올바른 JSON 이 아닙니다: ${errText(e)}`; }
}

// 되돌리기용 백업: 맨 처음 원본 1개(덮어쓰지 않음) + 순환 5칸. 삭제 기능이 없어 개수를 이렇게 묶는다(D8).
async function backUp({ io, home, rel, raw, slot }) {
  // 쓰기 전에 모든 백업 경로를 허용 목록으로 먼저 검사한다(칸 번호는 1~5 정수만. 6 같은 값이 허용 목록을 건너뛰지 못하게).
  if (!Number.isInteger(slot) || slot < 1 || slot > 5) throw new Error("백업 칸 번호는 1~5 여야 합니다");
  const pristine = homePath(home, backupRel(rel, "original"));
  const ring = homePath(home, backupRel(rel, String(slot)));
  for (const p of [pristine, ring]) if (p === null || !checkWritePath(home, p).ok) throw new Error("허용 목록에 없는 백업 경로입니다");
  if ((await io.read(pristine)) === null) await io.write(pristine, raw, null);
  await io.write(ring, raw, await io.read(ring));
}

// 판정 → { state: "error"|"clear"|"unknown", ... }. 옛 방식(null/글자)도 받는다.
function readVerdict(v) {
  if (v === null || v === undefined) return { state: "clear" };
  if (typeof v === "string") return { state: "error", text: v };
  if (v.state === "error") return { state: "error", text: String(v.text ?? "") };
  if (v.state === "clear") return { state: "clear" };
  return { state: "unknown", why: String(v.why || "확인하지 못했습니다") };
}

// onlyIfText 가 주어지면 지금 내용이 정확히 그 글자일 때만 되돌린다(그 사이 다른 곳이 바꾼 내용을 덮어쓰지 않기 위해).
async function rollback({ io, path, raw, why, onlyIfText }) {
  try {
    const cur = await io.read(path);
    if (onlyIfText !== undefined && cur !== onlyIfText) return { rolledBack: false, msg: `그 사이 다른 곳에서 파일이 또 바뀌어 원복하지 않았습니다(남의 변경을 덮지 않음): ${why}` };
    await io.write(path, raw, cur);
    return { rolledBack: true, msg: `바꾸지 않았습니다(원래대로 되돌렸습니다): ${why}` };
  } catch (e) {
    return { rolledBack: false, msg: `되돌리지 못했습니다. 백업(.bak-customizer-original)으로 직접 복원하세요: ${why} / ${errText(e)}` };
  }
}

export async function safeWrite({ io, home, rel, expected, newText, slot = 1, gate = () => ({ ok: true }), validate = defaultValidate, verdict = null }) {
  const g = gate();
  if (!g || !g.ok) return done({ stage: "gate", msg: `지금은 쓸 수 없습니다: ${(g && g.why) || "읽기 전용"}` });
  const target = homePath(home, rel);
  const pc = target === null ? { ok: false, reason: "bad-path" } : checkWritePath(home, target);
  if (!pc.ok || pc.rel !== rel) return done({ stage: "path", msg: `쓸 수 없는 경로입니다(${pc.reason || "bad-path"}): ${rel}` });
  if (pc.kind === "backup") return done({ stage: "path", msg: "백업 파일에는 직접 쓰지 않습니다" });
  if (typeof newText !== "string") return done({ stage: "invalid", msg: "쓸 내용이 글자가 아닙니다" });
  const bad = validate(rel, newText);
  if (bad) return done({ stage: "invalid", msg: bad });
  // 허더는 잘못된 settings·keys 를 "잠시 뒤" 오류 파일로 알린다. 기다리는 수단(verdict) 없이 쓰면 거절된 저장을 "저장했습니다"라고 알리게 된다 → 읽기·백업 전에 거절한다.
  if (ERROR_FILE[rel] && typeof verdict !== "function") return done({ stage: "no-verdict", msg: `허더의 응답을 확인할 수단이 없어 ${rel} 은 쓰지 않습니다` });

  let raw;
  try { raw = await io.read(target); } catch (e) { return done({ stage: "read", msg: `읽지 못했습니다: ${errText(e)}` }); }
  if (raw !== expected) return done({ stage: "stale", msg: "미리보기 뒤에 파일이 바뀌었습니다. 다시 불러온 뒤 시도하세요" });
  if (raw === newText) return { ok: true, changed: false, stage: "noop", msg: "이미 그렇게 되어 있습니다" };

  const errName = ERROR_FILE[rel];
  const errPath = errName ? homePath(home, errName) : null;
  const errBefore = errPath ? await io.read(errPath) : null;
  if (errBefore !== null) return done({ stage: "existing-error", msg: `허더가 이미 이 파일의 오류를 알리고 있어 쓰지 않습니다(${errName}): ${errBefore.slice(0, 120)}` });

  if (raw !== null && pc.kind !== "own") {                                   // 우리 소유 목록은 백업하지 않는다(우리가 다시 만들 수 있고, 백업이 백업을 부르지 않게)
    try { await backUp({ io, home, rel, raw, slot }); } catch (e) { return done({ stage: "backup", msg: `백업하지 못해 쓰지 않았습니다: ${errText(e)}` }); }
  }
  // 읽기·백업을 기다리는 사이에 상태가 바뀔 수 있다(점검 시작·허더 검사 등) → 대상 파일에 쓰기 직전에 관문을 한 번 더 확인한다(S4·S5).
  const g2 = gate();
  if (!g2 || !g2.ok) return done({ stage: "gate", msg: `지금은 쓸 수 없습니다: ${(g2 && g2.why) || "읽기 전용"}` });
  try { await io.write(target, newText, raw); } catch (e) {
    // 허더 형식 정의는 "기존 파일 교체"만 원자적이라고 적는다 → 실패했어도 다시 읽어 처음과 같을 때만 "그대로"라고 말한다. 달라진 파일은 덮거나 되돌리지 않는다.
    let now;
    try { now = await io.read(target); }
    catch { return done({ stage: "verify", rolledBack: false, msg: `쓰기가 실패했고 파일 상태도 확인하지 못했습니다: ${errText(e)}` }); }
    if (now === raw) return done({ stage: "write", msg: `쓰기가 거절되었습니다(파일은 그대로): ${errText(e)}` });
    return done({ stage: "write", conflict: true, msg: `쓰기가 실패했는데 파일 내용이 처음과 다릅니다(다른 곳에서 바꿨거나 저장이 중간에 끊겼을 수 있습니다). 덮어쓰지 않았습니다: ${errText(e)}` });
  }

  let why = null;          // 원복해야 하는 확실한 이유
  let unsure = null;       // 허더가 받아들였는지 확신이 없는 이유(원복하지 않는다)
  let herdrRejected = false;
  try {
    const back = await io.read(target);
    if (back !== newText) {
      // 읽어 보니 우리가 쓴 내용이 아니다. 다른 곳(허더·사용자·다른 도구)이 그 사이에 저장한 내용일 수 있으므로 원복(=그 내용을 우리 백업으로 덮어씀)하지 않는다.
      // conflict: 다른 곳이 만든·바꾼 내용이라 이 파일이 우리 것인지 알 수 없다 → 화면이 삭제 명령을 안내하지 않게 표시한다.
      return done({ stage: "verify", rolledBack: false, conflict: back !== raw, msg: back === raw
        ? `쓴 내용이 반영되지 않았습니다(파일은 그대로): ${rel}`
        : `쓴 뒤 다른 곳에서 파일이 바뀐 것으로 보여 덮어쓰지 않았습니다(남의 변경 보호): ${rel}` });
    }
    if (errPath) {
      let v;
      try { v = readVerdict(await verdict(errPath, errBefore)); }
      catch (e) { v = { state: "unknown", why: `확인 중 오류가 났습니다: ${errText(e)}` }; }
      if (v.state === "error") { why = `허더가 이 파일을 거절했습니다: ${v.text.slice(0, 120)}`; herdrRejected = true; }
      else if (v.state === "unknown") unsure = v.why;
    }
  } catch (e) { why = `확인하지 못했습니다: ${errText(e)}`; }
  if (why === null && unsure === null) return { ok: true, changed: true, stage: "done", msg: "저장했습니다" };
  if (why === null) {
    return { ok: true, changed: true, unconfirmed: true, stage: "unconfirmed", msg: `저장했습니다. 다만 허더가 이 파일을 받아들였는지 확인하지 못해 원복하지 않았습니다(${unsure}). 허더가 오류를 알리면 백업(.bak-customizer-original)으로 되돌리세요: ${rel}` };
  }

  if (raw === null) return done({ stage: "verify", rolledBack: false, msg: `${why}. 새 파일은 지울 수 없어(삭제 기능 없음) 그대로 둡니다: ${rel}` });
  // 원복은 "지금 내용이 우리가 쓴 글자 그대로일 때만" 한다(읽기 실패·허더 거절 모두). 그 사이 다른 곳이 바꿨다면 건드리지 않는다.
  const rb = await rollback({ io, path: target, raw, why, onlyIfText: newText });
  return done({ stage: "verify", ...rb });
}
