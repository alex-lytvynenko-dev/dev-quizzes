// Checks the regular expression tasks in a worker, so that a pattern that takes forever can be
// stopped and the page stays usable.
import { say } from './say.js';

export const limits = { seconds: 2 };
let current; // the running worker, or nothing

function start() {
  const url = new URL('./regex-worker.js', import.meta.url);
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

// The file of a task: the pattern between slashes, then the replacement if the task has one.
export function readPattern(task, text) {
  const lines = text.split('\n').filter((l) => !l.startsWith('//'));
  while (lines.length && !lines[0].trim()) lines.shift();
  const found = (lines.shift() ?? '').trim().match(/^\/(.+)\/([a-z]*)$/);
  if (!found) return { error: say('Write the pattern between slashes, such as {0}.', '`/\\d+/g`') };
  const [, source, flags] = found;
  try { new RegExp(source, flags); } catch (e) { return { error: e.message }; }
  return { source, flags, replacement: task.replace ? lines[0] ?? '' : undefined };
}

async function send(task, read) {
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
  own.worker.postMessage({ ...read, specs: task.checks.map(([, spec]) => spec) });
  let timer;
  const late = new Promise((resolve) => { timer = setTimeout(resolve, limits.seconds * 1000, { late: true }); });
  const result = await Promise.race([answer, late]);
  clearTimeout(timer);
  // A worker that did not answer or broke down is thrown away. The next check gets a new one.
  if (result.late || result.crashed) stop();
  else own.worker.unref?.();
  if (result.late) return { error: say('Your pattern ran for more than {0} seconds, so it was stopped. Look for a repetition inside a repetition.', limits.seconds) };
  if (result.crashed || result.error) return { error: result.error ?? say('The pattern could not be run. It may use too much memory.') };
  return { output: result.output, checks: task.checks.map(([label], i) => ({ text: label, ok: result.results[i] })) };
}

let queue = Promise.resolve();
export function checkRegex(task, text) {
  const read = readPattern(task, text);
  if (read.error) return Promise.resolve({ error: read.error });
  const done = queue.then(() => send(task, read));
  queue = done.catch(() => {});
  return done;
}
