// Checks the JavaScript tasks in a worker, so that code that runs forever can be stopped and the page
// stays usable.
import { say } from './say.js';

export const limits = { seconds: 10 }; // for the whole answer; the engine stops each run sooner
let current; // the running worker, or nothing

function start() {
  const url = new URL('./javascript-worker.js', import.meta.url);
  let worker;
  let listen;
  if (typeof Worker === 'function') {
    worker = new Worker(url, { type: 'module' });
    listen = (on) => {
      worker.onmessage = (e) => on(e.data);
      worker.onerror = () => on({ crashed: true });
    };
  } else {
    const { Worker: Thread } = globalThis.process.getBuiltinModule('node:worker_threads');
    worker = new Thread(url);
    listen = (on) => {
      worker.removeAllListeners('message').removeAllListeners('error');
      worker.on('message', on).on('error', () => on({ crashed: true }));
    };
  }
  const next = () => new Promise((resolve) => listen(resolve));
  return { worker, next, ready: next() };
}

async function send(task, code) {
  current ??= start();
  const own = current;
  own.worker.ref?.();
  const stop = () => {
    own.worker.terminate();
    if (current === own) current = undefined;
  };
  if (!(await own.ready).ready) {
    stop();
    return { error: say('The checker could not be loaded. Check your connection and try again.') };
  }
  const answer = own.next();
  own.worker.postMessage({ code, checks: task.checks.map(([, check]) => check) });
  let timer;
  const slow = new Promise((resolve) => { timer = setTimeout(resolve, limits.seconds * 1000, { late: true }); });
  const result = await Promise.race([answer, slow]);
  clearTimeout(timer);
  // A worker that did not answer or broke down is thrown away. The next check gets a new one.
  if (result.late || result.crashed || result.spoiled) stop();
  else own.worker.unref?.();
  if (result.late) return { error: say('Your code ran for too long, so it was stopped. Look for a loop or a timer that never ends.') };
  if (result.crashed) return { error: say('The code could not be run. It may use too much memory or recurse too deeply.') };
  if (result.error) return { error: result.error };
  return { output: result.output, checks: task.checks.map(([label], i) => ({ text: label, ok: result.results[i] })) };
}

let queue = Promise.resolve();
export function checkJavaScript(task, code) {
  const done = queue.then(() => send(task, code));
  queue = done.catch(() => {});
  return done;
}
