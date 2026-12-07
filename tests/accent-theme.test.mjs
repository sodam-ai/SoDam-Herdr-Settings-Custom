// 3단계: 강조색 1개만 바꾼 새 테마 파일(sc-<색>) 만들기. 진짜 설정 폴더는 쓰지 않는다(가짜 파일 시스템).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACCENTS, contrastRatio, inkFor, accentThemeName, buildAccentTheme, planAccentTheme, applyAccentTheme, isToolThemeName, MIN_ACCENT_CONTRAST } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/accent-theme.js';
import { validateThemeText, themeRel, applyNewThemeFile } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/theme-copy.js';
import { previewText } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/preview.js';
import { performWriteCheck } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/write-check.js';
import { TOOL_THEME_FILES } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/paths.js';
import { makeFs } from './helpers/fake-fs.mjs';

const SRC = readFileSync(new URL('./fixtures/atom-one-dark.json', import.meta.url), 'utf8');
const BASE = JSON.parse(SRC);
const V = '0.1.18';
const OPEN = () => ({ ok: true });
const REL = themeRel('sc-blue');
const NAMES = ['graphite', 'ink', 'moss', 'paper', 'atom-one-dark', 'win98'];
const plan = (over = {}) => planAccentTheme({ accentId: 'blue', sourceText: SRC, targetText: null, existingNames: NAMES, ...over });
const trustedFs = async (extra = {}) => {
  const fs = makeFs({ 'themes/atom-one-dark.json': SRC, 'settings.json': '{"zoom":1}', 'keys.json': '{}', ...extra });
  assert.equal((await performWriteCheck({ io: fs.io, home: fs.home, version: V, now: 't', isChecking: () => false })).passed, true);
  return fs;
};
const args = (fs, over = {}) => { const preview = plan().preview; return { accentId: 'blue', io: fs.io, home: fs.home, preview, confirmedId: preview.id, gate: OPEN, herdrVersion: V, ...over }; };
const snapshot = (fs) => new Map(fs.store);

test('대비 계산은 알려진 값과 맞다(검정-흰색 21:1, 같은 색 1:1, 순서 무관)', () => {
  assert.equal(Math.round(contrastRatio('#000000', '#ffffff') * 100) / 100, 21);
  assert.equal(contrastRatio('#123456', '#123456'), 1);
  assert.equal(contrastRatio('#777777', '#ffffff'), contrastRatio('#ffffff', '#777777'));
  assert.ok(Math.abs(contrastRatio('#777777', '#ffffff') - 4.48) < 0.01);
});

