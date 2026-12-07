// theme-copy.js — 2-0a (S1·S3·S5·S10): themes/atom-one-dark.json 을 "글자 그대로" themes/customizer-atom-one-dark-copy.json 으로 복사한다.
// 왜 복사본인가: 허더가 이미 받아들이는 파일을 바이트 단위로 복제하면, "허더가 우리가 만든 테마 파일을 받아들이는가"만 따로 확인할 수 있다(색을 바꾸는 것은 2-0b).
// 왜 이 원본인가: graphite 같은 내장 테마는 파일이 아니고, themes() 의 색 이름이 테마 파일의 항목과 1:1 이 아니다(win98 은 파일의 background 와 colors.background 가 다름).
// 안전장치(시험: tests/theme-copy.test.mjs):
//   · 쓰기 전 검사 — 원본이 허더 테마 파일 모양(색 모두 #rrggbb, ansi 16개, 모르는 항목 없음, 8KB 이하, ASCII)이 아니면 만들지 않는다.
//   · 이미 있는 파일은 덮어쓰지 않는다(같으면 "이미 있음", 다르면 거절). 이름은 항상 customizer- 로 시작해 허더 기본 테마·레이아웃 이름과 겹치지 않는다.
//   · 2차 잠금 — 어떤 미리보기·io 를 받아도 복사본 경로 하나, 새 파일(expected=null), 검사를 통과한 내용이 아니면 쓰지 않는다(settings·keys·다른 테마 보호).
//   · 미리보기(S10) 확인 id 가 맞아야만 쓴다. 쓰기 점검 통과(gate)가 아니면 쓰지 않는다(S5). 이 파일은 순수 계산 + 받은 io 사용뿐(허더 함수·Node API 없음).
// 허더는 테마 파일에 대한 *.error 를 만든다는 안내가 없다 → 쓴 뒤 "받아들였나"는 오류 파일이 아니라 테마 목록에 새 이름이 나타나는지로 확인한다(confirmThemeVisible).
// 새 파일은 도구가 지울 수 없다(삭제 기능 없음). 지우는 법은 화면에 보여 준다. 소유 목록(customizer-owned.json)에는 아직 기록하지 않는다 — customizer- 이름으로 알아본다.
import { homePath, TOOL_THEME_FILES } from "./paths.js";
import { previewText, applyPreview } from "./preview.js";
import { readSelfTestRecord } from "./selftest.js";
import { acquireWriteLock } from "./write-lock.js";

export const THEME_COPY = Object.freeze({ source: "atom-one-dark", name: "customizer-atom-one-dark-copy" });
export const themeRel = (name) => `themes/${name}.json`;

const HEX6 = /^#[0-9a-fA-F]{6}$/;
const COLOR_NAME = /^[a-z][a-z0-9_]{0,31}$/;
const KEYS = ["background", "foreground", "selection", "cursor", "ansi", "colors"];
const MAX_BYTES = 8192;
const isObj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const bad = (why) => ({ ok: false, why });
const errText = (e) => String((e && e.message) || e).slice(0, 120);

