// 1-1 허용 파일 목록과 경로 검사 (S1·S2·P1·P3)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizePath, relativeTo, classifyRel, checkWritePath, checkReadPath, homePath } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/paths.js';

// 서로 다른 모양의 "설정 폴더"에서 같은 결과가 나와야 한다(P1·P4): 드라이브 문자, 폴더 이름, 역슬래시, 맥/리눅스 모양
const HOMES = [
  'C:\\Users\\a b\\.config\\herdr-app',
  'D:/other drive/내 폴더/herdr-app',
  '/home/someone/.config/herdr-app',
  '/Users/someone/.config/herdr-app',
  '\\\\server\\share\\herdr-app',
];
const eachHome = (fn) => HOMES.forEach((h) => fn(h, (rel) => homePath(h, rel)));

test('허용: settings.json, keys.json, themes/*.json, 우리 파일, 백업 — 어느 설정 폴더에서든 같음', () => {
  eachHome((h, p) => {
    for (const [rel, kind] of [
      ['settings.json', 'settings'], ['keys.json', 'keys'], ['themes/my-theme.json', 'theme'], ['themes/A_b.c-1.json', 'theme'],
      ['customizer-owned.json', 'own'], ['customizer-selftest.tmp', 'own'], ['customizer-profile-work_pc.json', 'profile'],
      ['keys.json.bak-customizer-original', 'backup'], ['settings.json.bak-customizer-3', 'backup'], ['themes/x.json.bak-customizer-5', 'backup'],
      ['customizer-owned.json.bak-customizer-1', 'backup'],
    ]) {
      const r = checkWritePath(h, p(rel));
      assert.deepEqual([r.ok, r.kind, r.rel], [true, kind, rel], `${h} → ${rel}`);
    }
  });
});

test('허더 기본 파일·기본 레이아웃·기본 모드는 거절한다 (S2)', () => {
  eachHome((h, p) => {
    for (const rel of ['layouts/main.json', 'layouts/my.json', 'mods/tabs/main.js', 'mods/sodam-herdr-customizer/main.js', 'programs.json', 'view.json', 'shared.json', 'window.json', 'installed.json']) {
      const r = checkWritePath(h, p(rel));
      assert.deepEqual([r.ok, r.reason], [false, 'default-file'], rel);
    }
  });
});

test('그 밖의 파일·변형 이름은 거절한다 (S1)', () => {
  eachHome((h, p) => {
    for (const rel of [
      'AGENTS.md', 'icons/a.svg', 'themes/sub/x.json', 'themes/x.txt', 'themes/.hidden.json', 'themes/x.json.bak',
      'Keys.json', 'KEYS.JSON', 'keys.json.', 'keys.json ', 'keys.json:stream', 'keys.json~', 'keys.json.bak-before-x',
      'keys.json.bak-customizer-6', 'keys.json.bak-customizer-0', 'keys.json.bak-customizer-', 'keys.json.bak-customizer-original2',
      'layouts/main.json.bak-customizer-1', 'customizer-profile-.json', 'customizer-profile-a/b.json', 'customizer-owned.json.bak-customizer-1.bak-customizer-1',
      'themes/con.json', 'themes/NUL.json', 'themes/com1.json', 'themes/lpt9.x.json', 'themes/aux.json',
    ]) {
      const r = checkWritePath(h, p(rel));
      assert.equal(r.ok, false, rel);
    }
  });
});

test('설정 폴더 밖과 .. 로 빠져나가는 경로는 거절한다', () => {
  const home = 'C:/Users/x/.config/herdr-app';
  for (const t of [
    'C:/Users/x/.config/keys.json', 'C:/Users/x/.config/herdr-app/../keys.json', 'C:/Users/x/.config/herdr-app/themes/../../keys.json',
    'C:\\Users\\x\\.config\\herdr-app\\..\\..\\.ssh\\config', 'D:/Users/x/.config/herdr-app/keys.json', '/etc/passwd',
    'C:/Users/x/.config/herdr-app-evil/keys.json', 'C:/Users/x/.config/herdr-appkeys.json',
  ]) {
    assert.equal(checkWritePath(home, t).ok, false, t);
  }
  assert.equal(checkWritePath(home, 'C:/Users/x/.config/herdr-app/themes/../keys.json').ok, true, '.. 가 폴더 안에서 풀리는 건 허용');
  assert.equal(checkWritePath(home, 'C:/Users/x/.config/herdr-app/themes/../../x').reason, 'outside-home');
});