test('색은 6개, 이름은 sc-<색>, 고정 목록', () => {
  assert.deepEqual(ACCENTS.map((a) => a.id), ['blue', 'purple', 'green', 'orange', 'pink', 'teal']);
  for (const a of ACCENTS) {
    assert.match(a.color, /^#[0-9a-f]{6}$/);
    assert.ok(a.label);
    assert.equal(accentThemeName(a.id), `sc-${a.id}`);
  }
  assert.equal(new Set(ACCENTS.map((a) => a.color)).size, 6);
  assert.ok(Object.isFrozen(ACCENTS) && ACCENTS.every(Object.isFrozen));
  for (const bad of ['', 'red', '../x', '__proto__', 'constructor', 'BLUE', undefined, null, 3]) assert.equal(accentThemeName(bad), null, String(bad));
});

test('만들 수 있는 파일 목록(paths.js)은 색 6개 + 복사본과 정확히 같다', () => {
  assert.deepEqual([...TOOL_THEME_FILES].sort(), [themeRel('customizer-atom-one-dark-copy'), ...ACCENTS.map((a) => themeRel(accentThemeName(a.id)))].sort());
});

test('"이 도구의 이름"은 정해진 이름만이다 — 사용자의 다른 sc- 테마를 우리 것이라고 하지 않는다', () => {
  for (const n of ['sc-blue', 'sc-teal', 'customizer-atom-one-dark-copy']) assert.equal(isToolThemeName(n), true, n);
  for (const n of ['sc-my-theme', 'sc-', 'sc-red', 'graphite', 'atom-one-dark', '', undefined, 7]) assert.equal(isToolThemeName(n), false, String(n));
});

test('모든 색: 배경 대비 4.5:1 이상(강조색 글자도 읽히게), 강조색 위 글자 대비 4.5:1 이상', () => {
  assert.equal(MIN_ACCENT_CONTRAST, 4.5);
  for (const a of ACCENTS) {
    assert.ok(contrastRatio(a.color, BASE.background) >= 4.5, `${a.id} 배경 대비`);
    assert.ok(contrastRatio(a.color, inkFor(a.color)) >= 4.5, `${a.id} 글자 대비`);
  }
});

test('강조색 위 글자색은 어떤 색에서도 검정·흰색 중 더 잘 보이는 쪽이고 4.5:1 이상이다', () => {
  for (let v = 0; v < 256; v += 5) {
    const gray = `#${v.toString(16).padStart(2, '0').repeat(3)}`;
    const ink = inkFor(gray);
    assert.ok(['#000000', '#ffffff'].includes(ink));
    assert.ok(contrastRatio(gray, ink) >= 4.5, gray);
  }
});

test('만드는 내용: 원본의 색은 그대로, colors 에 accent·accent_foreground 두 개만 더한다', () => {
  for (const a of ACCENTS) {
    const text = buildAccentTheme(SRC, a.id);
    const j = JSON.parse(text);
    const { colors, ...rest } = j;
    assert.deepEqual(rest, BASE, a.id);
    assert.deepEqual(colors, { accent: a.color, accent_foreground: inkFor(a.color) });
    assert.equal(validateThemeText(text).ok, true);
    assert.equal(buildAccentTheme(SRC, a.id), text, '같은 입력이면 같은 글자');
  }
});

test('원본에 이미 있는 다른 colors 항목은 지우지 않는다', () => {
  const src = JSON.stringify({ ...BASE, colors: { surface: '#101010', accent: '#ffffff' } });
  assert.deepEqual(JSON.parse(buildAccentTheme(src, 'green')).colors, { surface: '#101010', accent: '#98c379', accent_foreground: '#000000' });
});

test('계획: 정상이면 새 파일 1개 미리보기(아직 쓰지 않음)', () => {
  const p = plan();
  assert.deepEqual([p.ok, p.exists, p.stage], [true, false, 'ready']);
  assert.equal(p.preview.rel, REL);
  assert.equal(p.preview.expected, null);
  assert.equal(p.preview.newText, buildAccentTheme(SRC, 'blue'));
  assert.deepEqual([p.summary.name, p.summary.accent, p.summary.background, p.summary.foreground], ['sc-blue', '#61afef', BASE.background, BASE.foreground]);
  assert.ok(p.summary.contrast >= 4.5 && p.summary.inkContrast >= 4.5);
});

test('계획: 모르는 색·원본 없음·원본 이상·이름 겹침·내용이 다른 기존 파일은 만들지 않는다', () => {
  for (const accentId of ['red', '../keys', '__proto__', undefined]) assert.equal(plan({ accentId }).stage, 'unknown-accent', String(accentId));
  assert.equal(plan({ sourceText: null }).stage, 'source-missing');
  assert.equal(plan({ sourceText: '{ broken' }).stage, 'source-invalid');
  assert.equal(plan({ targetText: '{"someone":"else"}' }).stage, 'target-differs');
  assert.equal(plan({ existingNames: [...NAMES, 'sc-blue'] }).stage, 'name-taken');
  const same = plan({ targetText: buildAccentTheme(SRC, 'blue') });
  assert.deepEqual([same.ok, same.exists], [true, true]);
  for (const r of [plan({ accentId: 'red' }), plan({ targetText: 'x' }), same]) assert.equal(r.preview, undefined);
});

test('계획: 원본 배경이 바뀌어 강조색이 안 보이게 되면 만들지 않는다', () => {
  const light = JSON.stringify({ ...BASE, background: '#ffffff' });
  const r = plan({ sourceText: light });
  assert.deepEqual([r.ok, r.stage], [false, 'low-contrast']);
  assert.equal(r.preview, undefined);
});

test('코덱스 지적: 원본이 colors.background 로 배경을 덮어쓰면 그 배경을 기준으로 대비를 검사하고 미리보기에도 그 색을 쓴다', () => {
  assert.equal(plan({ sourceText: JSON.stringify({ ...BASE, colors: { background: '#ffffff' } }) }).stage, 'low-contrast');
  const ok = plan({ sourceText: JSON.stringify({ ...BASE, colors: { background: '#000000', foreground: '#eeeeee' } }) });
  assert.deepEqual([ok.summary.background, ok.summary.foreground], ['#000000', '#eeeeee']);
});

test('적용: 새 파일 1개만 생기고 원본·설정·단축키는 바이트 그대로(백업도 만들지 않음)', async () => {
  const fs = await trustedFs();
  const before = snapshot(fs);
  const writes = fs.calls.length;
  const r = await applyAccentTheme(args(fs));
  assert.equal(r.ok, true, r.msg);
  assert.equal(fs.get(REL), buildAccentTheme(SRC, 'blue'));
  for (const [k, v] of before) assert.equal(fs.store.get(k), v, k);
  assert.equal(fs.store.size, before.size + 1);
  assert.deepEqual(fs.calls.slice(writes).map((c) => [c.path.slice(fs.home.length + 1), c.expected]), [[REL, null]]);
});

test('적용 2차 잠금: 확인 번호가 맞아도 "원본으로 다시 만든 글자"와 다르면 쓰지 않는다', async () => {
  const diff = () => [{ kind: 'added' }];
  const other = JSON.stringify({ ...BASE, background: '#000000' });
  for (const [label, preview, accentId] of [
    ['다른 내용', previewText(REL, null, other, diff), 'blue'],
    ['다른 경로', previewText('themes/atom-one-dark.json', null, buildAccentTheme(SRC, 'blue'), diff), 'blue'],
    ['설정 파일 경로', previewText('settings.json', null, buildAccentTheme(SRC, 'blue'), diff), 'blue'],
    ['색 이름과 내용 불일치', previewText(REL, null, buildAccentTheme(SRC, 'pink'), diff), 'blue'],
    ['모르는 색', previewText(REL, null, buildAccentTheme(SRC, 'blue'), diff), 'red'],
    ['기존 파일 덮어쓰기', previewText(REL, '{"old":1}', buildAccentTheme(SRC, 'blue'), diff), 'blue'],
  ]) {
    const fs = await trustedFs();
    const writes = fs.calls.length;
    const r = await applyAccentTheme(args(fs, { accentId, preview, confirmedId: preview.id }));
    assert.deepEqual([r.ok, r.stage], [false, 'not-allowed'], label);
    assert.equal(fs.calls.length, writes, label);
  }
});

test('적용: 미리보기 뒤 원본 테마가 바뀌면 옛 미리보기는 쓰지 않는다', async () => {
  const fs = await trustedFs();
  const a = args(fs);
  fs.set('themes/atom-one-dark.json', JSON.stringify({ ...BASE, foreground: '#ffffff' }));
  const r = await applyAccentTheme(a);
  assert.deepEqual([r.ok, r.stage], [false, 'not-allowed']);
  assert.equal(fs.has(REL), false);
});

test('적용: 점검 기록이 통과가 아니거나, 확인 번호가 틀리거나, 관문이 막으면 쓰지 않는다', async () => {
  for (const [stage, over, damage] of [
    ['no-trust', {}, (fs) => fs.set('customizer-selftest.tmp', '메모')],
    ['no-trust', { herdrVersion: undefined }, () => {}],
    ['not-confirmed', { confirmedId: 'wrong' }, () => {}],
    ['gate', { gate: () => ({ ok: false, why: '검사 중' }) }, () => {}],
    ['no-gate', { gate: undefined }, () => {}],
  ]) {
    const fs = await trustedFs();
    damage(fs);
    const writes = fs.calls.length;
    const r = await applyAccentTheme(args(fs, over));
    assert.deepEqual([r.ok, r.stage], [false, stage]);
    assert.equal(fs.calls.length, writes, stage);
    assert.equal(fs.has(REL), false);
  }
});

test('공통 통로도 themes/ 의 도구 이름 외에는 쓰지 않는다(다른 모듈이 아무 경로나 넘겨도)', async () => {
  const diff = () => [{ kind: 'added' }];
  const text = buildAccentTheme(SRC, 'blue');
  for (const rel of ['settings.json', 'keys.json', 'customizer-owned.json', 'customizer-selftest.tmp', 'themes/mine.json', 'themes/sc-my-theme.json', 'themes/atom-one-dark.json', 'themes/graphite.json', 'layouts/main.json']) {
    const fs = await trustedFs();
    const preview = previewText(rel, null, text, diff);
    const writes = fs.calls.length;
    const r = await applyNewThemeFile({ io: fs.io, home: fs.home, rel, preview, confirmedId: preview.id, gate: OPEN, herdrVersion: V });
    assert.deepEqual([r.ok, r.stage], [false, 'not-allowed'], rel);
    assert.equal(fs.calls.length, writes, rel);
  }
});

test('적용: 쓰기 직전에 남이 같은 이름을 만들면 덮어쓰지 않는다', async () => {
  const fs = await trustedFs();
  fs.hooks.beforeWrite = (path, _t, store) => { if (path.endsWith('/' + REL)) store.set(path, '{"someone":"else"}'); };
  const r = await applyAccentTheme(args(fs));
  assert.equal(r.ok, false);
  assert.equal(fs.get(REL), '{"someone":"else"}');
});
