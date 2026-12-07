// 1-2 첫 실행 자가점검 (S4·S5)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runSelfTest, readSelfTestRecord, makeGate, selfTestHomeId } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/selftest.js';
import { safeWrite } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/safe-write.js';
import { makeFs } from './helpers/fake-fs.mjs';

const V = '0.1.16';

test('규칙대로 동작하는 파일 시스템에서는 통과 → 읽기·쓰기 모드, 점검 파일만 만들어진다', async () => {
  const fs = makeFs({ 'keys.json': '{}' });
  const r = await runSelfTest({ io: fs.io, home: fs.home, herdrVersion: V, now: 't1' });
  assert.deepEqual([r.passed, r.mode, r.cached], [true, 'read-write', false]);
  assert.equal(r.items.length, 5);
  assert.ok(r.items.every((x) => x.ok));
  assert.deepEqual([...fs.store.keys()].sort().map((k) => k.slice(fs.home.length + 1)), ['customizer-selftest.tmp', 'keys.json']);
  assert.equal(fs.get('keys.json'), '{}', '다른 파일은 그대로');
});

test('같은 허더 버전에서 다시 부르면 쓰지 않고 통과(cached)', async () => {
  const fs = makeFs({});
  await runSelfTest({ io: fs.io, home: fs.home, herdrVersion: V });
  const before = fs.calls.length;
  const r = await runSelfTest({ io: fs.io, home: fs.home, herdrVersion: V });
  assert.deepEqual([r.passed, r.cached], [true, true]);
  assert.equal(fs.calls.length, before);
  assert.equal((await readSelfTestRecord({ io: fs.io, home: fs.home, herdrVersion: V })).mode, 'read-write');
});

test('허더 버전이 바뀌면 기록을 믿지 않고 다시 점검한다', async () => {
  const fs = makeFs({});
  await runSelfTest({ io: fs.io, home: fs.home, herdrVersion: V });
  assert.equal((await readSelfTestRecord({ io: fs.io, home: fs.home, herdrVersion: '0.2.0' })).mode, 'unknown');
  const r = await runSelfTest({ io: fs.io, home: fs.home, herdrVersion: '0.2.0' });
  assert.deepEqual([r.passed, r.cached], [true, false]);
});

test('허더 업데이트로 점검이 풀린 경우, 이전에 통과한 허더 버전을 알려 준다(화면이 이유를 설명할 수 있게). 모르는 기록·기록 없음은 알려 주지 않는다', async () => {
  const fs = makeFs({});
  await runSelfTest({ io: fs.io, home: fs.home, herdrVersion: V });
  const stale = await readSelfTestRecord({ io: fs.io, home: fs.home, herdrVersion: '0.1.18' });
  assert.deepEqual([stale.mode, stale.known, stale.staleVersion], ['unknown', false, V]);
  const same = await readSelfTestRecord({ io: fs.io, home: fs.home, herdrVersion: V });
  assert.equal(same.staleVersion, undefined, '같은 버전이면 해당 없음');
  const none = await readSelfTestRecord({ io: makeFs({}).io, home: fs.home, herdrVersion: '0.1.18' });
  assert.equal(none.staleVersion, undefined);
  const junk = makeFs({ 'customizer-selftest.tmp': '{ not json' });
  assert.equal((await readSelfTestRecord({ io: junk.io, home: junk.home, herdrVersion: '0.1.18' })).staleVersion, undefined);
  const failedRec = makeFs({ 'customizer-selftest.tmp': JSON.stringify({ v: 1, passed: false, herdrVersion: V }) });
  assert.equal((await readSelfTestRecord({ io: failedRec.io, home: failedRec.home, herdrVersion: '0.1.18' })).staleVersion, undefined, '통과하지 못한 기록은 이유로 쓰지 않음');
});

