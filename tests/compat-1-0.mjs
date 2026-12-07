// 1-0 형제 도구 호환 시험.
// 우리 편집 로직(src/keys-patch.js, S12)이 세션키퍼·오케스트레이션의 설치·제거·키 변경 스크립트와 서로 방해하지 않는지 본다.
// 진짜 허더 설정 폴더는 읽기만 한다(시험 전후 지문 비교). 모든 쓰기는 임시 폴더(HERDR_APP_HOME)에서만 한다.
// 실행: node tests/compat-1-0.mjs      (환경변수 CUSTOMIZER_KEEP=1 이면 임시 폴더를 지우지 않음)
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, existsSync, rmSync, statSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir, homedir } from 'node:os';
import { join, resolve, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setEntry, removeEntry } from '../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/keys-patch.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const MUX = process.env.CUSTOMIZER_SIBLINGS || resolve(HERE, '..', '..');                    // 형제 폴더들이 모여 있는 곳
const SK = join(MUX, 'Herdr_Session-Keeper');
const ORCH = join(MUX, 'Herdr-Orchestration');
const SK_INSTALL = join(SK, 'install-herdr-mod.ps1');
const SK_SETKEY = join(SK, 'plugins', 'herdr-session-keeper', 'set-key.ps1');
const ORCH_INSTALL = join(ORCH, 'bin', 'install-herdr-mod.ps1');
const ORCH_KEYS = join(ORCH, 'bin', 'herdr-keys.mjs');
const REAL = join(homedir(), '.config', 'herdr-app');                                      // 지문 비교용(읽기만)
const FIXTURE = readFileSync(join(HERE, 'fixtures', 'keys.current-shape.json'), 'utf8');   // 진짜 keys.json 의 현재 모양(바이트 그대로)

let pass = 0, bad = 0;
const check = (label, ok, detail = '') => { if (ok) { pass++; console.log('  PASS', label); } else { bad++; console.log('  FAIL', label, detail ? '→ ' + detail : ''); } };
const sha = (b) => createHash('sha256').update(b).digest('hex');
const head = (s, n = 160) => String(s).replace(/\s+/g, ' ').slice(0, n);

// ---- 진짜 설정 폴더 지문(시험 전후가 같아야 한다) ----
function fingerprint() {
  const o = {};
  for (const f of ['keys.json', 'settings.json']) { const p = join(REAL, f); o[f] = existsSync(p) ? sha(readFileSync(p)) : null; }
  o.keyFiles = existsSync(REAL) ? readdirSync(REAL).filter((n) => n.startsWith('keys.json')).sort() : null;
  o.mods = existsSync(join(REAL, 'mods')) ? readdirSync(join(REAL, 'mods')).sort() : null;
  return JSON.stringify(o);
}

// ---- 형제 스크립트 실행(항상 임시 폴더를 가리킨다) ----
const envFor = (home) => ({ ...process.env, HERDR_APP_HOME: home });
function ps(script, args, home) {
  const r = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, ...args], { env: envFor(home), encoding: 'utf8', timeout: 180000 });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}
function node(script, args, home) {
  const r = spawnSync(process.execPath, [script, ...args], { env: envFor(home), encoding: 'utf8', timeout: 60000 });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}

// ---- 줄 도우미 ----
const SIB_LINE = /^[ \t]*"[^"\\]+"[ \t]*:[ \t]*"mod\.open:(session-keeper|orch-manager)",?\r?\n/gm;
const withoutSiblings = (t) => t.replace(SIB_LINE, '');
const countAction = (t, action) => (t.match(new RegExp('"mod\\.open:' + action + '"', 'g')) || []).length;
const keyOf = (t, action) => { const m = new RegExp('"([^"\\\\]+)"\\s*:\\s*"mod\\.open:' + action + '"').exec(t); return m ? m[1] : null; };
const validJson = (t) => { try { JSON.parse(t.charCodeAt(0) === 0xfeff ? t.slice(1) : t); return true; } catch { return false; } };
const parsed = (t) => JSON.parse(t);

