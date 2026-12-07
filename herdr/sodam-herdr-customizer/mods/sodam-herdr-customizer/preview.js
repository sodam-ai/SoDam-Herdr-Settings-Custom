// preview.js — S10: 모든 변경은 "무엇이 바뀌는지 미리보기"를 보여 준 뒤, 사용자가 그 미리보기를 확인해야만 적용한다.
// 미리보기는 파일을 쓰지 않는다(순수 계산). 적용은 applyPreview 하나뿐이고, 확인 id 가 미리보기와 맞지 않으면 파일을 읽지도 쓰지도 않는다.
// id = (파일 이름 + 원본 글자 + 새 글자)의 해시 → 화면에 보여 준 내용과 다른 것은 적용될 수 없다. 원본이 그 사이 바뀌었으면 안전 쓰기가 stale 로 거절한다.
// 되돌리기(planRevert 결과)도 previewText 로 같은 길을 탄다.
import { setEntry } from "./keys-patch.js";
import { checkEditable } from "./owned.js";
import { safeWrite } from "./safe-write.js";

const parseJson = (t) => JSON.parse(t.charCodeAt(0) === 0xfeff ? t.slice(1) : t);
const isObj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);

// 글자 → 16자리 16진수(암호용이 아니라 "같은 내용인가" 확인용). 앞 8자리와 뒤 8자리는 곱하는 수가 다른 FNV-1a 두 개.
function hash16(s) {
  let a = 0x811c9dc5, b = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x85ebca6b) >>> 0;
  }
  return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
}
const makeId = (rel, expected, newText) => hash16(`${rel}\u0000${expected}\u0000${newText}`);

// keys.json 모양 두 글자 사이의 차이: [{section,key,kind:"added"|"removed"|"changed",before,after}]. 읽을 수 없으면 null.
export function diffKeys(beforeText, afterText) {
  let a, b;
  try { a = parseJson(beforeText); b = parseJson(afterText); } catch { return null; }
  if (!isObj(a) || !isObj(b)) return null;
  const out = [];
  const sections = [...Object.keys(a), ...Object.keys(b).filter((s) => !Object.hasOwn(a, s))];
  for (const s of sections) {
    const x = Object.hasOwn(a, s) && isObj(a[s]) ? a[s] : {};
    const y = Object.hasOwn(b, s) && isObj(b[s]) ? b[s] : {};
    for (const k of [...Object.keys(x), ...Object.keys(y).filter((k2) => !Object.hasOwn(x, k2))]) {
      const had = Object.hasOwn(x, k), has = Object.hasOwn(y, k);
      const before = had ? x[k] : null;
      const after = has ? y[k] : null;
      if (had === has && JSON.stringify(before) === JSON.stringify(after)) continue;
      out.push({ section: s, key: k, kind: !had ? "added" : !has ? "removed" : "changed", before, after });
    }
  }
  return out;
}

// 이미 계산된 새 글자로 미리보기를 만든다(되돌리기·프로필 적용용). diff 를 못 읽으면 ok:false.
export function previewText(rel, expected, newText, diff = diffKeys) {
  const changes = diff(expected, newText);
  return { ok: changes !== null, rel, id: makeId(rel, expected, newText), expected, newText, changes: changes || [], rejected: [] };
}

const currentValue = (text, section, key) => {
  try { const v = parseJson(text)[section]; return isObj(v) && typeof v[key] === "string" ? v[key] : null; } catch { return null; }
};

// keys.json 글자 + 편집 목록[{section,key,value}] → 미리보기. 편집할 수 없는 것(다른 도구의 mod.open 줄, 대소문자 충돌, 모르는 모양)은 rejected 로 빼고 나머지만 계산한다.
export function previewEdits(raw, edits) {
  let cur = raw;
  const rejected = [];
  for (const e of edits) {
    const ed = checkEditable(currentValue(cur, e.section, e.key));
    if (!ed.ok) { rejected.push({ section: e.section, key: e.key, reason: ed.why }); continue; }
    const r = setEntry(cur, e.section, e.key, e.value);
    if (!r.ok) { rejected.push({ section: e.section, key: e.key, reason: r.reason }); continue; }
    cur = r.text;
  }
  return { ...previewText("keys.json", raw, cur), rejected };
}

// 사용자가 미리보기를 확인했을 때만 적용한다. confirmedId 는 화면이 "확인" 버튼에서 preview.id 를 그대로 넘긴 값.
export async function applyPreview({ io, home, preview, confirmedId, gate, verdict, slot }) {
  const intact = preview && typeof preview.id === "string" && preview.id === makeId(preview.rel, preview.expected, preview.newText);
  if (!intact || typeof confirmedId !== "string" || confirmedId === "" || confirmedId !== preview.id) {
    return { ok: false, changed: false, stage: "not-confirmed", msg: "미리보기를 확인하지 않아 적용하지 않았습니다" };
  }
  if (!preview.ok) return { ok: false, changed: false, stage: "nothing", msg: "이 파일은 읽을 수 없는 모양이라 적용하지 않았습니다" };
  if (preview.changes.length === 0) return { ok: true, changed: false, stage: "nothing", msg: "바뀌는 것이 없습니다" };
  return safeWrite({ io, home, rel: preview.rel, expected: preview.expected, newText: preview.newText, slot, gate, verdict });
}
