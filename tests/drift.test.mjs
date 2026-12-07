// S13 기록과 다른 keys.json 은 "기록과 다름"으로 보여 주기만 하고, 파일은 바이트 그대로 둔다 — 가짜 파일 시스템에서만 시험한다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compareOwned, loadDrift } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/drift.js';
import { emptyOwned, recordEntry, serializeOwned } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/owned.js';
import { setEntry } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/keys-patch.js';
import { safetySummary } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/view-model.js';
import { makeFs } from './helpers/fake-fs.mjs';

const KEYS = readFileSync(new URL('./fixtures/keys.current-shape.json', import.meta.url), 'utf8');   // 진짜 keys.json 의 현재 모양(CRLF)
const ADD = { file: 'keys.json', section: 'global', key: 'alt-shift-y', action: 'added', value: 'tab.new' };
const REP = { file: 'keys.json', section: 'terminal', key: 'ctrl-left', action: 'replaced', value: 'send:\u001bB', previous: 'send:\u001bb' };
const OWNED = recordEntry(recordEntry(emptyOwned(), ADD), REP);
const APPLIED = setEntry(setEntry(KEYS, ADD.section, ADD.key, ADD.value).text, REP.section, REP.key, REP.value).text;   // 우리가 적용한 뒤의 keys.json
const HOME = makeFs({}).home;

test('기록과 같으면 ok, 항목마다 same', () => {
  const r = compareOwned(OWNED, APPLIED);
  assert.equal(r.state, 'ok');
  assert.deepEqual(r.items.map((i) => i.status), ['same', 'same']);
});

test('초기화된 keys.json(우리 편집이 사라짐): 추가했던 줄은 missing, 바꿨던 줄은 reverted → drift', () => {
  const r = compareOwned(OWNED, KEYS);
  assert.equal(r.state, 'drift');
  const by = Object.fromEntries(r.items.map((i) => [i.entry.key, i]));
  assert.equal(by['alt-shift-y'].status, 'missing');
  assert.equal(by['ctrl-left'].status, 'reverted');
});

test('사용자가 직접 다른 값으로 바꿨으면 differs 와 지금 값을 알려 준다', () => {
  const changed = setEntry(APPLIED, 'global', 'alt-shift-y', 'tab.rename').text;
  const r = compareOwned(OWNED, changed);
  assert.equal(r.state, 'drift');
  const it = r.items.find((i) => i.entry.key === 'alt-shift-y');
  assert.deepEqual([it.status, it.current], ['differs', 'tab.rename']);
});

test('파일이 없거나(null) 비었거나 깨졌으면 각각 no-file · empty · unparseable (항목은 file-problem)', () => {
  assert.equal(compareOwned(OWNED, null).state, 'no-file');
  for (const t of ['', '  \r\n']) assert.equal(compareOwned(OWNED, t).state, 'empty', JSON.stringify(t));
  assert.equal(compareOwned(OWNED, '{').state, 'unparseable');
  assert.ok(compareOwned(OWNED, null).items.every((i) => i.status === 'file-problem'));
});

test('빈 객체({})로 초기화된 파일은 구역이 없으니 전부 missing → drift', () => {
  const r = compareOwned(OWNED, '{}');
  assert.equal(r.state, 'drift');
  assert.ok(r.items.every((i) => i.status === 'missing'));
});

test('기록이 없으면 none (파일이 없어도 알릴 것이 없다). keys.json 이 아닌 파일의 기록은 unchecked 이고 drift 로 세지 않는다', () => {
  assert.deepEqual(compareOwned(emptyOwned(), null), { state: 'none', items: [] });
  const s = recordEntry(emptyOwned(), { file: 'settings.json', section: '', key: 'zoom', action: 'added', value: '1' });
  const r = compareOwned(s, KEYS);
  assert.equal(r.state, 'none');
  assert.equal(r.items[0].status, 'unchecked');
});

