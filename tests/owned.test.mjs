// 1-4 소유 목록 기록·제거 (S6) + 증거 (a): 적용 후 "기본으로 되돌리기" 하면 원본과 바이트까지 동일
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { emptyOwned, parseOwned, serializeOwned, recordEntry, forgetEntry, nextSlot, planRevert, checkEditable, loadOwned, saveOwned } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/owned.js';
import { setEntry } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/keys-patch.js';
import { safeWrite } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/safe-write.js';
import { makeFs, herdrLike } from './helpers/fake-fs.mjs';

const KEYS = readFileSync(new URL('./fixtures/keys.current-shape.json', import.meta.url), 'utf8');   // 진짜 keys.json 의 현재 모양(CRLF)
const ADD = { file: 'keys.json', section: 'global', key: 'alt-shift-y', action: 'added', value: 'tab.new' };
const REP = { file: 'keys.json', section: 'terminal', key: 'ctrl-left', action: 'replaced', value: 'send:\u001bB', previous: 'send:\u001bb' };

// 우리 도구가 하는 편집 한 번: keys.json 글자를 고치고 소유 목록에 기록한다
function edit(text, owned, e) {
  const r = setEntry(text, e.section, e.key, e.value);
  assert.ok(r.ok && r.changed, `${e.key} 편집`);
  return { text: r.text, owned: recordEntry(owned, e) };
}

test('기록은 새 객체를 돌려주고 원본 목록은 그대로(불변)', () => {
  const a = emptyOwned();
  const b = recordEntry(a, ADD);
  assert.equal(a.entries.length, 0);
  assert.equal(b.entries.length, 1);
  assert.notEqual(a, b);
  Object.freeze(b); Object.freeze(b.entries);
  assert.doesNotThrow(() => recordEntry(b, REP));
});

test('같은 칸을 다시 고치면 처음의 action·previous 를 지키고 값만 갱신', () => {
  let o = recordEntry(emptyOwned(), REP);
  o = recordEntry(o, { ...REP, value: 'send:\u001bX', previous: 'send:\u001bB' });   // 두 번째 편집의 "원래 값"은 우리가 넣었던 값이라 믿으면 안 된다
  assert.equal(o.entries.length, 1);
  assert.equal(o.entries[0].previous, 'send:\u001bb');
  assert.equal(o.entries[0].value, 'send:\u001bX');
});

test('직렬화 ↔ 파싱 왕복, 글자가 없으면 빈 목록, 깨진 파일은 오류(빈 목록으로 속이지 않음)', () => {
  const o = recordEntry(recordEntry(emptyOwned(), ADD), REP);
  assert.deepEqual(parseOwned(serializeOwned(o)), { ok: true, owned: o });
  assert.deepEqual(parseOwned(null), { ok: true, owned: emptyOwned() });
  for (const bad of ['{', '[]', '{"v":2,"entries":[]}', '{"v":1,"entries":[{"file":"keys.json"}]}', '{"v":1,"entries":[{"file":"a","section":"b","key":"c","action":"replaced","value":"x"}]}']) {
    assert.equal(parseOwned(bad).ok, false, bad);
  }
});

test('백업 순환 칸: 1→2→3→4→5→1, 파일별로 따로', () => {
  let o = emptyOwned();
  const slots = [];
  for (let i = 0; i < 7; i++) { const r = nextSlot(o, 'keys.json'); slots.push(r.slot); o = r.owned; }
  assert.deepEqual(slots, [1, 2, 3, 4, 5, 1, 2]);
  assert.equal(nextSlot(o, 'settings.json').slot, 1);
});

test('증거 (a) 편집 3개 적용 → 기본으로 되돌리기 = 원본과 바이트까지 동일, 목록 비어짐', () => {
  let s = { text: KEYS, owned: emptyOwned() };
  s = edit(s.text, s.owned, ADD);
  s = edit(s.text, s.owned, REP);
  s = edit(s.text, s.owned, { file: 'keys.json', section: 'terminal', key: 'ctrl-alt-j', action: 'added', value: 'terminal.copy' });
  assert.notEqual(s.text, KEYS);
  const r = planRevert(s.owned, { 'keys.json': s.text });
  assert.equal(r.texts['keys.json'], KEYS);
  assert.equal(r.owned.entries.length, 0);
  assert.deepEqual(r.results.map((x) => x.outcome).sort(), ['removed', 'removed', 'restored']);
});

test('S6 사용자가 직접 넣은 항목·직접 바꾼 항목은 되돌리기가 건드리지 않는다', () => {
  let s = { text: KEYS, owned: emptyOwned() };
  s = edit(s.text, s.owned, ADD);
  s = edit(s.text, s.owned, REP);
  const mine = setEntry(s.text, 'global', 'ctrl-alt-9', 'tab.close').text;                  // 사용자가 직접 추가(소유 목록에 없음)
  const changed = setEntry(mine, 'global', 'alt-shift-y', 'tab.rename').text;               // 우리가 넣은 키를 사용자가 나중에 다른 동작으로 바꿈
  const r = planRevert(s.owned, { 'keys.json': changed });
  const j = JSON.parse(r.texts['keys.json']);
  assert.equal(j.global['ctrl-alt-9'], 'tab.close', '사용자가 넣은 항목 유지');
  assert.equal(j.global['alt-shift-y'], 'tab.rename', '사용자가 바꾼 값 유지');
  assert.equal(j.terminal['ctrl-left'], 'send:\u001bb', '우리 것은 원래대로');
  const outcomes = Object.fromEntries(r.results.map((x) => [x.entry.key, x.outcome]));
  assert.deepEqual(outcomes, { 'alt-shift-y': 'user-changed', 'ctrl-left': 'restored' });
  assert.equal(r.owned.entries.length, 0, '사용자가 바꾼 것은 더 이상 우리 소유가 아님');
});

