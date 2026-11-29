// owned.js — 1-4 (S6): 도구가 넣은 항목의 "소유 목록". "기본으로 되돌리기"는 이 목록의 항목만 되돌린다.
// 사용자가 직접 넣거나 바꾼 항목, 세션키퍼·오케스트레이션이 넣은 mod.open 줄은 절대 건드리지 않는다.
// 목록은 설정 폴더 최상위 customizer-owned.json 한 파일(D8: 모드 폴더 밖). 모든 함수는 새 객체를 돌려준다(원본 불변).
// 항목: { file, section, key, action:"added"|"replaced", value(우리가 넣은 값), previous?(replaced 일 때 원래 값) }
//   같은 칸을 다시 고치면 처음 기록의 action·previous 를 지키고 value 만 갱신한다 → 되돌리면 항상 "진짜 처음 모양"으로 돌아간다.
import { OWNED_FILE, homePath } from "./paths.js";
import { safeWrite } from "./safe-write.js";
import { setEntry, removeEntry } from "./keys-patch.js";

export const OWNED_VERSION = 1;
export const BACKUP_SLOTS = 5;
const SUPPORTED_FILE = "keys.json";                                // 되돌리기 구현이 있는 파일(settings.json 은 2단계에서 추가)

export const emptyOwned = () => ({ v: OWNED_VERSION, backupCursor: {}, entries: [] });
const same = (a, b) => a.file === b.file && a.section === b.section && a.key === b.key;
const isStr = (x) => typeof x === "string";

function validEntry(e) {
  return e && typeof e === "object" && isStr(e.file) && isStr(e.section) && isStr(e.key) && isStr(e.value)
    && (e.action === "added" || (e.action === "replaced" && isStr(e.previous)));
}

// 글자 → { ok, owned } | { ok:false, error }. 글자가 없으면(null) 빈 목록. 읽을 수 없는 목록은 "비어 있다"고 속이지 않고 오류로 돌려준다(그 위에 쓰지 않게).
export function parseOwned(text) {
  if (text === null || text === undefined) return { ok: true, owned: emptyOwned() };
  let j;
  try { j = JSON.parse(text); } catch { return { ok: false, error: "소유 목록(customizer-owned.json)이 올바른 JSON 이 아닙니다" }; }
  if (!j || j.v !== OWNED_VERSION || !Array.isArray(j.entries) || !j.entries.every(validEntry)) return { ok: false, error: "소유 목록의 형식을 알 수 없습니다(다른 버전일 수 있음)" };
  const cursor = j.backupCursor && typeof j.backupCursor === "object" && !Array.isArray(j.backupCursor) ? j.backupCursor : {};
  return { ok: true, owned: { v: OWNED_VERSION, backupCursor: { ...cursor }, entries: j.entries.map((e) => ({ ...e })) } };
}

export const serializeOwned = (owned) => JSON.stringify(owned, null, 2) + "\n";

// 다른 도구(세션키퍼·오케스트레이션 등)가 키를 연결해 둔 줄은 우리가 바꾸거나 지우지 않는다.
export function checkEditable(currentValue) {
  if (isStr(currentValue) && /^mod\.open:/.test(currentValue)) return { ok: false, why: `다른 도구가 연결해 둔 키입니다(${currentValue}). 그 도구에서 바꾸세요` };
  return { ok: true };
}

export function recordEntry(owned, entry) {
  if (!validEntry(entry)) throw new Error("소유 목록 항목 형식 오류");
  const old = owned.entries.find((e) => same(e, entry));
  const merged = old ? { ...old, value: entry.value } : { ...entry };
  return { ...owned, entries: [...owned.entries.filter((e) => !same(e, entry)), merged] };
}

export const forgetEntry = (owned, ref) => ({ ...owned, entries: owned.entries.filter((e) => !same(e, ref)) });

// 파일별 순환 백업 칸(1..5)을 돌려주고 다음 칸을 기억한 새 목록을 만든다.
export function nextSlot(owned, file) {
  const cur = Number.isInteger(owned.backupCursor[file]) ? owned.backupCursor[file] : 0;
  const slot = (cur % BACKUP_SLOTS) + 1;
  return { slot, owned: { ...owned, backupCursor: { ...owned.backupCursor, [file]: slot } } };
}

const valueAt = (text, section, key) => {
  try { const v = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text)[section]; return v && isStr(v[key]) ? v[key] : null; } catch { return null; }
};

// 소유 목록 항목을 되돌리는 계획. texts: { "keys.json": 글자 }. 파일은 쓰지 않고 새 글자와 결과만 돌려준다.
//   outcome: removed(우리가 넣은 줄 제거) | restored(원래 값으로) | already-gone(이미 없음) | user-changed(사용자가 그 뒤에 바꿈 → 건드리지 않음) | unsupported(아직 지원 안 하는 파일) | failed
// 사용자가 바꾼 항목·없는 항목은 목록에서 빼되 파일은 그대로 둔다. unsupported·failed 는 목록에 남긴다.
export function planRevert(owned, texts) {
  let next = { ...texts };
  let rest = owned;
  const results = [];
  for (const e of [...owned.entries].reverse()) {                   // 나중에 한 것부터
    const done = (outcome, text, drop = true) => {
      results.push({ entry: e, outcome });
      if (text !== undefined) next = { ...next, [e.file]: text };
      if (drop) rest = forgetEntry(rest, e);
    };
    if (e.file !== SUPPORTED_FILE || !isStr(next[e.file])) { results.push({ entry: e, outcome: "unsupported" }); continue; }
    const cur = valueAt(next[e.file], e.section, e.key);
    if (cur === null) { done("already-gone"); continue; }
    if (cur !== e.value) { done("user-changed"); continue; }
    const r = e.action === "added" ? removeEntry(next[e.file], e.section, e.key) : setEntry(next[e.file], e.section, e.key, e.previous);
    if (!r.ok) { results.push({ entry: e, outcome: "failed", detail: r.reason }); continue; }
    done(e.action === "added" ? "removed" : "restored", r.text);
  }
  return { texts: next, owned: rest, results };
}

// ---- 목록 파일 읽기·쓰기(안전 쓰기를 거친다) ----
export async function loadOwned({ io, home }) {
  let text = null;
  try { text = await io.read(homePath(home, OWNED_FILE)); } catch (e) { return { ok: false, error: `소유 목록을 읽지 못했습니다: ${String((e && e.message) || e).slice(0, 120)}`, text: null }; }
  const p = parseOwned(text);
  return { ...p, text };
}

export function saveOwned({ io, home, owned, expectedText, gate }) {
  return safeWrite({ io, home, rel: OWNED_FILE, expected: expectedText, newText: serializeOwned(owned), gate });
}
