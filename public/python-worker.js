// Python runs here, away from the page, so that a loop that never ends can be stopped.
// In the browser this is a module worker. The tests run it as a Node worker thread.
import { runner } from './python-run.js';

const node = typeof self === 'undefined' ? globalThis.process.getBuiltinModule('node:worker_threads').parentPort : null;
const send = (message) => (node ?? self).postMessage(message);

async function load() {
  // Pyodide is CPython compiled to WebAssembly. One copy, on this site, serves all languages.
  if (node) return (await import('pyodide')).loadPyodide();
  const folder = '/python/vendor/pyodide/';
  const { loadPyodide } = await import(`${folder}pyodide.mjs`);
  return loadPyodide({ indexURL: folder });
}

const ready = load().then((pyodide) => runner(pyodide));
ready.then(() => send({ ready: true }), (e) => send({ failed: String(e) }));

const answer = async ({ code, tests }) => {
  try { send((await ready)(code, tests)); } catch (e) { send({ crashed: String(e) }); }
};
if (node) node.on('message', answer);
else self.addEventListener('message', (e) => answer(e.data));
