// 화면 코드(main.js)를 가짜 허더 위에서 실제로 실행하는 시험. 글자 검사가 아니라 버튼을 눌러 결과를 본다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openMod, ATOM, HOME } from './helpers/fake-herdr-ui.mjs';
import { selfTestHomeId } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/selftest.js';

const CHECK_FILE = 'customizer-selftest.tmp';
const COPY = 'themes/customizer-atom-one-dark-copy.json';

// 순서를 시간 대기가 아니라 신호로 맞춘다: arrived = 그 읽기가 시작됨, release() = 이제 돌려줘도 됨.
function hold() {
  let arrive, release;
  const arrived = new Promise((resolve) => { arrive = resolve; });
  const gate = new Promise((resolve) => { release = resolve; });
  return { arrived, release, wait: async () => { arrive(); await gate; } };
}
// 점검 파일을 n번째로 읽을 때 holds[n] 이 있으면 "그 시점의 내용"을 붙잡았다가 늦게 돌려준다.
const holdCheckReads = (holds, afterCapture = {}) => (fs) => {
  let n = 0;
  return async (path) => {
    const now = await fs.io.read(path);
    if (!path.endsWith(CHECK_FILE)) return now;
    const i = n++;
    if (afterCapture[i]) afterCapture[i](fs);
    if (holds[i]) await holds[i].wait();
    return now;
  };
};
const flush = () => new Promise((resolve) => setImmediate(resolve));
const until = async (cond) => { for (let i = 0; i < 1000 && !cond(); i++) await flush(); assert.ok(cond(), '기다리던 상태가 되지 않음'); };
const startCheck = (h) => { h.tab('safety'); h.click('sc-check-ask'); h.click('sc-check-run'); };
const trusted = (version) => JSON.stringify({ v: 2, passed: true, confirmed: true, created: true, homeId: selfTestHomeId(HOME), herdrVersion: version, at: 'x', note: 'n' });

