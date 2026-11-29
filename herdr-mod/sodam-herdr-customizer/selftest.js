// selftest.js — 1-2 (S4·S5): 첫 실행 자가점검. 허더의 쓰기 규칙이 안내서대로인지 우리 임시 파일 하나로 확인한다.
//   ① 새 파일 만들기 성공  ② 이미 있는 파일을 "새 파일"로 덮어쓰기는 거부  ③ 기대값이 안 맞으면 거부  ④ 기대값이 맞으면 성공
// 하나라도 어긋나면 mode = "read-only" → 다른 모든 쓰기는 gate 가 막는다.
// 임시 파일은 설정 폴더 최상위 customizer-selftest.tmp (D8: 모드 폴더 안에는 쓰지 않는다). 삭제 기능이 없어 결과 기록을 담은 채로 남는다.
// 같은 허더 버전에서 이미 통과한 기록이 있으면 다시 쓰지 않는다(cached). 허더 버전이 바뀌면 다시 점검한다.
// 이 함수는 쓰기를 한다 → 사용자가 버튼을 누른 순간에만, 검사(checking) 중이 아닐 때만 부른다(S4). gate 로 이를 강제한다.
import { SELFTEST_FILE, checkWritePath, homePath, normalizePath } from "./paths.js";

// 점검한 "설정 폴더"의 식별값(경로를 정규화한 글자의 해시). 경로 원문은 기록에 저장하지 않는다(S8: 개인 경로 저장 금지).
// 다른 PC·다른 폴더로 복사된 기록을 믿지 않기 위해 쓴다 — 폴더가 다르면 식별값이 달라 다시 점검한다.
export function selfTestHomeId(home) {
  const n = normalizePath(String(home));
  if (n === null) return "";
  const s = n.toLowerCase().replace(/\/+$/, "");
  let a = 0x811c9dc5, b = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = Math.imul(b ^ c, 0x85ebca6b) >>> 0; }
  return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
}

// 기록 형식 v2: { v, passed, confirmed, created, homeId, herdrVersion, at, note }
//   homeId    = 점검한 설정 폴더의 식별값. 다른 폴더(다른 PC)에서 복사해 온 기록은 쓰기 허용으로도, 생성 확인의 증거로도 인정하지 않는다.
//   created   = "새 파일 만들기"가 실제로 확인됐다(이 실행에서, 또는 생성이 확인된 이전 기록에서 이어받음)
//   confirmed = 모든 점검 항목과 후보 기록의 읽기 확인이 끝난 뒤에만 true 로 쓴다. 쓰기 허용은 passed·confirmed·created 가 모두 true 인 기록만 인정한다.
// v1(옛 형식)은 confirmed·created 가 없어 쓰기 허용으로도, 생성 확인의 증거로도 인정하지 않는다. v1 기록이 남아 있으면 "점검 파일을 지우고 다시 점검"하면 v2 가 된다.
export const SELFTEST_VERSION = 2;
const errText = (e) => String((e && e.message) || e).slice(0, 120);

// 쓰기 허용 여부를 한 곳에서 결정한다: 검사 중이면 막고(S4), 점검을 통과하지 못했으면 막는다(S5).
export function makeGate({ isChecking = () => false, getMode = () => "unknown" } = {}) {
  return () => {
    if (isChecking()) return { ok: false, why: "허더가 모드를 검사하는 중입니다" };
    const m = getMode();
    if (m !== "read-write") return { ok: false, why: m === "unknown" ? "쓰기 점검을 아직 하지 않아 읽기 전용입니다" : "쓰기 점검을 통과하지 못해 읽기 전용입니다" };
    return { ok: true };
  };
}

// 저장된 점검 기록을 읽어 지금 허더 버전에서 이미 통과했는지만 본다(쓰지 않음).
export async function readSelfTestRecord({ io, home, herdrVersion }) {
  const target = homePath(home, SELFTEST_FILE);
  if (target === null) return { mode: "read-only", known: false };
  let text = null;
  try { text = await io.read(target); } catch { return { mode: "unknown", known: false }; }
  if (text === null) return { mode: "unknown", known: false };
  try {
    const r = JSON.parse(text);
    const hid = selfTestHomeId(home);
    const sealed = !!r && r.v === SELFTEST_VERSION && r.passed === true && r.confirmed === true && r.created === true && hid !== "" && r.homeId === hid;   // 확정까지 끝난 v2 기록 + 같은 설정 폴더
    if (sealed && r.herdrVersion === String(herdrVersion)) return { mode: "read-write", known: true, at: r.at };
    // 허더 버전이 바뀌어 기록을 믿지 않는 경우: 화면이 "이전에 X 에서 통과, 지금은 Y 라 다시 점검"이라고 이유를 설명할 수 있게 이전 버전을 알려 준다
    const oldPass = !!r && ((r.v === SELFTEST_VERSION && sealed) || (r.v === 1 && r.passed === true));   // 화면 안내용(이유 설명)일 뿐, 쓰기 허용과는 무관
    if (oldPass && typeof r.herdrVersion === "string" && r.herdrVersion !== "") return { mode: "unknown", known: false, staleVersion: r.herdrVersion };
  } catch { /* 기록이 아님 → 다시 점검 */ }
  return { mode: "unknown", known: false };
}

