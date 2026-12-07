// 2-0a 테마 복사본 만들기 (S1·S3·S10): themes/atom-one-dark.json 을 글자 그대로 themes/customizer-atom-one-dark-copy.json 으로 복사한다.
// 진짜 설정 폴더는 건드리지 않는다. 가짜 파일 시스템과 임시 폴더에서만 시험한다(D1). 샘플은 진짜 파일을 읽기만 해서 복사한 것(CRLF 포함).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { THEME_COPY, themeRel, validateThemeText, planThemeCopy, applyThemeCopy, confirmThemeVisible } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/theme-copy.js';
import { previewText } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/preview.js';
import { selfTestHomeId } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/selftest.js';
import { makeFs } from './helpers/fake-fs.mjs';

const SRC = readFileSync(new URL('./fixtures/atom-one-dark.json', import.meta.url), 'utf8');
const REL = `themes/${THEME_COPY.name}.json`;
const OPEN = () => ({ ok: true });
// 준비 조건: 테마 만들기는 그 설정 폴더의 "통과" 점검 기록과 허더 버전이 있어야 한다.
const V = '0.1.18';
const CHECK_FILE = 'customizer-selftest.tmp';
const record = (home) => JSON.stringify({ v: 2, passed: true, confirmed: true, created: true, homeId: selfTestHomeId(home), herdrVersion: V, at: 'x', note: 'n' });
const themeFs = (files) => { const fs = makeFs(files); fs.set(CHECK_FILE, record(fs.home)); return fs; };
const plan = (over = {}) => planThemeCopy({ sourceText: SRC, targetText: null, existingNames: ['graphite', 'ink', 'moss', 'paper', 'atom-one-dark', 'win98'], ...over });
const mutate = (fn) => { const j = JSON.parse(SRC); fn(j); return JSON.stringify(j, null, 2); };

test('이름 규칙: 복사본은 customizer- 로 시작하고 허더 기본 테마·레이아웃 이름과 겹칠 수 없다', () => {
  assert.equal(THEME_COPY.source, 'atom-one-dark');
  assert.equal(THEME_COPY.name, 'customizer-atom-one-dark-copy');
  assert.equal(themeRel(THEME_COPY.name), REL);
  for (const taken of ['graphite', 'ink', 'moss', 'paper', 'atom-one-dark', 'win98', 'main', 'terminals']) assert.notEqual(THEME_COPY.name, taken);
});

test('검사: 진짜 atom-one-dark 모양(배경·글자·선택·커서·ansi 16)은 통과', () => {
  const v = validateThemeText(SRC);
  assert.equal(v.ok, true, v.why);
  assert.equal(v.bytes, 316);
  assert.equal(validateThemeText('﻿' + SRC).ok, true, 'BOM 이 있어도 읽는다');
  assert.equal(validateThemeText(mutate((j) => { j.colors = { accent: '#112233', surface: '#445566' }; })).ok, true, 'colors 는 선택 항목');
  assert.equal(validateThemeText(mutate((j) => { delete j.cursor; })).ok, true, 'cursor 는 선택 항목');
});

