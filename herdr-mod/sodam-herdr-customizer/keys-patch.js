// keys-patch.js — S12: keys.json(과 같은 모양의 2단 JSON)을 "바꿀 줄만" 글자 단위로 고친다.
// 전체를 다시 저장하지 않으므로 줄바꿈(CRLF/LF)·들여쓰기·BOM·항목 순서·다른 줄이 그대로 남는다.
// 이유: 세션키퍼·오케스트레이션 설치 스크립트가 "global": { 와 "mod.open:…" 줄의 글자 모양을 정규식으로 찾아 고친다.
// 순수 함수만 있다(파일·Node API 없음) → 허더 모드(JavaScript)와 Node 시험에서 같은 코드를 쓴다.
// 안전 쪽으로 실패한다: 모르는 모양(한 줄로 붙은 JSON, 객체 값, 중복 키 등)이면 아무것도 바꾸지 않고 이유를 돌려준다.
// 돌려주는 값: { ok:true, text, changed } | { ok:false, reason, detail? }

const ENTRY = /^([ \t]*)("(?:[^"\\\n]|\\.)*")([ \t]*:[ \t]*)("(?:[^"\\\n]|\\.)*")([ \t]*)(,?)([ \t]*)$/;

const fail = (reason, detail = "") => ({ ok: false, reason, detail });
const parseJson = (t) => JSON.parse(t.charCodeAt(0) === 0xfeff ? t.slice(1) : t);
const stable = (v) => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));

// raw[i] 가 따옴표일 때 닫는 따옴표 다음 위치. 없으면 -1.
function skipString(raw, i) {
  for (let j = i + 1; j < raw.length; j++) {
    const c = raw[j];
    if (c === "\\") j++;
    else if (c === '"') return j + 1;
  }
  return -1;
}

// raw[open] 의 "{" 와 짝이 되는 "}" 위치(글자열 안의 중괄호는 무시). 없으면 -1.
function matchBrace(raw, open) {
  let depth = 0;
  for (let i = open; i < raw.length; i++) {
    const c = raw[i];
    if (c === '"') { const e = skipString(raw, i); if (e < 0) return -1; i = e - 1; continue; }
    if (c === "{") depth++;
    else if (c === "}") { depth--; if (depth === 0) return i; }
  }
  return -1;
}

// 맨 바깥 객체 바로 아래의 "<name>": { ... } 를 찾는다(글자열 안의 같은 글자는 무시).
function findSection(raw, name) {
  let depth = 0;
  for (let i = 0; i < raw.length;) {
    const c = raw[i];
    if (c === '"') {
      const end = skipString(raw, i);
      if (end < 0) return null;
      if (depth === 1) {
        let k = end; while (k < raw.length && /\s/.test(raw[k])) k++;
        if (raw[k] === ":") {
          let v = k + 1; while (v < raw.length && /\s/.test(raw[v])) v++;
          if (raw[v] === "{") {
            let nm = null; try { nm = JSON.parse(raw.slice(i, end)); } catch { /* 이름이 아님 */ }
            if (nm === name) { const close = matchBrace(raw, v); return close < 0 ? null : { open: v, close }; }
          }
        }
      }
      i = end; continue;
    }
    if (c === "{" || c === "[") depth++;
    else if (c === "}" || c === "]") depth--;
    i++;
  }
  return null;
}

// 구역 안을 줄 단위로 읽는다. 모든 비어 있지 않은 줄이 `"키": "값"[,]` 모양이어야 한다(아니면 모르는 모양).
function readSection(raw, sec) {
  const entries = [];
  const seen = new Set();
  let p = sec.open + 1;
  while (p < sec.close) {
    const k = raw.indexOf("\n", p);
    const end = k === -1 || k >= sec.close ? sec.close : k + 1;
    const text = raw.slice(p, end);
    const body = text.replace(/\r?\n$/, "");
    const eol = text.slice(body.length);
    if (body.trim() !== "") {
      const m = ENTRY.exec(body);
      if (!m || eol === "") return { ok: false, detail: "한 줄에 항목 하나씩 적힌 모양이 아닙니다" };
      let key, val;
      try { key = JSON.parse(m[2]); val = JSON.parse(m[4]); } catch { return { ok: false, detail: "글자열 표기를 읽지 못했습니다" }; }
      if (seen.has(key)) return { ok: false, detail: `같은 키가 두 번 있습니다: ${key}` };
      seen.add(key);
      entries.push({ start: p, end, indent: m[1], keyRaw: m[2], sep: m[3], valRaw: m[4], pre: m[5], comma: m[6], post: m[7], eol, key, val });
    }
    p = end;
  }
  return { ok: true, entries };
}

