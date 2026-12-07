// 2단계 준비 C: '쓰기 점검' 버튼이 부르는 performWriteCheck (S4·S5)
// 진짜 설정 폴더는 건드리지 않는다. 가짜 파일 시스템(tests/helpers/fake-fs.mjs)에서만 시험한다(D1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { performWriteCheck } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/write-check.js';
import { makeFs } from './helpers/fake-fs.mjs';

const V = '0.1.16';
const TMP = 'customizer-selftest.tmp';
const run = (fs, extra = {}) => performWriteCheck({ io: fs.io, home: fs.home, version: V, now: 't1', isChecking: () => false, ...extra });
const relOf = (fs, p) => p.slice(fs.home.length + 1);

test('규칙대로 동작하는 허더: 점검 통과, 점검 파일 1개만 생기고 다른 파일은 바이트 그대로', async () => {
  const keys = '{\r\n  "global": {}\r\n}\r\n', settings = '{"zoom":0.9}';
  const fs = makeFs({ 'keys.json': keys, 'settings.json': settings, 'themes/ink.json': '{}' });
  const r = await run(fs);
  assert.deepEqual([r.passed, r.mode, r.cached], [true, 'read-write', false]);
  assert.deepEqual([...fs.store.keys()].map((k) => relOf(fs, k)).sort(), [TMP, 'keys.json', 'settings.json', 'themes/ink.json']);
  assert.equal(fs.get('keys.json'), keys);
  assert.equal(fs.get('settings.json'), settings);
  assert.equal(fs.get('themes/ink.json'), '{}');
});

test('S1 쓰기 시도는 전부 점검 파일 하나로만 간다(성공·실패 모두)', async () => {
  const ok = makeFs({ 'keys.json': '{}' });
  await run(ok);
  assert.ok(ok.calls.length > 0);
  assert.ok(ok.calls.every((c) => relOf(ok, c.path) === TMP), ok.calls.map((c) => c.path).join(', '));
  const bad = makeFs({ 'keys.json': '{}' });
  const strict = bad.io.write;
  bad.io.write = async (p, t, e) => strict(p, t, e === 'not-the-current-text' ? bad.store.get(p) ?? null : e);   // 기대값을 무시하는 가짜 허더
  const r = await run(bad);
  assert.deepEqual([r.passed, r.mode], [false, 'read-only']);
  assert.ok(bad.calls.every((c) => relOf(bad, c.path) === TMP));
  assert.equal(bad.get('keys.json'), '{}');
});

test('2차 잠금: 호출한 쪽이 점검 파일이 아닌 곳에 쓰게 만들 수 없다(io 를 그대로 넘겨도 막힘)', async () => {
  const fs = makeFs({ 'settings.json': '{"zoom":1}' });
  let leaked = null;
  const spy = { read: fs.io.read, write: async (p, t, e) => { leaked = p; return fs.io.write(p, t, e); } };
  await performWriteCheck({ io: spy, home: fs.home, version: V, isChecking: () => false });
  assert.equal(relOf(fs, leaked), TMP);
  assert.equal(fs.get('settings.json'), '{"zoom":1}');
});

test('S4 허더가 모드를 검사하는 중이면 아무것도 읽거나 쓰지 않는다', async () => {
  const fs = makeFs({});
  const r = await run(fs, { isChecking: () => true });
  assert.equal(r.passed, false);
  assert.equal(fs.calls.length, 0);
  assert.equal(fs.store.size, 0);
  assert.match(r.msg, /검사/);
});

test('S4 검사 중인지 알아내는 함수가 고장 나도(예외) 막는 쪽으로 처리한다', async () => {
  const fs = makeFs({});
  const r = await run(fs, { isChecking: () => { throw new Error('boom'); } });
  assert.equal(r.passed, false);
  assert.equal(fs.calls.length, 0);
  assert.equal(fs.store.size, 0);
});

test('허더 버전을 모르면(빈 값) 점검하지 않는다 — 버전 없는 통과 기록이 남지 않게', async () => {
  for (const version of ['', '  ', undefined, null]) {
    const fs = makeFs({});
    const r = await run(fs, { version });
    assert.equal(r.passed, false, String(version));
    assert.equal(fs.calls.length, 0);
    assert.equal(fs.store.size, 0);
    assert.match(r.msg, /버전/);
  }
});

test('설정 폴더 경로가 이상하면 점검하지 않는다', async () => {
  const fs = makeFs({});
  const r = await performWriteCheck({ io: fs.io, home: '', version: V, isChecking: () => false });
  assert.equal(r.passed, false);
  assert.equal(fs.calls.length, 0);
});