test('검사: 허더가 받아들일지 모르는 모양은 전부 거절한다(쓰기 전에 막는다)', () => {
  const bad = {
    '올바른 JSON 아님': '{ not json',
    '객체가 아님(배열)': '[]',
    '객체가 아님(null)': 'null',
    '빈 글자': '',
    'ansi 없음': mutate((j) => { delete j.ansi; }),
    'ansi 15개': mutate((j) => { j.ansi.pop(); }),
    'ansi 17개': mutate((j) => { j.ansi.push('#000000'); }),
    'ansi 가 배열 아님': mutate((j) => { j.ansi = 'x'; }),
    '배경 없음': mutate((j) => { delete j.background; }),
    '글자색 없음': mutate((j) => { delete j.foreground; }),
    '선택색 없음': mutate((j) => { delete j.selection; }),
    '색 모양 아님(3자리)': mutate((j) => { j.background = '#abc'; }),
    '색 모양 아님(이름)': mutate((j) => { j.foreground = 'red'; }),
    '색 모양 아님(# 없음)': mutate((j) => { j.cursor = 'abb2bf'; }),
    'ansi 안에 이상한 값': mutate((j) => { j.ansi[3] = 7; }),
    '모르는 항목': mutate((j) => { j.name = 'x'; }),
    'colors 가 객체 아님': mutate((j) => { j.colors = []; }),
    'colors 값이 색 아님': mutate((j) => { j.colors = { accent: 'blue' }; }),
    'colors 8자리 색(안내서는 테마 파일 색을 #rrggbb 로만 설명 — 허더가 받는지 근거 없음)': mutate((j) => { j.colors = { accent: '#11223344' }; }),
    'colors 이름이 이상함': mutate((j) => { j.colors = { 'A b': '#112233' }; }),
    '너무 큼': JSON.stringify({ ...JSON.parse(SRC), colors: Object.fromEntries(Array.from({ length: 1000 }, (_, i) => [`k${i}`, '#112233'])) }),
    '제어문자 포함': SRC.replace('#21252b', '#21\u0000252b'),
  };
  for (const [name, text] of Object.entries(bad)) assert.equal(validateThemeText(text).ok, false, name);
  assert.equal(validateThemeText(undefined).ok, false);
  assert.equal(validateThemeText(null).ok, false);
  assert.equal(validateThemeText(42).ok, false);
});

test('계획: 정상이면 미리보기(새 파일 1개, 원본과 같은 글자)를 만든다. 아직 아무것도 쓰지 않는다', () => {
  const p = plan();
  assert.equal(p.ok, true);
  assert.equal(p.exists, false);
  assert.equal(p.preview.rel, REL);
  assert.equal(p.preview.expected, null);
  assert.equal(p.preview.newText, SRC, '글자 그대로(CRLF 포함) 복사');
  assert.equal(p.preview.changes.length, 1);
  assert.equal(p.preview.changes[0].kind, 'added');
  assert.match(p.summary.name, /^customizer-/);
  assert.equal(p.summary.bytes, 316);
});

test('계획: 원본이 없거나 모양이 이상하면 만들지 않는다', () => {
  assert.equal(plan({ sourceText: null }).stage, 'source-missing');
  assert.equal(plan({ sourceText: undefined }).stage, 'source-missing');
  assert.equal(plan({ sourceText: '{ broken' }).stage, 'source-invalid');
  assert.equal(plan({ sourceText: mutate((j) => { j.ansi.pop(); }) }).stage, 'source-invalid');
  for (const r of [plan({ sourceText: null }), plan({ sourceText: '{ broken' })]) { assert.equal(r.ok, false); assert.equal(r.preview, undefined); }
});

test('계획: 같은 이름이 이미 있으면 덮어쓰지 않는다(같으면 "이미 있음", 다르면 거절)', () => {
  const same = plan({ targetText: SRC });
  assert.deepEqual([same.ok, same.exists, same.stage], [true, true, 'exists']);
  assert.equal(same.preview, undefined, '이미 있으면 쓸 것이 없다');
  const differs = plan({ targetText: mutate((j) => { j.background = '#000000'; }) });
  assert.deepEqual([differs.ok, differs.stage], [false, 'target-differs']);
  assert.equal(differs.preview, undefined);
  const taken = plan({ existingNames: ['graphite', THEME_COPY.name] });
  assert.deepEqual([taken.ok, taken.stage], [false, 'name-taken'], '파일은 없는데 목록에 같은 이름이 있으면(허더 내장 등) 만들지 않음');
});

test('S10 적용: 확인 id 가 없거나 다르면 아무것도 쓰지 않는다', async () => {
  const fs = themeFs({ 'themes/atom-one-dark.json': SRC, 'settings.json': '{}' });
  const p = plan().preview;
  for (const confirmedId of [undefined, '', 'wrong', p.id.slice(1)]) {
    const r = await applyThemeCopy({ herdrVersion: V, io: fs.io, home: fs.home, preview: p, confirmedId, gate: OPEN });
    assert.equal(r.ok, false);
    assert.equal(r.stage, 'not-confirmed');
  }
  assert.equal(fs.calls.length, 0);
  assert.equal(fs.has(REL), false);
  const tampered = { ...p, newText: p.newText.replace('#21252b', '#000000') };
  const r2 = await applyThemeCopy({ herdrVersion: V, io: fs.io, home: fs.home, preview: tampered, confirmedId: p.id, gate: OPEN });
  assert.equal(r2.ok, false);
  assert.equal(fs.calls.length, 0, '미리보기와 다른 내용은 확인 id 로도 적용 불가');
});