// ============================================================ A. 순수 단위 시험(편집 로직)
console.log('\n[A] 편집 로직 단위 시험');
{
  const g = (r) => r.ok && r.changed;
  const a = setEntry(FIXTURE, 'global', 'alt-shift-y', 'tab.new');
  check('A1 global 끝에 한 줄 추가', g(a) && parsed(a.text).global['alt-shift-y'] === 'tab.new');
  check('A2 추가한 줄은 맨 끝(마지막 항목)이고 앞 줄에만 쉼표가 붙음', /"shift-f2": "space\.rename",\r\n    "alt-shift-y": "tab\.new"\r\n  \},/.test(a.text), head(a.text.slice(a.text.indexOf('shift-f2') - 5, a.text.indexOf('shift-f2') + 90)));
  check('A3 CRLF 보존(맨 줄바꿈 \\n 없음)', !/[^\r]\n/.test(a.text));
  const back = removeEntry(a.text, 'global', 'alt-shift-y');
  check('A4 추가 → 제거하면 원본과 바이트까지 동일', back.ok && back.text === FIXTURE);
  const b = setEntry(FIXTURE, 'terminal', 'ctrl-left', 'send:\u001bB');
  check('A5 값 바꾸기: 그 줄의 값만 바뀜', g(b) && parsed(b.text).terminal['ctrl-left'] === 'send:\u001bB' && withoutSiblings(b.text).split('\r\n').length === withoutSiblings(FIXTURE).split('\r\n').length);
  const b2 = setEntry(b.text, 'terminal', 'ctrl-left', 'send:\u001bb');
  check('A6 값 바꾸기 → 원래 값으로 되돌리면 바이트까지 동일', b2.ok && b2.text === FIXTURE);
  const c = setEntry(FIXTURE, 'terminal', 'ctrl-alt-j', 'terminal.copy');
  check('A7 마지막 항목 뒤에 추가하면 앞 줄에 쉼표가 생김', g(c) && /"ctrl-v": "terminal\.paste_image",\r\n    "ctrl-alt-j": "terminal\.copy"\r\n  \}/.test(c.text));
  check('A8 terminal 마지막 줄 추가 → 제거하면 쉼표까지 원상 복구(바이트 동일)', removeEntry(c.text, 'terminal', 'ctrl-alt-j').text === FIXTURE);
  const same = setEntry(FIXTURE, 'global', 'ctrl-shift-p', 'app.palette');
  check('A9 이미 같은 값이면 바꾸지 않음(changed=false, 같은 글자)', same.ok && !same.changed && same.text === FIXTURE);
  check('A10 없는 키 제거는 아무것도 안 함', (() => { const r = removeEntry(FIXTURE, 'global', 'ctrl-alt-9'); return r.ok && !r.changed && r.text === FIXTURE; })());
  const bom = setEntry('﻿' + FIXTURE, 'global', 'alt-shift-y', 'tab.new');
  check('A11 BOM 이 있으면 그대로 보존', bom.ok && bom.text.charCodeAt(0) === 0xfeff && validJson(bom.text));
  const lf = FIXTURE.replace(/\r\n/g, '\n');
  const lfa = setEntry(lf, 'global', 'alt-shift-y', 'tab.new');
  check('A12 LF 파일은 LF 로 추가(\\r 없음), 되돌리면 동일', lfa.ok && !/\r/.test(lfa.text) && removeEntry(lfa.text, 'global', 'alt-shift-y').text === lf);
  const tab = FIXTURE.replace(/^ {4}"/gm, '\t"');
  const taba = setEntry(tab, 'global', 'alt-shift-y', 'tab.new');
  check('A13 탭 들여쓰기도 따라가고 되돌리면 동일', taba.ok && /\n\t"alt-shift-y"/.test(taba.text) && removeEntry(taba.text, 'global', 'alt-shift-y').text === tab);
  const nasty = 'send:"\\\n\u0007é한';
  const na = setEntry(FIXTURE, 'terminal', 'ctrl-alt-j', nasty);
  check('A14 따옴표·역슬래시·줄바꿈·한글이 든 값도 올바른 JSON 으로 저장', na.ok && parsed(na.text).terminal['ctrl-alt-j'] === nasty && removeEntry(na.text, 'terminal', 'ctrl-alt-j').text === FIXTURE);
  const r1 = setEntry('{"global":{"a":"b"}}', 'global', 'c', 'd');
  check('A15 한 줄로 붙은 JSON 은 거절(원문 그대로, 이유 반환)', !r1.ok && r1.reason === 'unsupported-layout' && !('text' in r1), JSON.stringify(r1));
  const r2 = setEntry(FIXTURE, 'nope', 'x', 'y');
  check('A16 없는 구역은 거절', !r2.ok && r2.reason === 'section-not-found');
  const r3 = setEntry('{\n  "global": {\n    "a": "b",\n    "a": "c"\n  }\n}\n', 'global', 'x', 'y');
  check('A17 같은 키가 두 번 있으면 거절', !r3.ok && r3.reason === 'unsupported-layout');
  const r4 = setEntry('{\n  "global": {\n    "a": {"command": "x"}\n  }\n}\n', 'global', 'x', 'y');
  check('A18 객체 값이 있는 구역은 거절', !r4.ok && r4.reason === 'unsupported-layout');
  const trick = '{\n  "global": {\n    "a": "\\"terminal\\": {",\n    "b": "c"\n  },\n  "terminal": {\n    "t": "u"\n  }\n}\n';
  const tr = setEntry(trick, 'terminal', 'v', 'w');
  check('A19 값 글자 속의 "terminal": { 에 속지 않고 진짜 구역을 고침', tr.ok && parsed(tr.text).terminal.v === 'w' && parsed(tr.text).global.b === 'c');
}

