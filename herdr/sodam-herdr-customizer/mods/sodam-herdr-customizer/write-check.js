// write-check.js — 2단계 준비 C (S1·S4·S5): '쓰기 점검' 버튼이 부르는 곳. 허더의 쓰기 규칙이 안내서대로인지 점검 파일 하나로만 확인한다.
// 안전장치(시험: tests/write-check.test.mjs):
//   · 2차 잠금 — 어떤 io 를 넘겨 받아도 customizer-selftest.tmp 가 아닌 곳에는 쓰지 않는다(settings·keys·themes 는 이 길로는 절대 못 씀).
//   · 허더가 모드를 검사하는 중(checking)이거나 그 여부를 알 수 없으면 아무것도 읽거나 쓰지 않는다(S4).
//   · 허더 버전을 모르면 점검하지 않는다(버전 없는 통과 기록을 남기지 않기 위해).
//   · 이미 점검 중이면 두 번째 호출은 아무것도 하지 않는다. 예외는 밖으로 내보내지 않는다.
// 사용자가 버튼을 누른 순간에만 부른다. 시작할 때(init)·검사 중에는 부르지 않는다.
import { SELFTEST_FILE, homePath } from "./paths.js";
import { runSelfTest } from "./selftest.js";
import { acquireWriteLock } from "./write-lock.js";

const refuse = (msg) => ({ passed: false, mode: "unknown", cached: false, items: [], msg: `점검하지 않았습니다: ${msg}` });
const errText = (e) => String((e && e.message) || e).slice(0, 120);

export async function performWriteCheck({ io, home, version, now = "", isChecking = () => true }) {
  const lock = acquireWriteLock("check");   // 다른 화면의 점검·테마 만들기와도 겹치지 않는다
  if (!lock.ok) return refuse(`${lock.holder === "check" ? "이미 점검 중입니다" : "테마를 만드는 중입니다"}. 끝난 뒤에 다시 점검하세요(계속 이 안내가 나오면 허더를 다시 켜 주세요)`);
  try {
    const v = String(version ?? "").trim();
    if (!v) return refuse("허더 버전을 확인하지 못했습니다");
    const target = homePath(home, SELFTEST_FILE);
    if (target === null) return refuse("설정 폴더 경로를 확인하지 못했습니다");
    const guarded = {
      read: (p) => io.read(p),
      write: async (p, t, e) => {
        if (p !== target) throw new Error("점검 파일 외에는 쓰지 않습니다");
        return io.write(p, t, e);
      },
    };
    const gate = () => {
      let c;
      try { c = !!isChecking(); } catch { c = true; }   // 알 수 없으면 검사 중으로 본다
      return c ? { ok: false, why: "허더가 모드를 검사하는 중입니다" } : { ok: true };
    };
    return await runSelfTest({ io: guarded, home, herdrVersion: v, now: String(now ?? ""), gate });
  } catch (e) {
    return { passed: false, mode: "unknown", cached: false, items: [], msg: `점검 중 예기치 못한 오류: ${errText(e)}` };
  } finally {
    lock.release();
  }
}