test('이미 없는 항목은 already-gone 으로 목록에서만 뺀다', () => {
  const o = recordEntry(emptyOwned(), { ...ADD, key: 'ctrl-alt-0', value: 'x.y' });
  const r = planRevert(o, { 'keys.json': KEYS });
  assert.equal(r.texts['keys.json'], KEYS);
  assert.equal(r.results[0].outcome, 'already-gone');
  assert.equal(r.owned.entries.length, 0);
});

test('아직 지원하지 않는 파일(settings.json)·읽지 못한 파일은 건드리지 않고 목록에 남긴다', () => {
  const o = recordEntry(recordEntry(emptyOwned(), { file: 'settings.json', section: '', key: 'zoom', action: 'added', value: '1' }), ADD);
  const r = planRevert(o, { 'keys.json': setEntry(KEYS, 'global', 'alt-shift-y', 'tab.new').text });
  assert.deepEqual(r.results.map((x) => x.outcome).sort(), ['removed', 'unsupported']);
  assert.equal(r.owned.entries.length, 1);
  assert.equal(r.owned.entries[0].file, 'settings.json');
});

test('S6 세션키퍼·오케스트레이션이 연결한 mod.open 줄은 편집 불가로 판정한다', () => {
  assert.equal(checkEditable('mod.open:session-keeper').ok, false);
  assert.equal(checkEditable('mod.open:orch-manager').ok, false);
  assert.equal(checkEditable('mod.open:picker').ok, false, '다른 모드 열기 줄도 그 도구 몫');
  assert.equal(checkEditable('tab.new').ok, true);
  assert.equal(checkEditable(null).ok, true);
});

test('저장·불러오기: 안전 쓰기를 거쳐 customizer-owned.json 에 저장, 백업 파일은 안 만든다', async () => {
  const fs = makeFs({});
  const l0 = await loadOwned({ io: fs.io, home: fs.home });
  assert.deepEqual([l0.ok, l0.text], [true, null]);
  const o1 = recordEntry(l0.owned, ADD);
  const w1 = await saveOwned({ io: fs.io, home: fs.home, owned: o1, expectedText: l0.text });
  assert.equal(w1.ok, true);
  const l1 = await loadOwned({ io: fs.io, home: fs.home });
  assert.deepEqual(l1.owned, o1);
  const w2 = await saveOwned({ io: fs.io, home: fs.home, owned: forgetEntry(o1, ADD), expectedText: l1.text });
  assert.equal(w2.ok, true);
  assert.deepEqual([...fs.store.keys()].map((k) => k.slice(fs.home.length + 1)), ['customizer-owned.json']);
});

test('깨진 소유 목록 위에는 쓰지 않는다(오류로 알림)', async () => {
  const fs = makeFs({ 'customizer-owned.json': '{broken' });
  const l = await loadOwned({ io: fs.io, home: fs.home });
  assert.equal(l.ok, false);
  assert.equal(fs.get('customizer-owned.json'), '{broken');
});

test('통합 (a): 안전 쓰기로 keys.json 에 적용 → 되돌리기까지 가상 허더에서 바이트 동일, 형제 줄 보존', async () => {
  const fs = makeFs({ 'keys.json': KEYS });
  herdrLike(fs);
  let l = await loadOwned({ io: fs.io, home: fs.home });
  let cur = KEYS;
  let owned = l.owned;
  for (const e of [ADD, REP]) {
    const r = setEntry(cur, e.section, e.key, e.value);
    const w = await safeWrite({ io: fs.io, home: fs.home, verdict: (p0) => fs.io.read(p0), rel: 'keys.json', expected: cur, newText: r.text });
    assert.equal(w.ok, true, w.msg);
    cur = r.text; owned = recordEntry(owned, e);
  }
  assert.equal((await saveOwned({ io: fs.io, home: fs.home, owned, expectedText: l.text })).ok, true);

  l = await loadOwned({ io: fs.io, home: fs.home });
  const plan = planRevert(l.owned, { 'keys.json': fs.get('keys.json') });
  const w = await safeWrite({ io: fs.io, home: fs.home, verdict: (p0) => fs.io.read(p0), rel: 'keys.json', expected: fs.get('keys.json'), newText: plan.texts['keys.json'] });
  assert.equal(w.ok, true, w.msg);
  assert.equal((await saveOwned({ io: fs.io, home: fs.home, owned: plan.owned, expectedText: l.text })).ok, true);

  assert.equal(fs.get('keys.json'), KEYS, '원본과 바이트까지 동일');
  assert.match(fs.get('keys.json'), /"ctrl-shift-r": "mod\.open:session-keeper"/);
  assert.match(fs.get('keys.json'), /"ctrl-shift-m": "mod\.open:orch-manager"/);
  assert.equal(fs.get('keys.json.bak-customizer-original'), KEYS, '맨 처음 원본 백업');
  assert.equal(JSON.parse(fs.get('customizer-owned.json')).entries.length, 0);
});
