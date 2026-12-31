// The visitor's JavaScript runs here, away from the page, in an engine of its own: QuickJS built as plain
// JavaScript, so the site needs no eval and no new permission in its security header. The code cannot reach
// the page or the network, and it gets a memory and a time limit. Timers run on a pretend clock, so nothing
// waits. In the browser this is a module worker. The tests run it as a Node worker thread.
import { newQuickJSWASMModuleFromVariant } from './vendor/quickjs/core.mjs';
import variant from './vendor/quickjs/variant.mjs';

const node = typeof self === 'undefined' ? globalThis.process.getBuiltinModule('node:worker_threads').parentPort : null;
const send = (message) => (node ?? self).postMessage(message);
const MILLISECONDS = 1000; // for each run of the code
const TIMER_RUNS = 1000;

// console and the timers, inside the engine.
const PRELUDE = `(() => {
  const lines = [];
  let size = 0;
  const show = (v, seen, top) => {
    if (typeof v === 'string') return top ? v : "'" + v + "'";
    if (typeof v === 'bigint') return v + 'n';
    if (typeof v === 'function') return '[Function ' + (v.name || 'anonymous') + ']';
    if (v === null || typeof v !== 'object') return String(v);
    if (v instanceof Error) return v.name + ': ' + v.message;
    if (seen.has(v)) return '[Circular]';
    if (seen.size > 3) return Array.isArray(v) ? '[Array]' : '[Object]';
    seen.add(v);
    const list = (items, open, close) => items.length ? open + ' ' + items.slice(0, 40).join(', ') + (items.length > 40 ? ', …' : '') + ' ' + close : open + close;
    let out;
    if (Array.isArray(v)) out = list(v.map((x) => show(x, seen)), '[', ']');
    else if (v instanceof Map) out = 'Map(' + v.size + ') ' + list([...v].map(([k, x]) => show(k, seen) + ' => ' + show(x, seen)), '{', '}');
    else if (v instanceof Set) out = 'Set(' + v.size + ') ' + list([...v].map((x) => show(x, seen)), '{', '}');
    else if (v instanceof Promise) out = 'Promise';
    else out = list(Object.keys(v).map((k) => k + ': ' + show(v[k], seen)), '{', '}');
    seen.delete(v);
    return out;
  };
  const print = (...values) => {
    if (lines.length >= 100 || size > 3000) return;
    const line = values.map((v) => show(v, new Set(), true)).join(' ').slice(0, 1000);
    size += line.length;
    lines.push(line);
  };
  globalThis.console = { log: print, info: print, warn: print, error: print, debug: print };
  const queue = [];
  let now = 0;
  let last = 0;
  const add = (fn, ms, args, every) => {
    if (typeof fn !== 'function') throw new TypeError('A timer needs a function');
    const wait = Math.max(1, Number(ms) || 0);
    queue.push({ id: ++last, at: now + wait, every: every && wait, run: () => fn(...args) });
    return last;
  };
  const remove = (id) => { const i = queue.findIndex((t) => t.id === id); if (i >= 0) queue.splice(i, 1); };
  globalThis.setTimeout = (fn, ms, ...args) => add(fn, ms, args);
  globalThis.setInterval = (fn, ms, ...args) => add(fn, ms, args, true);
  globalThis.clearTimeout = globalThis.clearInterval = remove;
  globalThis.__tick = () => {
    if (!queue.length) return false;
    queue.sort((a, b) => a.at - b.at || a.id - b.id);
    const timer = queue[0];
    now = timer.at;
    if (timer.every) timer.at += timer.every;
    else queue.shift();
    timer.run();
    return true;
  };
  globalThis.__output = () => lines.join('\\n');
})();`;

let QuickJS;
let spoiled = false; // an engine that could not be cleaned up is not used again

// Runs the script and then, if there is one, a check. Gives what was printed, and what went wrong or
// whether the check was met.
function run(code, check) {
  const runtime = QuickJS.newRuntime();
  runtime.setMemoryLimit(32 * 1024 * 1024);
  runtime.setMaxStackSize(128 * 1024);
  const until = Date.now() + MILLISECONDS;
  let late = false;
  runtime.setInterruptHandler(() => (late ||= Date.now() > until));
  const vm = runtime.newContext();
  const out = {};
  // The result of the code, or a thrown Error with what the engine said.
  const take = (result) => {
    if (result.error) {
      const e = vm.dump(result.error);
      result.error.dispose();
      throw new Error(e?.name ? `${e.name}: ${e.message}` : String(e));
    }
    return result.value;
  };
  const value = (source, name = 'check.js') => {
    const handle = take(vm.evalCode(source, name));
    const dumped = vm.dump(handle);
    handle.dispose();
    return dumped;
  };
  const settle = () => {
    for (let ticks = 0; ; ticks++) {
      const jobs = runtime.executePendingJobs();
      if (jobs.error) take({ error: jobs.error });
      if (ticks >= TIMER_RUNS || !value('__tick()')) break;
    }
  };
  try {
    value(PRELUDE, 'console.js');
    take(vm.evalCode(code, 'script.js')).dispose();
    settle();
    out.output = value('__output()');
    if (check !== undefined) {
      value(`globalThis.__met = false; (async () => {\n${check}\n})().then((v) => { globalThis.__met = v === true; }, () => {}); 0`);
      settle();
      out.met = value('globalThis.__met');
    }
  } catch (e) {
    out.error = e.message.slice(0, 300);
    try { out.output = value('__output()'); } catch { /* the engine is past asking */ }
  } finally {
    try { vm.dispose(); runtime.dispose(); } catch { spoiled = true; }
  }
  out.late = late;
  return out;
}

const answer = ({ code, checks }) => {
  try {
    const first = run(code);
    if (first.late || first.error) return send({ ...first, spoiled });
    const results = [];
    for (const check of checks) {
      const next = run(code, check);
      if (next.late) return send({ late: true, output: first.output, spoiled });
      results.push(next.met === true);
    }
    send({ output: first.output, results, spoiled });
  } catch (e) { send({ crashed: String(e.message).slice(0, 300), spoiled: true }); }
};

try {
  QuickJS = await newQuickJSWASMModuleFromVariant(variant);
  if (node) node.on('message', answer);
  else self.addEventListener('message', (e) => answer(e.data));
  send({ ready: true });
} catch {
  send({ ready: false });
}
