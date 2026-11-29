// sodam-herdr-customizer (허더 커스터마이저) — 1단계 화면 + 쓰기 점검 버튼.
// 지금 허더의 설정·단축키·테마와 이 도구의 안전 규칙을 "보여 주기만" 한다. 허더 설정(settings·keys·themes)은 바꾸지 않는다.
// 이 파일에는 writeTextFile·exec·safeWrite·runSelfTest 글자가 없다(시험이 확인). 쓰기 버튼은 둘뿐이고 각각 두 번 눌러야 실행된다:
//   '안전' 탭 쓰기 점검 → ./write-check.js 의 performWriteCheck → customizer-selftest.tmp 한 파일만
//   '테마' 탭 복사본 만들기 → ./theme-copy.js 의 applyThemeCopy → 새 테마 파일 하나만
//   '테마' 탭 강조색 테마 만들기 → ./accent-theme.js 의 applyAccentTheme → themes/sc-<색>.json 새 파일 하나만(색 6개 고정)
// 두 작업은 ./write-lock.js 의 공용 잠금 때문에 겹치지 않는다(화면을 두 개 열어도).
// 여는 법: `herdr-app do mod.open --name sodam-herdr-customizer` 로 확인했다. 명령 팔레트에서 여는 방법은 아직 확인하지 않았다. keys.json 에 키를 연결하지 않는다(D4).
// 계산은 ./view-model.js(순수 함수, tests/ 에서 시험). 이 파일은 그리기만 한다. 글자 색: 읽어야 하는 글자는 t.muted, t.dim 은 장식에만.
import { View, div } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { settings, keys, themes, theme, appHome, readTextFile, updates, props, closeOverlay } from "herdr";
import { TABS, settingRows, keyGroups, keyTotals, themeRows, safetySummary, ALLOWED_WRITES, NEVER_WRITES } from "./view-model.js";
import { readSelfTestRecord, makeGate } from "./selftest.js";
import { THEME_COPY, themeRel, planThemeCopy, applyThemeCopy, confirmThemeVisible } from "./theme-copy.js";
import { ACCENT_SOURCE, accentThemeName, planAccentTheme, applyAccentTheme } from "./accent-theme.js";
import { accentChooser, accentSample, applyGuide } from "./accent-view.js";
import { performWriteCheck } from "./write-check.js";
import { realIo, herdrChecking } from "./herdr-io.js";
import { homePath, OWNED_FILE, SELFTEST_FILE } from "./paths.js";

export default class SodamHerdrCustomizer extends View {
  init(_props, cx) {
    this.tab = "overview";
    this.query = "";
    this.ownedText = null;       // customizer-owned.json 글자(없으면 null)
    this.keysText = undefined;   // keys.json 글자(없으면 null, 아직 못 읽었으면 undefined) — "기록과 다름" 비교용, 읽기만 한다(S13)
    this.mode = "unknown";       // 쓰기 점검 기록: read-write | read-only(점검 실패) | unknown
    this.recordVersion = "";     // 이전에 쓰기 점검을 통과한 허더 버전(허더가 업데이트돼 다시 점검해야 할 때만 채워짐)
    this.checkStep = "idle";     // 쓰기 점검 버튼 단계: idle → confirm(설명을 보여 줌) → running → done
    this.checkResult = null;     // 마지막 점검 결과 { passed, mode, items, msg }
    this.checkDecided = false;   // 이번에 연 화면에서 쓰기 점검이 통과·실패를 정했는가
    this.themeStep = "idle";     // 테마 복사본 만들기 단계: idle → loading → preview(미리보기를 보여 줌) → running → done
    this.themeJob = null;        // 지금 만드는 것: { kind:"copy" } | { kind:"accent", id } — 두 작업은 같은 단계(themeStep)를 쓴다(동시에 하나만)
    this.themePlan = null;       // planThemeCopy · planAccentTheme 결과(미리보기 포함)
    this.themeResult = null;     // applyThemeCopy 결과
    this.themeVisible = null;    // 쓴 뒤 테마 목록에 나타났는지 { visible, why? }
    this.version = "";
    this.loadError = "";
    this.handle = cx.focus_handle();
    this.input = InputState.new({ placeholder: "찾기: 키 이름 · 동작 (예: ctrl+shift+t, tab.new)" });
    this.input.on("change", (_e, cx) => { this.query = this.input.value(); cx.notify(); });
    if (!herdrChecking()) this.load(cx);   // herdr-app check 중에는 파일 읽기를 시작하지 않는다(허더 0.1.18: 검사가 끝날 때 못 끝낸 작업이 남는다는 경고가 남)
  }