// ============================================================ B. 형제 도구 호환(임시 폴더)
const before = fingerprint();
const homes = [];
function newHome(keysText) {
  const home = mkdtempSync(join(tmpdir(), 'customizer-1-0-'));
  homes.push(home);
  mkdirSync(join(home, 'mods'));
  writeFileSync(join(home, 'keys.json'), keysText);
  return home;
}
const rd = (h) => readFileSync(join(h, 'keys.json'), 'utf8');
const wr = (h, t) => writeFileSync(join(h, 'keys.json'), t);

function matrix(name, K0) {
  console.log(`\n[B] ${name}`);
  const home = newHome(K0);
  const noSib = withoutSiblings(K0);

  // 우리 편집 3가지(전부 적용 / 전부 되돌리기)
  const ours = (t) => {
    t = setEntry(t, 'global', 'alt-shift-y', 'tab.new').text;
    t = setEntry(t, 'terminal', 'ctrl-left', 'send:\u001bB').text;
    t = setEntry(t, 'terminal', 'ctrl-alt-j', 'terminal.copy').text;
    return t;
  };
  const revert = (t) => {
    t = removeEntry(t, 'terminal', 'ctrl-alt-j').text;
    t = setEntry(t, 'terminal', 'ctrl-left', 'send:\u001bb').text;
    t = removeEntry(t, 'global', 'alt-shift-y').text;
    return t;
  };
  const K1 = ours(K0);
  check('B0 우리 편집 → 되돌리기 = 원본과 바이트 동일', K1 !== K0 && revert(K1) === K0);
  const hasOurs = (t) => { try { const j = parsed(t); return j.global['alt-shift-y'] === 'tab.new' && j.terminal['ctrl-left'] === 'send:\u001bB' && j.terminal['ctrl-alt-j'] === 'terminal.copy'; } catch { return false; } };
  wr(home, K1);
  const K1noSib = withoutSiblings(K1);

  // 1) 이미 연결돼 있을 때 설치를 다시 돌려도 아무것도 안 바뀐다
  let r = ps(SK_INSTALL, [], home);
  check('B1 세션키퍼 재설치(이미 연결됨): 종료 0, keys.json 그대로', r.code === 0 && rd(home) === K1, `code=${r.code} ${head(r.out)}`);
  r = ps(ORCH_INSTALL, ['-HerdrHome', home], home);
  check('B2 오케스트레이션 재설치(이미 연결됨): 종료 0, keys.json 그대로', r.code === 0 && rd(home) === K1, `code=${r.code} ${head(r.out)}`);

  // 2) 제거: 우리가 고친 줄을 두고 형제 두 줄만 정확히 빠진다
  r = ps(SK_INSTALL, ['-Uninstall'], home);
  let t = rd(home);
  check('B3 세션키퍼 제거: 그 한 줄만 빠짐, 우리 편집 유지', r.code === 0 && countAction(t, 'session-keeper') === 0 && countAction(t, 'orch-manager') === 1 && hasOurs(t) && withoutSiblings(t) === K1noSib && validJson(t), `code=${r.code} ${head(r.out)}`);
  r = ps(ORCH_INSTALL, ['-Uninstall', '-HerdrHome', home], home);
  t = rd(home);
  check('B4 오케스트레이션 제거: 결과가 K1에서 형제 두 줄만 뺀 것과 바이트 동일', r.code === 0 && t === K1noSib && hasOurs(t), `code=${r.code} ${head(r.out)}`);

  // 3) 설치: 형제 줄이 다시 들어오고 나머지는 그대로
  r = ps(SK_INSTALL, [], home);
  t = rd(home);
  check('B5 세션키퍼 설치: 줄 1개 추가, 우리 편집·나머지 그대로', r.code === 0 && countAction(t, 'session-keeper') === 1 && keyOf(t, 'session-keeper') === 'ctrl-shift-r' && withoutSiblings(t) === K1noSib && hasOurs(t) && validJson(t), `code=${r.code} ${head(r.out)}`);
  r = ps(ORCH_INSTALL, ['-HerdrHome', home], home);
  t = rd(home);
  check('B6 오케스트레이션 설치: 줄 1개 추가, 우리 편집·나머지 그대로', r.code === 0 && countAction(t, 'orch-manager') === 1 && keyOf(t, 'orch-manager') === 'ctrl-shift-m' && withoutSiblings(t) === K1noSib && hasOurs(t) && validJson(t), `code=${r.code} ${head(r.out)}`);
  const K2 = t;                                                               // 형제 2개 + 우리 편집

  // 4) 세션키퍼 단축키 변경 도구(set-key)
  r = ps(SK_SETKEY, ['-HerdrHome', home, '-Key', 'alt-shift-y'], home);
  check('B7 set-key 가 우리가 추가한 키(alt-shift-y)와의 겹침을 감지해 거절', r.code === 1 && rd(home) === K2, `code=${r.code} ${head(r.out)}`);
  r = ps(SK_SETKEY, ['-HerdrHome', home, '-Key', 'ctrl-alt-r'], home);
  t = rd(home);
  check('B8 set-key 로 키 변경: 세션키퍼 줄만 바뀜, 우리 편집·나머지 그대로', r.code === 0 && keyOf(t, 'session-keeper') === 'ctrl-alt-r' && withoutSiblings(t) === K1noSib && hasOurs(t) && validJson(t), `code=${r.code} ${head(r.out)}`);
  r = ps(SK_SETKEY, ['-HerdrHome', home, '-Remove'], home);
  t = rd(home);
  check('B9 set-key 연결 해제: 줄만 빠짐', r.code === 0 && countAction(t, 'session-keeper') === 0 && withoutSiblings(t) === K1noSib && hasOurs(t) && validJson(t), `code=${r.code} ${head(r.out)}`);
  r = ps(SK_SETKEY, ['-HerdrHome', home, '-Reset'], home);
  t = rd(home);
  check('B10 set-key 기본으로: ctrl-shift-r 로 복귀', r.code === 0 && keyOf(t, 'session-keeper') === 'ctrl-shift-r' && withoutSiblings(t) === K1noSib && hasOurs(t) && validJson(t), `code=${r.code} ${head(r.out)}`);

  // 5) 오케스트레이션 단축키 변경 도구(herdr-keys.mjs)
  const beforeKeys = rd(home);
  r = node(ORCH_KEYS, ['set', 'alt-shift-y'], home);
  check('B11 herdr-keys 가 우리가 추가한 키와의 겹침을 감지해 거절', r.code === 1 && rd(home) === beforeKeys, `code=${r.code} ${head(r.out)}`);
  r = node(ORCH_KEYS, ['set', 'alt-shift-u'], home);
  t = rd(home);
  check('B12 herdr-keys set: 오케스트레이션 줄만 바뀜', r.code === 0 && keyOf(t, 'orch-manager') === 'alt-shift-u' && withoutSiblings(t) === K1noSib && hasOurs(t) && validJson(t), `code=${r.code} ${head(r.out)}`);
  r = node(ORCH_KEYS, ['off'], home);
  t = rd(home);
  check('B13 herdr-keys off: 줄만 빠짐', r.code === 0 && countAction(t, 'orch-manager') === 0 && withoutSiblings(t) === K1noSib && hasOurs(t) && validJson(t), `code=${r.code} ${head(r.out)}`);
  r = node(ORCH_KEYS, ['default'], home);
  t = rd(home);
  check('B14 herdr-keys default: ctrl-shift-m 로 복귀', r.code === 0 && keyOf(t, 'orch-manager') === 'ctrl-shift-m' && withoutSiblings(t) === K1noSib && hasOurs(t) && validJson(t), `code=${r.code} ${head(r.out)}`);

  // 6) 반대 방향: 형제 줄이 있는 상태에서 우리가 편집·되돌리기를 해도 형제 줄은 그대로
  const sibLines = (x) => (x.match(SIB_LINE) || []).sort().join('');
  const sibBefore = sibLines(rd(home));
  const back = revert(rd(home));
  check('B15 형제 줄이 있는 상태에서 우리 편집을 되돌리면: 형제 두 줄 그대로, 나머지는 원본과 동일', sibLines(back) === sibBefore && withoutSiblings(back) === noSib && validJson(back));
  wr(home, back);
  const again = ours(back);
  check('B16 다시 편집해도 형제 두 줄 그대로', sibLines(again) === sibBefore && hasOurs(again) && validJson(again));
  wr(home, again);
  r = ps(SK_INSTALL, ['-Uninstall'], home); const r2 = ps(ORCH_INSTALL, ['-Uninstall', '-HerdrHome', home], home);
  t = rd(home);
  check('B17 (우리 편집 상태에서) 형제 둘 모두 제거 → 최종 = K1에서 형제 줄만 뺀 것', r.code === 0 && r2.code === 0 && t === K1noSib, `codes=${r.code},${r2.code}`);
  check('B18 마지막으로 우리 편집 되돌리기 = 원본에서 형제 줄만 뺀 것과 동일', revert(t) === noSib);
}