test('S10 적용: 확인하면 새 파일 1개만 생기고, 다른 파일은 바이트 그대로', async () => {
  const keys = '{\r\n  "global": {}\r\n}\r\n';
  const fs = themeFs({ 'themes/atom-one-dark.json': SRC, 'themes/win98.json': '{"w":1}', 'settings.json': '{"zoom":0.9}', 'keys.json': keys });
  const p = plan().preview;
  const r = await applyThemeCopy({ herdrVersion: V, io: fs.io, home: fs.home, preview: p, confirmedId: p.id, gate: OPEN });
  assert.equal(r.ok, true, r.msg);
  assert.equal(r.changed, true);
  assert.equal(fs.get(REL), SRC, '원본과 바이트 동일');
  assert.deepEqual([...fs.store.keys()].map((k) => k.slice(fs.home.length + 1)).sort(), [REL, CHECK_FILE, 'keys.json', 'settings.json', 'themes/atom-one-dark.json', 'themes/win98.json'].sort());
  assert.equal(fs.get(CHECK_FILE), record(fs.home), '점검 기록은 읽기만 함');
  assert.equal(fs.get('keys.json'), keys);
  assert.equal(fs.get('settings.json'), '{"zoom":0.9}');
  assert.equal(fs.get('themes/atom-one-dark.json'), SRC);
  assert.equal(fs.get('themes/win98.json'), '{"w":1}');
  assert.ok(fs.calls.every((c) => c.path.endsWith('/' + REL)), '쓰기 시도는 복사본 경로 하나뿐(백업 파일도 만들지 않음)');
});

test('S5·S4 gate 가 막으면(점검 전·검사 중) 쓰지 않는다', async () => {
  const fs = themeFs({ 'themes/atom-one-dark.json': SRC });
  const p = plan().preview;
  const r = await applyThemeCopy({ herdrVersion: V, io: fs.io, home: fs.home, preview: p, confirmedId: p.id, gate: () => ({ ok: false, why: '쓰기 점검을 아직 하지 않아 읽기 전용입니다' }) });
  assert.equal(r.ok, false);
  assert.equal(r.stage, 'gate');
  assert.equal(fs.calls.length, 0);
  assert.equal(fs.has(REL), false);
});

test('2차 잠금: 복사본 경로·내용이 아닌 미리보기는 확인 id 가 맞아도 적용하지 않는다(settings·keys·다른 테마 보호)', async () => {
  const fs = themeFs({ 'themes/atom-one-dark.json': SRC, 'themes/ink.json': '{"x":1}', 'settings.json': '{"zoom":1}', 'keys.json': '{}' });
  const diff = () => [{ kind: 'added' }];
  const others = [
    previewText('settings.json', '{"zoom":1}', '{"zoom":2}', diff),
    previewText('keys.json', '{}', '{"a":1}', diff),
    previewText('themes/ink.json', '{"x":1}', SRC, diff),
    previewText('themes/other-name.json', null, SRC, diff),
    previewText(REL, null, '{ "not": "a theme" }', diff),
    previewText(REL, '{"old":1}', SRC, diff),
  ];
  for (const p of others) {
    const r = await applyThemeCopy({ herdrVersion: V, io: fs.io, home: fs.home, preview: p, confirmedId: p.id, gate: OPEN });
    assert.equal(r.ok, false, p.rel);
    assert.equal(r.stage, 'not-allowed', p.rel);
  }
  assert.equal(fs.calls.length, 0);
  assert.equal(fs.get('settings.json'), '{"zoom":1}');
});

