// M4(Esc·포커스) 결과: 수정 없음. 아래 테스트는 지금 동작을 고정해 두는 보호용이다(전부 통과해야 한다).
// 근거: main.js 는 cx.focus_handle() 을 루트에 track_focus 로 걸고 Esc 를 루트에서 받지만 handle.focus() 는 부르지 않는다.
//       그래도 실제 허더 0.1.20 에서 Esc 한 번에 창이 닫혔다(2026-12-06 사용자 확인) — mod.json 이 dialog 라서 허더가 닫는 것으로 보인다.
// 한계: 가짜 화면이라 "실제 허더에서 Esc 가 닫히는지"는 이 파일로 확인하지 못한다(위 사용자 확인이 근거).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openMod } from './helpers/fake-herdr-ui.mjs';

const FOOTER = 'Esc 닫기  ·  허더의 기존 설정·단축키·테마는 바꾸지 않음';   // tests/mod-check.test.mjs 가 확인하는 문구와 같다

function makeHandle() {
  const h = { calls: 0, focus() { h.calls++; }, is_focused: () => false, release: () => false };
  return h;
}
function press(ui, key) {
  const root = ui.screen().nodes.find((n) => n.id === 'sc-root');
  assert.ok(root && root.keydown, '루트에 키 처리기가 있어야 한다');
  const spy = { stopped: 0, stop_propagation() { spy.stopped++; }, notify() {} };
  root.keydown({ key }, spy);
  return spy;
}

// 2026-12-06 사용자 실제 화면 확인: 허더 0.1.20 에서 Esc 한 번에 창이 닫혔다(handle.focus() 호출 없이).
// 이유(허더 문서 gpui-kit.d.ts): overlay.kind 가 "dialog" 이면 허더가 Esc 로 닫는다. "window" 일 때만 Esc 가 모드로 간다.
// 그래서 M4 의 focus() 수정은 하지 않기로 했고, 대신 이 선언이 바뀌어 Esc 가 조용히 깨지는 일을 막는다.
test('M4-1 mod.json 의 창 종류는 dialog 다(Esc 를 허더가 닫아 주는 조건 — window 로 바꾸면 focus() 가 필요해진다)', () => {
  const mod = JSON.parse(readFileSync(new URL('../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/mod.json', import.meta.url), 'utf8'));
  assert.equal(mod.overlay && mod.overlay.kind, 'dialog');
});

test('M4-1b 포커스 핸들은 첫 렌더 전까지 focus() 를 부르지 않는다(지금 동작을 고정: 고치지 않기로 한 것)', async () => {
  const handle = makeHandle();
  const ui = await openMod({ handle });
  ui.screen(); ui.tab('keys'); ui.screen(); ui.tab('safety'); ui.screen();
  assert.equal(handle.calls, 0);
});

test('M4-2 루트가 같은 포커스 핸들을 추적한다(Esc 가 도착할 요소)', async () => {
  const handle = makeHandle();
  const ui = await openMod({ handle });
  const root = ui.screen().nodes.find((n) => n.id === 'sc-root');
  assert.equal(root.tracked, handle);
});

test('M4-3 escape 키는 오버레이를 한 번 닫고 아래 화면으로 전달하지 않는다', async () => {
  const ui = await openMod({});
  const spy = press(ui, 'escape');
  assert.deepEqual(ui.log.closed, [['overlay-1']]);
  assert.equal(spy.stopped, 1);
});

test('M4-4 다른 키(글자·enter·tab)는 닫지 않는다', async () => {
  const ui = await openMod({});
  for (const k of ['e', 's', 'c', 'enter', 'tab', 'Escape ', 'esc']) press(ui, k);
  assert.equal(ui.log.closed.length, 0);
});

test('M4-5 쓰기 점검이 진행 중일 때 Esc 는 닫기만 하고 새 쓰기를 시작하지 않는다', async () => {
  const ui = await openMod({});
  ui.click('sc-tab-safety'); ui.click('sc-check-ask'); ui.click('sc-check-run');   // 실행 중으로 만든다(끝날 때까지 기다리지 않음)
  const before = ui.fs.calls.length;
  press(ui, 'escape');
  assert.equal(ui.fs.calls.length, before, 'Esc 자체가 쓰기를 부르면 안 된다');
  assert.equal(ui.log.closed.length, 1);
  await ui.idle();
});

test('M4-6 아래쪽 안내 문구 "Esc 닫기"는 모든 탭에서 그대로다(화면에서 사실이어야 하는 문구)', async () => {
  const ui = await openMod({});
  for (const id of ['overview', 'keys', 'settings', 'themes', 'safety']) {
    ui.tab(id);
    assert.ok(ui.screen().text.includes(FOOTER), `${id} 탭에 안내 문구가 있어야 한다`);
  }
});
