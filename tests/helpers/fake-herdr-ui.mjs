// 가짜 허더 화면: 모드의 main.js 원본을 그대로 불러와 실행하기 위한 대역. 진짜 허더·진짜 설정 폴더는 쓰지 않는다.
// "gpui-kit"·"gpui-base"·"herdr" 가져오기를 대역으로 바꾸고(Node 의 registerHooks), 파일은 ./fake-fs.mjs 를 쓴다.
// 한계: 실제 허더의 그리기·클릭 전달·글꼴은 확인하지 못한다(사용자 화면 확인이 따로 필요).
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { makeFs, HOME } from './fake-fs.mjs';

const fixture = (name) => readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8');
export const ATOM = fixture('atom-one-dark.json');
const KEYS = fixture('keys.current-shape.json');

const HERDR_NAMES = ['settings', 'keys', 'themes', 'theme', 'appHome', 'readTextFile', 'writeTextFile', 'updates', 'props', 'closeOverlay', 'checking'];
const fake = (globalThis.__fakeHerdr = {});
const STUBS = {
  'gpui-kit': 'export class View {} export const div = () => globalThis.__fakeHerdr.el();',
  'gpui-base': 'export const v_flex = () => globalThis.__fakeHerdr.el(); export const h_flex = v_flex; export const InputState = { new: () => globalThis.__fakeHerdr.input() }; export const Input = { new: () => globalThis.__fakeHerdr.el() };',
  herdr: HERDR_NAMES.map((n) => `export const ${n} = (...a) => globalThis.__fakeHerdr.api.${n}(...a);`).join('\n'),
};
registerHooks({
  resolve: (spec, ctx, next) => (STUBS[spec] ? { url: `stub:${spec}`, shortCircuit: true } : next(spec, ctx)),
  load: (url, ctx, next) => (url.startsWith('stub:') ? { format: 'module', source: STUBS[url.slice(5)], shortCircuit: true } : next(url, ctx)),
});

// 화면 요소 대역: 어떤 꾸밈 함수를 불러도 자기 자신을 돌려주고, 글자·id·누름 처리만 기억한다.
fake.el = () => {
  const node = { kids: [], id: null, click: null };
  const proxy = new Proxy(node, {
    get(target, prop) {
      if (prop === '__node') return target;
      if (prop === 'then') return undefined;
      return (...args) => {
        if (prop === 'child') target.kids.push(args[0]);
        else if (prop === 'children') target.kids.push(...args[0]);
        else if (prop === 'id') target.id = args[0];
        else if (prop === 'w') target.width = args[0];
        else if (prop === 'on_click') target.click = args[0];
        else if (prop === 'on_key_down') target.keydown = args[0];
        else if (prop === 'track_focus') target.tracked = args[0];
        else if (prop === 'hover') args[0](fake.el());
        else if (prop === 'when' && args[0]) args[1](proxy);
        return proxy;
      };
    },
  });
  return proxy;
};
fake.input = () => ({ value: () => '', on() {} });

function walk(item, out = []) {
  if (typeof item === 'string') out.push({ text: item });
  else if (item && item.__node) { out.push({ node: item.__node }); for (const kid of item.__node.kids) walk(kid, out); }
  else out.push({ bad: item });
  return out;
}

// files: 가짜 설정 폴더에 추가할 파일. read: 읽기를 바꾸고 싶을 때(fs 를 받아 읽기 함수를 돌려줌). checking: 허더 검사 중 흉내.
// shared: 다른 화면이 쓰는 가짜 설정 폴더를 넘기면 "같은 모드를 두 곳에 연 상태"가 된다(모듈은 공유, 화면 상태는 각각).
export async function openMod({ files = {}, read = null, checking = false, version = '0.1.18', settle = true, shared = null, hideThemes = () => false, settingsValue = null, handle = null } = {}) {
  const fs = shared || makeFs({ 'keys.json': KEYS, 'themes/atom-one-dark.json': ATOM, ...files });
  const log = { reads: 0, tasks: [], errors: [], closed: [] };
  const state = { checking };
  const readFile = read ? read(fs) : (path) => fs.io.read(path);
  fake.api = {
    settings: () => settingsValue || ({ zoom: 1, sounds: { enabled: true } }),
    keys: () => [{ section: 'global', keys: 'ctrl-shift-r', action: 'mod.open:session-keeper' }],
    // 허더처럼 내장 테마 + themes/ 폴더의 .json 파일 이름
    themes: () => ['graphite', ...[...fs.store.keys()].filter((k) => k.startsWith(`${HOME}/themes/`) && k.endsWith('.json')).map((k) => k.slice(`${HOME}/themes/`.length, -5))].filter((name) => !hideThemes(name)).map((name) => ({ name, light: false, colors: {} })),
    theme: () => new Proxy({}, { get: () => '#123456' }),
    appHome: () => HOME,
    readTextFile: async (path) => { log.reads++; return readFile(path); },
    writeTextFile: (path, text, expected) => fs.io.write(path, text, expected),
    updates: () => ({ app: { version } }),
    props: () => ({ overlay: 'overlay-1' }),
    closeOverlay: (...a) => { log.closed.push(a); return null; },
    checking: () => state.checking,
  };
  const cx = {
    notify() {},
    focus_handle: () => handle || {},
    stop_propagation() {},
    sleep: async () => {},
    spawn: (fn) => { log.tasks.push(Promise.resolve().then(() => fn(cx)).catch((e) => log.errors.push(e))); },
  };
  const { default: Mod } = await import('../../herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/main.js');
  const mod = new Mod();
  mod.init({}, cx);
  const idle = async () => { let seen = -1; while (seen !== log.tasks.length) { seen = log.tasks.length; await Promise.all(log.tasks); } };
  const screen = () => {
    const items = walk(mod.render(cx));
    return { text: items.filter((i) => 'text' in i).map((i) => i.text).join('\n'), nodes: items.filter((i) => i.node).map((i) => i.node), bad: items.filter((i) => 'bad' in i) };
  };
  const button = (id) => screen().nodes.find((n) => n.id === id && n.click);
  const click = (id) => { const found = button(id); if (!found) throw new Error(`화면에 없는 버튼: ${id}`); found.click({}, cx); };
  if (settle) await idle();
  return {
    mod, fs, log, state, cx, idle, screen, button, click,
    tab: (id) => click(`sc-tab-${id}`),
    written: () => fs.calls.map((c) => c.path.slice(HOME.length + 1)),
    runWriteCheck: async () => { click('sc-tab-safety'); click('sc-check-ask'); click('sc-check-run'); await idle(); },
  };
}
export { HOME };
