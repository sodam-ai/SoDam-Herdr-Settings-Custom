// view-model.js — 1-6: 읽기 전용 화면에 보여 줄 내용을 "계산"만 한다(그리기는 main.js). 순수 함수 → Node 시험 가능.
// 이 파일은 읽기만 한다. 파일을 쓰는 코드는 없다.
import { classifyAction, flattenSettings, SETTING_RULES, DANGEROUS_SETTINGS } from "./rules.js";
import { parseOwned } from "./owned.js";
import { compareOwned } from "./drift.js";
import { isToolThemeName } from "./accent-theme.js";

export const TABS = [["overview", "개요"], ["keys", "단축키"], ["settings", "설정"], ["themes", "테마"], ["safety", "안전"]];

const SETTING_LABELS = {
  zoom: "확대 배율", "sounds.enabled": "알림 소리", font: "터미널 글꼴", ui_font: "화면 글꼴", font_size: "글자 크기", font_weight: "글자 굵기",
  font_ligatures: "글꼴 합자(ligature)", terminal_line_height: "줄 간격", terminal_cell_width: "글자 폭", terminal_scroll_speed: "스크롤 속도",
  minimum_contrast: "최소 글자 대비", theme: "테마", appearance: "밝기 모드", colors: "색 덮어쓰기",
};
const SIBLING_NAMES = { "mod.open:session-keeper": "세션키퍼", "mod.open:orch-manager": "오케스트레이션 관리" };

// 키 문자열 "ctrl-shift-r" → "Ctrl+Shift+R". 단순히 "-" 로 쪼개면 키 자리의 "-"(ctrl--)가 빈 조각이 되어 "Ctrl++" 로 나오므로,
// 앞에서부터 "수식키-" 를 하나씩 떼고 마지막에 남은 글자(-, +, =, , 포함)를 키로 본다. 원본 문자열은 읽기만 한다.
export const keyLabel = (k) => {
  const parts = [];
  let rest = String(k);
  for (let i = rest.indexOf("-", 1); i > 0 && i < rest.length - 1; i = rest.indexOf("-", 1)) {
    parts.push(rest.slice(0, i));
    rest = rest.slice(i + 1);
  }
  parts.push(rest);
  return parts.map((p) => (p.length === 1 ? p.toUpperCase() : p.charAt(0).toUpperCase() + p.slice(1))).join("+");
};

export function formatValue(v) {
  if (v === true) return "켜짐";
  if (v === false) return "꺼짐";
  if (v === null || v === undefined) return "(없음)";
  if (typeof v === "object") return JSON.stringify(v);
  // 허더가 저장한 소수는 컴퓨터 내부 오차가 섞여 있다(0.9 → 0.8999999761581421). 보여 줄 때만 유효숫자 6자리로 줄이고, 원본 값은 건드리지 않는다.
  if (typeof v === "number" && Number.isFinite(v) && !Number.isInteger(v)) return String(Number(v.toPrecision(6)));
  return String(v);
}

// 허더가 알려 주는 설정(settings()) → 보여 줄 줄. 이 도구가 아는 항목은 한국어 이름으로, 나머지는 개수만 센다.
export function settingRows(settingsObj) {
  const rows = [];
  let other = 0;
  for (const [name, value] of flattenSettings(settingsObj || {})) {
    if (Object.hasOwn(SETTING_LABELS, name) && Object.hasOwn(SETTING_RULES, name)) rows.push({ name, label: SETTING_LABELS[name], value: formatValue(value) });
    else if (!DANGEROUS_SETTINGS.has(name)) other++;
  }
  rows.sort((a, b) => Object.keys(SETTING_LABELS).indexOf(a.name) - Object.keys(SETTING_LABELS).indexOf(b.name));
  return { rows, other };
}

// keys() 결과 → 구역별 묶음. 각 줄에 "누가 관리하는가" 꼬리표: sibling(다른 도구가 연결), mine(이 도구가 넣음), confirm(위험해 보이는 동작).
export function keyGroups(bindings, { query = "", ownedRefs = [] } = {}) {
  const mine = new Set(ownedRefs);
  const q = String(query).trim().toLowerCase();
  const groups = new Map();
  for (const b of Array.isArray(bindings) ? bindings : []) {
    const action = typeof b.action === "string" ? b.action : JSON.stringify(b.action);
    const label = keyLabel(b.keys);
    if (q && !`${label} ${b.keys} ${action}`.toLowerCase().includes(q)) continue;
    let tag = "", tagText = "";
    if (Object.hasOwn(SIBLING_NAMES, action)) { tag = "sibling"; tagText = `${SIBLING_NAMES[action]}가 연결(그 도구에서 바꿈)`; }
    else if (/^mod\.open:/.test(action)) { tag = "sibling"; tagText = "모드 열기 키(다른 도구 몫)"; }
    else if (mine.has(`${b.section}|${b.keys}`)) { tag = "mine"; tagText = "이 도구가 넣음"; }
    else if (classifyAction(b.action).level === "confirm") { tag = "confirm"; tagText = "주의: 터미널 입력·실행 계열"; }
    const row = { keys: b.keys, label, action, tag, tagText };
    groups.set(b.section, [...(groups.get(b.section) || []), row]);
  }
  return [...groups.entries()].map(([section, rows]) => ({ section, rows }));
}