test('이상한 입력은 bad-path', () => {
  for (const t of [null, undefined, 42, '', 'C:foo', 'a\u0000b', {}]) assert.equal(checkWritePath('C:/h', t).reason, 'bad-path', String(t));
  assert.equal(checkWritePath('', 'C:/h/keys.json').reason, 'bad-path');
  assert.equal(checkWritePath('C:/h', 'C:/h').ok, false);
});

test('드라이브 문자·폴더 이름 대소문자는 구분하지 않지만 파일 이름은 정확히 맞아야 한다', () => {
  assert.equal(checkWritePath('c:/Users/X/.config/Herdr-App', 'C:\\USERS\\x\\.CONFIG\\herdr-app\\keys.json').ok, true);
  assert.equal(checkWritePath('c:/Users/X/.config/Herdr-App', 'C:\\USERS\\x\\.CONFIG\\herdr-app\\KEYS.json').ok, false);
});

test('읽기 허용 범위: 설정 폴더 안이면 어디든, 밖은 거절', () => {
  const home = '/home/u/.config/herdr-app';
  assert.deepEqual(checkReadPath(home, home + '/view.json'), { ok: true, rel: 'view.json' });
  assert.equal(checkReadPath(home, home + '/../.ssh/id_rsa').ok, false);
  assert.equal(checkReadPath(home, '/etc/passwd').reason, 'outside-home');
  assert.equal(checkReadPath(home, home).ok, false);
});

test('homePath: "/" 로 이어 붙이고 위험한 상대 경로는 null', () => {
  assert.equal(homePath('C:\\Users\\a\\h', 'themes/x.json'), 'C:/Users/a/h/themes/x.json');
  for (const bad of ['', '/abs', '../x', 'a/../../x', null]) assert.equal(homePath('C:/h', bad), null, String(bad));
});

test('코덱스 지적: Windows 공유 경로(\\\\server\\share)의 앞 두 슬래시를 하나로 줄이지 않는다(줄이면 현재 드라이브 루트로 잘못 풀림)', () => {
  assert.equal(normalizePath('\\\\server\\share\\x'), '//server/share/x');
  assert.equal(normalizePath('//server/share/x'), '//server/share/x');
  assert.equal(normalizePath('///a/b'), '/a/b', '슬래시 3개 이상은 하나');
  assert.equal(normalizePath('/a//b'), '/a/b', '중간의 겹친 슬래시는 그대로 하나로');
  assert.equal(homePath('\\\\server\\share\\herdr-app', 'themes/x.json'), '//server/share/herdr-app/themes/x.json');
  const home = '\\\\server\\share\\herdr-app';
  assert.equal(checkWritePath(home, '//server/share/herdr-app/themes/x.json').ok, true);
  assert.equal(checkWritePath(home, '\\\\server\\share\\herdr-app\\themes\\x.json').ok, true);
  assert.equal(checkWritePath(home, '/server/share/herdr-app/themes/x.json').ok, false, '다른 위치로 풀리는 경로는 같은 폴더로 보지 않음');
  assert.equal(checkWritePath('/server/share/herdr-app', '//server/share/herdr-app/themes/x.json').ok, false, '반대 방향도 마찬가지');
});

test('normalizePath / relativeTo / classifyRel 기본', () => {
  assert.equal(normalizePath('C:\\a\\.\\b\\..\\c\\'), 'C:/a/c');
  assert.equal(normalizePath('/a//b'), '/a/b');
  assert.equal(normalizePath('..'), null);
  assert.equal(relativeTo('/h', '/h/a/b.json'), 'a/b.json');
  assert.equal(relativeTo('/h', '/hh/a'), null);
  assert.deepEqual(classifyRel(''), { ok: false, reason: 'bad-path' });
});

test('P1·P3: 코드에 절대 경로·OS 분기가 없다', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const dir = new URL('../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/', import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.js'))) {
    const text = readFileSync(new URL(f, dir), 'utf8');
    assert.doesNotMatch(text, /[A-Za-z]:[\\/](Users|AI-Tool|Windows)|\/home\/|\/Users\//, `${f}: 절대 경로`);
    assert.doesNotMatch(text, /process\.platform|navigator\.platform|os\.platform|userAgent/, `${f}: OS 분기`);
  }
});
