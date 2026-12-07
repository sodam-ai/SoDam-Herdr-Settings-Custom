// 1-6 읽기 전용 화면의 계산 부분
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { settingRows, keyGroups, keyTotals, themeRows, safetySummary, keyLabel, formatValue, ALLOWED_WRITES } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/view-model.js';
import { serializeOwned, recordEntry, emptyOwned } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/owned.js';

// 진짜 keys.json 현재 모양을 허더의 keys() 모양({section, keys, action})으로 펼친다
const FIX = JSON.parse(readFileSync(new URL('./fixtures/keys.current-shape.json', import.meta.url), 'utf8'));
const BINDINGS = Object.entries(FIX).flatMap(([section, o]) => Object.entries(o).map(([keys, action]) => ({ section, keys, action })));

test('keyLabel·formatValue', () => {
  assert.equal(keyLabel('ctrl-shift-r'), 'Ctrl+Shift+R');
  assert.equal(keyLabel('ctrl-+'), 'Ctrl++');
  assert.deepEqual([true, false, null, 0.8, 'x', { a: 1 }].map(formatValue), ['켜짐', '꺼짐', '(없음)', '0.8', 'x', '{"a":1}']);
});

test('keyLabel: 키 자리의 - + = , 는 그 글자 그대로 표시한다(ctrl-- 가 Ctrl++ 로 나오던 오류)', () => {
  assert.equal(keyLabel('ctrl--'), 'Ctrl+-');
  assert.equal(keyLabel('ctrl-+'), 'Ctrl++');
  assert.equal(keyLabel('ctrl-='), 'Ctrl+=');
  assert.equal(keyLabel('ctrl-,'), 'Ctrl+,');
  assert.equal(keyLabel('ctrl-shift--'), 'Ctrl+Shift+-');   // 수식키가 둘 이상이어도 마지막 - 는 키 글자
  assert.equal(keyLabel('-'), '-');                          // 수식키 없이 - 하나만
  assert.equal(keyLabel('ctrl-shift-r'), 'Ctrl+Shift+R');    // 기존 모양은 그대로
});

test('keyLabel 은 원본 키 문자열을 바꾸지 않고, 단축키 목록의 keys·입력도 그대로다', () => {
  const raw = ['ctrl--', 'ctrl-+', 'ctrl-=', 'ctrl-,'];
  const bindings = Object.freeze(raw.map((keys) => Object.freeze({ section: 'global', keys, action: 'zoom.reset' })));
  const before = JSON.stringify(bindings);
  const rows = keyGroups(bindings)[0].rows;
  assert.deepEqual(rows.map((r) => r.keys), raw, '행의 원본 keys 는 그대로');
  assert.deepEqual(rows.map((r) => r.label), ['Ctrl+-', 'Ctrl++', 'Ctrl+=', 'Ctrl+,']);
  assert.equal(JSON.stringify(bindings), before, '입력 목록이 바뀌지 않음');
  // 검색은 원본 글자(ctrl--)로도, 표시 글자(ctrl+-)로도 찾힌다
  assert.equal(keyGroups(bindings, { query: 'ctrl--' })[0].rows.length, 1);
  assert.equal(keyGroups(bindings, { query: 'ctrl+-' })[0].rows.length, 1);
});

test('설정: 아는 항목은 한국어 이름·정해진 순서로, 위험한 항목(core 등)은 보여 주지 않고 모르는 건 개수만', () => {
  const r = settingRows({ zoom: 0.8, sounds: { enabled: true, done: 'C:/a.mp3' }, font_ligatures: false, core: 'C:/x.exe', worktrees: { directory: '~/w' }, future_a: 1, future_b: 2 });
  assert.deepEqual(r.rows.map((x) => [x.label, x.value]), [['확대 배율', '0.8'], ['알림 소리', '켜짐'], ['글꼴 합자(ligature)', '꺼짐']]);
  assert.equal(r.other, 2);
  assert.deepEqual(settingRows(null), { rows: [], other: 0 });
});

