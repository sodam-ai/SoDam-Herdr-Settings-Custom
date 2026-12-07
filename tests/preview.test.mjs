// S10 적용 전 미리보기·확인 — 가짜 파일 시스템에서만 시험한다(진짜 설정 무접촉)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { previewEdits, previewText, applyPreview, diffKeys } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/preview.js';
import { setEntry } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/keys-patch.js';
import { emptyOwned, recordEntry, planRevert } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/owned.js';
import { makeFs, herdrLike } from './helpers/fake-fs.mjs';

const KEYS = readFileSync(new URL('./fixtures/keys.current-shape.json', import.meta.url), 'utf8');   // 진짜 keys.json 의 현재 모양(CRLF)
const ADD = { section: 'global', key: 'alt-shift-y', value: 'tab.new' };
const REP = { section: 'terminal', key: 'ctrl-left', value: 'send:\u001bB' };

// 읽기·쓰기 횟수를 센다(확인 전에는 둘 다 0 이어야 한다)
function counting(fs) {
  const n = { reads: 0, writes: 0 };
  const { read, write } = fs.io;
  fs.io.read = async (p) => { n.reads++; return read(p); };
  fs.io.write = async (p, t, e) => { n.writes++; return write(p, t, e); };
  return n;
}

test('previewEdits: 쓰지 않고 "무엇이 바뀌는지"만 계산한다', () => {
  const p = previewEdits(KEYS, [ADD, REP]);
  assert.equal(p.ok, true);
  assert.equal(p.rel, 'keys.json');
  assert.equal(p.expected, KEYS);
  assert.deepEqual(p.changes, [
    { section: 'global', key: 'alt-shift-y', kind: 'added', before: null, after: 'tab.new' },
    { section: 'terminal', key: 'ctrl-left', kind: 'changed', before: 'send:\u001bb', after: 'send:\u001bB' },
  ]);
  assert.equal(p.newText, setEntry(setEntry(KEYS, ADD.section, ADD.key, ADD.value).text, REP.section, REP.key, REP.value).text);
  assert.deepEqual(p.rejected, []);
});

test('다른 도구가 연결한 mod.open 줄을 바꾸려는 편집은 거절 목록으로 빠지고 줄은 그대로', () => {
  const p = previewEdits(KEYS, [{ section: 'global', key: 'ctrl-shift-r', value: 'tab.new' }, ADD]);
  assert.equal(p.rejected.length, 1);
  assert.equal(p.rejected[0].key, 'ctrl-shift-r');
  assert.match(p.rejected[0].reason, /mod\.open/);
  assert.deepEqual(p.changes.map((c) => c.key), ['alt-shift-y']);
  assert.match(p.newText, /"ctrl-shift-r": "mod\.open:session-keeper"/);
});

test('대소문자 충돌·모르는 모양은 이유와 함께 거절한다', () => {
  const a = previewEdits(KEYS, [{ section: 'global', key: 'Ctrl-Shift-T', value: 'tab.close' }]);
  assert.equal(a.rejected[0].reason, 'case-conflict');
  assert.deepEqual(a.changes, []);
  const b = previewEdits('{"global":{"a":"b"}}', [ADD]);
  assert.equal(b.rejected[0].reason, 'unsupported-layout');
});

test('diffKeys: 추가·삭제·변경을 구역별로 계산하고, 읽을 수 없으면 null', () => {
  assert.deepEqual(diffKeys('{"global":{"a":"1","b":"2"}}', '{"global":{"a":"9","c":"3"}}'), [
    { section: 'global', key: 'a', kind: 'changed', before: '1', after: '9' },
    { section: 'global', key: 'b', kind: 'removed', before: '2', after: null },
    { section: 'global', key: 'c', kind: 'added', before: null, after: '3' },
  ]);
  assert.equal(diffKeys('{', '{}'), null);
});

test('id: 같은 입력이면 같고, 내용이 다르면 달라진다', () => {
  const a = previewEdits(KEYS, [ADD]);
  assert.equal(previewEdits(KEYS, [ADD]).id, a.id);
  assert.notEqual(previewEdits(KEYS, [REP]).id, a.id);
  assert.notEqual(previewEdits(KEYS + ' ', [ADD]).id, a.id, '원본이 달라도 달라진다');
  assert.match(a.id, /^[0-9a-f]{8,}$/);
});

test('applyPreview: 확인(id)이 없거나 틀리면 파일을 읽지도 쓰지도 않는다', async () => {
  const fs = makeFs({ 'keys.json': KEYS });
  const n = counting(fs);
  const p = previewEdits(KEYS, [ADD]);
  for (const confirmedId of [undefined, null, '', 'deadbeef', p.id.toUpperCase() + 'x']) {
    const r = await applyPreview({ io: fs.io, home: fs.home, verdict: (p0) => fs.io.read(p0), preview: p, confirmedId });
    assert.deepEqual([r.ok, r.stage], [false, 'not-confirmed'], String(confirmedId));
  }
  assert.deepEqual(n, { reads: 0, writes: 0 });
  assert.equal(fs.get('keys.json'), KEYS);
});

