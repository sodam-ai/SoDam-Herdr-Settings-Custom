// accent-theme.js — 3단계 (S1·S3·S5·S10): atom-one-dark 를 바탕으로 "강조색 1개만 바꾼" 새 테마 파일 themes/sc-<색>.json 을 만든다.
//   · 색은 아래 6개로 고정 → 이 기능이 만들 수 있는 파일은 최대 6개(도구는 파일을 지울 수 없다).
//   · 원본의 색은 그대로 두고 colors.accent 와 colors.accent_foreground 두 개만 더한다.
//     강조색 위 글자색을 허더가 알아서 맞춘다는 설명은 안내서에서 찾지 못했다 → 허더 기본 테마(win98)처럼 둘 다 지정하고, 글자색은 검정·흰색 중 더 잘 보이는 쪽.
//   · 설정(settings.json)·지금 쓰는 테마는 바꾸지 않는다. 적용은 사용자가 허더 설정 화면에서 직접 고른다.
//   · 덮어쓰지 않는다. 쓰기 보호(확인 번호·관문·공용 잠금·점검 기록 재확인)는 theme-copy.js 의 공통 통로를 쓴다.
// 순수 계산 + 받은 io 만 쓴다(허더 함수·Node API 없음). 시험: tests/accent-theme.test.mjs
import { homePath } from "./paths.js";
import { previewText } from "./preview.js";
import { THEME_COPY, themeRel, validateThemeText, applyNewThemeFile } from "./theme-copy.js";

export const ACCENTS = Object.freeze([
  ["blue", "파랑", "#61afef"], ["purple", "보라", "#c678dd"], ["green", "초록", "#98c379"],
  ["orange", "주황", "#e5a05c"], ["pink", "분홍", "#f28fad"], ["teal", "청록", "#56b6c2"],
].map(([id, label, color]) => Object.freeze({ id, label, color })));

export const ACCENT_SOURCE = THEME_COPY.source;
export const MIN_ACCENT_CONTRAST = 4.5;   // 강조색이 작은 글자에 쓰여도 읽히는 기준(WCAG 1.4.3). 바탕은 원본 테마의 터미널 배경 한 가지만 계산한다(허더가 만드는 패널 색은 알 수 없음)

const findAccent = (id) => ACCENTS.find((a) => a.id === id) || null;
export const accentThemeName = (id) => (findAccent(id) ? `sc-${id}` : null);
// "이 도구가 쓰는 이름"인지. sc- 로 시작한다는 것만으로는 우리 것이 아니다(사용자의 다른 테마일 수 있음) → 정해진 이름만.
export const isToolThemeName = (name) => name === THEME_COPY.name || ACCENTS.some((a) => `sc-${a.id}` === name);

const channel = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
const luminance = (hex) => 0.2126 * channel(parseInt(hex.slice(1, 3), 16)) + 0.7152 * channel(parseInt(hex.slice(3, 5), 16)) + 0.0722 * channel(parseInt(hex.slice(5, 7), 16));
export function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
export const inkFor = (hex) => (contrastRatio(hex, "#000000") >= contrastRatio(hex, "#ffffff") ? "#000000" : "#ffffff");

const parseTheme = (text) => JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);

// 검사를 통과한 원본 글자와 색 id → 새 테마 글자. 같은 입력이면 항상 같은 글자.
export function buildAccentTheme(sourceText, id) {
  const accent = findAccent(id);
  const base = parseTheme(sourceText);
  return JSON.stringify({ ...base, colors: { ...(base.colors || {}), accent: accent.color, accent_foreground: inkFor(accent.color) } }, null, 2) + "\n";
}

const fail = (stage, msg) => ({ ok: false, stage, msg });

// 읽어 온 글자들로 "무엇을 만들지"만 계산한다(쓰지 않음).
export function planAccentTheme({ accentId, sourceText, targetText, existingNames }) {
  const accent = findAccent(accentId);
  if (!accent) return fail("unknown-accent", "고를 수 있는 색이 아닙니다");
  if (sourceText === null || sourceText === undefined) return fail("source-missing", `원본 테마 파일(${themeRel(ACCENT_SOURCE)})을 읽지 못했습니다`);
  const checked = validateThemeText(sourceText);
  if (!checked.ok) return fail("source-invalid", `원본 테마 파일을 쓸 수 없습니다: ${checked.why}`);
  const base = parseTheme(sourceText);
  const background = (base.colors && base.colors.background) || base.background;   // colors 는 같은 이름의 색을 덮어쓴다(안내서)
  const foreground = (base.colors && base.colors.foreground) || base.foreground;
  const contrast = contrastRatio(accent.color, background);
  if (contrast < MIN_ACCENT_CONTRAST) return fail("low-contrast", `원본 테마의 배경에서 이 색이 잘 보이지 않아 만들지 않습니다(대비 ${contrast.toFixed(1)}:1)`);
  const text = buildAccentTheme(sourceText, accentId);
  const made = validateThemeText(text);
  if (!made.ok) return fail("source-invalid", `만들 테마를 쓸 수 없습니다: ${made.why}`);
  const name = accentThemeName(accentId);
  const rel = themeRel(name);
  const ink = inkFor(accent.color);
  const summary = { kind: "accent", rel, name, source: ACCENT_SOURCE, label: accent.label, bytes: made.bytes, accent: accent.color, accentForeground: ink,
    background, foreground, contrast, inkContrast: contrastRatio(accent.color, ink) };
  if (typeof targetText === "string") {
    if (targetText === text) return { ok: true, exists: true, stage: "exists", msg: "이미 만들어져 있습니다", summary };
    return fail("target-differs", `${rel} 가 이미 있고 만들 내용과 다릅니다. 덮어쓰지 않습니다`);
  }
  if (Array.isArray(existingNames) && existingNames.includes(name)) return fail("name-taken", `'${name}' 이름의 테마가 이미 목록에 있습니다. 만들지 않습니다`);
  const preview = previewText(rel, null, text, () => [{ section: "themes", key: name, kind: "added", before: null, after: `강조색 ${accent.color}` }]);
  return { ok: true, exists: false, stage: "ready", preview, summary };
}

// 사용자가 미리보기를 확인했을 때만 쓴다. 2차 잠금: 정해진 이름의 새 파일이고, 지금 원본으로 다시 만든 글자와 똑같을 때만.
export async function applyAccentTheme({ accentId, io, home, preview, confirmedId, gate, herdrVersion }) {
  const name = accentThemeName(accentId);
  if (name === null) return { ok: false, changed: false, stage: "not-allowed", msg: "고를 수 있는 색이 아닙니다" };
  const stillSame = async (read) => {
    const source = await read(homePath(home, themeRel(ACCENT_SOURCE)));
    return typeof source === "string" && validateThemeText(source).ok && buildAccentTheme(source, accentId) === preview.newText;
  };
  return applyNewThemeFile({ io, home, rel: themeRel(name), preview, confirmedId, gate, herdrVersion, stillSame });
}