test('단축키: 구역별로 묶고 세션키퍼·오케스트레이션 줄은 sibling 꼬리표', () => {
  const g = keyGroups(BINDINGS);
  assert.deepEqual(g.map((x) => x.section), ['global', 'terminal']);
  const byKey = Object.fromEntries(g.flatMap((x) => x.rows).map((r) => [r.keys, r]));
  assert.equal(byKey['ctrl-shift-r'].tag, 'sibling');
  assert.match(byKey['ctrl-shift-r'].tagText, /세션키퍼/);
  assert.match(byKey['ctrl-shift-m'].tagText, /오케스트레이션/);
  assert.equal(byKey['ctrl-shift-k'].tag, 'sibling', '다른 모드 열기 줄도 다른 도구 몫');
  assert.equal(byKey['ctrl-backspace'].tag, 'confirm', 'send: 는 주의 표시');
  assert.equal(byKey['ctrl-shift-t'].tag, '');
  assert.equal(g.flatMap((x) => x.rows).length, BINDINGS.length);
});

test('단축키: 검색은 키 이름·동작 어느 쪽으로도, 소유 항목은 mine 꼬리표', () => {
  assert.deepEqual(keyGroups(BINDINGS, { query: 'tab.new' }).flatMap((x) => x.rows.map((r) => r.keys)).sort(), ['ctrl-shift-t']);
  for (const q of ['ctrl+shift+r', 'Ctrl+Shift+R', 'ctrl-shift-r']) {                       // 화면 글자(Ctrl+Shift+R)로도, 파일 글자(ctrl-shift-r)로도 찾아진다
    assert.deepEqual(keyGroups(BINDINGS, { query: q }).flatMap((x) => x.rows.map((r) => r.keys)), ['ctrl-shift-r'], q);
  }
  const g = keyGroups(BINDINGS, { ownedRefs: ['global|ctrl-shift-t'] });
  assert.equal(g[0].rows.find((r) => r.keys === 'ctrl-shift-t').tag, 'mine');
});

test('단축키: 객체 형태 동작도 깨지지 않고 주의 표시', () => {
  const g = keyGroups([{ section: 'global', keys: 'ctrl-alt-1', action: { command: 'tab.new', args: { argv: ['x'] } } }]);
  assert.equal(g[0].rows[0].tag, 'confirm');
  assert.match(g[0].rows[0].action, /tab\.new/);
  assert.deepEqual(keyGroups(null), []);
  assert.deepEqual(keyTotals(BINDINGS), { total: BINDINGS.length, sections: 2 });
});

test('테마: 현재 테마 표시(문자열 / {light,dark})', () => {
  const themes = [{ name: 'paper', light: true, colors: { accent: '#111' } }, { name: 'graphite', light: false, colors: {} }];
  assert.deepEqual(themeRows(themes, 'graphite', true).map((t) => t.current), [false, true]);
  assert.deepEqual(themeRows(themes, { light: 'paper', dark: 'graphite' }, false).map((t) => t.current), [true, false]);
  assert.deepEqual(themeRows(themes, { light: 'paper', dark: 'graphite' }, true).map((t) => t.current), [false, true]);
  assert.deepEqual(themeRows(undefined, 'x', false), []);
});

test('2-0a 테마 목록: 이 도구가 만든 것(customizer- 로 시작)을 따로 표시한다(소유 목록 없이도 이름으로 알아봄)', () => {
  const themes = [{ name: 'graphite', light: false }, { name: 'customizer-atom-one-dark-copy', light: false }, { name: 'my-customizer-x', light: false }, { name: 'Customizer-up', light: false }];
  assert.deepEqual(themeRows(themes, 'graphite', true).map((t) => t.mine), [false, true, false, false]);
  assert.deepEqual(themeRows([{ name: 5 }, {}], 'x', false).map((t) => t.mine), [false, false], '이름이 이상해도 깨지지 않음');
});

