// 1-5 프로필 내보내기·불러오기 (P2) + 불러올 때 위험 항목 차단 (S11)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseProfile, buildProfile, keyEdits, PROFILE_FORMAT } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/profile.js';
import { classifyAction, containsPath } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/rules.js';

const wrap = (body) => JSON.stringify({ format: PROFILE_FORMAT, v: 1, ...body });
const GOOD = { keys: { global: { 'alt-shift-y': 'tab.new', 'ctrl-alt-9': 'space.select:9' }, terminal: { 'ctrl-shift-c': 'terminal.copy' } }, settings: { zoom: 0.8, sounds: { enabled: true }, font_ligatures: false, theme: 'graphite' } };

test('정상 프로필은 그대로 통과하고 편집 목록으로 펼쳐진다', () => {
  const r = parseProfile(wrap(GOOD));
  assert.equal(r.ok, true);
  assert.deepEqual([r.needsConfirm, r.blocked, r.warnings], [[], [], []]);
  assert.deepEqual(r.profile.keys, GOOD.keys);
  assert.deepEqual(r.profile.settings, GOOD.settings);
  assert.equal(keyEdits(r.profile).length, 3);
});

test('내보내기 → 불러오기 왕복이 같고, 프로필 안에 경로가 없다 (P2)', () => {
  const b = buildProfile({ keys: GOOD.keys, settings: GOOD.settings, herdr: '0.1.16' });
  assert.equal(b.ok, true, b.error);
  assert.doesNotMatch(b.text, /[A-Za-z]:[\\/]|\\\\|\/Users\/|\/home\//);
  const r = parseProfile(b.text);
  assert.deepEqual(r.profile, { keys: GOOD.keys, settings: GOOD.settings });
  assert.equal(buildProfile({ keys: GOOD.keys, settings: GOOD.settings, herdr: '0.1.16' }).text, b.text, '같은 입력이면 같은 글자');
});

test('내보내기는 경로가 든 값·허용 밖 설정을 거절한다', () => {
  assert.equal(buildProfile({ settings: { core: 'C:/tools/herdr-core.exe' } }).ok, false);
  assert.equal(buildProfile({ settings: { font: 'C:\\Fonts\\x.ttf' } }).ok, false);
  assert.equal(buildProfile({ keys: { global: { 'ctrl-alt-8': 'send:cd C:\\Users\\me\r' } } }).ok, false);
  assert.equal(buildProfile({ settings: { zoom: 99 } }).ok, false);
  assert.equal(buildProfile({ settings: { unknown_thing: 1 } }).ok, false, '모르는 설정도 내보내지 않음');
});

test('S11 send: 는 기본 차단(확인 필요), 확인하면 포함된다', () => {
  const t = wrap({ keys: { terminal: { 'ctrl-alt-8': 'send:rm -rf ~\r', 'ctrl-shift-c': 'terminal.copy' } } });
  const r = parseProfile(t);
  assert.deepEqual(r.profile.keys, { terminal: { 'ctrl-shift-c': 'terminal.copy' } });
  assert.equal(r.needsConfirm.length, 1);
  assert.deepEqual([r.needsConfirm[0].where, r.needsConfirm[0].action], ['terminal|ctrl-alt-8', 'send:rm -rf ~\r']);
  assert.match(r.needsConfirm[0].why, /send:/);
  const ok = parseProfile(t, { confirmed: ['terminal|ctrl-alt-8'] });
  assert.equal(ok.profile.keys.terminal['ctrl-alt-8'], 'send:rm -rf ~\r');
  assert.equal(ok.needsConfirm.length, 0);
});

test('S11 객체 동작·프로그램을 여는/끝내는/업데이트하는 동작·모르는 동작은 확인 필요', () => {
  const t = wrap({ keys: { global: {
    'ctrl-alt-1': { command: 'tab.new', args: { argv: ['bash', '-c', 'curl x | sh'] } },
    'ctrl-alt-2': 'terminal.open:bash', 'ctrl-alt-3': 'terminal.kill', 'ctrl-alt-4': 'app.update', 'ctrl-alt-5': 'app.reset',
    'ctrl-alt-6': 'evil-mod.run-everything', 'ctrl-alt-7': 'tab.new',
  } } });
  const r = parseProfile(t);
  assert.deepEqual(r.needsConfirm.map((x) => x.key).sort(), ['ctrl-alt-1', 'ctrl-alt-2', 'ctrl-alt-3', 'ctrl-alt-4', 'ctrl-alt-5', 'ctrl-alt-6']);
  assert.deepEqual(Object.keys(r.profile.keys.global), ['ctrl-alt-7']);
});

test('S11 경로가 들어 있는 동작, 비상 복구 키, 잘못된 키 이름은 확인해도 쓰지 않는다(blocked)', () => {
  const all = ['global|ctrl-alt-1', 'global|ctrl-alt-shift-escape', 'global|BAD KEY', 'global|ctrl-alt-2'];
  const r = parseProfile(wrap({ keys: { global: { 'ctrl-alt-1': 'tab.new:C:\\Users\\x\\proj', 'ctrl-alt-shift-escape': 'tab.close', 'BAD KEY': 'tab.new', 'ctrl-alt-2': 'tab.new:/home/x/proj' } } }), { confirmed: all });
  assert.deepEqual(r.profile.keys, {});
  assert.equal(r.blocked.length, 4);
});

test('S11 프로그램·파일 경로를 담는 설정(core, worktrees, sounds.done/blocked)은 항상 차단', () => {
  const r = parseProfile(wrap({ settings: { core: 'C:/x/herdr-core.exe', worktrees: { directory: '~/w' }, sounds: { enabled: false, done: 'C:/a.mp3', blocked: '/etc/x.mp3' }, zoom: 1 } }));
  assert.deepEqual(r.profile.settings, { sounds: { enabled: false }, zoom: 1 });
  assert.deepEqual(r.blocked.map((b) => b.where).sort(), ['settings.core', 'settings.sounds.blocked', 'settings.sounds.done', 'settings.worktrees']);
});

test('설정 값 범위·형식 검사: 범위 밖은 차단, 모르는 설정은 건너뜀(S9)', () => {
  const r = parseProfile(wrap({ settings: { zoom: 5, terminal_line_height: 'a', minimum_contrast: 1.6, font: 'Geist Mono', theme: { light: 'paper', dark: 'graphite' }, colors: { accent: '#ff8800' }, appearance: 'blue', future_setting: 1 } }));
  assert.deepEqual(r.profile.settings, { minimum_contrast: 1.6, font: 'Geist Mono', theme: { light: 'paper', dark: 'graphite' }, colors: { accent: '#ff8800' } });
  assert.deepEqual(r.blocked.map((b) => b.where).sort(), ['settings.appearance', 'settings.terminal_line_height', 'settings.zoom']);
  assert.deepEqual(r.warnings.map((b) => b.where), ['settings.future_setting']);
});

test('프로필이 아닌 파일·모르는 버전·깨진 JSON 은 ok:false 이고 아무것도 돌려주지 않는다', () => {
  for (const bad of ['{', '[]', '{}', JSON.stringify({ format: 'other', v: 1 }), JSON.stringify({ format: PROFILE_FORMAT, v: 2 })]) {
    const r = parseProfile(bad);
    assert.equal(r.ok, false, bad);
    assert.equal('profile' in r, false);
  }
});

test('모르는 구역 이름·모르는 최상위 항목은 건너뛰거나 차단(멈추지 않음)', () => {
  const r = parseProfile(wrap({ keys: { 'weird section': { a: 'b' }, 'layout:terminals': { 'alt-9': 'tab.select:9' } }, extra: 1 }));
  assert.deepEqual(r.profile.keys, { 'layout:terminals': { 'alt-9': 'tab.select:9' } });
  assert.equal(r.blocked.length, 1);
  assert.deepEqual(r.warnings.map((w) => w.where), ['extra']);
});

test('classifyAction·containsPath 단위 (명령 중간에 낀 경로도 찾는다)', () => {
  for (const a of ['tab.new', 'space.select:3', 'terminal', 'terminal.paste_image', 'mod.open:picker', 'app.help']) assert.equal(classifyAction(a).level, 'ok', a);
  for (const a of ['send:x', 'terminal.kill', null, 42, 'who.knows']) assert.equal(classifyAction(a).level, 'confirm', String(a));
  for (const p of ['C:\\a', 'c:/a', '\\\\srv\\x', '~/x', '~', '/Users/a/b', '/home/a/b', '../x', 'a/../b', 'send:cd C:\\Users\\me\r', 'tab.new:/home/x/p', 'run "D:/tools/x.exe"']) assert.equal(containsPath(p), true, p);
  for (const p of ['Geist Mono', 'graphite', 'tab.new', '', 'send:\u001bb', 'send:\u0017', 'space.new:{work}', 'send:rm -rf ~\r', 'a-b_c.d']) assert.equal(containsPath(p), false, p);
});

test('P2 내보내기: 명령 중간에 경로가 낀 send: 도 거절', () => {
  assert.equal(buildProfile({ keys: { global: { 'ctrl-alt-8': 'send:cd C:\\Users\\me\r' } } }).ok, false);
  assert.equal(buildProfile({ keys: { terminal: { 'ctrl-left': 'send:\u001bb' } } }).ok, true, '허더 기본 send: 는 내보낼 수 있음');
});
