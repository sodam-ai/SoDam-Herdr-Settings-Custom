// 1-0 보강: keys-patch.js 의 "대소문자만 다른 키 거절" 규칙 시험 (가짜 문자열만 사용, 진짜 설정 무접촉)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setEntry, removeEntry } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/keys-patch.js';

const FIXTURE = readFileSync(new URL('./fixtures/keys.current-shape.json', import.meta.url), 'utf8');

test('대문자로만 다른 키는 추가를 거절한다 (원본 무변경)', () => {
  const r = setEntry(FIXTURE, 'global', 'Ctrl-Shift-R', 'tab.new');
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'case-conflict');
  assert.equal(r.detail, 'ctrl-shift-r');
  assert.equal(r.text, undefined);
});

test('다른 구역의 같은 이름 키는 충돌로 보지 않는다 (구역 단위 검사)', () => {
  const r = setEntry(FIXTURE, 'terminal', 'Alt-1', 'terminal.copy');
  assert.equal(r.ok, true);
});

test('같은 철자의 키 값 변경은 그대로 된다 (대소문자 규칙이 정상 동작을 막지 않음)', () => {
  const r = setEntry(FIXTURE, 'global', 'alt-1', 'space.select:9');
  assert.equal(r.ok, true);
  assert.equal(removeEntry(setEntry(FIXTURE, 'global', 'alt-shift-y', 'tab.new').text, 'global', 'alt-shift-y').text, FIXTURE);
});

test('우리가 넣은 키의 대소문자 변형도 거절한다', () => {
  const a = setEntry(FIXTURE, 'global', 'alt-shift-y', 'tab.new');
  assert.equal(a.ok, true);
  const b = setEntry(a.text, 'global', 'ALT-SHIFT-Y', 'tab.close');
  assert.equal(b.ok, false);
  assert.equal(b.reason, 'case-conflict');
});

test('대소문자만 다른 키를 지우려 해도 다른 줄을 지우지 않는다', () => {
  const r = removeEntry(FIXTURE, 'global', 'Ctrl-Shift-R');
  assert.equal(r.ok, true);
  assert.equal(r.changed, false);
  assert.equal(r.text, FIXTURE);
});
