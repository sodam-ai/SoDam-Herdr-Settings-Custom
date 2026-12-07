// 1-6 읽기 전용 화면: 모드 폴더 정적 검사 + 허더 공식 검사(herdr-app check)를 임시 설정 폴더에서 돌린다 (D1·D4)
// 진짜 설정 폴더는 건드리지 않는다: 임시 폴더에 mods/<이름>/ 로 복사하고 HERDR_APP_HOME=임시 폴더 로 검사한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdtempSync, mkdirSync, copyFileSync, existsSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, basename } from 'node:path';

const MOD = new URL('../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/', import.meta.url);
const files = readdirSync(MOD).filter((n) => n === 'mod.json' || n.endsWith('.js'));
const read = (n) => readFileSync(new URL(n, MOD), 'utf8');
const APP = process.env.HERDR_APP_EXE || join(process.env.LOCALAPPDATA || '', 'Programs', 'herdr-app', 'herdr-app.exe');

test('모드 폴더에는 mod.json 과 .js 만 있다(백업·소유 목록 등 쓰기 산출물이 없음, D8)', () => {
  assert.deepEqual(readdirSync(MOD).filter((n) => !files.includes(n)), []);
  assert.ok(files.includes('mod.json') && files.includes('main.js'));
});

test('모드 코드는 Node API 를 쓰지 않는다(허더 모드는 Node 없이 동작)', () => {
  for (const f of files.filter((n) => n.endsWith('.js'))) {
    const src = read(f);
    assert.doesNotMatch(src, /from\s+["']node:|require\(|process\.|child_process|\bfs\./, f);
    for (const m of src.matchAll(/from\s+["']([^"']+)["']/g)) assert.match(m[1], /^(\.\/[a-z-]+\.js|herdr|gpui-kit|gpui-base)$/, `${f}: 모르는 import ${m[1]}`);
  }
});

test('S8 네트워크·프로그램 실행·비밀값 없음', () => {
  for (const f of files.filter((n) => n.endsWith('.js'))) {
    const src = read(f).replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(src, /\bfetch\(|XMLHttpRequest|WebSocket|(?<![.\w])exec\(|\bhc\(|\beval\(|new Function/, f);
    assert.doesNotMatch(src, /(api[_-]?key|secret|password|token)\s*[:=]/i, f);
  }
});

test('1-6 화면(main.js·view-model.js)은 쓰기 함수를 부르지도 가져오지도 않는다', () => {
  for (const f of ['main.js', 'view-model.js']) {
    const src = read(f).replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(src, /writeTextFile|safeWrite|runSelfTest|saveOwned|\.write\(/, f);
  }
});

test('C 쓰기 통로는 둘뿐: writeTextFile 은 herdr-io.js 만, runSelfTest 는 write-check.js 만 가져온다', () => {
  const code = (f) => read(f).replace(/\/\/.*$/gm, '');
  for (const f of files.filter((n) => n.endsWith('.js'))) {
    const src = code(f);
    if (f !== 'herdr-io.js') assert.doesNotMatch(src, /\bwriteTextFile\b/, `${f}: writeTextFile 은 herdr-io.js 에만 있어야 함`);
    if (!['write-check.js', 'selftest.js'].includes(f)) assert.doesNotMatch(src, /\brunSelfTest\b/, `${f}: runSelfTest 는 write-check.js 만 부름`);
  }
  assert.match(code('herdr-io.js'), /writeTextFile/);
  assert.match(code('write-check.js'), /import \{ runSelfTest \} from "\.\/selftest\.js"/);
  // 허더 설정(settings·keys·themes·소유 목록)을 쓰는 모듈(safe-write·owned 저장)은 이 단계의 쓰기 통로 어디에도 연결되지 않는다
  for (const f of ['main.js', 'herdr-io.js', 'write-check.js']) assert.doesNotMatch(code(f), /safe-write\.js|\bsafeWrite\b|\bapplyPreview\b/, f);
  // main.js 는 읽기용 herdr 함수만 가져오고, 쓰기는 ./write-check.js · ./herdr-io.js 를 거친다
  const imp = /import \{([^}]*)\} from "herdr";/.exec(code('main.js'));
  assert.ok(imp && !/writeTextFile/.test(imp[1]));
});

test('허더에서 가져오는 기능은 파일별 허용 목록뿐(run·exec·hc·setShared 같은 "무언가를 바꾸는" 기능이 몰래 늘지 않게)', () => {
  const allowed = {
    'main.js': ['settings', 'keys', 'themes', 'theme', 'appHome', 'readTextFile', 'updates', 'props', 'closeOverlay'],
    'herdr-io.js': ['readTextFile', 'writeTextFile', 'checking'],
  };
  const seen = [];
  for (const f of files.filter((n) => n.endsWith('.js'))) {
    const src = read(f).replace(/\/\/.*$/gm, '');
    for (const m of src.matchAll(/(?:import|export)\s+([^;]*?)\s+from\s+["']herdr["']/g)) {
      const braces = /^\{([^}]*)\}$/.exec(m[1].trim());
      assert.ok(braces, `${f}: herdr 는 이름을 하나씩 적어 가져와야 함(전체 가져오기 금지): ${m[1]}`);
      for (const name of braces[1].split(',').map((x) => x.trim()).filter(Boolean)) assert.ok((allowed[f] || []).includes(name), `${f}: 허용 목록에 없는 허더 기능 ${name}`);
      seen.push(f);
    }
    assert.doesNotMatch(src, /import\s*\(\s*["']herdr["']\s*\)|import\s+["']herdr["']/, f);
  }
  assert.deepEqual([...new Set(seen)].sort(), ['herdr-io.js', 'main.js']);
});

test('2-0a 테마 쓰기 통로: safeWrite·applyPreview 는 theme-copy.js 만 가져온다(main·write-check·herdr-io 는 못 가져옴), 쓰기 함수 호출은 io 를 거친다', () => {
  const code = (f) => read(f).replace(/\/\/.*$/gm, '');
  for (const f of files.filter((n) => n.endsWith('.js'))) {
    const src = code(f);
    if (!['theme-copy.js', 'preview.js', 'safe-write.js', 'owned.js', 'profile.js'].includes(f)) assert.doesNotMatch(src, /\bapplyPreview\b|\bsafeWrite\b/, `${f}: 쓰기 통로(applyPreview·safeWrite)는 theme-copy.js 를 거쳐야 함`);
  }
  assert.match(code('theme-copy.js'), /import \{[^}]*applyPreview[^}]*\} from "\.\/preview\.js"/);
  assert.doesNotMatch(code('theme-copy.js'), /\bwriteTextFile\b|\bfrom "herdr"/, 'theme-copy.js 는 순수 계산 + 받은 io 만 쓴다');
  assert.match(code('main.js'), /import \{[^}]*applyThemeCopy[^}]*\} from "\.\/theme-copy\.js"/);
  assert.doesNotMatch(code('main.js'), /\.write\(/);
});

test('2-0a 테마 복사 화면: 쓰기 점검 통과 전에는 버튼이 없고, 미리보기→확인 두 단계이며, 직접 지우는 방법을 보여 준다', () => {
  const code = read('main.js').replace(/\/\/.*$/gm, '');
  assert.match(code, /테마 복사본 만들기/);
  assert.match(code, /themeStep\s*=\s*"preview"/, '1번째 누름은 미리보기');
  assert.match(code, /themeStep\s*=\s*"running"/);
  assert.match(code, /applyThemeCopy\(/);
  assert.match(code, /confirmThemeVisible\(/);
  assert.match(code, /파일 위치:/, '허더가 받아들이지 않을 때를 위해 파일 위치를 알려 준다');
  assert.match(code, /this\.mode\s*(!==|===)\s*"read-write"/, '쓰기 점검 통과 여부로 버튼을 막음');
  assert.match(code, /makeGate\(/);
});

test('화면 표시 이름은 "허더 커스터마이저", 모드 이름·폴더 이름은 그대로', () => {
  const modJson = JSON.parse(read('mod.json'));
  assert.equal(modJson.title, '허더 커스터마이저');
  const code = read('main.js').replace(/\/\/.*$/gm, '');
  assert.match(code, /\.child\("허더 커스터마이저"\)/, '화면 제목');
  assert.doesNotMatch(read('mod.json') + code, /소담 허더 커스터마이저/);
  assert.equal(basename(MOD.pathname.replace(/\/$/, '')), 'sodam-herdr-customizer');
});

test('모든 화면 맨 아래 안내는 "Esc 닫기 · 허더의 기존 설정·단축키·테마는 바꾸지 않음" 뿐이다(확인 안 된 열기 방법 문구 없음)', () => {
  const code = read('main.js').replace(/\/\/.*$/gm, '');
  assert.match(code, /child\("Esc 닫기\s+·\s+허더의 기존 설정·단축키·테마는 바꾸지 않음"\)/);
  assert.doesNotMatch(code, /열기:|mod\.open|Ctrl\+Shift\+P/, '화면 글자에 열기 방법 안내가 남아 있음');
  assert.doesNotMatch(code, /파일을 바꾸지 않음|파일을 바꾸지 않고/, '쓰기 점검 버튼이 생겼으므로 "파일을 아예 안 바꾼다"는 문구는 거짓이 됨');
});

test('C 쓰기 점검 버튼은 두 번 눌러야 실행되고, 하는 일(만드는 파일 이름)을 먼저 보여 준다', () => {
  const code = read('main.js').replace(/\/\/.*$/gm, '');
  assert.match(code, /쓰기 점검 실행/);
  assert.match(code, /customizer-selftest\.tmp/);
  assert.match(code, /checkStep\s*=\s*"confirm"/, '1번째 누름은 설명만 보여 주는 단계');
  assert.match(code, /checkStep\s*=\s*"running"/);
  assert.match(code, /performWriteCheck\(/);
  assert.match(code, /화면을 보면서 눌러 주세요/);
});

test('설계 결정(11-26, 코덱스 3~8라운드): 화면은 삭제·비교 명령(PowerShell)을 만들거나 보여 주지 않는다 — 파일 위치만 알려 주고 사용자가 직접 지운다', () => {
  const all = files.filter((n) => n.endsWith('.js')).map((n) => read(n).replace(/\/\/.*$/gm, '')).join('\n');
  assert.doesNotMatch(all, /Remove-Item|Get-FileHash|ConvertFrom-Json|\brm\s+-|\bdel\s+\//, '파괴 명령 글자가 모드 코드에 있으면 안 됨');
  assert.ok(!files.includes('cmd-text.js'), '명령 만들기 파일은 삭제됨');
  const main = read('main.js').replace(/\/\/.*$/gm, '');
  assert.match(main, /파일 위치:/, '지우고 싶을 때를 위해 파일 위치는 알려 준다');
  assert.match(main, /파일 탐색기에서 직접/);
  assert.match(main, /SELFTEST_FILE/, '점검 파일의 위치도 알려 준다');
  assert.match(main, /지금 이 테마를 쓰고 있/, '쓰는 중인 테마는 먼저 다른 테마를 고르라고 알린다');
  assert.match(main, /원본\(atom-one-dark\.json\)은 지우지 마세요/);
  assert.match(main, /무엇인지 모르겠으면 지우지 말고/, '정체를 모르는 파일은 지우지 말라고 안내');
  assert.doesNotMatch(main, /이 도구가 만듦/);
  assert.doesNotMatch(main, /이 도구가 만든 그대로|이 파일에는 점검 기록만 들어 있고/);
});

test('코덱스 지적 반영: 화면 문구가 실제 상태와 맞는다(상단 "읽기 전용" 고정·"유일한 파일"·설정 화면 확인 단정 제거, 파일이 남았을 수 있는 실패 구분)', () => {
  const main = read('main.js').replace(/\/\/.*$/gm, '');
  const vm = read('view-model.js').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(main, /pill\("읽기 전용"/, '쓰기 점검이 통과하면 쓰기가 가능하므로 항상 "읽기 전용"이라고 표시하면 안 됨');
  assert.doesNotMatch(vm, /유일한 파일/, '쓰는 파일이 2개가 됐음');
  assert.match(main, /목록에 나타난 것까지 확인/);
  assert.doesNotMatch(main, /고를 수 있습니다/, '허더 설정 화면에서 고를 수 있는지는 직접 확인되지 않았음');
  assert.match(main, /res\.stage === "verify"/, '쓴 뒤 확인 실패는 파일이 만들어졌을 수 있다고 따로 알림');
  assert.match(main, /만들어졌을 수 있/);
});

test('코덱스 2라운드 반영: 남이 바꾼 파일(충돌)에는 삭제 명령을 보여 주지 않고, 안전 탭이 "바꾼 것이 없다"고 과하게 단정하지 않는다', () => {
  const main = read('main.js').replace(/\/\/.*$/gm, '');
  const vm = read('view-model.js').replace(/\/\/.*$/gm, '');
  assert.match(main, /res\.conflict/, '충돌이면 소유를 확인할 수 없다고만 알리고 삭제 명령을 숨김');
  assert.doesNotMatch(main + vm, /지금까지 이 도구가 바꾼 것이 없습니다/, '테마 복사본·점검 파일을 만든 뒤에는 틀린 문장');
  assert.match(main, /이 도구가 넣은 단축키·설정 항목/);
});

test('코덱스 3라운드 반영: 충돌 문구가 쓰기 결과와 모순되지 않는다', () => {
  const main = read('main.js').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(main, /만들지 않았습니다\. 다른 곳에서 같은 이름/, '이 도구의 쓰기가 성공했을 수도 있으므로 "만들지 않았습니다"라고 단정하면 안 됨');
  assert.match(main, /우리가 쓴 것과 다릅니다|결과를 확인할 수 없습니다/);
});

test('코덱스 9라운드 반영: 삭제 안내 규칙은 하나다 — "확인한 경우에만 지우고, 모르면 지우지 않는다"(테마 탭·안전 탭·점검 항목 설명이 서로 어긋나지 않음)', () => {
  const main = read('main.js').replace(/\/\/.*$/gm, '');
  const st = read('selftest.js').replace(/\/\/.*$/gm, '');
  assert.match(main, /필요 없는 파일임을 확인한 경우에만 파일 탐색기에서 직접 지우고/, '테마 탭: 확인한 경우에만');
  assert.match(main, /무엇인지 모르겠으면 지우지 말고 알려 주세요/);
  assert.match(main, /라고 적혀 있을 때만/, '안전 탭: 이 도구의 점검 기록 글이 있을 때만');
  assert.match(main, /그 글이 없거나 무엇인지 모르겠으면 지우지 말고/);
  assert.doesNotMatch(main, /필요 없는 파일이면 파일 탐색기에서/);
  assert.doesNotMatch(st, /그 파일을 확인한 뒤 지우고 다시 점검하세요/, '조건 없이 "지우라"고 읽히는 문장');
  assert.match(st, /이 도구의 점검 기록이 맞을 때만 지우고 다시 점검하세요/);
});

test('허더 0.1.18 경고 대응: 허더가 모드를 검사하는 중(checking)에는 시작 때 파일 읽기(load)를 시작하지 않는다(끝나지 않은 작업이 남는다는 경고)', () => {
  const code = read('main.js').replace(/\/\/.*$/gm, '');
  assert.match(code, /if \(!herdrChecking\(\)\) this\.load\(cx\);/);
  assert.doesNotMatch(code, /^\s*this\.load\(cx\);/m, 'init 에서 load 를 무조건 부르면 안 됨');
});

test('화면 안내는 사실과 맞아야 한다: "작업 중인 창이 없을 때" 같은 조건을 달지 않고, 점검이 필요하면 안전 탭으로 가는 버튼을 준다', () => {
  const code = read('main.js').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(code, /작업 중인 창이 없을 때/, '작업 창이 늘 있는 환경이고 앱 화면이 닫혀도 작업은 유지됨(실측)');
  assert.match(code, /안전 탭으로 가기/);
  assert.match(code, /this\.tab\s*=\s*"safety"/);
  assert.match(code, /recordVersion/, '이전에 통과한 허더 버전으로 다시 점검이 필요한 이유를 설명');
});

test('화면 글자에 말줄임표(…)를 쓰지 않는다 — 허더 글꼴에서 "_" 로 깨져 보임(11-21 실제 화면에서 확인)', () => {
  for (const f of ['main.js', 'view-model.js']) assert.doesNotMatch(read(f).replace(/\/\/.*$/gm, ''), /…/, f);
});

test('허더 공식 검사(herdr-app check)가 임시 설정 폴더에서 통과한다', { skip: !existsSync(APP) && 'herdr-app.exe 가 이 PC 에 없음' }, () => {
  const home = mkdtempSync(join(tmpdir(), 'customizer-check-'));
  const dest = join(home, 'mods', 'sodam-herdr-customizer');
  mkdirSync(dest, { recursive: true });
  for (const f of files) copyFileSync(new URL(f, MOD), join(dest, f));
  writeFileSync(join(home, 'keys.json'), '{\n  "global": {}\n}\n');                   // 가짜 키 파일(진짜 것이 아님)
  const r = spawnSync(APP, ['check', dest], { env: { ...process.env, HERDR_APP_HOME: home }, encoding: 'utf8', timeout: 120000 });
  const out = `${r.stdout || ''}${r.stderr || ''}`;
  assert.equal(r.status, 0, out);
  assert.match(out, /check passed/i, out);
  assert.doesNotMatch(out, /warn/i, `경고: ${out}`);
  const created = readdirSync(home).filter((n) => !['mods', 'keys.json'].includes(n));   // 검사가 임시 폴더에 만든 것(우리 파일이 있으면 안 된다)
  assert.deepEqual(created.filter((n) => n.startsWith('customizer-')), [], `검사 중 쓰기가 일어남: ${created}`);
  console.log('  검사 출력:', out.trim().replace(/\s+/g, ' ').slice(0, 200), '| 임시 폴더:', basename(home));
});
