// S3 쓴 뒤 허더의 오류 파일 감지 → 원복 / 시간이 지나도 확신이 없으면 원복하지 않고 알림 — 가짜 허더·가짜 타이머로만 시험한다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { waitForVerdict } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/verdict.js';
import { safeWrite } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/safe-write.js';
import { makeFs } from './helpers/fake-fs.mjs';

const SETTINGS = '{\r\n  "zoom": 0.8\r\n}\r\n';
const NEXT = '{\r\n  "zoom": 1.2\r\n}\r\n';
const quickSleep = () => new Promise((r) => setTimeout(r, 5));          // 가짜 타이머: 몇 ms 뒤 "시간 초과"

// 가짜 watchFolder: steps 의 각 칸은 한 번의 watch() 호출에 해당한다. 함수면 실행하고 그 반환값(경로 배열)으로 바로 끝나고, 없으면 cancel() 될 때까지 기다린다.
function scriptedWatch(steps) {
  const st = { calls: 0, cancels: 0 };
  const watch = () => {
    st.calls++;
    const step = steps.shift();
    let done;
    const p = new Promise((res) => { done = res; if (step) res(step()); });
    p.cancel = () => { st.cancels++; done([]); };
    return p;
  };
  return { watch, st };
}
const base = (over) => ({ sleep: quickSleep, read: async () => null, errorPath: 'x/settings.error', before: null, timeoutMs: 1000, ...over });

test('이미 오류 파일이 있으면 기다리지 않고 바로 error', async () => {
  const w = scriptedWatch([]);
  const r = await waitForVerdict(base({ watch: w.watch, read: async () => 'bad value' }));
  assert.deepEqual(r, { state: 'error', text: 'bad value' });
  assert.equal(w.st.calls, 0);
});

test('쓴 뒤 오류 파일이 나타나면 그 변화를 감지해 error', async () => {
  let err = null;
  const w = scriptedWatch([() => { err = 'zoom must be <= 1'; return ['x/settings.error']; }]);
  const r = await waitForVerdict(base({ watch: w.watch, read: async () => err }));
  assert.deepEqual(r, { state: 'error', text: 'zoom must be <= 1' });
});

test('관계없는 변화만 오고 오류가 없으면 시간 초과 → unknown (원복 근거 없음). 조용함을 믿겠다고 정했을 때만 clear', async () => {
  const mk = () => scriptedWatch([() => ['x/view.json'], () => ['x/shared.json']]);
  const a = await waitForVerdict(base({ watch: mk().watch }));
  assert.equal(a.state, 'unknown');
  assert.match(a.why, /시간|확인/);
  const b = await waitForVerdict(base({ watch: mk().watch, trustQuiet: true }));
  assert.deepEqual(b, { state: 'clear' });
});

test('아무 변화도 없이 시간이 지나면 unknown 이고, 쓰던 watch 는 반드시 cancel 한다', async () => {
  const w = scriptedWatch([]);
  const r = await waitForVerdict(base({ watch: w.watch }));
  assert.equal(r.state, 'unknown');
  assert.ok(w.st.cancels >= 1 && w.st.cancels === w.st.calls, `cancel ${w.st.cancels} / calls ${w.st.calls}`);
});

test('watch 를 못 쓰면(던지거나 거절) 시간 초과 뒤 마지막으로 한 번 읽고, 없으면 unknown', async () => {
  const thrown = await waitForVerdict(base({ watch: () => { throw new Error('too many folders'); } }));
  assert.equal(thrown.state, 'unknown');
  const rejected = await waitForVerdict(base({ watch: () => Promise.reject(new Error('nope')) }));
  assert.equal(rejected.state, 'unknown');
  let late = null;
  const sleepThenError = async () => { await quickSleep(); late = 'late error'; };
  const found = await waitForVerdict(base({ watch: () => { throw new Error('x'); }, sleep: sleepThenError, read: async () => late }));
  assert.deepEqual(found, { state: 'error', text: 'late error' }, '기다린 끝에 읽어 보니 오류가 있으면 error');
});

test('watch 가 빈 결과만 계속 돌려줘도 무한 반복하지 않고 끝난다', async () => {
  let n = 0;
  const r = await waitForVerdict(base({ watch: () => { n++; const p = Promise.resolve([]); p.cancel = () => {}; return p; } }));
  assert.equal(r.state, 'unknown');
  assert.ok(n < 1000, `watch 호출 ${n}회`);
});

test('오류 파일을 읽지 못하면 clear 라고 하지 않고 unknown', async () => {
  const w = scriptedWatch([]);
  const r = await waitForVerdict(base({ watch: w.watch, read: async () => { throw new Error('read failed'); }, trustQuiet: true }));
  assert.equal(r.state, 'unknown');
});

