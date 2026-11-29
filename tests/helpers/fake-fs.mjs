// 가짜 파일 시스템: 허더의 readTextFile/writeTextFile 규칙(안내서 그대로)을 흉내 낸다.
//   write(path, text, expected): expected 가 null 이면 새 파일만(이미 있으면 거절), 아니면 지금 내용이 expected 와 같을 때만 쓴다(아니면 거절).
// 시험용 훅: beforeWrite(다른 곳에서 파일이 바뀌는 상황), afterWrite(허더가 잘못된 파일에 *.error 를 만드는 상황).
export const HOME = 'C:/Users/test user/.config/herdr-app';

export function makeFs(files = {}, home = HOME) {
  const store = new Map(Object.entries(files).map(([rel, text]) => [`${home}/${rel}`, text]));
  const calls = [];
  const hooks = { beforeWrite: null, afterWrite: null, failWriteOn: null };
  const io = {
    async read(path) { return store.has(path) ? store.get(path) : null; },
    async write(path, text, expected) {
      calls.push({ path, text, expected });
      if (hooks.failWriteOn && hooks.failWriteOn(path, text)) throw new Error('disk error (simulated)');
      if (hooks.beforeWrite) hooks.beforeWrite(path, text, store);
      const cur = store.has(path) ? store.get(path) : null;
      if (expected === null) { if (cur !== null) throw new Error('already exists'); }
      else if (cur !== expected) throw new Error('stale snapshot');
      store.set(path, text);
      if (hooks.afterWrite) hooks.afterWrite(path, text, store);
      return null;
    },
  };
  return {
    home, io, store, calls, hooks,
    get: (rel) => (store.has(`${home}/${rel}`) ? store.get(`${home}/${rel}`) : null),
    set: (rel, text) => { store.set(`${home}/${rel}`, text); },
    has: (rel) => store.has(`${home}/${rel}`),
    writes: (rel) => calls.filter((c) => c.path === `${home}/${rel}`),
  };
}

// 허더 흉내: settings.json/keys.json 이 올바른 JSON 이 아니거나 extraRule 에 걸리면 <이름>.error 를 만들고, 올바르면 지운다.
export function herdrLike(fs, extraRule = () => null) {
  fs.hooks.afterWrite = (path, text, store) => {
    const m = /\/(settings|keys)\.json$/.exec(path);
    if (!m) return;
    const errPath = path.replace(/\.json$/, '.error');
    let why = null;
    try { const j = JSON.parse(text); why = extraRule(m[1], j); } catch (e) { why = 'invalid JSON: ' + e.message; }
    if (why) store.set(errPath, why); else store.delete(errPath);
  };
}