matrix('현재 모양 그대로(CRLF·공백 4칸) — 진짜 keys.json 의 사본', FIXTURE);
matrix('줄바꿈이 LF 인 파일', FIXTURE.replace(/\r\n/g, '\n'));
matrix('들여쓰기가 탭인 파일', FIXTURE.replace(/^ {4}"/gm, '\t"'));

// ============================================================ C. 진짜 설정 폴더가 안 바뀌었는지
console.log('\n[C] 진짜 설정 폴더(읽기만 함) 지문 비교');
const after = fingerprint();
check('C1 시험 전후로 진짜 keys.json·settings.json·백업 목록·mods 목록이 동일', before === after, before === after ? '' : `\n  전: ${before}\n  후: ${after}`);

// ---- 정리: 모두 통과했을 때만 우리가 만든 임시 폴더를 지운다 ----
if (bad === 0 && !process.env.CUSTOMIZER_KEEP) {
  for (const h of homes) if (h.startsWith(tmpdir()) && basename(h).startsWith('customizer-1-0-')) rmSync(h, { recursive: true, force: true });
} else console.log('\n임시 폴더 보존:', homes.join('\n  '));

console.log(`\n결과: ${pass} 통과 / ${bad} 실패`);
process.exit(bad === 0 ? 0 : 1);