test('화면 실행: 모든 탭이 그려지고, 둘러보기만 하면 쓰기 0회', async () => {
  const h = await openMod();
  for (const tab of ['overview', 'keys', 'settings', 'themes', 'safety']) {
    h.tab(tab);
    const s = h.screen();
    assert.deepEqual(s.bad, [], tab);
    assert.doesNotMatch(s.text, /undefined|\[object|NaN/, tab);
  }
  assert.deepEqual(h.written(), []);
  assert.deepEqual(h.log.errors, []);
});

test('화면 실행: 쓰기 점검은 확인 단계·취소에서 쓰지 않고, 실행해도 점검 파일만 쓴다. 연달아 눌러도 한 번', async () => {
  const h = await openMod();
  h.tab('safety');
  h.click('sc-check-ask');
  h.click('sc-check-cancel');
  assert.deepEqual(h.written(), []);
  h.click('sc-check-ask');
  const run = h.button('sc-check-run');
  run.click({}, h.cx);
  run.click({}, h.cx);
  await h.idle();
  assert.equal(h.mod.mode, 'read-write');
  assert.ok(h.written().every((p) => p === CHECK_FILE), String(h.written()));
  assert.equal(h.fs.calls.filter((c) => c.expected === null && c.text === 'selftest-1').length, 1);
});

test('화면 실행: 테마 복사는 점검 전에는 잠기고, 미리보기에서는 쓰지 않으며, 만들면 바이트 동일 복사본 1개만 생긴다', async () => {
  const h = await openMod();
  h.tab('themes');
  assert.equal(h.button('sc-theme-ask'), undefined);
  await h.runWriteCheck();
  h.tab('themes');
  const beforePreview = h.written().length;
  h.click('sc-theme-ask');
  await h.idle();
  assert.ok(h.button('sc-theme-run'), '미리보기가 실제로 떠야 함');
  assert.equal(h.written().length, beforePreview, '미리보기에서는 어떤 파일에도 쓰기 시도가 없어야 함');
  const run = h.button('sc-theme-run');
  run.click({}, h.cx);
  run.click({}, h.cx);
  await h.idle();
  assert.equal(h.fs.get(COPY), ATOM);
  assert.deepEqual(h.written().slice(beforePreview), [COPY], '만들기에서 쓰는 파일은 복사본 하나');
  h.click('sc-theme-ask');
  await h.idle();
  assert.match(h.screen().text, /이미 만들어져 있습니다/);
  assert.equal(h.fs.writes(COPY).length, 1);
});

test('화면 실행: 허더가 모드를 검사하는 중이면 파일을 읽지도 쓰지도 않는다', async () => {
  const h = await openMod({ checking: true });
  assert.equal(h.log.reads, 0);
  await h.runWriteCheck();
  assert.match(h.mod.checkResult.msg, /점검하지 않았습니다/);
  assert.deepEqual(h.written(), []);
});

// 회귀(11-26 재현): 시작할 때의 읽기가 늦게 끝나면, 그사이 통과한 점검 결과를 옛 상태로 덮어써
// "결과: 쓰기 점검 통과"와 "쓰기 점검 전"이 한 화면에 함께 보였다.
for (const [label, startRecord] of [['점검 기록이 없던 상태', null], ['옛 허더 버전의 기록이 있던 상태', '0.1.16']]) {
  test(`화면 실행: 늦게 끝난 시작 읽기가 방금 끝난 쓰기 점검 결과를 덮어쓰지 않는다 — ${label}`, async () => {
    const opening = hold();
    const h = await openMod({ files: startRecord ? { [CHECK_FILE]: trusted(startRecord) } : {}, settle: false, read: holdCheckReads({ 0: opening }) });
    await opening.arrived;
    startCheck(h);
    await until(() => h.mod.checkStep === 'done');
    assert.equal(h.mod.mode, 'read-write', '전제: 점검이 먼저 끝나 통과');
    opening.release();
    await h.idle();
    assert.equal(h.mod.mode, 'read-write');
    assert.equal(h.mod.recordVersion, '');
    const text = h.screen().text;
    assert.match(text, /쓰기 점검 통과 기록 있음/);
    assert.doesNotMatch(text, /쓰기 점검 전|쓰기 점검 기록이 없습니다|다시 해야 합니다/);
  });
}

test('화면 실행: 늦게 온 옛 "통과" 기록이 방금 정해진 "점검 실패"를 덮어쓰지 않는다', async () => {
  const opening = hold();
  const h = await openMod({ files: { [CHECK_FILE]: trusted('0.1.18') }, settle: false, read: holdCheckReads({ 0: opening }, { 0: (fs) => fs.set(CHECK_FILE, '남의 메모') }) });
  await opening.arrived;
  startCheck(h);
  await until(() => h.mod.checkStep === 'done');
  assert.equal(h.mod.mode, 'read-only', '전제: 점검은 실패');
  opening.release();
  await h.idle();
  assert.equal(h.mod.mode, 'read-only');
  h.tab('themes');
  assert.equal(h.button('sc-theme-ask'), undefined);
  assert.equal(h.fs.get(CHECK_FILE), '남의 메모');
});

// 코덱스 지적(11-26): 점검이 "진행 중"일 때 늦은 옛 통과 기록이 들어오면, 점검이 끝나기 전에 테마 쓰기가 열렸다.
test('화면 실행: 쓰기 점검이 진행 중이면 늦게 온 옛 "통과" 기록이 있어도 테마 쓰기가 열리지 않는다', async () => {
  const opening = hold();
  const checking = hold();
  const h = await openMod({ files: { [CHECK_FILE]: trusted('0.1.18') }, settle: false, read: holdCheckReads({ 0: opening, 1: checking }, { 0: (fs) => fs.set(CHECK_FILE, '남의 메모') }) });
  await opening.arrived;
  startCheck(h);
  await checking.arrived;
  opening.release();
  await flush();
  await flush();
  assert.equal(h.mod.checkStep, 'running', '전제: 점검은 아직 진행 중');
  h.tab('themes');
  const buttonShown = !!h.button('sc-theme-ask');
  h.mod.startThemeCopy(h.cx);               // 화면을 거치지 않고 흐름을 직접 불러도 쓰기는 막혀야 함
  await until(() => h.mod.themeStep === 'preview');
  h.mod.runThemeCopy(h.cx);
  await until(() => h.mod.themeStep !== 'running');
  assert.equal(h.fs.has(COPY), false, '점검이 끝나기 전에 테마 파일이 만들어지면 안 됨');
  assert.equal(buttonShown, false, '점검 중에는 만들기 버튼이 없어야 함');
  checking.release();
  await h.idle();
  assert.equal(h.mod.mode, 'read-only');
  assert.equal(h.fs.has(COPY), false);
});

// 코덱스 재검증(11-26): 테마 쓰기가 관문을 이미 통과한 뒤(대상 파일을 읽는 중)에 점검이 시작되면, 점검 중에 파일이 만들어졌다.
test('화면 실행: 테마 만들기가 진행 중일 때는 쓰기 점검이 시작되지 않고, 두 쓰기가 겹치지 않는다', async () => {
  const opening = hold();
  const copyRead = hold();
  let copyReads = 0;
  const h = await openMod({
    files: { [CHECK_FILE]: trusted('0.1.18') },
    settle: false,
    read: (fs) => {
      const checkFile = holdCheckReads({ 0: opening })(fs);
      return async (path) => {
        if (path.endsWith(COPY) && ++copyReads === 2) await copyRead.wait();   // 1번째 = 미리보기, 2번째 = 만들기가 관문 통과 뒤 읽는 것
        return checkFile(path);
      };
    },
  });
  await opening.arrived;
  h.tab('safety');
  h.click('sc-check-ask');                                  // 확인 화면을 먼저 열어 둔다
  opening.release();
  await until(() => h.mod.mode === 'read-write');
  h.tab('themes');
  h.click('sc-theme-ask');
  await until(() => h.mod.themeStep === 'preview');
  h.click('sc-theme-run');
  await copyRead.arrived;
  const before = h.written().length;
  h.tab('safety');
  const run = h.button('sc-check-run');
  if (run) run.click({}, h.cx);
  await flush();
  assert.equal(h.mod.checkStep, 'confirm', '테마를 만드는 동안에는 점검이 시작되면 안 됨');
  assert.equal(h.written().length, before);
  copyRead.release();
  await h.idle();
  assert.equal(h.fs.get(COPY), ATOM, '이미 확인한 만들기는 정상으로 끝남');
});

// ---- 화면 두 개(같은 모드를 두 곳에 연 상태). 허더 안내서: 모듈 코드는 화면끼리 공유, 화면 상태는 각각 ----
// "뒤 화면"은 이전의 통과 기록을 읽어 쓰기를 허용한 상태로 남아 있고, 그 사이 점검 파일이 남의 내용으로 바뀐 상황.
async function staleSecondScreen() {
  const stale = await openMod({ files: { [CHECK_FILE]: trusted('0.1.18') } });
  assert.equal(stale.mod.mode, 'read-write', '전제: 뒤 화면은 옛 통과 상태를 갖고 있음');
  stale.fs.set(CHECK_FILE, '남의 메모');
  return stale;
}
const tryThemeCopy = async (h) => {
  h.mod.startThemeCopy(h.cx);               // 화면을 거치지 않고 흐름을 직접 불러도 막혀야 함
  await until(() => h.mod.themeStep === 'preview');
  h.mod.runThemeCopy(h.cx);
  await until(() => h.mod.themeStep !== 'running');
};

test('화면 둘: 한 화면이 쓰기 점검 중이면 다른 화면(옛 통과 상태)은 테마를 만들지 못한다', async () => {
  const b = await staleSecondScreen();
  const checking = hold();
  const a = await openMod({ shared: b.fs, read: holdCheckReads({ 1: checking }) });
  startCheck(a);
  await checking.arrived;
  await tryThemeCopy(b);
  assert.equal(b.fs.has(COPY), false, '다른 화면의 점검 중에 테마 파일이 만들어지면 안 됨');
  assert.deepEqual([b.mod.themeResult.ok, b.mod.themeResult.stage], [false, 'busy'], '거절 이유가 "다른 화면의 점검 중(잠금)"이어야 함 — 점검 기록 확인만으로 통과하면 이 시험은 잠금을 증명하지 못함');
  checking.release();
  await a.idle();
  await b.idle();
  assert.equal(b.fs.has(COPY), false);
});

test('화면 둘: 한 화면의 점검이 실패로 끝난 뒤에도, 옛 통과 상태의 다른 화면은 테마를 만들지 못한다', async () => {
  const b = await staleSecondScreen();
  const a = await openMod({ shared: b.fs });
  await a.runWriteCheck();
  assert.equal(a.mod.mode, 'read-only', '전제: 앞 화면의 점검은 실패');
  await tryThemeCopy(b);
  assert.equal(b.fs.has(COPY), false);
  assert.match(b.mod.themeResult.msg, /점검 기록/);
  assert.notEqual(b.mod.mode, 'read-write', '뒤 화면도 옛 통과 표시를 내려놓아야 함');
});

test('화면 실행: 점검 기록이 무효가 되어 테마를 거절하면, 안전 탭의 옛 "쓰기 점검 통과" 결과도 남지 않는다', async () => {
  const h = await openMod();
  await h.runWriteCheck();
  assert.match(h.screen().text, /결과: 쓰기 점검 통과/, '전제');
  h.fs.set(CHECK_FILE, '남의 메모');
  await tryThemeCopy(h);
  assert.equal(h.mod.themeResult.stage, 'no-trust');
  h.tab('safety');
  const text = h.screen().text;
  assert.doesNotMatch(text, /결과: 쓰기 점검 통과|쓰기 점검 통과 기록 있음/);
  assert.ok(h.button('sc-check-ask'), '다시 점검할 수 있어야 함');
});

test('화면 둘: 한 화면이 테마를 만드는 중이면 다른 화면의 점검은 아무것도 쓰지 않고 거절되며, 끝난 뒤에는 다시 된다', async () => {
  const copyRead = hold();
  let copyReads = 0;
  const b = await openMod({ files: { [CHECK_FILE]: trusted('0.1.18') } });
  const a = await openMod({ shared: b.fs, read: (fs) => async (path) => {
    if (path.endsWith(COPY) && ++copyReads === 2) await copyRead.wait();
    return fs.io.read(path);
  } });
  b.mod.startThemeCopy(b.cx);
  await until(() => b.mod.themeStep === 'preview');
  b.mod.runThemeCopy(b.cx);
  await copyRead.arrived;
  const before = a.fs.calls.length;
  a.mod.checkStep = 'confirm';              // 이 화면도 통과 상태라 점검 버튼이 없다 → 흐름을 직접 부른다
  a.mod.runCheck(a.cx);
  await until(() => a.mod.checkStep === 'done');
  assert.match(a.mod.checkResult.msg, /점검하지 않았습니다/);
  assert.equal(a.fs.calls.length, before, '거절된 점검은 쓰지 않음');
  copyRead.release();
  await b.idle();
  assert.equal(b.fs.get(COPY), ATOM);
  a.mod.checkStep = 'confirm';
  a.mod.runCheck(a.cx);
  await until(() => a.mod.checkStep === 'done');
  assert.equal(a.mod.checkResult.passed, true, '잠금이 풀려 있어야 함');
});

// ---- 3단계: 강조색 테마 ----
const ACCENT_IDS = ['blue', 'purple', 'green', 'orange', 'pink', 'teal'];

test('화면 실행(강조색): 점검 전에는 색 버튼이 없고, 통과 뒤 6개가 나타난다. 고르기·취소는 쓰지 않는다', async () => {
  const h = await openMod();
  h.tab('themes');
  for (const id of ACCENT_IDS) assert.equal(h.button(`sc-accent-${id}`), undefined, id);
  await h.runWriteCheck();
  h.tab('themes');
  for (const id of ACCENT_IDS) assert.ok(h.button(`sc-accent-${id}`), id);
  const before = h.written().length;
  h.click('sc-accent-blue');
  await h.idle();
  const s = h.screen();
  assert.deepEqual(s.bad, []);
  assert.doesNotMatch(s.text, /undefined|\[object|NaN/);
  assert.match(s.text, /themes\/sc-blue\.json/);
  assert.match(s.text, /#61afef/);
  assert.ok(h.button('sc-theme-run'));
  h.click('sc-theme-cancel');
  assert.equal(h.written().length, before);
  assert.equal(h.fs.has('themes/sc-blue.json'), false);
});

test('화면 실행(강조색): 만들기는 sc 파일 1개만 쓰고(연타해도 한 번), 허더 설정에서 직접 고르는 방법을 알려 준다', async () => {
  const h = await openMod({ files: { 'settings.json': '{"zoom":1.1}' } });
  await h.runWriteCheck();
  h.tab('themes');
  h.click('sc-accent-green');
  await h.idle();
  const before = h.written().length;
  const run = h.button('sc-theme-run');
  run.click({}, h.cx);
  run.click({}, h.cx);
  await h.idle();
  assert.deepEqual(h.written().slice(before), ['themes/sc-green.json']);
  assert.equal(h.fs.get('settings.json'), '{"zoom":1.1}');
  assert.equal(h.fs.get('themes/atom-one-dark.json'), ATOM);
  const text = h.screen().text;
  assert.match(text, /만들었습니다/);
  assert.match(text, /허더 설정/);
  assert.match(text, /직접 고르/);
  assert.match(text, /sc green/);
  assert.match(text, /도구 이름/, '목록에서 이 도구가 쓰는 이름으로 표시');
  h.click('sc-accent-green');
  await h.idle();
  assert.match(h.screen().text, /이미 만들어져 있습니다/);
  assert.equal(h.fs.writes('themes/sc-green.json').length, 1);
});

test('화면 실행(강조색): 만드는 중에는 다른 색·복사본 요청이 끼어들지 못한다', async () => {
  const sourceRead = hold();
  let armed = false;
  const h = await openMod({ files: { [CHECK_FILE]: trusted('0.1.18') }, read: (fs) => async (path) => {
    if (armed && path.endsWith('themes/sc-pink.json')) { armed = false; await sourceRead.wait(); }
    return fs.io.read(path);
  } });
  h.tab('themes');
  h.click('sc-accent-pink');
  await h.idle();
  armed = true;
  h.click('sc-theme-run');
  await sourceRead.arrived;
  h.mod.startAccentTheme('teal', h.cx);
  h.mod.startThemeCopy(h.cx);
  assert.equal(h.mod.themeStep, 'running');
  assert.equal(h.button('sc-accent-teal'), undefined);
  sourceRead.release();
  await h.idle();
  assert.equal(h.fs.has('themes/sc-pink.json'), true);
  assert.equal(h.fs.has('themes/sc-teal.json'), false);
  assert.equal(h.fs.has(COPY), false);
});

test('화면 실행(강조색): 같은 이름의 다른 파일이 있으면 만들지 않고, 점검 기록이 무효면 쓰지 않는다', async () => {
  const other = await openMod({ files: { [CHECK_FILE]: trusted('0.1.18'), 'themes/sc-blue.json': '{"mine":1}' } });
  other.tab('themes');
  other.click('sc-accent-blue');
  await other.idle();
  assert.match(other.screen().text, /덮어쓰지 않습니다/);
  assert.equal(other.button('sc-theme-run'), undefined);
  assert.doesNotMatch(other.screen().text, /적용하려면/, '만들지 않은 파일에는 적용 안내를 하지 않음');
  assert.doesNotMatch(other.screen().text, /도구가 만든/, '이름이 같다는 이유로 우리가 만들었다고 하지 않음');
  assert.equal(other.fs.get('themes/sc-blue.json'), '{"mine":1}');

  const stale = await openMod({ files: { [CHECK_FILE]: trusted('0.1.18') } });
  stale.fs.set(CHECK_FILE, '남의 메모');
  stale.tab('themes');
  stale.click('sc-accent-orange');
  await stale.idle();
  stale.click('sc-theme-run');
  await stale.idle();
  assert.equal(stale.mod.themeResult.stage, 'no-trust');
  assert.equal(stale.fs.has('themes/sc-orange.json'), false);
});

const makeAccent = async (h, id) => {
  await h.runWriteCheck();
  h.tab('themes');
  h.click(`sc-accent-${id}`);
  await h.idle();
  h.click('sc-theme-run');
  await h.idle();
};

test('코덱스 지적(강조색): 되돌리기 안내는 화면을 그릴 때의 테마 값을 "원래 테마"라고 말하지 않고, 설정 화면 없이 되돌리는 명령도 알려 준다', async () => {
  const h = await openMod({ settingsValue: { zoom: 1, theme: { dark: 'sc-blue', light: 'paper' }, dark: true } });   // 이미 새 색을 적용한 뒤의 화면
  await makeAccent(h, 'blue');
  const text = h.screen().text;
  assert.doesNotMatch(text, /지금 어두운 테마/);
  assert.match(text, /고르기 전에/);
  assert.match(text, /적어 두/);
  assert.match(text, /herdr-app do app\.theme --name graphite/);
});

// 11-27 실제 허더 엔진(임시 폴더, check --print-spec)에서 본 settings() 모양: theme 은 "지금 보이는" 이름 하나, theme_light·theme_dark 가 따로 온다.
test('실제 엔진의 값 모양: 테마 목록에서 "● 현재"는 지금 보이는 테마 한 줄에만 붙는다', async () => {
  const h = await openMod({ settingsValue: { zoom: 1, theme: 'graphite', theme_light: 'paper', theme_dark: 'graphite', dark: true } });
  h.tab('themes');
  assert.equal(h.screen().text.split('● 현재').length - 1, 1);
});

// 11-27 사용자 "보기 확인": 간격·정렬·버튼 위치 / 글자 크기·잘림 / 설명이 많고 복잡함
const ACCENT_HEAD = '강조색 테마 만들기';
const COPY_HEAD = '테마 복사본 만들기 (실험';
const LIST_HEAD = '테마 목록 (';
const inOrder = (text, ...parts) => {
  const at = parts.map((p) => text.indexOf(p));
  assert.ok(at.every((i) => i >= 0), `화면에 없는 글자: ${parts.filter((_, i) => at[i] < 0).join(' / ')}`);
  assert.deepEqual([...at].sort((a, b) => a - b), at, `순서가 다름: ${parts.join(' → ')}`);
};

test('테마 화면 배치: 만들기가 위, 테마 목록은 맨 아래', async () => {
  const h = await openMod({ files: { [CHECK_FILE]: trusted('0.1.18') } });
  h.tab('themes');
  inOrder(h.screen().text, ACCENT_HEAD, COPY_HEAD, LIST_HEAD);
});

test('테마 화면 배치: 색을 누르면 미리보기와 결과가 강조색 칸 바로 아래(복사본 칸 위)에 나온다', async () => {
  const h = await openMod();
  await h.runWriteCheck();
  h.tab('themes');
  h.click('sc-accent-blue');
  await h.idle();
  inOrder(h.screen().text, ACCENT_HEAD, '미리보기: 파랑', COPY_HEAD, LIST_HEAD);
  h.click('sc-theme-run');
  await h.idle();
  inOrder(h.screen().text, ACCENT_HEAD, '만들었습니다', '적용하려면', COPY_HEAD, LIST_HEAD);
});

test('테마 화면 배치: 복사본을 누르면 미리보기가 복사본 칸 아래, 목록 위에 나온다', async () => {
  const h = await openMod();
  await h.runWriteCheck();
  h.tab('themes');
  h.click('sc-theme-ask');
  await h.idle();
  inOrder(h.screen().text, ACCENT_HEAD, COPY_HEAD, '만들 파일: themes/customizer-', LIST_HEAD);
});

test('테마 화면 배치: 점검 전 안내와 안전 탭 버튼은 두 만들기보다 위에 있다', async () => {
  const h = await openMod();
  h.tab('themes');
  inOrder(h.screen().text, '쓰기 점검을 통과해야', '안전 탭으로 가기', ACCENT_HEAD, COPY_HEAD);
});

test('글자 크기: 도구 화면에 13보다 작은 글자가 없고, 보통 글자는 14다', () => {
  for (const f of ['main.js', 'accent-view.js']) {
    const src = readFileSync(new URL(`../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/${f}`, import.meta.url), 'utf8');
    const sizes = [...src.matchAll(/text_size\((\d+(?:\.\d+)?)\)/g)].map((m) => Number(m[1]));
    assert.ok(sizes.length > 0, f);
    assert.deepEqual(sizes.filter((n) => n < 13), [], f);
    assert.ok(sizes.includes(14), f);
  }
});

// 11-28 코덱스 경미 지적: 넓힌 이름 칸은 테마 목록에만, 단축키·설정 줄은 원래 너비(옆의 값이 덜 잘리게)
const nameWidths = (h, prefix) => [...new Set(h.screen().nodes.filter((n) => n.id && n.id.startsWith(prefix)).map((n) => n.kids[0].__node.width))];
test('이름 칸 너비: 테마 목록만 270, 단축키·설정 줄은 210', async () => {
  const h = await openMod();
  h.tab('themes');
  assert.deepEqual(nameWidths(h, 'sc-t-'), [270]);
  h.tab('keys');
  assert.deepEqual(nameWidths(h, 'sc-k-'), [210]);
  h.tab('settings');
  assert.deepEqual(nameWidths(h, 'sc-s-'), [210]);
});

test('만든 뒤 안내: 설정 화면에서 확인할 때 그 테마를 고르지 않아도 된다고 알려 준다', async () => {
  const h = await openMod();
  await h.runWriteCheck();
  h.tab('themes');
  h.click('sc-accent-blue');
  await h.idle();
  h.click('sc-theme-run');
  await h.idle();
  assert.match(h.screen().text, /직접 확인해 주세요\(고르지 않아도 됩니다\)/);
});

test('코덱스 지적(강조색): 허더 목록에 나타나지 않으면 적용 안내를 하지 않고, 나중에 목록에 나타나면 "안 보임" 경고를 거둔다', async () => {
  let hidden = true;
  const h = await openMod({ hideThemes: (name) => hidden && name === 'sc-teal' });
  await makeAccent(h, 'teal');
  let text = h.screen().text;
  assert.match(text, /나타나지 않았습니다/);
  assert.doesNotMatch(text, /적용하려면/);
  hidden = false;
  text = h.screen().text;
  assert.doesNotMatch(text, /나타나지 않았습니다|계속 안 보이면/);
  assert.match(text, /적용하려면/);
});

test('코덱스 지적(강조색): 이미 있는 파일도 목록에 없으면 적용 안내 대신 목록에 없다고 알린다', async () => {
  const { buildAccentTheme } = await import('../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/accent-theme.js');
  const h = await openMod({ files: { [CHECK_FILE]: trusted('0.1.18'), 'themes/sc-pink.json': buildAccentTheme(ATOM, 'pink') }, hideThemes: (name) => name === 'sc-pink' });
  h.tab('themes');
  h.click('sc-accent-pink');
  await h.idle();
  const text = h.screen().text;
  assert.match(text, /이미 만들어져 있습니다/);
  assert.doesNotMatch(text, /적용하려면/);
  assert.match(text, /테마 목록에는 아직/);
});

test('화면 실행: 점검이 거절된 경우(결과 unknown)에는 늦게 온 시작 읽기의 기록을 그대로 반영한다', async () => {
  const opening = hold();
  const h = await openMod({ settle: false, files: { [CHECK_FILE]: trusted('0.1.18') }, read: holdCheckReads({ 0: opening }) });
  await opening.arrived;
  h.state.checking = true;                 // 점검은 "검사 중"이라 거절된다(결과를 알 수 없음)
  startCheck(h);
  await until(() => h.mod.checkStep === 'done');
  assert.match(h.mod.checkResult.msg, /점검하지 않았습니다/, '전제: 점검이 실제로 실행돼 거절됨');
  assert.equal(h.mod.mode, 'unknown');
  opening.release();
  await h.idle();
  assert.equal(h.mod.mode, 'read-write');
  assert.deepEqual(h.written(), []);
});
