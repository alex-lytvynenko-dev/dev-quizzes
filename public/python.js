// Checks the Python tasks in a worker. The runtime is about 6 MB to download, so it is loaded only
// when somebody runs a first check.
import { say } from './say.js';

export const limits = { seconds: 10 };
let current; // the running worker, or nothing

function start() {
  const url = new URL('./python-worker.js', import.meta.url);
  let worker;
  let listen;
  if (typeof Worker === 'function') {
    worker = new Worker(url, { type: 'module' });
    listen = (on) => {
      worker.onmessage = (e) => on(e.data);
      worker.onerror = () => on({ crashed: 'worker' });
    };
  } else {
    const { Worker: Thread } = globalThis.process.getBuiltinModule('node:worker_threads');
    worker = new Thread(url);
    listen = (on) => {
      worker.removeAllListeners('message').removeAllListeners('error');
      worker.on('message', on).on('error', () => on({ crashed: 'worker' }));
    };
  }
  const next = () => new Promise((resolve) => listen(resolve));
  const own = { worker, next, ready: next(), queue: Promise.resolve() };
  return own;
}

const stop = (own) => {
  own.worker.terminate();
  if (current === own) current = undefined;
};

// Starts loading Python, if it is not there yet.
export function loadPython() {
  current ??= start();
  return current.ready;
}

async function send(code, tests) {
  loadPython();
  const own = current;
  own.worker.ref?.();
  const state = await own.ready;
  if (!state.ready) {
    stop(own);
    throw new Error(say('Python could not be loaded. Check your connection and try again.'));
  }
  const answer = own.next();
  own.worker.postMessage({ code, tests });
  let timer;
  const late = new Promise((resolve) => { timer = setTimeout(resolve, limits.seconds * 1000, { late: true }); });
  const result = await Promise.race([answer, late]);
  clearTimeout(timer);
  // A worker that did not answer or broke down is thrown away. The next check gets a new one.
  if (result.late || result.crashed) stop(own);
  else own.worker.unref?.();
  return result;
}

let queue = Promise.resolve();
export function checkPython(task, text) {
  const done = queue.then(async () => {
    const result = await send(text, task.checks.map(([, test]) => test));
    if (result.late) return { error: say('Your code ran for more than {0} seconds. Look for a loop that never ends.', limits.seconds) };
    if (result.crashed) return { error: say('Python stopped. This happens when code uses too much memory or calls itself too deeply.') };
    const { error, output } = result;
    if (error) return { error: error.line ? say('Line {0}: {1}', error.line, error.message) : error.message, output };
    return { output, checks: task.checks.map(([label], i) => ({ text: label, ok: result.results[i] })) };
  });
  queue = done.catch(() => {});
  return done;
}