test('코덱스 지적: 쓰기 점검 확인 함수(gate)가 없거나 함수가 아니면 쓰지 않는다 — 호출처가 인자를 빠뜨려도 점검 없이 열리지 않게', async () => {
  for (const gate of [undefined, null, true, 'ok', {}]) {
    const fs = themeFs({ 'themes/atom-one-dark.json': SRC });
    const p = plan().preview;
    const r = await applyThemeCopy({ herdrVersion: V, io: fs.io, home: fs.home, preview: p, confirmedId: p.id, gate });
    assert.equal(r.ok, false, String(gate));
    assert.equal(r.stage, 'no-gate', String(gate));
    assert.equal(fs.calls.length, 0);
    assert.equal(fs.has(REL), false);
  }
});

test('코덱스 지적: 미리보기 뒤 쓰기 직전에 다른 곳이 같은 이름 파일을 먼저 만들면 덮어쓰지 않는다(동시 생성 방어)', async () => {
  const fs = themeFs({ 'themes/atom-one-dark.json': SRC });
  const p = plan().preview;
  fs.hooks.beforeWrite = (path, _t, store) => { if (path.endsWith('/' + REL)) store.set(path, '{"someone":"else"}'); };
  const r = await applyThemeCopy({ herdrVersion: V, io: fs.io, home: fs.home, preview: p, confirmedId: p.id, gate: OPEN });
  assert.equal(r.ok, false);
  assert.equal(r.stage, 'write');
  assert.equal(fs.get(REL), '{"someone":"else"}', '남이 만든 파일은 그대로');
});

test('허더가 규칙대로 막으면(이미 있는 파일에 새 파일로 쓰기) 덮어쓰지 않는다 — 두 번 적용해도 안전', async () => {
  const fs = themeFs({ 'themes/atom-one-dark.json': SRC });
  const p = plan().preview;
  assert.equal((await applyThemeCopy({ herdrVersion: V, io: fs.io, home: fs.home, preview: p, confirmedId: p.id, gate: OPEN })).ok, true);
  const again = await applyThemeCopy({ herdrVersion: V, io: fs.io, home: fs.home, preview: p, confirmedId: p.id, gate: OPEN });
  assert.equal(again.ok, false);
  assert.equal(again.stage, 'stale');
  assert.equal(fs.get(REL), SRC);
  assert.equal(fs.calls.length, 1, '두 번째는 쓰기 시도조차 하지 않음');
});

test('쓰기가 실패해도(디스크 오류) 예외가 밖으로 나가지 않고, 다른 파일은 그대로다', async () => {
  const fs = themeFs({ 'themes/atom-one-dark.json': SRC, 'keys.json': '{}' });
  fs.hooks.failWriteOn = () => true;
  const p = plan().preview;
  const r = await applyThemeCopy({ herdrVersion: V, io: fs.io, home: fs.home, preview: p, confirmedId: p.id, gate: OPEN });
  assert.equal(r.ok, false);
  assert.equal(fs.has(REL), false);
  assert.equal(fs.get('keys.json'), '{}');
});

test('테마 목록 확인: 새 이름이 나타나면 성공(몇 번 기다린 뒤여도), 끝내 안 나타나면 지우는 법을 안내할 수 있게 실패로 알린다', async () => {
  let n = 0;
  const slept = [];
  const sleep = async (ms) => { slept.push(ms); };
  const later = await confirmThemeVisible({ list: () => (++n >= 3 ? ['graphite', THEME_COPY.name] : ['graphite']), sleep, name: THEME_COPY.name });
  assert.equal(later.visible, true);
  assert.ok(slept.length >= 1 && slept.length <= 3);
  const never = await confirmThemeVisible({ list: () => ['graphite'], sleep: async () => {}, name: THEME_COPY.name, timeoutMs: 1000, intervalMs: 250 });
  assert.equal(never.visible, false);
  assert.match(never.why, /나타나지|보이지/);
  const first = await confirmThemeVisible({ list: () => [THEME_COPY.name], sleep: async () => { throw new Error('쓰면 안 됨'); }, name: THEME_COPY.name });
  assert.equal(first.visible, true, '처음부터 있으면 기다리지 않음');
});