  // 읽기만 한다(readTextFile, updates). 실패해도 화면은 뜬다.
  load(cx) {
    cx.spawn(async (cx) => {
      try {
        const home = appHome();
        this.version = String(updates().app.version);
        this.ownedText = await readTextFile(homePath(home, OWNED_FILE));
        this.keysText = await readTextFile(homePath(home, "keys.json"));   // 읽기만 한다. 없거나 달라도 만들지도 고치지도 않는다(S13)
        const rec = await readSelfTestRecord({ io: { read: (p) => readTextFile(p) }, home, herdrVersion: this.version });
        if (!this.checkDecided) {          // 읽는 사이에 쓰기 점검이 끝났으면 그 결과가 더 새것이다 → 늦게 온 옛 기록으로 덮어쓰지 않는다
          this.mode = rec.mode;
          this.recordVersion = rec.staleVersion || "";
        }
        this.loadError = "";
      } catch (e) {
        this.loadError = String((e && e.message) || e).slice(0, 120);
      }
      cx.notify();
    });
  }

  dismiss() { closeOverlay(props().overlay); }

  // 지금 쓰기를 허용하는 상태(화면 버튼과 실제 쓰기 관문이 같은 기준을 쓴다). 점검이 진행 중이면 아직 결과를 모르므로 허용하지 않는다(S5).
  writeMode() { return this.checkStep === "running" ? "unknown" : this.mode; }

  // 쓰기 점검(S4·S5): 사용자가 두 번 눌러야 실행된다. 1번째 = 하는 일 설명(confirm), 2번째 = 실행(running).
  // 설명 단계를 거치지 않은 호출·실행 중 호출은 무시한다. 실행은 performWriteCheck 하나만 거친다(점검 파일 외에는 못 씀).
  askCheck(cx) { if (this.checkStep === "running") return; this.checkStep = "confirm"; cx.notify(); }
  cancelCheck(cx) { if (this.checkStep === "running") return; this.checkStep = "idle"; cx.notify(); }
  runCheck(cx) {
    if (this.checkStep !== "confirm") return;
    if (this.themeStep === "running") return;   // 테마 파일을 만드는 중에는 점검을 시작하지 않는다(두 쓰기가 겹치지 않게)
    this.checkStep = "running";
    cx.notify();
    cx.spawn(async (cx) => {
      let r;
      try {
        let now = "";
        try { now = new Date().toISOString(); } catch { now = ""; }
        r = await performWriteCheck({ io: realIo, home: appHome(), version: this.version, now, isChecking: herdrChecking });
      } catch (e) {
        r = { passed: false, mode: "unknown", items: [], msg: `점검 중 오류: ${String((e && e.message) || e).slice(0, 120)}` };
      }
      this.checkResult = r;
      this.mode = r.mode;
      if (r.mode !== "unknown") this.checkDecided = true;   // 통과·실패가 정해졌을 때만(거절된 점검은 파일 기록을 계속 따른다)
      if (r.passed) this.recordVersion = "";
      this.checkStep = "done";
      cx.notify();
    });
  }

