// drift.js — S13: 우리 소유 목록(기록)과 지금 keys.json 이 다른지 "비교만" 한다. 이 파일은 읽기만 하고 아무것도 쓰지 않는다.
// 허더 업데이트·사용자 직접 수정·형제 도구(세션키퍼·오케스트레이션)·다른 PC 의 파일 복사로 keys.json 이 바뀌었을 수 있다.
// 그걸 말없이 되살리면 사용자가 일부러 지운 키를 되돌리거나 형제 도구 줄과 충돌한다 → 달라진 항목을 "기록과 다름"으로 보여 주기만 하고,
// 다시 적용은 사용자가 미리보기(preview.js)를 확인하고 직접 누를 때만 한다. 파일이 통째로 없거나 비어 있어도 새로 만들지 않고 알리기만 한다.
// 항목 상태: same(기록과 같음) | missing(없음) | reverted(바꿨던 줄이 원래 값으로 돌아감) | differs(다른 값, current 에 지금 값)
//           | file-problem(파일이 없거나 비었거나 읽을 수 없어 비교 못 함) | unchecked(keys.json 이 아닌 파일의 기록 — 아직 비교하지 않음)
// 전체 상태: ok | drift | none(비교할 기록 없음) | no-file | empty | unparseable | unreadable | owned-error
import { loadOwned } from "./owned.js";
import { homePath } from "./paths.js";

const isObj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);

// keys.json 글자 → { problem: "no-file"|"empty"|"unparseable" } | { json }
function readKeysText(text) {
  if (text === null || text === undefined) return { problem: "no-file" };
  if (typeof text !== "string" || text.trim() === "") return { problem: "empty" };
  try {
    const j = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
    return isObj(j) ? { json: j } : { problem: "unparseable" };
  } catch { return { problem: "unparseable" }; }
}

// owned: { entries } (parseOwned 의 결과), keysText: 지금 keys.json 글자(없으면 null). 파일은 건드리지 않는다.
export function compareOwned(owned, keysText) {
  const keyEntries = owned.entries.filter((e) => e.file === "keys.json");
  if (keyEntries.length === 0) return { state: "none", items: owned.entries.map((entry) => ({ entry, status: "unchecked", current: null })) };
  const k = readKeysText(keysText);
  const items = owned.entries.map((entry) => {
    if (entry.file !== "keys.json") return { entry, status: "unchecked", current: null };
    if (k.problem) return { entry, status: "file-problem", current: null };
    const sec = k.json[entry.section];
    if (!isObj(sec) || !(entry.key in sec)) return { entry, status: "missing", current: null };
    const cur = sec[entry.key];
    if (cur === entry.value) return { entry, status: "same", current: cur };
    if (entry.action === "replaced" && cur === entry.previous) return { entry, status: "reverted", current: cur };
    return { entry, status: "differs", current: typeof cur === "string" ? cur : JSON.stringify(cur) };
  });
  if (k.problem) return { state: k.problem, items };
  return { state: items.every((i) => i.status === "same" || i.status === "unchecked") ? "ok" : "drift", items };
}

// 소유 목록과 keys.json 을 읽어 비교한다(읽기만). 화면이 열릴 때 부른다.
export async function loadDrift({ io, home }) {
  const o = await loadOwned({ io, home });
  if (!o.ok) return { state: "owned-error", items: [], error: o.error };
  if (!o.owned.entries.some((e) => e.file === "keys.json")) return compareOwned(o.owned, null);
  let text;
  try { text = await io.read(homePath(home, "keys.json")); }
  catch (e) { return { state: "unreadable", items: o.owned.entries.map((entry) => ({ entry, status: "file-problem", current: null })), error: String((e && e.message) || e).slice(0, 120) }; }
  return compareOwned(o.owned, text);
}
