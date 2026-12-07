// 1-3 백업 → 쓰기 → 검증 → 원복 (S3·S4·S5) — 가짜 파일 시스템에서만 시험한다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeWrite } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/safe-write.js';
import { makeFs, herdrLike } from './helpers/fake-fs.mjs';

const SETTINGS = '{\r\n  "zoom": 0.8,\r\n  "sounds": {\r\n    "enabled": true\r\n  }\r\n}\r\n';
const NEXT = '{\r\n  "zoom": 1.2,\r\n  "sounds": {\r\n    "enabled": true\r\n  }\r\n}\r\n';
// 준비 조건: settings·keys 저장에는 허더 응답 확인 함수가 필요하다. 가짜 허더는 쓰는 즉시 오류 파일을 만들므로 그 자리에서 한 번 읽는다.
const NOW = (fs) => (p) => fs.io.read(p);
const run = (fs, over = {}) => safeWrite({ io: fs.io, home: fs.home, rel: 'settings.json', expected: SETTINGS, newText: NEXT, verdict: NOW(fs), ...over });
const mutating = (fs) => fs.calls.length; // 호출 수(쓰기 시도 수)

test('정상: 백업(원본+순환 1칸) → 쓰기 → 검증, 성공', async () => {
  const fs = makeFs({ 'settings.json': SETTINGS });
  const r = await run(fs);
  assert.deepEqual([r.ok, r.changed, r.stage], [true, true, 'done']);
  assert.equal(fs.get('settings.json'), NEXT);
  assert.equal(fs.get('settings.json.bak-customizer-original'), SETTINGS);
  assert.equal(fs.get('settings.json.bak-customizer-1'), SETTINGS);
});

test('원본 백업(original)은 처음 한 번만 만들고 이후 덮어쓰지 않는다. 순환 칸은 덮어쓴다', async () => {
  const fs = makeFs({ 'settings.json': SETTINGS });
  await run(fs);
  const third = '{"zoom": 2}\r\n';
  const r = await safeWrite({ io: fs.io, home: fs.home, rel: 'settings.json', expected: NEXT, newText: third, slot: 1, verdict: NOW(fs) });
  assert.equal(r.ok, true);
  assert.equal(fs.get('settings.json.bak-customizer-original'), SETTINGS, '원본 그대로');
  assert.equal(fs.get('settings.json.bak-customizer-1'), NEXT, '순환 칸은 직전 내용으로 교체');
});

test('같은 내용이면 아무것도 쓰지 않는다 (noop)', async () => {
  const fs = makeFs({ 'settings.json': SETTINGS });
  const r = await run(fs, { newText: SETTINGS });
  assert.deepEqual([r.ok, r.changed, r.stage], [true, false, 'noop']);
  assert.equal(mutating(fs), 0);
});

test('S4·S5: gate 가 막으면 읽지도 쓰지도 않는다', async () => {
  const fs = makeFs({ 'settings.json': SETTINGS });
  const r = await run(fs, { gate: () => ({ ok: false, why: '검사 중' }) });
  assert.deepEqual([r.ok, r.stage], [false, 'gate']);
  assert.match(r.msg, /검사 중/);
  assert.equal(mutating(fs), 0);
  assert.equal(fs.get('settings.json'), SETTINGS);
});

test('S4·S5: 처음에는 허용됐어도 쓰기 직전에 gate 가 막으면 대상 파일에 쓰지 않는다(읽는 사이 상태가 바뀐 경우)', async () => {
  for (const [rel, files, expected, newText] of [
    ['settings.json', { 'settings.json': SETTINGS }, SETTINGS, NEXT],
    ['themes/customizer-x.json', {}, null, '{}\n'],
  ]) {
    const fs = makeFs(files);
    let calls = 0;
    const gate = () => (++calls === 1 ? { ok: true } : { ok: false, why: '그 사이 점검이 시작됨' });
    const r = await safeWrite({ io: fs.io, home: fs.home, rel, expected, newText, gate, verdict: NOW(fs) });
    assert.deepEqual([r.ok, r.changed, r.stage], [false, false, 'gate'], rel);
    assert.match(r.msg, /점검이 시작됨/);
    assert.equal(fs.writes(rel).length, 0, rel);
    assert.equal(fs.get(rel), expected, rel);
  }
});

test('S1·S2: 허용 목록 밖 경로는 쓰기 시도 0회', async () => {
  const fs = makeFs({ 'layouts/main.json': '{}', 'programs.json': '{}' });
  for (const rel of ['layouts/main.json', 'programs.json', 'mods/x/main.js', '../x.json', 'keys.json.bak-customizer-1', 'themes/../layouts/main.json']) {
    const r = await safeWrite({ io: fs.io, home: fs.home, rel, expected: '{}', newText: '{"a":1}' });
    assert.deepEqual([r.ok, r.stage], [false, 'path'], rel);
  }
  assert.equal(mutating(fs), 0);
  assert.equal(fs.get('layouts/main.json'), '{}');
});