test('테마 목록 확인: 목록을 못 읽거나 sleep 이 고장 나도 예외 없이 끝난다(무한 대기 없음)', async () => {
  const r1 = await confirmThemeVisible({ list: () => { throw new Error('boom'); }, sleep: async () => {}, name: 'x', timeoutMs: 500, intervalMs: 250 });
  assert.equal(r1.visible, false);
  const r2 = await confirmThemeVisible({ list: () => [], sleep: async () => { throw new Error('no sleep'); }, name: 'x', timeoutMs: 500, intervalMs: 250 });
  assert.equal(r2.visible, false);
  const r3 = await confirmThemeVisible({ list: () => 'not-an-array', sleep: async () => {}, name: 'x', timeoutMs: 500, intervalMs: 250 });
  assert.equal(r3.visible, false);
});

test('실제 디스크 통합(임시 폴더): 역슬래시·공백·한글이 섞인 설정 폴더에서 복사본 1개만 생기고 원본·다른 파일은 그대로', async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, readFileSync: rf, readdirSync, existsSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const base = mkdtempSync(join(tmpdir(), 'customizer-tc-'));
  const home = join(base, '설정 폴더 C', '.config', 'herdr-app');          // 진짜 설정 폴더가 아님
  mkdirSync(join(home, 'themes'), { recursive: true });
  writeFileSync(join(home, 'themes', 'atom-one-dark.json'), SRC);
  writeFileSync(join(home, 'themes', 'win98.json'), '{"w":1}');
  writeFileSync(join(home, 'keys.json'), '{\r\n  "global": {}\r\n}\r\n');
  writeFileSync(join(home, 'settings.json'), '{"zoom":0.8999999761581421}');
  writeFileSync(join(home, CHECK_FILE), record(home));
  const io = {
    async read(p) { return existsSync(p) ? rf(p, 'utf8') : null; },
    async write(p, text, expected) {
      const cur = existsSync(p) ? rf(p, 'utf8') : null;
      if (expected === null ? cur !== null : cur !== expected) throw new Error('stale snapshot');
      writeFileSync(p, text);
      return null;
    },
  };
  const before = ['themes/atom-one-dark.json', 'themes/win98.json', 'keys.json', 'settings.json'].map((r) => rf(join(home, r)));
  const p = planThemeCopy({ sourceText: await io.read(join(home, 'themes', 'atom-one-dark.json')), targetText: await io.read(join(home, REL)), existingNames: ['graphite', 'atom-one-dark', 'win98'] });
  assert.equal(p.ok, true, p.msg);
  const r = await applyThemeCopy({ herdrVersion: V, io, home, preview: p.preview, confirmedId: p.preview.id, gate: OPEN });
  assert.equal(r.ok, true, r.msg);
  assert.deepEqual(readdirSync(join(home, 'themes')).sort(), ['atom-one-dark.json', 'customizer-atom-one-dark-copy.json', 'win98.json']);
  assert.ok(rf(join(home, REL)).equals(Buffer.from(SRC)), '바이트 단위로 원본과 같음(CRLF 포함)');
  const after = ['themes/atom-one-dark.json', 'themes/win98.json', 'keys.json', 'settings.json'].map((x) => rf(join(home, x)));
  before.forEach((b, i) => assert.ok(b.equals(after[i]), `파일 ${i} 변경됨`));
  assert.deepEqual(readdirSync(home).sort(), [CHECK_FILE, 'keys.json', 'settings.json', 'themes'], '설정 폴더 최상위에 새 파일이 생기지 않음(백업·소유 목록 없음, 점검 파일은 미리 있던 것)');
  assert.equal(rf(join(home, CHECK_FILE), 'utf8'), record(home), '점검 기록은 읽기만 함');
  const again = planThemeCopy({ sourceText: SRC, targetText: await io.read(join(home, REL)), existingNames: ['graphite', 'atom-one-dark', 'win98', THEME_COPY.name] });
  assert.deepEqual([again.ok, again.exists], [true, true], '다시 계획하면 "이미 있음"');
});