test('같은 허더 버전에서 이미 통과했으면 다시 쓰지 않는다(cached)', async () => {
  const fs = makeFs({});
  await run(fs);
  const n = fs.calls.length;
  const r = await run(fs);
  assert.deepEqual([r.passed, r.cached], [true, true]);
  assert.equal(fs.calls.length, n);
});

test('동시에 두 번 눌러도 두 번째는 아무것도 하지 않는다(중복 실행 방지)', async () => {
  const fs = makeFs({});
  let release;
  const gateOpen = new Promise((res) => { release = res; });
  const slowRead = fs.io.read;
  fs.io.read = async (p) => { await gateOpen; return slowRead(p); };
  const first = run(fs);
  const second = await run(fs);
  assert.equal(second.passed, false);
  assert.match(second.msg, /이미 점검 중/);
  assert.equal(fs.calls.length, 0, '두 번째 호출은 쓰지 않음');
  release();
  const f = await first;
  assert.equal(f.passed, true);
  const third = await run(fs);
  assert.deepEqual([third.passed, third.cached], [true, true], '끝난 뒤에는 다시 부를 수 있음');
});

test('실제 디스크 통합(임시 폴더): 역슬래시·공백·한글이 섞인 설정 폴더에서도 점검 파일 1개만 생기고 기록이 올바르다', async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const base = mkdtempSync(join(tmpdir(), 'customizer-wc-'));
  const home = join(base, '설정 폴더 B', '.config', 'herdr-app');          // 진짜 설정 폴더가 아님. 윈도우에서는 역슬래시 경로
  mkdirSync(join(home, 'themes'), { recursive: true });
  writeFileSync(join(home, 'keys.json'), '{\r\n  "global": {}\r\n}\r\n');
  writeFileSync(join(home, 'settings.json'), '{"zoom":0.8999999761581421}');
  writeFileSync(join(home, 'themes', 'ink.json'), '{"name":"ink"}');
  const snapshot = () => ['keys.json', 'settings.json', 'themes/ink.json'].map((r) => readFileSync(join(home, r), 'utf8'));
  const before = snapshot();
  // 허더 안내서의 규칙(기대값이 null 이면 새 파일만, 아니면 지금 내용과 같을 때만)을 실제 디스크 위에서 흉내 낸다
  const io = {
    async read(p) { return existsSync(p) ? readFileSync(p, 'utf8') : null; },
    async write(p, text, expected) {
      const cur = existsSync(p) ? readFileSync(p, 'utf8') : null;
      if (expected === null ? cur !== null : cur !== expected) throw new Error('stale snapshot');
      writeFileSync(p, text);
      return null;
    },
  };
  const r = await performWriteCheck({ io, home, version: V, now: '2026-11-21T00:00:00.000Z', isChecking: () => false });
  assert.equal(r.passed, true, JSON.stringify(r.items));
  assert.deepEqual(snapshot(), before, '다른 파일은 바이트 그대로');
  assert.deepEqual(readdirSync(home).sort(), [TMP, 'keys.json', 'settings.json', 'themes']);
  const rec = JSON.parse(readFileSync(join(home, TMP), 'utf8'));
  assert.deepEqual([rec.v, rec.passed, rec.confirmed, rec.created, rec.herdrVersion, rec.at], [2, true, true, true, V, '2026-11-21T00:00:00.000Z']);
  const again = await performWriteCheck({ io, home, version: V, isChecking: () => false });
  assert.deepEqual([again.passed, again.cached], [true, true]);
  const newer = await performWriteCheck({ io, home, version: '0.2.0', isChecking: () => false });
  assert.deepEqual([newer.passed, newer.cached], [true, false], '허더 버전이 바뀌면 다시 점검');
});

test('읽기·쓰기가 예외를 던져도 밖으로 새지 않고 읽기 전용으로 떨어진다', async () => {
  const fs = makeFs({ 'keys.json': '{}' });
  fs.io.read = async () => { throw new Error('read fail (simulated)'); };
  const r = await run(fs);
  assert.equal(r.passed, false);
  assert.notEqual(r.mode, 'read-write');
  const fs2 = makeFs({ 'keys.json': '{}' });
  fs2.hooks.failWriteOn = () => true;
  const r2 = await run(fs2);
  assert.deepEqual([r2.passed, r2.mode], [false, 'read-only']);
  assert.equal(fs2.get('keys.json'), '{}');
  const r3 = await run(makeFs({}));
  assert.equal(r3.passed, true, '앞의 실패 때문에 중복 실행 잠금이 풀리지 않은 채 남으면 안 됨');
});
