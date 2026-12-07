// 쓰기 공용 잠금 · "쓰기 직전 점검 기록 재확인" · "허더 응답 확인 수단 없는 설정 저장 거절"
// 진짜 설정 폴더는 쓰지 않는다(가짜 파일 시스템).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planThemeCopy, applyThemeCopy, THEME_COPY, themeRel } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/theme-copy.js';
import { performWriteCheck } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/write-check.js';
import { safeWrite } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/safe-write.js';
import { makeFs } from './helpers/fake-fs.mjs';

const V = '0.1.18';
const ATOM = readFileSync(new URL('./fixtures/atom-one-dark.json', import.meta.url), 'utf8');
const OPEN = () => ({ ok: true });
const COPY = themeRel(THEME_COPY.name);
const CHECK_FILE = 'customizer-selftest.tmp';
const planFor = (fs) => planThemeCopy({ sourceText: fs.get(themeRel(THEME_COPY.source)), targetText: fs.get(COPY), existingNames: [] }).preview;
const themeArgs = (fs, over = {}) => { const preview = planFor(fs); return { io: fs.io, home: fs.home, preview, confirmedId: preview.id, gate: OPEN, herdrVersion: V, ...over }; };
const checkArgs = (fs, over = {}) => ({ io: fs.io, home: fs.home, version: V, now: 't', isChecking: () => false, ...over });
const trustedFs = async () => {
  const fs = makeFs({ [themeRel(THEME_COPY.source)]: ATOM });
  assert.equal((await performWriteCheck(checkArgs(fs))).passed, true);
  return fs;
};
// 읽기를 붙잡아 두는 io: release() 전까지 모든 읽기가 멈춘다.
const slow = (fs) => {
  let release;
  const wait = new Promise((resolve) => { release = resolve; });
  return { release, io: { read: async (p) => { await wait; return fs.io.read(p); }, write: fs.io.write } };
};

test('점검 기록이 지금 통과 상태가 아니면 테마를 만들지 않는다(호출하는 쪽 관문이 허용해도)', async () => {
  const cases = [
    ['기록 없음', (fs) => fs.store.delete(`${fs.home}/${CHECK_FILE}`), {}],
    ['남의 내용', (fs) => fs.set(CHECK_FILE, '메모'), {}],
    ['다른 허더 버전', () => {}, { herdrVersion: '9.9.9' }],
    ['허더 버전을 안 넘김', () => {}, { herdrVersion: undefined }],
  ];
  for (const [label, damage, over] of cases) {
    const fs = await trustedFs();
    damage(fs);
    const before = fs.calls.length;
    const r = await applyThemeCopy(themeArgs(fs, over));
    assert.deepEqual([r.ok, r.stage], [false, 'no-trust'], label);
    assert.equal(fs.calls.length, before, label);
    assert.equal(fs.has(COPY), false, label);
  }
});

test('S10: 확인 번호가 틀리거나 관문이 막으면 점검 기록을 포함해 아무 파일도 읽지 않는다(코덱스 지적)', async () => {
  for (const [stage, over] of [['not-confirmed', { confirmedId: 'wrong' }], ['not-confirmed', { confirmedId: undefined }], ['gate', { gate: () => ({ ok: false, why: '검사 중' }) }]]) {
    const fs = await trustedFs();
    const args = themeArgs(fs, over);
    let reads = 0;
    const r = await applyThemeCopy({ ...args, io: { read: async (p) => { reads++; return fs.io.read(p); }, write: fs.io.write } });
    assert.deepEqual([r.ok, r.stage], [false, stage]);
    assert.equal(reads, 0, stage);
  }
});

test('잠금 때문에 거절할 때는 풀리지 않을 경우의 복구 방법(허더 다시 켜기)을 알려 준다', async () => {
  const fs = await trustedFs();
  const held = slow(fs);
  const checking = performWriteCheck(checkArgs(fs, { io: held.io }));
  try {
    const a = await applyThemeCopy(themeArgs(fs));
    const b = await performWriteCheck(checkArgs(fs));
    for (const r of [a, b]) assert.match(r.msg, /허더를 다시 켜/);
  } finally {
    held.release();      // 단언이 실패해도 잠금을 남기지 않는다(다음 시험으로 번지지 않게)
    await checking;
  }
});

test('점검이 진행 중이면 테마 만들기를 거절하고, 점검이 끝나면 다시 된다', async () => {
  const fs = await trustedFs();
  const args = themeArgs(fs);
  const held = slow(fs);
  const checking = performWriteCheck(checkArgs(fs, { io: held.io }));
  const r = await applyThemeCopy(args);
  assert.deepEqual([r.ok, r.stage], [false, 'busy']);
  assert.equal(fs.has(COPY), false);
  held.release();
  await checking;
  assert.equal((await applyThemeCopy(args)).ok, true);
});

test('테마를 만드는 중이면 점검을 거절한다(점검 파일 쓰기 0회)', async () => {
  const fs = await trustedFs();
  const held = slow(fs);
  const making = applyThemeCopy(themeArgs(fs, { io: held.io }));
  const before = fs.calls.length;
  const r = await performWriteCheck(checkArgs(fs));
  assert.equal(r.passed, false);
  assert.match(r.msg, /점검하지 않았습니다/);
  assert.equal(fs.calls.length, before);
  held.release();
  assert.equal((await making).ok, true);
});

test('도중에 오류가 나도 잠금은 풀린다', async () => {
  const fs = await trustedFs();
  const broken = { read: async () => { throw new Error('read fail'); }, write: fs.io.write };
  assert.equal((await applyThemeCopy(themeArgs(fs, { io: broken }))).ok, false);
  await performWriteCheck(checkArgs(fs, { io: broken }));
  assert.equal((await applyThemeCopy(themeArgs(fs))).ok, true);
});

test('settings.json·keys.json 은 허더 응답 확인 수단(verdict) 없이는 쓰지 않는다(백업도 만들지 않음)', async () => {
  for (const rel of ['settings.json', 'keys.json']) {
    const fs = makeFs({ [rel]: '{"a":1}' });
    const r = await safeWrite({ io: fs.io, home: fs.home, rel, expected: '{"a":1}', newText: '{"a":2}' });
    assert.deepEqual([r.ok, r.stage], [false, 'no-verdict'], rel);
    assert.equal(fs.calls.length, 0, rel);
    assert.equal(fs.get(rel), '{"a":1}');
  }
});