function locate(raw, section) {
  if (typeof raw !== "string") return fail("not-text");
  const sec = findSection(raw, section);
  if (!sec) return fail("section-not-found", section);
  const r = readSection(raw, sec);
  if (!r.ok) return fail("unsupported-layout", r.detail);
  return { ok: true, sec, entries: r.entries };
}

// 결과가 (1) 올바른 JSON 이고 (2) 우리가 바꾼 항목 말고는 전부 처음과 같은지 확인한다.
function verified(raw, out, section, key, value) {
  let a, b;
  try { a = parseJson(raw); b = parseJson(out); } catch { return fail("verify", "결과가 올바른 JSON 이 아닙니다"); }
  const want = JSON.parse(JSON.stringify(a));
  if (value === null) delete want[section][key]; else want[section][key] = value;
  if (stable(b) !== stable(want)) return fail("verify", "다른 항목이 바뀌었습니다");
  return { ok: true, text: out, changed: out !== raw };
}

// section 구역의 key 를 value(글자열)로 만든다. 있으면 값만 바꾸고, 없으면 구역 맨 끝에 한 줄 더한다.
export function setEntry(raw, section, key, value) {
  if (typeof key !== "string" || typeof value !== "string") return fail("bad-argument");
  const loc = locate(raw, section);
  if (!loc.ok) return loc;
  // 대소문자만 다른 키("Ctrl-Shift-R" 와 "ctrl-shift-r")는 허더가 같은 키로 볼 수도 있어 어느 쪽이 먹을지 알 수 없다 → 추가·변경을 거절한다.
  const clash = loc.entries.find((e) => e.key !== key && e.key.toLowerCase() === key.toLowerCase());
  if (clash) return fail("case-conflict", clash.key);
  const hit = loc.entries.find((e) => e.key === key);
  let out;
  if (hit) {
    if (hit.val === value) return { ok: true, text: raw, changed: false };
    const line = hit.indent + hit.keyRaw + hit.sep + JSON.stringify(value) + hit.pre + hit.comma + hit.post + hit.eol;
    out = raw.slice(0, hit.start) + line + raw.slice(hit.end);
  } else {
    const last = loc.entries[loc.entries.length - 1];
    if (!last) return fail("unsupported-layout", "빈 구역에는 아직 추가하지 않습니다");
    const fixedLast = last.comma ? raw.slice(last.start, last.end)
      : last.indent + last.keyRaw + last.sep + last.valRaw + last.pre + "," + last.post + last.eol;
    const added = last.indent + JSON.stringify(key) + last.sep + JSON.stringify(value) + last.eol;
    out = raw.slice(0, last.start) + fixedLast + added + raw.slice(last.end);
  }
  return verified(raw, out, section, key, value);
}

// section 구역의 key 줄을 지운다. 맨 끝 줄이었으면 앞 줄의 쉼표도 함께 정리한다. 없으면 아무것도 안 한다.
export function removeEntry(raw, section, key) {
  const loc = locate(raw, section);
  if (!loc.ok) return loc;
  const i = loc.entries.findIndex((e) => e.key === key);
  if (i < 0) return { ok: true, text: raw, changed: false };
  const e = loc.entries[i];
  const prev = loc.entries[i - 1];
  let out;
  if (!e.comma && prev) {
    const fixedPrev = prev.indent + prev.keyRaw + prev.sep + prev.valRaw + prev.pre + prev.post + prev.eol;   // 쉼표만 뺀다
    out = raw.slice(0, prev.start) + fixedPrev + raw.slice(prev.end, e.start) + raw.slice(e.end);
  } else {
    out = raw.slice(0, e.start) + raw.slice(e.end);
  }
  return verified(raw, out, section, key, null);
}