test('깨진 JSON 은 쓰기 전에 거절 — 파일·백업 모두 그대로', async () => {
  const fs = makeFs({ 'settings.json': SETTINGS });
  const r = await run(fs, { newText: '{ "zoom": ' });
  assert.deepEqual([r.ok, r.stage], [false, 'invalid']);
  assert.equal(mutating(fs), 0);
});

test('증거 (b) 미리보기 뒤에 파일이 바뀌어 있으면 거절', async () => {
  const fs = makeFs({ 'settings.json': SETTINGS.replace('0.8', '0.9') });
  const r = await run(fs);
  assert.deepEqual([r.ok, r.stage], [false, 'stale']);
  assert.equal(mutating(fs), 0);
  assert.match(fs.get('settings.json'), /0\.9/);
});

test('증거 (b) 쓰는 도중 다른 곳이 파일을 바꾸면 거절하고 그 변경을 지우지 않는다', async () => {
  const fs = makeFs({ 'settings.json': SETTINGS });
  const theirs = SETTINGS.replace('0.8', '1.5');
  fs.hooks.beforeWrite = (path, _t, store) => { if (path.endsWith('/settings.json')) store.set(path, theirs); };   // 우리가 읽은 뒤·쓰기 직전에 허더가 값을 바꾼 상황
  const r = await run(fs);
  assert.deepEqual([r.ok, r.stage], [false, 'write']);
  assert.equal(fs.get('settings.json'), theirs, '허더가 쓴 값 보존');
});

test('증거 (c) 우리 검사는 통과했지만 허더가 거절하면 자동으로 원복(바이트 동일)하고 오류 파일도 사라진다', async () => {
  const fs = makeFs({ 'settings.json': SETTINGS });
  herdrLike(fs, (name, j) => (name === 'settings' && typeof j.zoom === 'number' && j.zoom > 1 ? 'zoom must be <= 1 (simulated)' : null));
  const r = await run(fs);                                     // NEXT 는 zoom 1.2 → 가상 허더가 거절
  assert.deepEqual([r.ok, r.stage, r.rolledBack], [false, 'verify', true]);
  assert.match(r.msg, /거절|settings|zoom/);
  assert.equal(fs.get('settings.json'), SETTINGS, '원본과 바이트까지 동일');
  assert.equal(fs.has('settings.error'), false, '원복하면 허더가 오류 파일을 지움');
});

test('증거 (c) 일부러 깨뜨린 JSON 이 쓰기 검사를 우회해 들어가도(검사 끔) 원복된다', async () => {
  const fs = makeFs({ 'keys.json': '{"global":{"a":"b"}}' });
  herdrLike(fs);
  const r = await safeWrite({ io: fs.io, home: fs.home, rel: 'keys.json', expected: '{"global":{"a":"b"}}', newText: '{"global":{', validate: () => null, verdict: NOW(fs) });
  assert.deepEqual([r.ok, r.stage, r.rolledBack], [false, 'verify', true]);
  assert.equal(fs.get('keys.json'), '{"global":{"a":"b"}}');
  assert.equal(fs.has('keys.error'), false);
});

test('verdict(허더 응답을 기다리는 함수)를 넘기면 그 결과를 따른다', async () => {
  const fs = makeFs({ 'settings.json': SETTINGS });
  const seen = [];
  const r = await run(fs, { verdict: async (p, before) => { seen.push([p.endsWith('/settings.error'), before]); return 'late error'; } });
  assert.deepEqual([r.ok, r.rolledBack], [false, true]);
  assert.deepEqual(seen, [[true, null]]);
  assert.equal(fs.get('settings.json'), SETTINGS);
});

test('이미 허더가 오류를 알리는 파일은 쓰지 않는다 (existing-error)', async () => {
  const fs = makeFs({ 'settings.json': SETTINGS, 'settings.error': 'bad value' });
  const r = await run(fs);
  assert.deepEqual([r.ok, r.stage], [false, 'existing-error']);
  assert.equal(mutating(fs), 0);
});

test('쓴 뒤 읽어 보니 다른 곳이 바꾼 내용이면 그 내용을 덮어쓰지 않는다(원복하지 않고 충돌로 알림) — 코덱스 심각 지적', async () => {
  const fs = makeFs({ 'settings.json': SETTINGS });
  let tampered = false;                                          // 첫 쓰기 직후에 딱 한 번 다른 프로그램이 사용자 변경(C)을 저장한 상황
  fs.hooks.afterWrite = (path, _t, store) => { if (path.endsWith('/settings.json') && !tampered) { tampered = true; store.set(path, 'tampered'); } };
  const r = await run(fs);
  assert.deepEqual([r.ok, r.stage, r.rolledBack], [false, 'verify', false]);
  assert.equal(fs.get('settings.json'), 'tampered', '다른 곳이 저장한 내용은 그대로');
  assert.equal(fs.writes('settings.json').length, 1, '우리는 본 파일에 한 번만 썼고 원복 쓰기를 하지 않음');
  assert.match(r.msg, /덮어쓰지 않/);
  assert.equal(r.conflict, true, '화면이 "이 파일이 우리 것인지 모른다"고 알릴 수 있게 충돌 표시를 준다');
});

