// 허더 갤러리(herdr.dev/mods) 공유 구조 보호 시험.
// 근거: 허더 안내서(AGENTS.md "Layouts and mods other people made")는 모드를 "RECIPE.md + preview.png + mods/<이름>/" 폴더로 나누라고 한다.
//       실제 공유 저장소(herdr/<이름>/ 아래 같은 구성)도 같은 모양이다(2026-12-06 확인).
// 한계: 갤러리의 자동 수집 조건은 허더가 공개한 규칙 원문 밖의 것을 알 수 없다. 이 시험은 "우리가 약속한 모양과 설명이 어긋나지 않는다"만 지킨다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';

const NAME = 'sodam-herdr-customizer';
const GALLERY = new URL(`../herdr/${NAME}/`, import.meta.url);
const MOD = new URL(`mods/${NAME}/`, GALLERY);
const text = (u) => readFileSync(u, 'utf8');
const SECTIONS = ['What you see', 'How it behaves', 'Built from', 'Watch out', 'Done when'];   // 허더가 정한 RECIPE.md 순서(제목 다음 5개 절)
const HERDR_FUNCTIONS = ['settings', 'keys', 'themes', 'theme', 'appHome', 'readTextFile', 'writeTextFile', 'updates', 'props', 'closeOverlay', 'checking'];

test('G-1 갤러리 구조: RECIPE.md · preview.png · mods/<이름>/ 가 있고 옛 herdr-mod 폴더는 없다', () => {
  for (const f of ['RECIPE.md', 'RECIPE.en.md', 'preview.png']) assert.ok(existsSync(new URL(f, GALLERY)), `${f} 가 있어야 한다`);
  assert.ok(existsSync(new URL('mod.json', MOD)), 'mods/<이름>/mod.json 이 있어야 한다');
  assert.equal(JSON.parse(text(new URL('mod.json', MOD))).overlay.kind, 'dialog');
  const old = new URL('../herdr-mod/', import.meta.url);   // 작업 폴더에 빈 폴더가 남을 수는 있으니 "파일이 없다"로 확인한다
  assert.deepEqual(existsSync(old) ? readdirSync(old, { recursive: true }) : [], [], '옛 herdr-mod 안에 파일이 있으면 코드가 두 벌이 된다');
});

test('G-2 preview.png 는 진짜 PNG 이고 너무 작거나 크지 않다', () => {
  const buf = readFileSync(new URL('preview.png', GALLERY));
  assert.deepEqual([...buf.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.ok(buf.length > 5_000 && buf.length < 2_000_000, `크기 ${buf.length}`);
});

test('G-3 RECIPE.md(한국어)와 RECIPE.en.md 는 허더가 정한 순서의 절을 가진다', () => {
  for (const f of ['RECIPE.md', 'RECIPE.en.md']) {
    const t = text(new URL(f, GALLERY));
    assert.match(t, /^# .+/m, `${f}: 제목`);
    assert.match(t, /!\[[^\]]*\]\(preview\.png\)/, `${f}: preview.png 그림 연결`);
    let at = -1;
    for (const s of SECTIONS) {
      const i = t.indexOf(s, at + 1);
      assert.ok(i > at, `${f}: "${s}" 절이 앞 절보다 뒤에 있어야 한다`);
      at = i;
    }
  }
});

test('G-4 RECIPE 가 말하는 "허더 함수"는 실제 코드가 가져오는 것과 같다(말과 코드가 어긋나지 않게)', () => {
  const used = new Set();
  for (const f of readdirSync(MOD).filter((n) => n.endsWith('.js'))) {
    for (const m of text(new URL(f, MOD)).matchAll(/import\s*\{([^}]*)\}\s*from\s*["']herdr["']/g)) {
      for (const part of m[1].split(',')) { const n = part.trim().split(/\s+as\s+/)[0]; if (n) used.add(n); }
    }
  }
  for (const n of used) assert.ok(HERDR_FUNCTIONS.includes(n), `허용 목록에 없는 허더 함수: ${n}`);
  for (const f of ['RECIPE.md', 'RECIPE.en.md']) {
    const t = text(new URL(f, GALLERY));
    for (const n of used) assert.ok(t.includes('`' + n + '`'), `${f} 에 \`${n}\` 설명이 있어야 한다`);
  }
});

test('G-5 모드 코드에는 네트워크·프로그램 실행 흔적이 없다(RECIPE 의 "없음" 설명이 사실이도록)', () => {
  const banned = [/\bfetch\s*\(/, /XMLHttpRequest/, /WebSocket/, /child_process/, /https?:\/\//];
  for (const f of readdirSync(MOD).filter((n) => n.endsWith('.js'))) {
    const t = text(new URL(f, MOD));
    for (const re of banned) assert.equal(re.test(t), false, `${f}: ${re}`);
  }
  for (const f of ['RECIPE.md', 'RECIPE.en.md']) {
    const t = text(new URL(f, GALLERY));
    assert.match(t, /\bfetch\b|네트워크|network/i, `${f}: 네트워크 안내`);
  }
});

test('G-6 문서·설정에 옛 모드 경로(herdr-mod/…)가 남아 있지 않고, 새 경로 안내가 실제 폴더를 가리킨다', () => {
  const OLD = /herdr-mod[\\/]+sodam-herdr-customizer/;
  for (const f of ['README.md', 'README.en.md', 'README.html', 'README.en.html', 'THIRD-PARTY-NOTICES.md', 'package.json']) {
    assert.equal(OLD.test(text(new URL(`../${f}`, import.meta.url))), false, `${f} 에 옛 경로가 남아 있다`);
  }
  assert.match(text(new URL('../README.md', import.meta.url)), /herdr\\sodam-herdr-customizer\\mods\\sodam-herdr-customizer/);
  assert.ok(statSync(MOD).isDirectory());
});
