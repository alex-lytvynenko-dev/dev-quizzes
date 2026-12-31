// Patterns run here, away from the page. In the browser this is a module worker. The tests run it as
// a Node worker thread.
const node = typeof self === 'undefined' ? globalThis.process.getBuiltinModule('node:worker_threads').parentPort : null;
const send = (message) => (node ?? self).postMessage(message);

const show = (value) => JSON.stringify(value);
const same = (a, b) => show(a) === show(b);

// The kinds of checks. `regex` makes a fresh pattern, so that no check sees what another one left in
// lastIndex. `all` finds every match only if the visitor's pattern has the g flag.
function run(spec, regex, replacement, lines) {
  const all = (input) => { const re = regex(); return re.global ? [...input.matchAll(re)] : [re.exec(input)].filter(Boolean); };
  const tried = (inputs, wanted) => inputs.map((input) => {
    const hit = regex().test(input);
    lines.push(`${hit ? '✓' : '–'} ${show(input)}`);
    return hit === wanted;
  }).every(Boolean);
  if (spec.match) return tried(spec.match, true);
  if (spec.reject) return tried(spec.reject, false);
  if (spec.fast) { for (const input of spec.fast) regex().test(input); return true; }
  const [input, expected] = spec.find ?? spec.named ?? spec.replace;
  let got;
  if (spec.find) got = all(input).map((m) => m[0]);
  if (spec.named) got = all(input).map((m) => ({ level: m.groups?.level, service: m.groups?.service }));
  if (spec.replace) got = input.replace(regex(), replacement);
  lines.push(`${show(input)} → ${show(got)}`);
  return same(got, expected);
}

const answer = ({ source, flags, replacement, specs }) => {
  try {
    const lines = [];
    const results = specs.map((spec) => run(spec, () => new RegExp(source, flags), replacement, lines));
    send({ results, output: lines.join('\n').slice(0, 3000) });
  } catch (e) { send({ error: String(e.message).slice(0, 300) }); }
};
if (node) node.on('message', answer);
else self.addEventListener('message', (e) => answer(e.data));
send({ ready: true });