test('코덱스 심각 지적: 마지막 읽기 확인이 실패하면 "통과" 기록을 남겨 두지 않는다(다음에 모드를 열 때 통과로 믿지 않게)', async () => {
  const fs = makeFs({});
  const realRead = fs.io.read, realWrite = fs.io.write;
  let armed = false;
  fs.io.write = async (p, t, e) => { const x = await realWrite(p, t, e); if (/"passed": true/.test(t)) armed = true; return x; };
  fs.io.read = async (p) => { if (armed) { armed = false; throw new Error('read fail once (simulated)'); } return realRead(p); };
  const r = await runSelfTest({ io: fs.io, home: fs.home, herdrVersion: V });
  assert.deepEqual([r.passed, r.mode], [false, 'read-only']);
  const after = await readSelfTestRecord({ io: { read: realRead }, home: fs.home, herdrVersion: V });
  assert.notEqual(after.mode, 'read-write', '남은 기록이 통과로 읽히면 안 됨');
});

test('코덱스 2라운드: "새 파일 만들기" 확인이 실패하면 통과 기록을 쓰지 않는다(필수 점검을 모두 확인한 뒤에만 통과로 기록)', async () => {
  const fs = makeFs({});
  fs.hooks.afterWrite = (p, t, store) => { if (t === 'selftest-1') store.set(p, 'garbled'); };   // 만든 파일이 읽으면 다른 내용으로 보이는 환경
  const r = await runSelfTest({ io: fs.io, home: fs.home, herdrVersion: V });
  assert.deepEqual([r.passed, r.mode], [false, 'read-only']);
  assert.ok(r.items.some((x) => x.name === '새 파일 만들기' && !x.ok));
  const rec = fs.get('customizer-selftest.tmp');
  assert.ok(rec === null || rec === 'garbled' || JSON.parse(rec).passed === false, `저장된 기록이 통과면 안 됨: ${rec}`);
  assert.notEqual((await readSelfTestRecord({ io: fs.io, home: fs.home, herdrVersion: V })).mode, 'read-write');
});

test('코덱스 2라운드: 실패 기록으로 바꾸는 쓰기가 한 번 실패해도 다시 시도해서 통과 기록을 남기지 않는다', async () => {
  const fs = makeFs({});
  const realRead = fs.io.read, realWrite = fs.io.write;
  let armed = false, failedOnce = false;
  fs.io.write = async (p, t, e) => { const x = await realWrite(p, t, e); if (/"passed": true/.test(t)) armed = true; return x; };
  let readFailed = false;
  fs.io.read = async (p) => { if (armed) { armed = false; readFailed = true; throw new Error('read fail once (simulated)'); } return realRead(p); };
  fs.hooks.failWriteOn = (p, t) => { if (readFailed && /"passed": false/.test(t) && !failedOnce) { failedOnce = true; return true; } return false; };   // 읽기 확인이 실패한 뒤의 첫 번째 "대기로 되돌리기" 쓰기만 실패
  const r = await runSelfTest({ io: fs.io, home: fs.home, herdrVersion: V });
  assert.equal(r.passed, false);
  assert.equal(failedOnce, true, '첫 시도는 실제로 실패했다');
  assert.notEqual((await readSelfTestRecord({ io: { read: realRead }, home: fs.home, herdrVersion: V })).mode, 'read-write', '재시도로 실패 기록이 남아야 함');
});

test('마지막 읽기 확인에서 내용이 다르게 나와도(다른 곳이 바꿈) 통과로 끝나지 않는다', async () => {
  const fs = makeFs({});
  const realWrite = fs.io.write;
  fs.io.write = async (p, t, e) => { const x = await realWrite(p, t, e); if (/"passed": true/.test(t)) fs.store.set(p, 'someone else wrote this'); return x; };
  const r = await runSelfTest({ io: fs.io, home: fs.home, herdrVersion: V });
  assert.deepEqual([r.passed, r.mode], [false, 'read-only']);
  assert.equal(fs.get('customizer-selftest.tmp'), 'someone else wrote this', '남이 쓴 내용은 덮어쓰지 않음');
});

