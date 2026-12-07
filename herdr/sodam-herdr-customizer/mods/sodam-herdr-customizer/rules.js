// rules.js — S11·S7 일부: "프로필로 들어오는 것이 위험한가"를 판정하는 규칙 표. 순수 함수.
// 위험 = 터미널에 글자를 입력(send:), 프로그램 실행·삭제·업데이트 같은 동작, 허용 목록 밖 경로, 비상 복구 키 변경.
// 허더 0.1.16 의 명령 목록(herdr-app commands)을 기준으로 한다. 모르는 이름은 "확인 필요"로 둔다(S9: 멈추지 않고 경고).

export const EMERGENCY_KEY = "ctrl-alt-shift-escape";               // 비상 복구 키: 어떤 경우에도 바꾸지 않는다
// 같은 조합을 순서·구분 글자·별칭만 바꿔 적어도 비상 복구 키로 본다(허더가 어디까지 같게 보는지는 확인 전 → 넓게 막는다).
const KEY_ALIAS = { esc: "escape", control: "ctrl", option: "alt" };
const keyParts = (key) => String(key).toLowerCase().split(/[-+]/).map((p) => (Object.hasOwn(KEY_ALIAS, p) ? KEY_ALIAS[p] : p)).sort().join(" ");
export const isEmergencyKey = (key) => keyParts(key) === keyParts(EMERGENCY_KEY);
const KNOWN = new Set(("space.new space.close space.rename space.move tab.new tab.close tab.rename tab.move pane.split pane.close terminal.open terminal.keep terminal.park terminal.right_click terminal.pin terminal.kill space.select space.next space.prev tab.select tab.settle tab.unsettle tab.next tab.prev pane.zoom pane.focus pane.go pane.swap terminal.peek terminal.show terminal.select_all terminal.select terminal.adjust_selection terminal.clear_selection terminal.copy terminal.scroll terminal.paste terminal.paste_image terminal.search agent.focus agent.next agent.prev layout.switch layout.clone mod.clone layout.set layout.toggle layout.show layout.hide layout.resize layout.select layout.reset mod.open overlay.close app.help app.welcome app.whats_new app.feedback app.palette app.settings app.check_updates app.update_core app.reset app.theme app.zoom_in app.zoom_out app.zoom_reset app.update app.quit app.hide app.hide_others app.show_all window.close window.minimize window.maximize").split(" "));
const RISKY = new Map([
  ["terminal.open", "터미널 프로그램을 여는 동작"], ["terminal.kill", "터미널을 강제로 끝내는 동작"], ["terminal.keep", "터미널 유지 방식을 바꾸는 동작"], ["terminal.park", "터미널 유지 방식을 바꾸는 동작"],
  ["app.reset", "앱 설정을 초기화하는 동작"], ["layout.reset", "레이아웃을 초기화하는 동작"], ["app.quit", "앱을 끄는 동작"],
  ["app.update", "앱을 업데이트하는 동작"], ["app.update_core", "터미널 엔진을 업데이트하는 동작"],
]);

// 키 동작 한 줄의 위험도. { level:"ok" } | { level:"confirm", why }  — confirm 은 내용을 보여 주고 사용자가 확인해야 적용된다.
export function classifyAction(action) {
  if (typeof action !== "string") return { level: "confirm", why: "인자를 직접 지정하는 객체 형태의 동작(프로그램 실행 등을 포함할 수 있음)" };
  if (action.startsWith("send:")) return { level: "confirm", why: "터미널에 글자를 입력하는 동작(send:)" };
  if (action === "terminal") return { level: "ok" };
  const name = action.split(":")[0];
  if (RISKY.has(name)) return { level: "confirm", why: RISKY.get(name) };
  if (KNOWN.has(name)) return { level: "ok" };
  return { level: "confirm", why: "이 허더 버전에서 알 수 없는 동작(다른 모드의 명령일 수 있음)" };
}

// 글자 어디에든 경로(내 PC 경로·홈·상대 탈출)가 들어 있는지. 프로필에는 절대 경로를 넣지 않는다(P2).
// 맨 앞만 보면 send: 명령 중간에 낀 드라이브 경로 같은 것을 놓친다.
export const containsPath = (s) => typeof s === "string" && (
  /[A-Za-z]:[\\/]/.test(s) || /\\\\[A-Za-z0-9]/.test(s) || /(^|[\s"'=:(])~[\\/]/.test(s) || /^~$/.test(s)
  || /(^|[\s"'=:(])\/(Users|home|root|etc|var|tmp|opt|mnt)\//i.test(s) || /(^|[\\/])\.\.([\\/]|$)/.test(s));

const num = (min, max) => (v) => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
const bool = (v) => typeof v === "boolean";
const family = (v) => typeof v === "string" && /^[^\\/:\u0000-\u001f]{1,100}$/.test(v) && v.trim() === v && v !== "";
const themeName = (v) => typeof v === "string" && /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,63}$/.test(v);
const color = (v) => typeof v === "string" && /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(v);

// 프로필이 담을 수 있는 설정(허용 목록). 이름 → 값 검사. 점(.)은 한 단계 아래.
export const SETTING_RULES = {
  zoom: num(0.5, 3), "sounds.enabled": bool, font: family, ui_font: family, font_size: num(6, 72), font_weight: num(100, 900), font_ligatures: bool,
  terminal_line_height: num(0.8, 2), terminal_cell_width: num(0.8, 2), terminal_scroll_speed: num(0.1, 5), minimum_contrast: num(1, 21),
  appearance: (v) => v === "light" || v === "dark",
  theme: (v) => themeName(v) || (v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).sort().join() === "dark,light" && themeName(v.light) && themeName(v.dark)),
  colors: (v) => v && typeof v === "object" && !Array.isArray(v) && Object.entries(v).every(([k, c]) => /^[a-z][a-z0-9_]{0,23}$/.test(k) && color(c)),
};
// 이름만으로 위험한 설정: 프로그램 경로·파일 경로를 담는다. 프로필로는 절대 받지 않는다.
export const DANGEROUS_SETTINGS = new Map([
  ["core", "허더 엔진(프로그램) 경로"], ["worktrees", "작업 폴더 경로"], ["sounds.done", "소리 파일 경로"], ["sounds.blocked", "소리 파일 경로"],
]);

// settings 객체를 { "zoom": 0.8, "sounds.enabled": true, ... } 한 줄짜리 목록으로 편다(한 단계만).
export function flattenSettings(obj) {
  const out = [];
  for (const [k, v] of Object.entries(obj || {})) {
    if (k === "sounds" && v && typeof v === "object" && !Array.isArray(v)) for (const [k2, v2] of Object.entries(v)) out.push([`sounds.${k2}`, v2]);
    else out.push([k, v]);
  }
  return out;
}