// 허더 안내서의 테마 파일 모양: { background, foreground, selection, cursor?, ansi: [16 colors], colors?: {...} }, 색은 #rrggbb.
export function validateThemeText(text) {
  if (typeof text !== "string" || text === "") return bad("테마 파일이 비어 있거나 글자가 아닙니다");
  const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  if (body.length > MAX_BYTES) return bad(`테마 파일이 너무 큽니다(${MAX_BYTES}바이트 초과)`);
  if (/[^\x09\x0a\x0d\x20-\x7e]/.test(body)) return bad("테마 파일에 제어문자나 영어 외 글자가 있습니다");
  let j;
  try { j = JSON.parse(body); } catch { return bad("올바른 JSON 이 아닙니다"); }
  if (!isObj(j)) return bad("테마 파일이 객체({...})가 아닙니다");
  for (const k of Object.keys(j)) if (!KEYS.includes(k)) return bad(`모르는 항목이 있습니다: ${k}`);
  for (const k of ["background", "foreground", "selection"]) if (typeof j[k] !== "string" || !HEX6.test(j[k])) return bad(`${k} 가 #rrggbb 색이 아닙니다`);
  if ("cursor" in j && (typeof j.cursor !== "string" || !HEX6.test(j.cursor))) return bad("cursor 가 #rrggbb 색이 아닙니다");
  if (!Array.isArray(j.ansi) || j.ansi.length !== 16 || !j.ansi.every((c) => typeof c === "string" && HEX6.test(c))) return bad("ansi 는 #rrggbb 색 16개여야 합니다");
  let extra = 0;
  if ("colors" in j) {
    if (!isObj(j.colors)) return bad("colors 가 객체가 아닙니다");
    for (const [k, v] of Object.entries(j.colors)) {
      if (!COLOR_NAME.test(k)) return bad(`colors 의 이름이 이상합니다: ${k}`);
      if (typeof v !== "string" || !HEX6.test(v)) return bad(`colors.${k} 가 #rrggbb 색이 아닙니다`);   // 안내서는 테마 파일의 색을 모두 #rrggbb 로 설명한다(8자리는 허더가 받는다는 근거가 없어 막음)
      extra++;
    }
  }
  return { ok: true, bytes: body.length, colors: 3 + ("cursor" in j ? 1 : 0) + 16 + extra };
}

const fail = (stage, msg) => ({ ok: false, stage, msg });

// 읽어 온 글자들로 "무엇을 만들지"만 계산한다(쓰지 않음). sourceText: 원본 테마 파일 글자(없으면 null), targetText: 복사본 글자(없으면 null),
// existingNames: 허더가 알려 주는 테마 이름 목록(themes() 의 name 들).
export function planThemeCopy({ sourceText, targetText, existingNames }) {
  const { source, name } = THEME_COPY;
  const rel = themeRel(name);
  if (sourceText === null || sourceText === undefined) return fail("source-missing", `원본 테마 파일(${themeRel(source)})을 읽지 못했습니다`);
  const v = validateThemeText(sourceText);
  if (!v.ok) return fail("source-invalid", `원본 테마 파일을 쓸 수 없습니다: ${v.why}`);
  const summary = { rel, name, source, bytes: v.bytes, colors: v.colors };
  if (typeof targetText === "string") {
    if (targetText === sourceText) return { ok: true, exists: true, stage: "exists", msg: "이미 만들어져 있습니다", summary };
    return fail("target-differs", `${rel} 가 이미 있고 원본과 내용이 다릅니다. 덮어쓰지 않습니다`);
  }
  if (Array.isArray(existingNames) && existingNames.includes(name)) return fail("name-taken", `'${name}' 이름의 테마가 이미 목록에 있습니다. 만들지 않습니다`);
  const preview = previewText(rel, null, sourceText, () => [{ section: "themes", key: name, kind: "added", before: null, after: `${v.bytes}바이트 · 색 ${v.colors}개` }]);
  return { ok: true, exists: false, stage: "ready", preview, summary };
}

// 사용자가 미리보기를 확인했을 때만 쓴다(confirmedId = 화면이 "만들기" 버튼에서 preview.id 를 그대로 넘긴 값).
export async function applyThemeCopy({ io, home, preview, confirmedId, gate, herdrVersion }) {
  return applyNewThemeFile({ io, home, rel: themeRel(THEME_COPY.name), preview, confirmedId, gate, herdrVersion });
}