test('안전 요약: 소유 목록 파일이 없으면 0개, 있으면 목록·키 참조, 깨졌으면 오류 문구', () => {
  assert.deepEqual([safetySummary({ ownedText: null }).owned.length, safetySummary({ ownedText: null }).ownedOk], [0, true]);
  const o = recordEntry(emptyOwned(), { file: 'keys.json', section: 'global', key: 'alt-shift-y', action: 'added', value: 'tab.new' });
  const s = safetySummary({ ownedText: serializeOwned(o), selftestMode: 'read-write', herdrVersion: '0.1.16' });
  assert.deepEqual(s.ownedRefs, ['global|alt-shift-y']);
  assert.match(s.owned[0].text, /Alt\+Shift\+Y/);
  assert.match(s.checkText, /통과 기록이 있습니다/);
  const bad = safetySummary({ ownedText: '{broken', selftestMode: 'unknown', herdrVersion: '0.1.16' });
  assert.equal(bad.ownedOk, false);
  assert.match(bad.ownedError, /JSON/);
  assert.match(bad.checkText, /기록이 없습니다/);
});

test('B-1 숫자 표시: 허더가 저장한 부동소수 오차(0.8999999761581421)는 0.9 로 보여 준다(표시만, 원본 값은 그대로)', () => {
  assert.equal(formatValue(0.8999999761581421), '0.9');
  assert.equal(formatValue(1.1), '1.1');
  assert.equal(formatValue(0.30000000000000004), '0.3');
  assert.equal(formatValue(14), '14');
  assert.equal(formatValue(1), '1');
  assert.equal(formatValue(0.00001), '0.00001');
  assert.equal(formatValue(-0.5), '-0.5');
  const src = { zoom: 0.8999999761581421 };
  const r = settingRows(src);
  assert.equal(r.rows.find((x) => x.name === 'zoom').value, '0.9');
  assert.equal(src.zoom, 0.8999999761581421, '입력 객체는 바뀌지 않음');
});

test('B-2 안전 탭: 이 도구가 실제로 쓰는 점검 파일(customizer-selftest.tmp)이 "쓸 수 있는 곳"에 빠짐없이 나온다', () => {
  assert.ok(ALLOWED_WRITES.some((x) => /customizer-selftest\.tmp/.test(x)), ALLOWED_WRITES.join(' | '));
  assert.ok(ALLOWED_WRITES.every((x) => !/layouts|programs\.json/.test(x)), '허더 기본 파일이 쓸 수 있는 곳에 들어가면 안 됨');
});

test('C-0 점검 문구: 통과 / 기록 없음 / 점검 실패(읽기 전용)를 구분해서 보여 준다', () => {
  assert.match(safetySummary({ selftestMode: 'read-write', herdrVersion: '0.1.16' }).checkText, /통과 기록이 있습니다/);
  assert.match(safetySummary({ selftestMode: 'unknown' }).checkText, /기록이 없습니다/);
  const failed = safetySummary({ selftestMode: 'read-only' }).checkText;
  assert.match(failed, /실패/);
  assert.match(failed, /읽기 전용/);
  assert.doesNotMatch(failed, /통과 기록이 있습니다|기록이 없습니다/);
});

test('점검 문구: 허더가 업데이트돼 다시 점검해야 하면 이전·현재 버전과 이유를 보여 준다', () => {
  const t = safetySummary({ selftestMode: 'unknown', herdrVersion: '0.1.18', recordVersion: '0.1.16' }).checkText;
  assert.match(t, /0\.1\.16/);
  assert.match(t, /0\.1\.18/);
  assert.match(t, /업데이트/);
  assert.match(t, /점검을 다시 해야/);
  assert.match(safetySummary({ selftestMode: 'unknown', herdrVersion: '0.1.18' }).checkText, /기록이 없습니다/, '기록이 없으면 기존 문구');
  assert.match(safetySummary({ selftestMode: 'unknown', herdrVersion: '0.1.18', recordVersion: '0.1.18' }).checkText, /기록이 없습니다/, '같은 버전이면 업데이트 문구를 쓰지 않음');
  assert.match(safetySummary({ selftestMode: 'read-write', herdrVersion: '0.1.18', recordVersion: '0.1.16' }).checkText, /통과 기록이 있습니다/, '통과 상태가 우선');
});

test('읽기 전용: 이 파일에는 쓰기 코드가 없다', () => {
  const src = readFileSync(new URL('../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/view-model.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /writeTextFile|\.write\(|safeWrite|exec\(/);
});