test('쓴 내용이 반영되지 않았으면(읽어 보니 원본 그대로) 되돌릴 것이 없다 — 원복 쓰기를 하지 않는다', async () => {
  const fs = makeFs({ 'settings.json': SETTINGS });
  fs.hooks.afterWrite = (path, _t, store) => { if (path.endsWith('/settings.json')) store.set(path, SETTINGS); };
  const r = await run(fs);
  assert.deepEqual([r.ok, r.stage, r.rolledBack], [false, 'verify', false]);
  assert.equal(fs.get('settings.json'), SETTINGS);
  assert.equal(fs.writes('settings.json').length, 1);
  assert.notEqual(r.conflict, true, '남이 바꾼 것이 아니라 단지 반영되지 않은 경우');
});

test('새 파일을 쓴 직후 다른 곳이 같은 이름을 다른 내용으로 바꿔 놓으면 충돌로 알리고 덮어쓰지 않는다(그 파일은 우리 것이 아닐 수 있음)', async () => {
  const fs = makeFs({});
  fs.hooks.afterWrite = (path, _t, store) => { if (path.endsWith('/themes/x.json')) store.set(path, '{"someone":"else"}'); };
  const r = await safeWrite({ io: fs.io, home: fs.home, rel: 'themes/x.json', expected: null, newText: '{"mine":1}' });
  assert.deepEqual([r.ok, r.stage, r.conflict], [false, 'verify', true]);
  assert.equal(fs.get('themes/x.json'), '{"someone":"else"}');
});

test('쓴 뒤 읽기만 한 번 실패하고 내용은 우리가 쓴 그대로면 원복한다(내용을 확인하지 못한 변경은 남기지 않음)', async () => {
  const fs = makeFs({ 'settings.json': SETTINGS });
  const realRead = fs.io.read, realWrite = fs.io.write;
  let wrote = false, failed = false;
  fs.io.write = async (p, t, e) => { const x = await realWrite(p, t, e); if (p.endsWith('/settings.json') && t === NEXT) wrote = true; return x; };
  fs.io.read = async (p) => { if (wrote && !failed && p.endsWith('/settings.json')) { failed = true; throw new Error('read fail once (simulated)'); } return realRead(p); };
  const r = await run(fs);
  assert.deepEqual([r.ok, r.stage, r.rolledBack], [false, 'verify', true]);
  assert.equal(fs.get('settings.json'), SETTINGS);
});

test('읽기가 실패한 사이에 다른 곳이 또 바꿨다면 원복하지 않는다', async () => {
  const fs = makeFs({ 'settings.json': SETTINGS });
  const realRead = fs.io.read, realWrite = fs.io.write;
  let wrote = false, failed = false;
  fs.io.write = async (p, t, e) => { const x = await realWrite(p, t, e); if (p.endsWith('/settings.json') && t === NEXT) { wrote = true; fs.store.set(p, 'someone else'); } return x; };
  fs.io.read = async (p) => { if (wrote && !failed && p.endsWith('/settings.json')) { failed = true; throw new Error('read fail once (simulated)'); } return realRead(p); };
  const r = await run(fs);
  assert.equal(r.ok, false);
  assert.equal(r.rolledBack, false);
  assert.equal(fs.get('settings.json'), 'someone else');
});

test('백업 칸 번호가 1~5 정수가 아니면 아무것도 쓰지 않는다(허용 목록 밖 백업 경로 차단) — 코덱스 지적', async () => {
  for (const slot of [0, 6, 7, -1, 1.5, '1', 'original', '../x', NaN, null]) {
    const fs = makeFs({ 'settings.json': SETTINGS });
    const r = await run(fs, { slot });
    assert.equal(r.ok, false, String(slot));
    assert.equal(r.stage, 'backup', String(slot));
    assert.equal(fs.calls.length, 0, `slot ${String(slot)}: 쓰기 시도 없음`);
    assert.equal(fs.get('settings.json'), SETTINGS);
  }
  const fs = makeFs({ 'settings.json': SETTINGS });
  for (const slot of [1, 2, 3, 4, 5]) assert.equal((await safeWrite({ io: fs.io, home: fs.home, rel: 'settings.json', expected: fs.get('settings.json'), newText: `{"zoom": ${slot}}\r\n`, slot, verdict: NOW(fs) })).ok, true, `slot ${slot}`);
});