// 새 테마 파일 하나를 만드는 공통 보호 통로(복사본·강조색 테마가 함께 쓴다). rel 은 호출하는 모듈이 코드에 고정한 값이어야 한다.
// stillSame(read): 있으면 잠금 안에서 "미리보기 내용이 지금도 그렇게 만들어지는가"를 한 번 더 확인한다(false 면 쓰지 않음).
export async function applyNewThemeFile({ io, home, rel, preview, confirmedId, gate, herdrVersion, stillSame = null }) {
  const target = homePath(home, rel);
  const notAllowed = () => ({ ok: false, changed: false, stage: "not-allowed", msg: `이 도구는 ${rel} 새 파일 하나 외에는 만들지 않습니다` });
  const allowed = TOOL_THEME_FILES.includes(rel) && target !== null && preview && preview.rel === rel && preview.expected === null && typeof preview.newText === "string" && validateThemeText(preview.newText).ok;
  if (!allowed) return notAllowed();
  // 쓰기 점검 통과 확인(gate)은 필수다. 호출하는 쪽이 인자를 빠뜨리면 safeWrite 의 기본값(허용)으로 열려 버리므로 여기서 먼저 막는다.
  if (typeof gate !== "function") return { ok: false, changed: false, stage: "no-gate", msg: "쓰기 점검 통과를 확인할 수 없어 만들지 않았습니다" };
  const guarded = {
    read: (p) => io.read(p),
    write: async (p, text, expected) => {
      if (p !== target || expected !== null) throw new Error("정해진 새 테마 파일 외에는 쓰지 않습니다");
      return io.write(p, text, expected);
    },
  };
  // S10: 사용자가 확인하지 않았거나 관문이 막으면 점검 기록을 포함해 아무 파일도 읽지 않는다(applyPreview·safeWrite 가 같은 검사를 한 번 더 한다).
  if (!preview.id || confirmedId !== preview.id) return { ok: false, changed: false, stage: "not-confirmed", msg: "미리보기를 확인하지 않아 적용하지 않았습니다" };
  const g = gate();
  if (!g || !g.ok) return { ok: false, changed: false, stage: "gate", msg: `지금은 쓸 수 없습니다: ${(g && g.why) || "읽기 전용"}` };
  // 여기부터 끝까지 공용 잠금을 쥔다: 다른 화면의 쓰기 점검이 이 사이에 끼어들 수 없다. 이 구간에는 파일 읽기·쓰기만 있다.
  const lock = acquireWriteLock("theme");
  if (!lock.ok) return { ok: false, changed: false, stage: "busy", msg: `${lock.holder === "check" ? "쓰기 점검이 진행 중입니다" : "다른 화면에서 테마를 만드는 중입니다"}. 끝난 뒤에 다시 시도하세요(계속 이 안내가 나오면 허더를 다시 켜 주세요)` };
  try {
    // 화면이 기억하는 "통과"는 옛것일 수 있다(다른 화면의 점검이 그 뒤에 실패했거나 점검 파일이 바뀐 경우) → 잠금 안에서 디스크의 기록을 다시 읽는다.
    const version = String(herdrVersion ?? "").trim();
    const rec = version === "" ? { mode: "unknown" } : await readSelfTestRecord({ io: guarded, home, herdrVersion: version });
    if (rec.mode !== "read-write") return { ok: false, changed: false, stage: "no-trust", msg: "지금 설정 폴더의 점검 기록이 통과 상태가 아닙니다. '안전' 탭에서 쓰기 점검을 다시 하세요" };
    if (stillSame && !(await stillSame(guarded.read))) return notAllowed();
    return await applyPreview({ io: guarded, home, preview, confirmedId, gate });
  } catch (e) {
    return { ok: false, changed: false, stage: "error", msg: `만드는 중 예기치 못한 오류: ${errText(e)}` };
  } finally {
    lock.release();
  }
}

// 쓴 뒤 허더의 테마 목록(list() → 이름 배열)에 새 이름이 나타나는지 기다린다. 읽기만 한다. 예외를 던지지 않고 끝난다(무한 대기 없음).
export async function confirmThemeVisible({ list, sleep, name, timeoutMs = 8000, intervalMs = 250 }) {
  const rounds = Math.max(1, Math.ceil(timeoutMs / intervalMs));
  let readError = "";
  for (let i = 0; i <= rounds; i++) {
    try { const names = list(); if (Array.isArray(names) && names.includes(name)) return { visible: true }; } catch (e) { readError = errText(e); }
    if (i === rounds) break;
    try { await sleep(intervalMs); } catch { break; }
  }
  return { visible: false, why: `허더의 테마 목록에 '${name}' 이(가) 나타나지 않았습니다${readError ? ` (목록을 읽는 중 오류: ${readError})` : ""}` };
}