  // 테마 복사본 만들기(2-0a, S10): 1번째 누름 = 원본·대상을 읽어 미리보기만 보여 줌(쓰지 않음), 2번째(만들기) = 확인 id 를 넘겨 실제로 만듦.
  // 쓰기 점검 통과(this.mode)가 아니면 gate 가 막는다. 실행은 applyThemeCopy 하나만 거친다(복사본 새 파일 외에는 못 씀).
  startThemeCopy(cx) { this.startThemeJob({ kind: "copy" }, cx); }
  startAccentTheme(id, cx) { if (accentThemeName(id) !== null) this.startThemeJob({ kind: "accent", id }, cx); }
  startThemeJob(job, cx) {
    if (this.themeStep === "loading" || this.themeStep === "running") return;
    this.themeJob = job;
    this.themeStep = "loading";
    this.themeResult = null;
    this.themeVisible = null;
    cx.notify();
    cx.spawn(async (cx) => {
      let plan;
      try {
        const home = appHome();
        const accent = job.kind === "accent";
        const sourceText = await readTextFile(homePath(home, themeRel(accent ? ACCENT_SOURCE : THEME_COPY.source)));
        const targetText = await readTextFile(homePath(home, themeRel(accent ? accentThemeName(job.id) : THEME_COPY.name)));
        const existingNames = themes().map((x) => x.name);
        plan = accent ? planAccentTheme({ accentId: job.id, sourceText, targetText, existingNames }) : planThemeCopy({ sourceText, targetText, existingNames });
      } catch (e) {
        plan = { ok: false, stage: "error", msg: `읽는 중 오류: ${String((e && e.message) || e).slice(0, 120)}` };
      }
      this.themePlan = plan;
      this.themeStep = "preview";
      cx.notify();
    });
  }
  cancelThemeCopy(cx) { if (this.themeStep === "loading" || this.themeStep === "running") return; this.themeStep = "idle"; cx.notify(); }
  runThemeCopy(cx) {
    const preview = this.themePlan && this.themePlan.preview;
    if (this.themeStep !== "preview" || !preview) return;
    const job = this.themeJob;
    const made = this.themePlan.summary.name;
    this.themeStep = "running";
    cx.notify();
    cx.spawn(async (cx) => {
      let r;
      try {
        const gate = makeGate({ isChecking: herdrChecking, getMode: () => this.writeMode() });
        const request = { io: realIo, home: appHome(), preview, confirmedId: preview.id, gate, herdrVersion: this.version };
        r = job.kind === "accent" ? await applyAccentTheme({ ...request, accentId: job.id }) : await applyThemeCopy(request);
        if (r.stage === "no-trust") { this.mode = "unknown"; this.checkDecided = true; this.checkResult = null; this.checkStep = "idle"; }   // 이 화면이 기억하던 "통과"(표시 포함)는 옛것이다 → 내려놓는다
        this.themeVisible = r.ok && r.changed
          ? await confirmThemeVisible({ list: () => themes().map((x) => x.name), sleep: (ms) => cx.sleep(ms), name: made })
          : null;
      } catch (e) {
        r = { ok: false, changed: false, stage: "error", msg: `만드는 중 오류: ${String((e && e.message) || e).slice(0, 120)}` };
      }
      this.themeResult = r;
      this.themeStep = "done";
      cx.notify();
    });
  }