test('점검 파일이 이미 있고 "새 파일 만들기가 실제로 확인된(created:true)" 같은 설정 폴더의 v2 기록이면(대기·이전 버전 기록) 거부 규칙 2개와 성공 규칙은 다시 확인한다', async () => {
  const hid = selfTestHomeId(makeFs({}).home);
  for (const prior of [{ v: 2, passed: false, confirmed: false, created: true, homeId: hid, herdrVersion: V }, { v: 2, passed: true, confirmed: true, created: true, homeId: hid, herdrVersion: '0.0.9' }]) {
    const fs = makeFs({ 'customizer-selftest.tmp': JSON.stringify(prior) });
    const r = await runSelfTest({ io: fs.io, home: fs.home, herdrVersion: V });
    assert.equal(r.passed, true, JSON.stringify(prior));
    assert.match(r.items[1].detail, /이미 점검 파일/);
  }
});

test('코덱스 3라운드: 점검 파일이 이미 있는데 이 도구가 만든 기록이 아니면 "새 파일 만들기"를 확인할 수 없으므로 통과시키지 않는다(지우고 다시 점검하도록 안내)', async () => {
  for (const junk of ['garbage from before', '{ not json', '{"v":2}', 'null', '[]']) {
    const fs = makeFs({ 'customizer-selftest.tmp': junk });
    const r = await runSelfTest({ io: fs.io, home: fs.home, herdrVersion: V });
    assert.equal(r.passed, false, junk);
    assert.equal(r.mode, 'read-only', junk);
    const item = r.items.find((x) => x.name === '새 파일 만들기');
    assert.equal(item.ok, false, junk);
    assert.match(item.detail, /지우고 다시 점검/);
    assert.equal(fs.get('customizer-selftest.tmp'), junk, '정체를 확인하지 못한 파일은 덮어쓰지 않고 그대로 둔다(코덱스 6라운드)');
    assert.equal(fs.calls.length, 0, '확인 불가면 점검 쓰기(새 파일·덮어쓰기 시도 포함)를 하나도 하지 않는다');
  }
});

test('코덱스 8라운드: 새 파일을 만든 직후(확인 읽기 전)에 남이 다른 내용으로 바꾸면 그 내용을 덮어쓰지 않고 즉시 멈춘다', async () => {
  const fs = makeFs({});
  const realWrite = fs.io.write;
  fs.io.write = async (p, t, e) => { const x = await realWrite(p, t, e); if (t === 'selftest-1') fs.store.set(p, 'someone else replaced it'); return x; };
  const r = await runSelfTest({ io: fs.io, home: fs.home, herdrVersion: V });
  assert.equal(r.passed, false);
  assert.equal(fs.get('customizer-selftest.tmp'), 'someone else replaced it');
  assert.equal(fs.calls.length, 1);
  assert.match(r.items.find((x) => x.name === '새 파일 만들기').detail, /지우고 다시 점검/);
});

test('코덱스 7라운드: 생성 증거를 확인한 내용과 이후 쓰기의 기준이 같아야 한다 — 그 사이 파일이 바뀌면 덮어쓰지 않고 멈춘다(TOCTOU)', async () => {
  const hid = selfTestHomeId(makeFs({}).home);
  const prior = JSON.stringify({ v: 2, passed: false, confirmed: false, created: true, homeId: hid, herdrVersion: V });
  const fs = makeFs({ 'customizer-selftest.tmp': prior });
  const realRead = fs.io.read;
  const target = `${fs.home}/customizer-selftest.tmp`;
  let n = 0;
  fs.io.read = async (p) => { if (p === target && ++n === 3) fs.store.set(p, 'someone else wrote this'); return realRead(p); };   // 3번째 읽기: 점검이 증거를 읽은 뒤 기준값을 다시 읽는 순간에 남이 바꿈
  const r = await runSelfTest({ io: fs.io, home: fs.home, herdrVersion: V });
  assert.equal(r.passed, false);
  assert.equal(fs.get('customizer-selftest.tmp'), 'someone else wrote this', '바뀐 내용을 덮어쓰지 않음');
  assert.equal(fs.calls.length, 0, '점검 쓰기를 하나도 하지 않고 멈춤');
  assert.ok(r.items.some((x) => !x.ok && /바뀌/.test(x.detail)));
});