// 핵심 증거: 시작할 때(불러올 때) 어떤 상태의 keys.json 을 만나도 파일이 바이트 그대로이고 쓰기 호출이 0회
const SCENARIOS = {
  '우리 편집이 사라진 keys.json(초기화·업데이트 후)': { 'keys.json': KEYS, 'customizer-owned.json': serializeOwned(OWNED) },
  '사용자가 바꾼 keys.json': { 'keys.json': setEntry(APPLIED, 'global', 'alt-shift-y', 'tab.rename').text, 'customizer-owned.json': serializeOwned(OWNED) },
  '기록과 일치하는 keys.json': { 'keys.json': APPLIED, 'customizer-owned.json': serializeOwned(OWNED) },
  '빈 파일': { 'keys.json': '', 'customizer-owned.json': serializeOwned(OWNED) },
  '깨진 파일': { 'keys.json': '{ "global": ', 'customizer-owned.json': serializeOwned(OWNED) },
  '빈 객체 파일': { 'keys.json': '{}', 'customizer-owned.json': serializeOwned(OWNED) },
  'keys.json 이 통째로 없음': { 'customizer-owned.json': serializeOwned(OWNED) },
  '소유 목록이 깨짐': { 'keys.json': KEYS, 'customizer-owned.json': '{broken' },
  '소유 목록이 없음': { 'keys.json': KEYS },
};
for (const [name, files] of Object.entries(SCENARIOS)) {
  test(`S13 시작 시 파일 불변: ${name}`, async () => {
    const fs = makeFs(files);
    const before = JSON.stringify([...fs.store.entries()]);
    const a = await loadDrift({ io: fs.io, home: fs.home });
    const b = await loadDrift({ io: fs.io, home: fs.home });           // 몇 번을 불러도 같다
    assert.deepEqual(a, b);
    assert.equal(fs.calls.length, 0, '쓰기 호출 0회');
    assert.equal(JSON.stringify([...fs.store.entries()]), before, '모든 파일이 바이트 그대로(새 파일도 안 생김)');
    assert.ok(['ok', 'drift', 'none', 'no-file', 'empty', 'unparseable', 'owned-error'].includes(a.state), a.state);
  });
}

test('loadDrift 상태: 소유 목록이 깨지면 owned-error(오류 문구 포함), 없으면 none', async () => {
  const bad = await loadDrift({ io: makeFs(SCENARIOS['소유 목록이 깨짐']).io, home: HOME });
  assert.equal(bad.state, 'owned-error');
  assert.match(bad.error, /JSON/);
  assert.equal((await loadDrift({ io: makeFs(SCENARIOS['소유 목록이 없음']).io, home: HOME })).state, 'none');
});

test('화면 요약(safetySummary): "기록과 다름"으로 보여 주고, 같으면 줄이 없고, 읽지 않았으면 null', () => {
  const ownedText = serializeOwned(OWNED);
  const d = safetySummary({ ownedText, keysText: KEYS, selftestMode: 'unknown', herdrVersion: '0.1.16' });
  assert.equal(d.driftState, 'drift');
  assert.equal(d.driftLines.length, 2);
  assert.match(d.driftLines[0].text, /기록과 다름/);
  assert.match(d.driftLines.map((l) => l.text).join('\n'), /Alt\+Shift\+Y/);
  assert.match(d.driftLines.map((l) => l.text).join('\n'), /없음/);
  assert.match(d.driftNote, /자동으로 다시 적용하지 않/);
  const ok = safetySummary({ ownedText, keysText: APPLIED, selftestMode: 'unknown', herdrVersion: '0.1.16' });
  assert.deepEqual([ok.driftState, ok.driftLines.length], ['ok', 0]);
  assert.equal(safetySummary({ ownedText, selftestMode: 'unknown', herdrVersion: '0.1.16' }).driftState, null);
  const nf = safetySummary({ ownedText, keysText: null, selftestMode: 'unknown', herdrVersion: '0.1.16' });
  assert.equal(nf.driftState, 'no-file');
  assert.match(nf.driftNote, /새로 만들지 않/);
});

test('drift.js 는 쓰기 코드를 갖지 않고, main.js 는 keys.json 을 읽어 요약에 넘긴다', () => {
  const dir = new URL('../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/', import.meta.url);
  const drift = readFileSync(new URL('drift.js', dir), 'utf8').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(drift, /writeTextFile|\.write\(|safeWrite|saveOwned/);
  const main = readFileSync(new URL('main.js', dir), 'utf8').replace(/\/\/.*$/gm, '');
  assert.match(main, /keysText/);
  assert.match(main, /driftLines/);
});