test('백업을 못 만들면 본 파일은 쓰지 않는다', async () => {
  const fs = makeFs({ 'settings.json': SETTINGS });
  fs.hooks.failWriteOn = (path) => path.includes('.bak-customizer-');
  const r = await run(fs);
  assert.deepEqual([r.ok, r.stage], [false, 'backup']);
  assert.equal(fs.get('settings.json'), SETTINGS);
  assert.equal(fs.writes('settings.json').length, 0);
});

test('원복 쓰기까지 실패하면 복구 방법(백업 이름)을 알려 준다', async () => {
  const fs = makeFs({ 'settings.json': SETTINGS });
  herdrLike(fs, () => 'bad value');                              // 허더가 이 내용을 거절하고 settings.error 를 만드는 상황 → 정당한 원복 대상
  fs.hooks.failWriteOn = (path, text) => path.endsWith('/settings.json') && text === SETTINGS;   // 그런데 원복 쓰기가 실패
  const r = await run(fs);
  assert.deepEqual([r.ok, r.rolledBack], [false, false]);
  assert.match(r.msg, /bak-customizer-original/);
  assert.equal(fs.get('settings.json'), NEXT, '원복 쓰기가 실패했으니 우리가 쓴 내용이 남아 있다(백업으로 직접 복원하라고 안내)');
});

test('쓰기가 실패하고 파일이 처음과 같을 때만 "파일은 그대로"라고 말한다', async () => {
  const fs = makeFs({});
  fs.io.write = async () => { throw new Error('ENOSPC (simulated)'); };
  const r = await safeWrite({ io: fs.io, home: fs.home, rel: 'themes/x.json', expected: null, newText: '{"mine":1}' });
  assert.deepEqual([r.ok, r.stage, !!r.conflict], [false, 'write', false]);
  assert.match(r.msg, /파일은 그대로/);
});

test('새 파일을 쓰다 중간에 실패해 일부가 남으면 "파일은 그대로"라고 말하지 않고, 지우지 말고 확인하게 표시한다', async () => {
  const fs = makeFs({});
  const real = fs.io.write;
  fs.io.write = async (p, t, e) => { await real(p, t.slice(0, 5), e); throw new Error('ENOSPC (simulated)'); };
  const r = await safeWrite({ io: fs.io, home: fs.home, rel: 'themes/x.json', expected: null, newText: '{"mine":1}' });
  assert.deepEqual([r.ok, r.stage, r.conflict], [false, 'write', true]);
  assert.doesNotMatch(r.msg, /파일은 그대로/);
  assert.match(r.msg, /ENOSPC/);
  assert.equal(fs.get('themes/x.json'), '{"min', '남은 내용은 지우거나 덮지 않는다');
});

test('쓰기가 실패한 뒤 다시 읽지도 못하면 파일 상태를 단정하지 않는다', async () => {
  const fs = makeFs({});
  let tried = false;
  const read = fs.io.read;
  fs.io.write = async () => { tried = true; throw new Error('EIO (simulated)'); };
  fs.io.read = async (p) => { if (tried) throw new Error('EACCES (simulated)'); return read(p); };
  const r = await safeWrite({ io: fs.io, home: fs.home, rel: 'themes/x.json', expected: null, newText: '{"mine":1}' });
  assert.deepEqual([r.ok, r.stage, !!r.conflict], [false, 'verify', false]);
  assert.doesNotMatch(r.msg, /파일은 그대로/);
});

test('새 파일(테마) 만들기: expected null 로 만들고, 이미 있으면 덮어쓰기 거절', async () => {
  const fs = makeFs({});
  const text = '{"name":"x"}';
  const mk = (expected) => safeWrite({ io: fs.io, home: fs.home, rel: 'themes/x.json', expected, newText: text });
  const a = await mk(null);
  assert.deepEqual([a.ok, a.changed], [true, true]);
  assert.equal(fs.has('themes/x.json.bak-customizer-original'), false, '새 파일은 백업할 원본이 없다');
  const b = await safeWrite({ io: fs.io, home: fs.home, rel: 'themes/x.json', expected: null, newText: '{"name":"y"}' });
  assert.deepEqual([b.ok, b.stage], [false, 'stale']);
  assert.equal(fs.get('themes/x.json'), text);
});

test('소유 목록(customizer-owned.json)은 백업을 만들지 않는다', async () => {
  const fs = makeFs({ 'customizer-owned.json': '{"v":1}' });
  const r = await safeWrite({ io: fs.io, home: fs.home, rel: 'customizer-owned.json', expected: '{"v":1}', newText: '{"v":1,"entries":[]}' });
  assert.equal(r.ok, true);
  assert.equal(fs.has('customizer-owned.json.bak-customizer-original'), false);
});
