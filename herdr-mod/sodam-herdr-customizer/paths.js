// paths.js — 1-1 (S1·S2·P1·P3): "어느 파일에 쓸 수 있나"를 코드에 고정한다. 순수 함수만 있다(파일·Node API 없음).
// 모든 경로는 허더 설정 폴더(appHome())를 기준으로 계산하고, 그 밖의 경로·허더 기본 파일은 거절한다.
// 한계: 심볼릭 링크·정션이 허용 파일을 다른 곳으로 돌려놓았는지는 글자만으로는 알 수 없다(모드에는 realpath 가 없음).
// 돌려주는 값: { ok:true, rel, kind } | { ok:false, reason }   reason = bad-path | outside-home | default-file | not-allowed

const RESERVED_DEVICE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;   // Windows 에서 파일 이름처럼 보여도 장치로 열리는 이름
const BACKUP_SLOT = /^(original|[1-5])$/;                           // 되돌리기 백업은 고정 칸 6개(원본 1 + 순환 5). 삭제 기능이 없어 개수를 이렇게 묶는다(D8)
const BACKED_UP_KINDS = new Set(["settings", "keys", "theme", "own"]);

export const OWNED_FILE = "customizer-owned.json";
export const SELFTEST_FILE = "customizer-selftest.tmp";
// 이 도구가 "새로 만들 수 있는" 테마 파일 전부(복사본 1 + 강조색 6). 색을 늘리면 여기와 accent-theme.js 를 같이 고친다(시험이 일치를 확인).
export const TOOL_THEME_FILES = Object.freeze(["themes/customizer-atom-one-dark-copy.json",
  ...["blue", "purple", "green", "orange", "pink", "teal"].map((c) => `themes/sc-${c}.json`)]);

// 구분자를 "/" 로 통일하고 "." ".." 를 풀어 준다. 위로 벗어나거나 이상한 글자가 있으면 null.
export function normalizePath(p) {
  if (typeof p !== "string" || p === "" || /[\u0000-\u001f]/.test(p)) return null;
  const s = p.replace(/\\/g, "/");
  const m = /^([A-Za-z]:)?(\/*)/.exec(s);
  if (m[1] && m[2] === "") return null;                              // "C:foo" 같은 드라이브 상대 경로는 쓰지 않는다
  // Windows 공유 경로(\\server\share)의 앞 두 슬래시는 유지한다. 하나로 줄이면 "현재 드라이브 루트의 \server\share" 라는 전혀 다른 위치로 풀린다.
  const prefix = (m[1] || "") + (!m[1] && m[2].length === 2 ? "//" : m[2] ? "/" : "");
  const out = [];
  for (const seg of s.slice(m[0].length).split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") { if (out.length === 0) return null; out.pop(); continue; }
    out.push(seg);
  }
  return prefix + out.join("/");
}

// target 이 home 아래이면 home 기준 상대 경로(없으면 ""), 아니면 null. 드라이브 문자·폴더 이름의 대소문자는 구분하지 않는다.
export function relativeTo(home, target) {
  const h = normalizePath(home);
  const t = normalizePath(target);
  if (h === null || t === null) return null;
  const base = h.endsWith("/") ? h : h + "/";
  if (t.toLowerCase() === h.toLowerCase()) return "";
  if (!t.toLowerCase().startsWith(base.toLowerCase())) return null;
  return t.slice(base.length);
}

function classifyPlain(rel) {
  if (rel === "settings.json") return { ok: true, kind: "settings" };
  if (rel === "keys.json") return { ok: true, kind: "keys" };
  if (rel === OWNED_FILE || rel === SELFTEST_FILE) return { ok: true, kind: "own" };
  if (/^customizer-profile-[A-Za-z0-9][A-Za-z0-9_-]{0,47}\.json$/.test(rel)) return { ok: true, kind: "profile" };
  const theme = /^themes\/([A-Za-z0-9][A-Za-z0-9._-]{0,63})\.json$/.exec(rel);
  if (theme) return RESERVED_DEVICE.test(theme[1].split(".")[0]) ? { ok: false, reason: "not-allowed" } : { ok: true, kind: "theme" };
  return null;
}

// 설정 폴더 기준 상대 경로 하나가 쓸 수 있는 곳인지. (정확히 일치만 허용 — 대소문자·끝의 점·공백·":스트림" 같은 변형은 전부 거절)
export function classifyRel(rel) {
  if (typeof rel !== "string" || rel === "") return { ok: false, reason: "bad-path" };
  const plain = classifyPlain(rel);
  if (plain) return plain;
  const bak = /^(.+)\.bak-customizer-([^/]+)$/.exec(rel);
  if (bak && BACKUP_SLOT.test(bak[2])) {
    const base = classifyPlain(bak[1]);
    if (base && base.ok && BACKED_UP_KINDS.has(base.kind)) return { ok: true, kind: "backup" };
  }
  if (/^(layouts|mods)\//.test(rel) || rel === "programs.json" || rel === "view.json" || rel === "shared.json" || rel === "window.json" || rel === "installed.json") {
    return { ok: false, reason: "default-file" };                  // 허더가 관리하는 파일·기본 레이아웃·모드는 절대 쓰지 않는다(S2)
  }
  return { ok: false, reason: "not-allowed" };
}

export function checkWritePath(home, target) {
  const rel = relativeTo(home, target);
  if (rel === null) return normalizePath(target) === null || normalizePath(home) === null ? { ok: false, reason: "bad-path" } : { ok: false, reason: "outside-home" };
  const c = classifyRel(rel);
  return c.ok ? { ok: true, rel, kind: c.kind } : c;
}

// 읽기는 설정 폴더 안이면 어디든 허용(읽기 전용 화면용). 폴더 밖·이상한 경로는 거절.
export function checkReadPath(home, target) {
  const rel = relativeTo(home, target);
  if (rel === null) return { ok: false, reason: normalizePath(target) === null || normalizePath(home) === null ? "bad-path" : "outside-home" };
  return rel === "" ? { ok: false, reason: "bad-path" } : { ok: true, rel };
}

// 설정 폴더 + 상대 경로 → 허더에 넘길 경로("/" 구분. 허더의 writeTextFile 이 받는 형식). 이상한 입력이면 null.
export function homePath(home, rel) {
  const h = normalizePath(home);
  if (h === null || typeof rel !== "string" || rel === "" || rel.startsWith("/") || rel.split("/").includes("..")) return null;
  return (h.endsWith("/") ? h : h + "/") + rel;
}

export const backupRel = (rel, slot) => `${rel}.bak-customizer-${slot}`;
