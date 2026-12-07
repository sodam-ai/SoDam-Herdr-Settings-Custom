// 보안: JavaScript 객체가 원래 가진 이름(constructor·toString·__proto__ …)이 허용 목록 항목으로 오인되면 안 된다.
// 그리고 비상 복구 키는 적는 순서·별칭이 달라도 프로필로 바꿀 수 없어야 한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseProfile } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/profile.js';
import { settingRows, keyGroups } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/view-model.js';
import { diffKeys } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/preview.js';

const NAMES = ['__proto__', 'constructor', 'toString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf', '__defineGetter__'];
const profile = (body) => `{"format":"sodam-herdr-customizer-profile","v":1,${body}}`;   // 글자로 만든다: 객체로 만들면 __proto__ 가 사라진다

test('프로필: 내장 이름의 설정은 멈추지도 통과하지도 않고 "모르는 설정"으로 건너뛴다', () => {
  for (const n of NAMES) {
    const r = parseProfile(profile(`"settings":{"zoom":1,"${n}":{"evil":"x"}}`));
    assert.equal(r.ok, true, n);
    assert.deepEqual(r.profile.settings, { zoom: 1 }, n);
    assert.equal(Object.getPrototypeOf(r.profile.settings), Object.prototype, n);
    assert.deepEqual(r.warnings.map((w) => w.where), [`settings.${n}`], n);
  }
});

test('설정 탭: 내장 이름은 아는 설정으로 표시하지 않는다', () => {
  const r = settingRows(JSON.parse(`{"zoom":1,${NAMES.map((n) => `"${n}":1`).join(',')}}`));
  assert.deepEqual(r.rows.map((x) => x.name), ['zoom']);
  for (const x of r.rows) assert.equal(typeof x.label, 'string');
  assert.equal(r.other, NAMES.length);
});

test('단축키 탭: 내장 이름의 동작은 다른 도구가 연결했다고 표시하지 않는다', () => {
  const rows = keyGroups(NAMES.map((n, i) => ({ section: 'global', keys: `ctrl-${i}`, action: n }))).flatMap((g) => g.rows);
  assert.equal(rows.length, NAMES.length);
  for (const r of rows) {
    assert.notEqual(r.tag, 'sibling', r.action);
    assert.doesNotMatch(String(r.tagText), /object|function/i, r.action);
  }
});

test('변경 미리보기: 내장 이름의 새 키·새 구역도 빠짐없이 보여 준다', () => {
  const before = '{"global":{"ctrl-a":"tab.new"}}';
  for (const n of NAMES.filter((x) => x !== '__proto__')) {
    const key = diffKeys(before, `{"global":{"ctrl-a":"tab.new","${n}":"send:x"}}`);
    assert.deepEqual(key.map((c) => [c.section, c.key, c.kind]), [['global', n, 'added']], n);
    const section = diffKeys(before, `{"global":{"ctrl-a":"tab.new"},"${n}":{"ctrl-b":"send:x"}}`);
    assert.deepEqual(section.map((c) => [c.section, c.key, c.kind]), [[n, 'ctrl-b', 'added']], n);
  }
});

test('프로필: 비상 복구 키는 순서·구분 글자·별칭이 달라도 막고, 다른 키 조합은 그대로 받는다', () => {
  for (const key of ['ctrl-alt-shift-escape', 'shift-alt-ctrl-escape', 'alt-ctrl-shift-escape', 'ctrl-alt-shift-esc', 'ctrl+alt+shift+escape']) {
    const r = parseProfile(profile(`"keys":{"global":{"${key}":"tab.new"}}`));
    assert.deepEqual(r.profile.keys, {}, key);
    assert.equal(r.blocked.length, 1, key);
  }
  for (const key of ['ctrl-shift-escape', 'ctrl-alt-escape', 'ctrl-alt-shift-e', 'ctrl-alt-shift-t']) {
    const r = parseProfile(profile(`"keys":{"global":{"${key}":"tab.new"}}`));
    assert.deepEqual(r.profile.keys, { global: { [key]: 'tab.new' } }, key);
  }
});