// ---- safeWrite 와 합친 시험 ----
const verdictFor = (fs, w, over = {}) => (errPath, before) => waitForVerdict({ watch: w.watch, sleep: quickSleep, read: fs.io.read, errorPath: errPath, before, timeoutMs: 1000, ...over });
const errKey = (fs) => `${fs.home}/settings.error`;
const run = (fs, verdict) => safeWrite({ io: fs.io, home: fs.home, rel: 'settings.json', expected: SETTINGS, newText: NEXT, verdict });

test('증거 (c) 허더가 쓴 뒤에 오류 파일을 만들면 → 원복(바이트 동일), 오류 파일도 사라진다', async () => {
  const fs = makeFs({ 'settings.json': SETTINGS });
  fs.hooks.afterWrite = (path, text, store) => { if (path.endsWith('/settings.json') && text === SETTINGS) store.delete(errKey(fs)); };   // 원복하면 허더가 오류 파일을 지움
  const w = scriptedWatch([() => { fs.store.set(errKey(fs), 'zoom must be <= 1'); return [errKey(fs)]; }]);
  const r = await run(fs, verdictFor(fs, w));
  assert.deepEqual([r.ok, r.stage, r.rolledBack], [false, 'verify', true]);
  assert.match(r.msg, /거절|zoom/);
  assert.equal(fs.get('settings.json'), SETTINGS);
  assert.equal(fs.has('settings.error'), false);
});

test('확신이 없으면(시간 초과) 원복하지 않고 알린다 — 파일은 새 내용 그대로, 쓰기는 한 번뿐', async () => {
  const fs = makeFs({ 'settings.json': SETTINGS });
  const w = scriptedWatch([]);
  const r = await run(fs, verdictFor(fs, w));
  assert.deepEqual([r.ok, r.changed, r.stage, r.unconfirmed], [true, true, 'unconfirmed', true]);
  assert.match(r.msg, /확인하지 못/);
  assert.match(r.msg, /원복하지 않/);
  assert.equal(fs.get('settings.json'), NEXT);
  assert.equal(fs.writes('settings.json').length, 1, '원복 쓰기가 없었다');
  assert.equal(fs.get('settings.json.bak-customizer-original'), SETTINGS, '백업은 있어 직접 되돌릴 수 있다');
});

test('verdict 가 명시적으로 clear 를 주면 정상 저장', async () => {
  const fs = makeFs({ 'settings.json': SETTINGS });
  const r = await run(fs, async () => ({ state: 'clear' }));
  assert.deepEqual([r.ok, r.stage], [true, 'done']);
});

test('verdict 함수가 예외를 던져도 원복하지 않고 unconfirmed 로 알린다', async () => {
  const fs = makeFs({ 'settings.json': SETTINGS });
  const r = await run(fs, async () => { throw new Error('watch exploded'); });
  assert.deepEqual([r.ok, r.stage], [true, 'unconfirmed']);
  assert.equal(fs.get('settings.json'), NEXT);
  assert.equal(fs.writes('settings.json').length, 1);
});

test('허더 오류를 감지했어도 그 사이 다른 곳이 파일을 또 바꿨다면 원복하지 않는다(남의 변경을 덮지 않음)', async () => {
  const fs = makeFs({ 'settings.json': SETTINGS });
  const theirs = '{\r\n  "zoom": 0.5\r\n}\r\n';
  const w = scriptedWatch([() => { fs.store.set(errKey(fs), 'bad'); fs.store.set(`${fs.home}/settings.json`, theirs); return [errKey(fs)]; }]);
  const r = await run(fs, verdictFor(fs, w));
  assert.deepEqual([r.ok, r.stage, r.rolledBack], [false, 'verify', false]);
  assert.match(r.msg, /다른 곳/);
  assert.equal(fs.get('settings.json'), theirs);
  assert.equal(fs.writes('settings.json').length, 1);
});

test('옛 방식 verdict(문자열·null)도 그대로 동작한다', async () => {
  const fs1 = makeFs({ 'settings.json': SETTINGS });
  assert.deepEqual((await run(fs1, async () => 'late error')).rolledBack, true);
  const fs2 = makeFs({ 'settings.json': SETTINGS });
  assert.equal((await run(fs2, async () => null)).stage, 'done');
});

test('verdict.js 는 모드에 없는 setTimeout·setInterval 을 쓰지 않고, 쓰기 함수도 부르지 않는다', () => {
  const src = readFileSync(new URL('../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/verdict.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(src, /setTimeout|setInterval|writeTextFile|\.write\(|safeWrite/);
});