export const keyTotals = (bindings) => {
  const list = Array.isArray(bindings) ? bindings : [];
  return { total: list.length, sections: new Set(list.map((b) => b.section)).size };
};

// themes() → 목록. current 는 settings().theme 가 문자열이거나 {light,dark} 일 수 있다.
export function themeRows(themes, currentTheme, dark) {
  const cur = currentTheme && typeof currentTheme === "object" ? (dark ? currentTheme.dark : currentTheme.light) : currentTheme;
  return (Array.isArray(themes) ? themes : []).map((t) => ({ name: t.name, light: !!t.light, current: t.name === cur, accent: (t.colors && t.colors.accent) || "", mine: typeof t.name === "string" && (t.name.startsWith("customizer-") || isToolThemeName(t.name)) }));
}

// S13: "기록과 다름" 한 줄. 파일은 바꾸지 않고 보여 주기만 한다.
const DRIFT_NOTE = {
  drift: "파일은 바꾸지 않았습니다. 다시 적용은 미리보기를 확인하고 직접 누를 때만 하며, 자동으로 다시 적용하지 않습니다.",
  "no-file": "keys.json 이 없습니다. 새로 만들지 않고 알리기만 합니다.",
  empty: "keys.json 이 비어 있습니다. 새로 만들지 않고 알리기만 합니다.",
  unparseable: "keys.json 을 읽을 수 없는 모양입니다. 건드리지 않고 알리기만 합니다.",
};
function driftLine(i) {
  const e = i.entry;
  const head = `기록과 다름 · ${e.file} · ${e.section} · ${keyLabel(e.key)} — 기록: ${JSON.stringify(e.value)} / 지금: `;
  if (i.status === "missing") return { status: i.status, text: `${head}없음` };
  if (i.status === "reverted") return { status: i.status, text: `${head}원래 값으로 돌아가 있음(${JSON.stringify(e.previous)})` };
  return { status: i.status, text: `${head}${JSON.stringify(i.current)}` };
}

// 점검·소유 목록 파일 글자 → 화면용 요약(읽기만). keysText: 지금 keys.json 글자(파일이 없으면 null, 아직 안 읽었으면 생략 → driftState null)
export function safetySummary({ ownedText, keysText, selftestMode, herdrVersion, recordVersion }) {
  const p = parseOwned(ownedText === undefined ? null : ownedText);
  const owned = p.ok ? p.owned.entries : [];
  const d = keysText === undefined || !p.ok ? null : compareOwned(p.owned, keysText);
  return {
    driftState: d ? d.state : null,
    driftLines: d ? d.items.filter((i) => ["missing", "reverted", "differs"].includes(i.status)).map(driftLine) : [],
    driftNote: d ? DRIFT_NOTE[d.state] || "" : "",
    ownedOk: p.ok,
    ownedError: p.ok ? "" : p.error,
    owned: owned.map((e) => ({ ref: `${e.section}|${e.key}`, text: `${e.file} · ${e.section} · ${keyLabel(e.key)} → ${e.action === "added" ? "추가" : "바꿈"}` })),
    ownedRefs: owned.filter((e) => e.file === "keys.json").map((e) => `${e.section}|${e.key}`),
    checkText: selftestMode === "read-write" ? `이 허더 버전(${herdrVersion})에서 쓰기 점검 통과 기록이 있습니다`
      : selftestMode === "read-only" ? "쓰기 점검에 실패해 읽기 전용으로만 동작합니다(허더 설정은 바꾸지 않습니다)"
      : recordVersion && herdrVersion && recordVersion !== herdrVersion ? `이전 점검은 허더 ${recordVersion}에서 통과했지만 지금은 ${herdrVersion}(으)로 업데이트돼서 쓰기 점검을 다시 해야 합니다`
      : "쓰기 점검 기록이 없습니다(아직 한 번도 점검하지 않았습니다)",
  };
}

export const ALLOWED_WRITES = [
  "customizer-selftest.tmp (쓰기 점검 기록 — '안전' 탭의 점검 버튼을 눌렀을 때만)",
  "settings.json · keys.json (도구가 넣은 항목만 — 아직 쓰는 기능 없음)", "themes/sc-blue·purple·green·orange·pink·teal.json (강조색 테마, 최대 6개 — '테마' 탭에서 색을 고르고 확인했을 때만)", "themes/customizer-atom-one-dark-copy.json (테마 복사본 1개 — '테마' 탭에서 버튼을 눌렀을 때만)", "customizer-owned.json (이 도구의 소유 목록)",
  "customizer-profile-*.json (내보낸 프로필)", "*.bak-customizer-* (되돌리기 백업: 맨 처음 원본 1개 + 순환 5개)",
];
export const NEVER_WRITES = ["허더 기본 레이아웃·기본 모드(layouts/, mods/)", "programs.json · view.json · shared.json 등 허더가 관리하는 파일", "세션키퍼·오케스트레이션이 연결한 mod.open 키 줄"];