test('applyPreview: 확인하면 미리보기와 똑같은 글자가 쓰이고 원본 백업이 남는다', async () => {
  const fs = makeFs({ 'keys.json': KEYS });
  herdrLike(fs);
  const p = previewEdits(KEYS, [ADD, REP]);
  const r = await applyPreview({ io: fs.io, home: fs.home, verdict: (p0) => fs.io.read(p0), preview: p, confirmedId: p.id });
  assert.deepEqual([r.ok, r.changed, r.stage], [true, true, 'done']);
  assert.equal(fs.get('keys.json'), p.newText);
  assert.equal(fs.get('keys.json.bak-customizer-original'), KEYS);
});

test('미리보기 뒤에 파일이 바뀌었으면 확인해도 쓰지 않는다 (stale)', async () => {
  const fs = makeFs({ 'keys.json': KEYS });
  const p = previewEdits(KEYS, [ADD]);
  const theirs = KEYS.replace('"alt-1"', '"alt-0"');
  assert.notEqual(theirs, KEYS);
  fs.set('keys.json', theirs);                                // 미리보기를 본 사이에 허더·다른 도구가 고침
  const r = await applyPreview({ io: fs.io, home: fs.home, verdict: (p0) => fs.io.read(p0), preview: p, confirmedId: p.id });
  assert.deepEqual([r.ok, r.stage], [false, 'stale']);
  assert.equal(fs.get('keys.json'), theirs);
  assert.equal(fs.calls.length, 0);
});

test('바뀔 것이 없는 미리보기·적용할 수 없는 미리보기는 확인해도 쓰지 않는다', async () => {
  const fs = makeFs({ 'keys.json': KEYS });
  const same = previewEdits(KEYS, [{ section: 'global', key: 'ctrl-shift-t', value: 'tab.new' }]);   // 이미 그 값
  assert.deepEqual(same.changes, []);
  assert.deepEqual((await applyPreview({ io: fs.io, home: fs.home, verdict: (p0) => fs.io.read(p0), preview: same, confirmedId: same.id })).stage, 'nothing');
  const bad = previewEdits('{', [ADD]);
  assert.equal(bad.ok, false);
  assert.equal((await applyPreview({ io: fs.io, home: fs.home, verdict: (p0) => fs.io.read(p0), preview: bad, confirmedId: bad.id })).stage, 'nothing');
  assert.equal(fs.calls.length, 0);
});

test('gate 가 막으면(검사 중·읽기 전용) 확인해도 쓰지 않는다', async () => {
  const fs = makeFs({ 'keys.json': KEYS });
  const p = previewEdits(KEYS, [ADD]);
  const r = await applyPreview({ io: fs.io, home: fs.home, verdict: (p0) => fs.io.read(p0), preview: p, confirmedId: p.id, gate: () => ({ ok: false, why: '검사 중' }) });
  assert.deepEqual([r.ok, r.stage], [false, 'gate']);
  assert.equal(fs.calls.length, 0);
});

test('되돌리기(planRevert 결과)도 같은 미리보기·확인을 거친다 → 원본과 바이트 동일', async () => {
  const added = setEntry(KEYS, ADD.section, ADD.key, ADD.value).text;
  const owned = recordEntry(emptyOwned(), { file: 'keys.json', ...ADD, action: 'added' });
  const plan = planRevert(owned, { 'keys.json': added });
  const p = previewText('keys.json', added, plan.texts['keys.json']);
  assert.deepEqual(p.changes, [{ section: 'global', key: 'alt-shift-y', kind: 'removed', before: 'tab.new', after: null }]);
  const fs = makeFs({ 'keys.json': added });
  herdrLike(fs);
  assert.equal((await applyPreview({ io: fs.io, home: fs.home, verdict: (p0) => fs.io.read(p0), preview: p, confirmedId: 'no' })).stage, 'not-confirmed');
  assert.equal((await applyPreview({ io: fs.io, home: fs.home, verdict: (p0) => fs.io.read(p0), preview: p, confirmedId: p.id })).ok, true);
  assert.equal(fs.get('keys.json'), KEYS);
});

test('preview.js 는 파일에 직접 쓰지 않는다(안전 쓰기만 거친다)', () => {
  const src = readFileSync(new URL('../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/preview.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(src, /writeTextFile|\.write\(/);
  assert.match(src, /safeWrite/);
});