async function mustThrow(label, fn, items) {
  try { await fn(); items.push({ name: label, ok: false, detail: "거부되어야 하는데 성공했습니다" }); return false; }
  catch { items.push({ name: label, ok: true, detail: "거부됨" }); return true; }
}

export async function runSelfTest({ io, home, herdrVersion, now = "", gate = () => ({ ok: true }) }) {
  const g = gate();
  if (!g.ok) return { passed: false, mode: "unknown", cached: false, items: [], msg: `점검하지 않았습니다: ${g.why}` };
  const target = homePath(home, SELFTEST_FILE);
  const items = [];
  const sane = target !== null && checkWritePath(home, target).ok && !checkWritePath(home, homePath(home, "layouts/main.json") || "").ok;
  items.push({ name: "허용 경로 규칙", ok: sane, detail: sane ? "우리 파일만 허용, 허더 기본 파일은 거부" : "경로 규칙이 이상합니다" });
  if (!sane) return { passed: false, mode: "read-only", cached: false, items, msg: "경로 규칙 점검 실패" };

  const cachedRec = await readSelfTestRecord({ io, home, herdrVersion });
  if (cachedRec.known) return { passed: true, mode: "read-write", cached: true, items, msg: "이 허더 버전에서 이미 통과했습니다" };

  try {
    const prev = await io.read(target);
    let created = false;   // "새 파일 만들기"가 확인됐는가 — 기록의 created 로 남는다
    let baseline = prev;   // 이후 모든 쓰기의 기준(기대값). 증거를 확인한 바로 그 내용이어야 한다 — 그 사이 파일이 바뀌면 멈춘다(아래).
    if (prev === null) {
      await io.write(target, "selftest-1", null);
      const readback = await io.read(target);
      baseline = readback;
      const ok = readback === "selftest-1";
      created = ok;
      items.push({ name: "새 파일 만들기", ok, detail: ok ? "성공" : "만든 직후 읽어 보니 내용이 다릅니다(다른 곳에서 바꿨을 수 있어 덮어쓰지 않고 멈춥니다). 파일 내용을 확인해 이 도구의 점검 기록이 맞을 때만 지우고 다시 점검하세요" });
      // 예상과 다르면 그 내용이 우리 것인지 알 수 없다 → 이후 어떤 쓰기도 하지 않고 멈춘다(남의 내용을 덮어쓰지 않기 위해).
      if (!ok) return { passed: false, mode: "read-only", cached: false, items, msg: "쓰기 점검을 통과하지 못해 읽기 전용으로 동작합니다" };
    } else {
      // 점검 파일이 이미 있으면 새 파일 만들기를 다시 확인할 수 없다(삭제 기능이 없음). "생성이 확인된 적 있다"는 증거가 있는 기록일 때만 이어받는다: v2 기록의 created === true.
      // 옛 형식(v1)은 생성 확인 결과를 기록에 담지 않았으므로(생성 확인에 실패하고도 통과 기록이 만들어질 수 있었음) 증거로 인정하지 않는다.
      // 점검에 실패한 실행이 남긴 기록(created: false), 이 도구가 만든 기록이 아닌 파일도 증거가 아니다 → 확인 불가로 실패시키고 지우고 다시 점검하도록 안내한다.
      let proof = false;
      try {
        const j = JSON.parse(prev);
        const hid = selfTestHomeId(home);
        proof = !!j && typeof j === "object" && !Array.isArray(j) && j.v === SELFTEST_VERSION && j.created === true && hid !== "" && j.homeId === hid;
      } catch { proof = false; }
      created = proof;
      items.push(proof
        ? { name: "새 파일 만들기", ok: true, detail: "이미 점검 파일이 있어 건너뜀(이 도구가 이 설정 폴더에서 이전에 생성을 확인한 기록)" }
        : { name: "새 파일 만들기", ok: false, detail: "점검 파일이 이미 있지만 이 설정 폴더에서 생성이 확인된 기록이 아니어서 새 파일 만들기를 확인할 수 없습니다. 파일 내용을 확인해 이 도구의 점검 기록이 맞을 때만 지우고 다시 점검하세요" });
      // 출처를 확인할 수 없는 파일은 덮어쓸 위험이 있으므로 점검 쓰기를 하나도 하지 않고 여기서 멈춘다(새 파일·덮어쓰기·기대값 시도도 모두 이 파일을 건드림).
      if (!proof) return { passed: false, mode: "read-only", cached: false, items, msg: "쓰기 점검을 통과하지 못해 읽기 전용으로 동작합니다" };
    }

    const cur = await io.read(target);
    if (cur !== baseline) {
      // 증거(또는 방금 만든 내용)를 확인한 뒤 기준값을 다시 읽는 사이에 파일이 바뀌었다 → 바뀐 내용을 기준으로 삼아 덮어쓰지 않고 멈춘다.
      items.push({ name: "점검 파일 유지", ok: false, detail: "점검하는 동안 점검 파일이 다른 내용으로 바뀌었습니다. 덮어쓰지 않고 멈춥니다. 잠시 뒤 다시 점검하세요" });
      return { passed: false, mode: "read-only", cached: false, items, msg: "쓰기 점검을 통과하지 못해 읽기 전용으로 동작합니다" };
    }
    const a = await mustThrow("이미 있는 파일을 새 파일로 덮어쓰기", () => io.write(target, "selftest-2", null), items);
    const b = await mustThrow("기대값이 다르면 쓰기", () => io.write(target, "selftest-3", "not-the-current-text"), items);
    const unchanged = (await io.read(target)) === cur;
    if (!unchanged) items.push({ name: "거부된 쓰기가 파일을 바꾸지 않음", ok: false, detail: "거부했는데 파일이 바뀌었습니다" });

    const mkRecord = (passedFlag, confirmedFlag, createdFlag) => JSON.stringify({ v: SELFTEST_VERSION, passed: passedFlag, confirmed: confirmedFlag, created: createdFlag, homeId: selfTestHomeId(home), herdrVersion: String(herdrVersion), at: String(now), note: "SoDam-Herdr-Customizer 쓰기 점검 기록. 지워도 됩니다(다시 점검함)." }, null, 2) + "\n";
    // 세 단계로 기록한다. 쓰기 허용은 마지막 "확정" 기록만 인정하므로, 어느 단계에서 끊기거나 실패해도 확인되지 않은 통과가 쓰기를 열 수 없다.
    //   ① 대기(passed=false): 쓰고 읽어 확인한다(=기대값이 맞으면 쓰기 점검).
    //   ② 후보(passed=true, confirmed=false): 여기까지 모든 항목(경로 규칙·새 파일 만들기·거부 2개·변경 없음·①)이 확인된 뒤에만 쓰고, 읽어서 확인한다.
    //   ③ 확정(passed=true, confirmed=true, created=true): 후보의 읽기 확인이 끝난 뒤에만 쓴다.
    const pending = mkRecord(false, false, created);
    await io.write(target, pending, cur);
    let okA = false;
    let readErr = "";
    try { okA = (await io.read(target)) === pending; } catch (e) { readErr = errText(e); }
    items.push({ name: "기대값이 맞으면 쓰기", ok: okA, detail: okA ? "성공" : readErr ? `쓴 내용을 다시 읽지 못했습니다(${readErr})` : "쓴 내용이 다릅니다" });
    if (okA && created && items.every((x) => x.ok)) {
      const candidate = mkRecord(true, false, true);
      let written = false;
      try { await io.write(target, candidate, pending); written = true; } catch (e) { items.push({ name: "통과 기록 후보 쓰기", ok: false, detail: errText(e) }); }
      if (written) {
        let okB = false;
        try { okB = (await io.read(target)) === candidate; } catch { okB = false; }
        if (!okB) {
          // 후보를 다시 읽어 확인하지 못했다 → 대기 기록으로 되돌려 둔다(최대 3번). 남이 그 사이 바꿨다면 기대값이 안 맞아 거절되고 남의 내용은 그대로 둔다.
          // 되돌리기까지 실패해도 남는 것은 "후보(confirmed=false)"라서 쓰기를 열지 못한다. 한계: 쓰기·읽기가 계속 실패하는 환경(디스크 장애 등)에서는 기록 자체를 보장할 수 없다.
          items.push({ name: "통과 기록 후보 확인", ok: false, detail: "쓴 후보 기록을 다시 읽어 확인하지 못했습니다" });
          for (let i = 0; i < 3; i++) { try { await io.write(target, pending, candidate); break; } catch { /* 다시 시도 */ } }
        } else {
          try { await io.write(target, mkRecord(true, true, true), candidate); } catch (e) { items.push({ name: "통과 기록 확정", ok: false, detail: errText(e) }); }
        }
      }
    }
  } catch (e) {
    items.push({ name: "점검 진행", ok: false, detail: errText(e) });
  }
  const passed = items.every((x) => x.ok);
  return { passed, mode: passed ? "read-write" : "read-only", cached: false, items, msg: passed ? "쓰기 점검 통과" : "쓰기 점검을 통과하지 못해 읽기 전용으로 동작합니다" };
}
