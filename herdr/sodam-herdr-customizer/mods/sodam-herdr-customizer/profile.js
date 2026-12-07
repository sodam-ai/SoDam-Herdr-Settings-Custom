// profile.js — 1-5 (P2·S11·S9): 내가 고른 설정을 파일 하나(프로필)로 내보내고, 다른 PC의 프로필을 안전하게 불러온다.
// 프로필 = { format, v, herdr?, keys:{구역:{키:동작}}, settings:{...} }. 절대 경로·비밀값은 담지 않는다(내보낼 때 거절, 불러올 때 차단).
// 불러오기는 "검사"만 한다(파일을 쓰지 않음). 위험 항목은 기본 차단하고 내용을 돌려줘 사용자가 확인하게 한다(S11).
//   needsConfirm: 확인하면 쓸 수 있는 것(send:·객체 동작·모르는 동작 등) — confirmed 에 "구역|키" 를 넣어 다시 부르면 포함된다
//   blocked:      확인해도 쓰지 않는 것(경로·프로그램 설정·비상 복구 키·잘못된 값)
//   warnings:     건너뛴 것(모르는 설정 등, S9 — 멈추지 않음)
import { classifyAction, containsPath, isEmergencyKey, SETTING_RULES, DANGEROUS_SETTINGS, flattenSettings } from "./rules.js";

export const PROFILE_FORMAT = "sodam-herdr-customizer-profile";
export const PROFILE_VERSION = 1;
const SECTION = /^(global|terminal|layout:[A-Za-z0-9_-]{1,48}|mod:[A-Za-z0-9_-]{1,48})$/;
const KEYNAME = /^[a-z0-9+\-/=,.\[\]]{1,40}$/;
const isObj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);

function checkKeys(keys, confirmed, out) {
  if (keys === undefined) return {};
  if (!isObj(keys)) { out.blocked.push({ where: "keys", why: "keys 는 구역별 객체여야 합니다" }); return {}; }
  const accepted = {};
  for (const [section, entries] of Object.entries(keys)) {
    if (!SECTION.test(section) || !isObj(entries)) { out.blocked.push({ where: `keys.${section}`, why: "알 수 없는 구역 이름이거나 객체가 아닙니다" }); continue; }
    for (const [key, action] of Object.entries(entries)) {
      const where = `${section}|${key}`;
      if (!KEYNAME.test(key)) { out.blocked.push({ where, why: "키 이름 형식이 올바르지 않습니다" }); continue; }
      if (isEmergencyKey(key)) { out.blocked.push({ where, why: "비상 복구 키는 바꿀 수 없습니다" }); continue; }
      if (containsPath(typeof action === "string" ? action : JSON.stringify(action))) { out.blocked.push({ where, why: "동작에 경로가 들어 있습니다(프로필에는 경로를 넣지 않습니다)" }); continue; }
      const c = classifyAction(action);
      if (c.level === "confirm" && !confirmed.has(where)) { out.needsConfirm.push({ where, section, key, action, why: c.why }); continue; }
      accepted[section] = { ...(accepted[section] || {}), [key]: action };
    }
  }
  return accepted;
}

function checkSettings(settings, out) {
  if (settings === undefined) return {};
  if (!isObj(settings)) { out.blocked.push({ where: "settings", why: "settings 는 객체여야 합니다" }); return {}; }
  const accepted = {};
  for (const [name, value] of flattenSettings(settings)) {
    if (DANGEROUS_SETTINGS.has(name)) { out.blocked.push({ where: `settings.${name}`, why: `${DANGEROUS_SETTINGS.get(name)}는 프로필로 받지 않습니다` }); continue; }
    const rule = Object.hasOwn(SETTING_RULES, name) ? SETTING_RULES[name] : null;   // 직접 적은 이름만(constructor·toString 같은 내장 이름은 모르는 설정)
    if (!rule) { out.warnings.push({ where: `settings.${name}`, why: "이 도구가 모르는 설정이라 건너뜁니다" }); continue; }
    if (!rule(value)) { out.blocked.push({ where: `settings.${name}`, why: "값이 허용 범위 밖이거나 형식이 다릅니다" }); continue; }
    if (containsPath(JSON.stringify(value))) { out.blocked.push({ where: `settings.${name}`, why: "경로가 들어 있습니다" }); continue; }
    const [a, b] = name.split(".");
    accepted[a] = b ? { ...(accepted[a] || {}), [b]: value } : value;
  }
  return accepted;
}

// 프로필 글자 → { ok, profile:{keys,settings}, needsConfirm, blocked, warnings } | { ok:false, error }
export function parseProfile(text, { confirmed = [] } = {}) {
  let j;
  try { j = JSON.parse(text); } catch { return { ok: false, error: "프로필이 올바른 JSON 이 아닙니다" }; }
  if (!isObj(j) || j.format !== PROFILE_FORMAT) return { ok: false, error: "이 도구의 프로필이 아닙니다" };
  if (j.v !== PROFILE_VERSION) return { ok: false, error: `프로필 형식 버전(${String(j.v)})을 이 도구가 모릅니다` };
  const out = { needsConfirm: [], blocked: [], warnings: [] };
  const keys = checkKeys(j.keys, new Set(confirmed), out);
  const settings = checkSettings(j.settings, out);
  for (const k of Object.keys(j)) if (!["format", "v", "herdr", "tool", "keys", "settings"].includes(k)) out.warnings.push({ where: k, why: "모르는 항목이라 건너뜁니다" });
  return { ok: true, profile: { keys, settings }, ...out };
}

// 적용할 편집 목록으로 펼친다(3단계 이후 소유 목록·안전 쓰기와 연결).
export const keyEdits = (profile) => Object.entries(profile.keys).flatMap(([section, e]) => Object.entries(e).map(([key, value]) => ({ file: "keys.json", section, key, value })));

// 내보내기: 지금 도구가 가진 항목 → 프로필 글자. 경로가 들어 있거나 검사에 걸리는 값은 내보내지 않고 오류로 알린다.
export function buildProfile({ keys = {}, settings = {}, herdr = "" } = {}) {
  const profile = { format: PROFILE_FORMAT, v: PROFILE_VERSION, ...(herdr ? { herdr: String(herdr) } : {}), keys, settings };
  const text = JSON.stringify(profile, null, 2) + "\n";
  const back = parseProfile(text, { confirmed: Object.entries(keys).flatMap(([s, e]) => Object.keys(e).map((k) => `${s}|${k}`)) });
  if (!back.ok) return { ok: false, error: back.error };
  const bad = [...back.blocked, ...back.warnings];
  if (bad.length) return { ok: false, error: `내보낼 수 없는 항목이 있습니다: ${bad.map((b) => `${b.where}(${b.why})`).join(", ")}` };
  return { ok: true, text };
}