test('코덱스 6라운드: 다른 설정 폴더(다른 PC)에서 복사해 온 확정 기록은 같은 허더 버전이어도 믿지 않는다 — 기록은 점검한 설정 폴더에 묶인다', async () => {
  const a = makeFs({}, 'C:/Users/a/.config/herdr-app');
  const r = await runSelfTest({ io: a.io, home: a.home, herdrVersion: V });
  assert.equal(r.passed, true);
  const text = a.get('customizer-selftest.tmp');
  assert.equal((await readSelfTestRecord({ io: a.io, home: a.home, herdrVersion: V })).mode, 'read-write');
  assert.doesNotMatch(text, /Users|C:\/|\/home\//, '개인 경로 원문은 기록에 저장하지 않는다(S8) — 해시만');
  const b = makeFs({ 'customizer-selftest.tmp': text }, 'D:/other pc/herdr-app');       // 같은 기록을 다른 설정 폴더로 복사
  assert.notEqual((await readSelfTestRecord({ io: b.io, home: b.home, herdrVersion: V })).mode, 'read-write');
  const rb = await runSelfTest({ io: b.io, home: b.home, herdrVersion: V });
  assert.equal(rb.passed, false, '다른 폴더에서 온 기록의 생성 확인도 증거로 인정하지 않음');
  assert.equal(b.calls.length, 0);
  assert.equal(selfTestHomeId('C:\\Users\\a\\.config\\herdr-app\\'), selfTestHomeId('c:/users/a/.config/herdr-app'), '경로 표기(역슬래시·대소문자·끝 슬래시)가 달라도 같은 폴더면 같은 식별값');
});

test('코덱스 3라운드: 통과 기록은 "통과 아님(대기)" 기록의 쓰기·읽기 확인이 끝난 뒤에만 쓴다 — 그 전에 끊겨도 통과가 남지 않는다', async () => {
  const fs = makeFs({});
  fs.hooks.afterWrite = (p, t, store) => { if (/"passed": false/.test(t)) store.set(p, 'garbled after pending'); };   // 대기 기록을 읽으면 다르게 보이는 환경
  const r = await runSelfTest({ io: fs.io, home: fs.home, herdrVersion: V });
  assert.equal(r.passed, false);
  assert.ok(fs.calls.every((c) => !/"passed": true/.test(c.text)), '대기 기록 확인에 실패했으면 통과 기록을 쓰려고 시도조차 하지 않음');
});

test('코덱스 4라운드: 쓰기 허용은 "확정(confirmed)" 기록만 인정한다 — 후보 기록(통과지만 확정 전)에서 끊기거나 확정 쓰기가 실패해도 통과로 읽히지 않는다', async () => {
  const fs = makeFs({});
  fs.hooks.failWriteOn = (p, t) => /"confirmed": true/.test(t);     // 마지막 확정 쓰기만 실패(= 후보 기록을 쓴 직후 끊긴 것과 같은 결과)
  const r = await runSelfTest({ io: fs.io, home: fs.home, herdrVersion: V });
  assert.equal(r.passed, false);
  const rec = JSON.parse(fs.get('customizer-selftest.tmp'));
  assert.deepEqual([rec.passed, rec.confirmed], [true, false], '후보 기록이 남아 있음');
  assert.notEqual((await readSelfTestRecord({ io: fs.io, home: fs.home, herdrVersion: V })).mode, 'read-write', '확정 전 기록은 쓰기를 열지 못함');
});

test('코덱스 4라운드: 후보 기록 확인 읽기와 되돌리기 쓰기가 모두 실패해도 후보(확정 전)가 남을 뿐 통과로 읽히지 않는다', async () => {
  const fs = makeFs({});
  const realRead = fs.io.read, realWrite = fs.io.write;
  let armed = false, readFailed = false;
  fs.io.write = async (p, t, e) => { const x = await realWrite(p, t, e); if (/"passed": true/.test(t)) armed = true; return x; };
  fs.io.read = async (p) => { if (armed) { armed = false; readFailed = true; throw new Error('read fail once (simulated)'); } return realRead(p); };
  fs.hooks.failWriteOn = (p, t) => readFailed && /"passed": false/.test(t);   // 되돌리기 쓰기가 3번 모두 실패
  const r = await runSelfTest({ io: fs.io, home: fs.home, herdrVersion: V });
  assert.equal(r.passed, false);
  assert.notEqual((await readSelfTestRecord({ io: { read: realRead }, home: fs.home, herdrVersion: V })).mode, 'read-write');
});

test('코덱스 4라운드: "새 파일 만들기"에 실패한 실행이 남긴 기록으로 다음 점검이 생성 확인을 건너뛰고 통과하는 우회를 막는다', async () => {
  const fs = makeFs({});
  fs.hooks.afterWrite = (p, t, store) => { if (t === 'selftest-1') store.set(p, 'garbled'); };   // 1번째 실행: 만든 파일이 다르게 읽힘 → 생성 확인 실패
  const first = await runSelfTest({ io: fs.io, home: fs.home, herdrVersion: V });
  assert.equal(first.passed, false);
  assert.equal(fs.get('customizer-selftest.tmp'), 'garbled', '예상과 다르게 읽히면 그 파일을 덮어쓰지 않고 그대로 둔다');
  assert.equal(fs.calls.length, 1, '만들기 한 번 말고는 아무것도 쓰지 않는다');
  fs.hooks.afterWrite = null;                                                                   // 2번째 실행: 환경이 멀쩡해졌지만 생성은 확인된 적이 없음
  const second = await runSelfTest({ io: fs.io, home: fs.home, herdrVersion: V });
  assert.equal(second.passed, false, '파일이 있다는 이유만으로 생성 확인을 통과시키면 안 됨');
  assert.match(second.items.find((x) => x.name === '새 파일 만들기').detail, /지우고 다시 점검/);
  assert.notEqual((await readSelfTestRecord({ io: fs.io, home: fs.home, herdrVersion: V })).mode, 'read-write');
});

test('코덱스 5라운드: 옛 형식(v1) 기록은 쓰기 허용으로도, 생성 확인의 증거로도 인정하지 않는다 — 지우고 다시 점검하면 새 형식(v2)으로 통과한다', async () => {
  for (const herdrVersion of [V, '0.0.9']) {                         // 같은 허더 버전·바뀐 버전 모두(코덱스가 재현한 두 경우)
    const fs = makeFs({ 'customizer-selftest.tmp': JSON.stringify({ v: 1, passed: true, herdrVersion, at: 'old' }) });
    assert.notEqual((await readSelfTestRecord({ io: fs.io, home: fs.home, herdrVersion: V })).mode, 'read-write', '확정 단계가 없던 옛 기록은 쓰기를 열지 못함');
    const before = fs.get('customizer-selftest.tmp');
    const r = await runSelfTest({ io: fs.io, home: fs.home, herdrVersion: V });
    assert.equal(r.passed, false, `v1 은 생성 증거가 아님 (${herdrVersion})`);
    assert.equal(r.mode, 'read-only');
    assert.equal(fs.get('customizer-selftest.tmp'), before, '증거가 없으면 점검 쓰기를 하지 않고 파일을 그대로 둔다');
    assert.match(r.items.find((x) => x.name === '새 파일 만들기').detail, /지우고 다시 점검/);
    assert.notEqual((await readSelfTestRecord({ io: fs.io, home: fs.home, herdrVersion: V })).mode, 'read-write');
    fs.store.delete(`${fs.home}/customizer-selftest.tmp`);          // 사용자가 화면의 안내대로 점검 파일을 지움
    const again = await runSelfTest({ io: fs.io, home: fs.home, herdrVersion: V });
    assert.equal(again.passed, true, JSON.stringify(again.items));
    const rec = JSON.parse(fs.get('customizer-selftest.tmp'));
    assert.deepEqual([rec.v, rec.passed, rec.confirmed, rec.created], [2, true, true, true]);
    assert.equal((await readSelfTestRecord({ io: fs.io, home: fs.home, herdrVersion: V })).mode, 'read-write');
  }
});

test('코덱스 3라운드: 통과 기록 확정 쓰기가 실패하면 "통과 아님" 기록이 남고 통과로 읽히지 않는다(확정 직전에 끊긴 것과 같음)', async () => {
  const fs = makeFs({});
  fs.hooks.failWriteOn = (p, t) => /"passed": true/.test(t);
  const r = await runSelfTest({ io: fs.io, home: fs.home, herdrVersion: V });
  assert.deepEqual([r.passed, r.mode], [false, 'read-only']);
  assert.notEqual((await readSelfTestRecord({ io: fs.io, home: fs.home, herdrVersion: V })).mode, 'read-write');
  assert.match(fs.get('customizer-selftest.tmp'), /"passed": false/);
});

test('S5 허더가 "기대값이 다르면 쓰기"를 거부하지 않으면(안내서와 다름) 읽기 전용으로 떨어진다', async () => {
  const fs = makeFs({});
  const strict = fs.io.write;
  fs.io.write = async (p, t, expected) => strict(p, t, expected === 'not-the-current-text' ? fs.store.get(p) ?? null : expected);   // 기대값을 무시하는 가짜 허더
  const r = await runSelfTest({ io: fs.io, home: fs.home, herdrVersion: V });
  assert.deepEqual([r.passed, r.mode], [false, 'read-only']);
  assert.ok(r.items.some((x) => !x.ok && /기대값/.test(x.name)));
});

test('S5 허더가 "새 파일" 덮어쓰기를 허용하면(안내서와 다름) 읽기 전용', async () => {
  const fs = makeFs({});
  const strict = fs.io.write;
  fs.io.write = async (p, t, expected) => strict(p, t, expected === null && fs.store.has(p) ? fs.store.get(p) : expected);
  const r = await runSelfTest({ io: fs.io, home: fs.home, herdrVersion: V });
  assert.deepEqual([r.passed, r.mode], [false, 'read-only']);
});

test('S5 쓰기 자체가 실패하면(디스크 오류 등) 읽기 전용, 예외는 밖으로 나가지 않는다', async () => {
  const fs = makeFs({});
  fs.hooks.failWriteOn = () => true;
  const r = await runSelfTest({ io: fs.io, home: fs.home, herdrVersion: V });
  assert.deepEqual([r.passed, r.mode], [false, 'read-only']);
});

test('S4 gate 가 막으면(검사 중) 아무것도 읽거나 쓰지 않는다', async () => {
  const fs = makeFs({});
  const r = await runSelfTest({ io: fs.io, home: fs.home, herdrVersion: V, gate: makeGate({ isChecking: () => true }) });
  assert.equal(r.passed, false);
  assert.equal(fs.calls.length, 0);
  assert.equal(fs.store.size, 0);
});

test('makeGate: 검사 중·점검 전·점검 실패는 막고, 통과 후에만 연다', () => {
  assert.equal(makeGate({ isChecking: () => true, getMode: () => 'read-write' })().ok, false);
  assert.equal(makeGate({ getMode: () => 'unknown' })().ok, false);
  assert.equal(makeGate({ getMode: () => 'read-only' })().ok, false);
  assert.equal(makeGate({ getMode: () => 'read-write' })().ok, true);
  assert.equal(makeGate()().ok, false, '기본값은 막힘');
});

test('S5 통합: 점검 전에는 safeWrite 가 막히고, 통과 뒤에는 쓰인다', async () => {
  const fs = makeFs({ 'settings.json': '{"zoom":1}' });
  let mode = 'unknown';
  const gate = makeGate({ getMode: () => mode });
  const w = () => safeWrite({ io: fs.io, home: fs.home, rel: 'settings.json', expected: '{"zoom":1}', newText: '{"zoom":2}', gate, verdict: (p0) => fs.io.read(p0) });
  assert.equal((await w()).stage, 'gate');
  assert.equal(fs.get('settings.json'), '{"zoom":1}');
  mode = (await runSelfTest({ io: fs.io, home: fs.home, herdrVersion: V })).mode;
  assert.equal((await w()).ok, true);
  assert.equal(fs.get('settings.json'), '{"zoom":2}');
});