  render(cx) {
    const t = theme();
    const s = settings();
    const safety = safetySummary({ ownedText: this.ownedText ?? undefined, keysText: this.keysText, selftestMode: this.mode, herdrVersion: this.version, recordVersion: this.recordVersion });
    const driftShown = !!safety.driftState && !["ok", "none"].includes(safety.driftState);
    const bindings = keys();

    const pill = (label, color) => div().flex_none().px(8).py(2).rounded(6).bg(t.raised).text_size(13).font_semibold().text_color(color ?? t.muted).child(label);
    const head = (text) => div().pt(14).pb(2).text_size(15).font_semibold().text_color(t.foreground).child(text);
    const line = (text, color) => div().text_size(14).text_color(color ?? t.muted).child(text);
    const row = (id, left, mid, right, rightColor, nameWidth = 210) =>   // 넓은 이름 칸은 테마 목록만(긴 테마 이름), 다른 줄은 옆의 값이 덜 잘리게 210
      h_flex().id(id).gap(10).px(10).min_h(30).py(4).items_center().rounded(7).hover((st) => st.bg(t.hover))
        .child(div().flex_none().w(nameWidth).truncate().text_size(14).font_semibold().text_color(t.foreground).child(left))
        .child(div().flex_1().min_w(0).truncate().text_size(14).text_color(t.muted).child(mid))
        .when(!!right, (el) => el.child(div().flex_none().text_size(13).text_color(rightColor ?? t.muted).child(right)));
    const btn = (id, label, onClick, primary) => h_flex().id(id).flex_none().h(30).px(14).items_center().rounded(7).text_size(14).font_semibold()
      .bg(t.raised).text_color(t.foreground).border_1().border_color(primary ? t.accent : t.border)
      .hover((st) => st.bg(t.hover))
      .on_click((_e, cx) => onClick(cx))
      .child(label);
    const tabBtn = ([id, label]) => {
      const on = this.tab === id;
      return h_flex().id(`sc-tab-${id}`).h(30).px(14).items_center().rounded(7).text_size(14)
        .text_color(on ? t.foreground : t.muted)
        .when(on, (el) => el.bg(t.background).font_semibold())
        .hover((st) => st.bg(t.hover))
        .on_click((_e, cx) => { this.tab = id; cx.notify(); })
        .child(label);
    };

    let body;
    if (this.tab === "keys") {
      const tot = keyTotals(bindings);
      const groups = keyGroups(bindings, { query: this.query, ownedRefs: safety.ownedRefs });
      const tagColor = { sibling: t.muted, mine: t.accent, confirm: t.blocked };
      body = v_flex().gap(4)
        .child(line(`전체 ${tot.total}개 · 구역 ${tot.sections}개. 보기만 합니다 — 바꾸는 기능은 아직 없습니다.`))
        .children(groups.map((g) => v_flex().gap(2)
          .child(head(`${g.section}  (${g.rows.length})`))
          .children(g.rows.map((r, i) => row(`sc-k-${g.section}-${i}`, r.label, r.action, r.tagText, tagColor[r.tag])))))
        .when(groups.length === 0, (el) => el.child(line("찾는 키가 없습니다.")));
    } else if (this.tab === "settings") {
      const sr = settingRows(s);
      body = v_flex().gap(4)
        .child(line("허더가 지금 쓰는 값입니다(보기만 합니다)."))
        .children(sr.rows.map((r) => row(`sc-s-${r.name}`, r.label, r.value, "")))
        .when(sr.other > 0, (el) => el.child(line(`그 밖의 설정 ${sr.other}개는 이 도구가 다루지 않습니다.`)));
    } else if (this.tab === "themes") {
      const tr = themeRows(themes(), s.theme, !!s.dark);
      const canWrite = this.writeMode() === "read-write";
      const plan = this.themePlan;
      const sum = plan && plan.summary;
      const isAccent = !!sum && sum.kind === "accent";
      const listed = !!sum && tr.some((x) => x.name === sum.name);   // 지금 허더 테마 목록에 있는가(그릴 때마다 다시 본다)
      const idle = this.themeStep === "idle" || this.themeStep === "done";
      // 삭제 명령은 만들지 않는다(11-26 설계 결정: 파괴 명령은 경로·인코딩·동시 변경 같은 반례가 계속 나왔다). 파일 위치만 알려 주고 사용자가 직접 지운다.
      const curTheme = s.theme;
      const inUse = !!sum && (curTheme === sum.name || (!!curTheme && typeof curTheme === "object" && (curTheme.light === sum.name || curTheme.dark === sum.name)));
      const removeHelp = () => [
        line(inUse
          ? "지금 이 테마를 쓰고 있습니다. 지우려면 먼저 허더 설정에서 다른 테마를 고르세요."
          : "지우고 싶으면 먼저 허더 설정에서 이 테마를 고른 상태가 아닌지 보고 파일 내용을 확인하세요. 필요 없는 파일임을 확인한 경우에만 파일 탐색기에서 직접 지우고, 무엇인지 모르겠으면 지우지 말고 알려 주세요. 원본(atom-one-dark.json)은 지우지 마세요.", t.blocked),
        line(`파일 위치: ${sum ? homePath(appHome(), sum.rel) : ""}`, t.blocked),
      ];
      const vis = this.themeVisible;
      const res = this.themeResult;
      // 만들기 흐름(읽는 중·미리보기·진행·결과)은 한 덩어리로, 누른 만들기 칸 바로 아래에 놓는다(11-27 사용자: 버튼 위치·간격이 어색함).
      const flowKind = this.themeStep === "idle" ? null : this.themeJob && this.themeJob.kind;
      const flow = () => v_flex().id("sc-theme-flow").gap(8).p(12).rounded(8).border_1().border_color(t.border)
        .when(this.themeStep === "loading", (el) => el.child(line("원본 테마 파일을 읽는 중입니다.")))
        .when(this.themeStep === "preview" && !!plan && !plan.ok, (el) => el
          .child(line(`만들 수 없습니다: ${plan.msg}`, t.blocked))
          .child(h_flex().gap(8).child(btn("sc-theme-close1", "닫기", (cx) => this.cancelThemeCopy(cx)))))
        .when(this.themeStep === "preview" && !!plan && plan.ok && plan.exists, (el) => el
          .child(line("이미 만들어져 있습니다. 새로 만들 것이 없습니다."))
          .when(isAccent && listed, (e2) => e2.children(applyGuide(sum).map((x) => line(x))))
          .when(isAccent && !listed, (e2) => e2.child(line("파일은 있지만 허더의 테마 목록에는 아직 보이지 않습니다. 잠시 뒤 이 탭을 다시 확인해 주세요.", t.blocked)))
          .child(h_flex().gap(8).child(btn("sc-theme-close2", "닫기", (cx) => this.cancelThemeCopy(cx)))))
        .when(this.themeStep === "preview" && !!plan && plan.ok && !plan.exists && isAccent, (el) => el
          .child(head(`미리보기: ${sum.label}`))
          .child(accentSample(sum))
          .child(line(`만들 파일: ${sum.rel}`))
          .child(line(`강조색 ${sum.accent} · 배경 대비 ${sum.contrast.toFixed(1)}:1 · 글자 ${sum.accentForeground} 대비 ${sum.inkContrast.toFixed(1)}:1`))
          .child(line("예시일 뿐입니다. 실제로 어디에 쓰이는지는 적용해 봐야 압니다."))
          .child(line("설정·단축키·현재 테마는 그대로입니다. 새 파일은 남고, 이 도구는 지울 수 없습니다."))
          .child(h_flex().gap(8).child(btn("sc-theme-run", "만들기", (cx) => this.runThemeCopy(cx), true)).child(btn("sc-theme-cancel", "취소", (cx) => this.cancelThemeCopy(cx)))))
        .when(this.themeStep === "preview" && !!plan && plan.ok && !plan.exists && !isAccent, (el) => el
          .child(line(`만들 파일: ${sum.rel}`))
          .child(line(`내용: ${sum.source} 와 똑같은 복사본(${sum.bytes}바이트, 색 ${sum.colors}개). 설정·단축키·현재 테마는 바꾸지 않습니다.`))
          .child(line("새 파일은 남고, 이 도구는 지울 수 없습니다(지우려면 파일 탐색기에서 직접). 고르지 않으면 영향이 없습니다."))
          .child(h_flex().gap(8).child(btn("sc-theme-run", "만들기", (cx) => this.runThemeCopy(cx), true)).child(btn("sc-theme-cancel", "취소", (cx) => this.cancelThemeCopy(cx)))))
        .when(this.themeStep === "running", (el) => el.child(line("만드는 중입니다. 잠시만 기다려 주세요.")))
        .when(this.themeStep === "done" && !!res, (el) => el
          .child(line(res.ok && res.changed ? "만들었습니다." : res.conflict ? `결과를 확인할 수 없습니다. 쓴 뒤 파일 내용이 우리가 쓴 것과 다릅니다(다른 곳에서 바뀐 것 같습니다): ${res.msg}` : res.stage === "verify" ? `파일은 만들어졌을 수 있지만 확인하지 못했습니다: ${res.msg}` : `만들지 않았습니다: ${res.msg}`, res.ok ? t.done : t.blocked))
          .when(res.stage === "verify" && !res.conflict, (e2) => e2
            .child(line("다시 시도하지 말고 파일이 있는지 먼저 확인하세요. 누가 만든 파일인지는 확인되지 않았습니다.", t.blocked))
            .children(removeHelp()))
          .when(!!res.ok && !!res.changed && isAccent && listed, (e2) => e2.children(applyGuide(sum).map((x) => line(x))))
          .when(!!res.conflict, (e2) => e2.child(line("그 파일은 이 도구가 만든 것이 아닐 수 있습니다. 지우지 말고 내용을 직접 확인해 주세요.", t.blocked)))
          .when(!!vis && (vis.visible || listed), (e2) => e2.child(line("테마 목록에 나타난 것까지 확인했습니다. 설정 화면에서 보이는지는 직접 확인해 주세요(고르지 않아도 됩니다).", t.done)))
          .when(!!vis && !vis.visible && !listed, (e2) => e2
            .child(line(`${vis.why}. 잠시 뒤 이 탭을 다시 열어 보세요.`, t.blocked))
            .child(line("계속 안 보이면 허더가 받아들이지 않은 것일 수 있습니다. 쓴 직후에는 이 도구가 만든 파일임을 확인했지만, 지금 파일이 그대로인지는 확인되지 않았습니다.", t.blocked))
            .children(removeHelp())));
      body = v_flex().gap(8)
        .when(!canWrite, (el) => el
          .child(line(this.recordVersion && this.version && this.recordVersion !== this.version
            ? `허더가 ${this.recordVersion}에서 ${this.version}(으)로 업데이트돼서 쓰기 점검을 다시 해야 합니다.`
            : "먼저 쓰기 점검을 통과해야 합니다.", t.blocked))
          .child(line("'안전 탭으로 가기' → '쓰기 점검 실행' → '점검 실행'을 누른 뒤 이 탭으로 돌아오세요."))
          .child(h_flex().gap(8).child(btn("sc-theme-gosafe", "안전 탭으로 가기", (cx) => { this.tab = "safety"; cx.notify(); }, true))))
        .child(head("강조색 테마 만들기"))
        .child(line(`${ACCENT_SOURCE} 에서 강조색만 바꾼 새 테마를 만듭니다. 색을 누르면 미리보기가 먼저 나옵니다.`))
        .when(canWrite && idle, (el) => el.child(accentChooser(t, (id, cx) => this.startAccentTheme(id, cx))))
        .when(flowKind === "accent", (el) => el.child(flow()))
        .child(head("테마 복사본 만들기 (실험 단계)"))
        .child(line(`${THEME_COPY.source} 를 색까지 똑같이 복사해 '${THEME_COPY.name}' 를 만듭니다.`))
        .when(canWrite && idle,
          (el) => el.child(h_flex().gap(8).child(btn("sc-theme-ask", "테마 복사본 만들기", (cx) => this.startThemeCopy(cx)))))
        .when(flowKind === "copy", (el) => el.child(flow()))
        .child(head(`테마 목록 (${tr.length}개)`))
        .child(line("지금 보이는 테마에 표시가 붙습니다. 테마는 허더 설정에서 고릅니다."))
        .child(v_flex().gap(2).children(tr.map((x, i) => row(`sc-t-${i}`, x.name, x.light ? "밝은 테마" : "어두운 테마", x.current ? "● 현재" : x.mine ? "도구 이름" : "", t.accent, 270))));
    } else if (this.tab === "safety") {
      // 점검 파일이 있는데 "생성이 확인된 기록"이 아니면(옛 형식·실패한 점검의 기록 등) 지우고 다시 점검해야 한다 → 파일 위치를 알려 주고 사용자가 확인해 직접 지운다.
      const needsSelfDel = !!this.checkResult && (this.checkResult.items || []).some((x) => x.name === "새 파일 만들기" && !x.ok && /지우고 다시/.test(String(x.detail)));
      const selfPath = String(homePath(appHome(), SELFTEST_FILE));
      body = v_flex().gap(6)
        .child(head("이 도구가 쓸 수 있는 곳(지금 실제로 쓰는 것은 점검 파일과 새 테마 파일뿐입니다)")).children(ALLOWED_WRITES.map((x) => line(`· ${x}`)))
        .child(head("절대 쓰지 않는 곳")).children(NEVER_WRITES.map((x) => line(`· ${x}`)))
        .child(head("쓰기 점검")).child(line(safety.checkText))
        .when(this.mode !== "read-write" && (this.checkStep === "idle" || this.checkStep === "done"),
          (el) => el.child(h_flex().gap(8).child(btn("sc-check-ask", "쓰기 점검 실행", (cx) => this.askCheck(cx)))))
        .when(this.checkStep === "confirm", (el) => el
          .child(line("누르면 설정 폴더에 작은 점검 파일 1개(customizer-selftest.tmp)를 만들고, 허더의 쓰기 규칙이 안내서대로인지 확인합니다."))
          .child(line("설정·단축키·테마 등 다른 파일은 바꾸지 않습니다. 이 도구는 파일을 지울 수 없어서 점검 뒤에도 이 파일이 남습니다(직접 지워도 되며, 지우면 다시 점검할 뿐입니다)."))
          .child(line("화면을 보면서 눌러 주세요. 다른 창에서 작업 중이어도 괜찮습니다."))
          .when(this.themeStep === "running", (e2) => e2.child(line("테마를 만드는 중입니다. 끝난 뒤에 '점검 실행'을 눌러 주세요.", t.blocked)))
          .child(h_flex().gap(8).child(btn("sc-check-run", "점검 실행",(cx) => this.runCheck(cx), true)).child(btn("sc-check-cancel", "취소", (cx) => this.cancelCheck(cx)))))
        .when(this.checkStep === "running", (el) => el.child(line("점검 중입니다. 잠시만 기다려 주세요.")))
        .when(this.checkStep === "done" && !!this.checkResult, (el) => el
          .child(line(`결과: ${this.checkResult.msg}`, this.checkResult.passed ? t.done : t.blocked))
          .children((this.checkResult.items || []).map((x) => line(`· ${x.name}: ${x.ok ? "통과" : "실패"} (${x.detail})`, x.ok ? t.muted : t.blocked)))
          .when(needsSelfDel, (e2) => e2
            .child(line("점검 파일이 이 설정 폴더에서 생성이 확인된 이 도구의 기록이 아닙니다(허더 업데이트 전의 옛 기록, 다른 곳에서 복사한 기록, 알 수 없는 파일). 이 도구는 그 파일을 덮어쓰지 않았습니다.", t.blocked))
            .child(line(`파일 위치: ${selfPath}`, t.blocked))
            .child(line("파일을 열어 내용을 확인하세요. 'SoDam-Herdr-Customizer 쓰기 점검 기록'이라고 적혀 있을 때만 파일 탐색기에서 직접 지운 뒤 '쓰기 점검 실행'을 다시 누르세요. 그 글이 없거나 무엇인지 모르겠으면 지우지 말고 알려 주세요.", t.blocked))))
        .child(head(`이 도구가 넣은 단축키·설정 항목 (${safety.owned.length}개)`))
        .children(safety.owned.length ? safety.owned.map((x) => line(`· ${x.text}`)) : [line("없음 — 지금까지 이 도구가 넣은 단축키·설정 항목은 없습니다(점검 파일과 테마 복사본은 위 '쓸 수 있는 곳' 참고).")])
        .when(!safety.ownedOk, (el) => el.child(line(safety.ownedError, t.blocked)))
        .when(driftShown, (el) => el.child(head("기록과 다름 (keys.json 은 바꾸지 않았습니다)"))
          .children(safety.driftLines.map((x) => line(`· ${x.text}`, t.blocked)))
          .child(line(safety.driftNote)));
    } else {
      const sr = settingRows(s);
      const tot = keyTotals(bindings);
      body = v_flex().gap(6)
        .child(head("지금 상태"))
        .child(line(`허더 ${this.version || "(버전 확인 중)"} · 단축키 ${tot.total}개 · 설정 ${sr.rows.length}개 표시`))
        .child(line(`이 도구가 넣은 단축키·설정 항목: ${safety.owned.length}개`))
        .when(driftShown, (el) => el.child(line(safety.driftLines.length ? `기록과 다른 단축키 ${safety.driftLines.length}개 — '안전' 탭에서 확인하세요(파일은 바꾸지 않았습니다)` : safety.driftNote, t.blocked)))
        .child(head("이 도구는 아직 허더 설정을 바꾸지 않습니다"))
        .child(line("지금은 허더의 설정·단축키·테마를 보여 주기만 하고, 프로그램도 실행하지 않습니다."))
        .child(line("예외는 '안전' 탭의 '쓰기 점검'(작은 점검 파일 1개)과 '테마' 탭의 새 테마 만들기(강조색 테마·복사본)뿐이며, 직접 눌러 확인했을 때만 실행됩니다."))
        .child(line("위쪽 탭에서 단축키·설정·테마를 볼 수 있고, '안전' 탭에서 이 도구의 안전 규칙을 확인합니다."))
        .when(!!this.loadError, (el) => el.child(line(`일부 정보를 읽지 못했습니다: ${this.loadError}`, t.blocked)));
    }

    return v_flex().id("sc-root").track_focus(this.handle).size_full().px(16).py(14).gap(10).bg(t.popover).text_size(14)
      .on_key_down((e, cx) => { if (e.key === "escape") { this.dismiss(); cx.stop_propagation(); } })
      .child(h_flex().gap(10).items_center()
        .child(div().flex_none().text_size(16).font_semibold().text_color(t.foreground).child("허더 커스터마이저"))
        .child(pill("기존 설정은 안 바꿈", t.done))
        .child(div().flex_1().min_w(0))
        .child(pill(this.mode === "read-write" ? "쓰기 점검 통과 기록 있음" : this.mode === "read-only" ? "쓰기 점검 실패" : "쓰기 점검 전")))
      .child(h_flex().gap(2).p(3).rounded(10).bg(t.raised).flex_none().children(TABS.map(tabBtn)))
      .when(this.tab === "keys", (el) => el.child(h_flex().h(32).px(12).items_center().rounded(8).border_1().border_color(t.border).bg(t.background)
        .child(Input.new(this.input).flex_1().h_full().text_size(14).text_color(t.foreground))))
      .child(v_flex().id("sc-body").flex_1().min_h(0).overflow_y_scrollbar().child(body))
      .child(div().h(20).text_size(13).text_color(t.muted).truncate().child("Esc 닫기  ·  허더의 기존 설정·단축키·테마는 바꾸지 않음"));
  }
}
