// Renders the Helm templates of the hands-on tasks: values, pipelines, if, with, range, variables
// and the common functions. Anything else throws `Unsure`. The tests compare it with the real helm.
import { say } from './say.js';
import { dump } from './vendor/js-yaml.mjs';
import { Unsure, same } from './logic.js';

const fail = (message) => { throw new Error(message); };
const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const truthy = (v) => (v !== null && typeof v === 'object' ? Object.keys(v).length > 0 : Boolean(v));
const nil = (v) => v === null || v === undefined;

function text(v) {
  if (nil(v)) return '';
  if (typeof v === 'object' || (typeof v === 'number' && Math.abs(v) >= 1e6)) throw new Unsure('printing this value');
  return String(v);
}
const words = (v) => (typeof v === 'string' ? v : fail(say('A function got a value that is not text.')));
const toYaml = (v) => dump(v ?? null, { sortKeys: true, noRefs: true, noArrayIndent: true, lineWidth: -1 }).trimEnd();
const indent = (n, v) => words(v).split('\n').map((l) => ' '.repeat(n) + l).join('\n');
const quote = (...list) => list.filter((v) => !nil(v)).map((v) => JSON.stringify(text(v))).join(' ');

function printf(format, ...args) {
  let n = 0;
  return words(format).replace(/%(.)/g, (_, verb) => {
    if (verb === '%') return '%';
    if (n >= args.length) fail(say('`printf` has too few arguments.'));
    const v = args[n++];
    if (verb === 'v') return text(v);
    if (verb === 's' && typeof v === 'string') return v;
    if (verb === 'q' && typeof v === 'string') return JSON.stringify(v);
    throw new Unsure('this `printf`');
  });
}

const functions = {
  quote, printf, toYaml,
  squote: (...list) => list.filter((v) => !nil(v)).map((v) => `'${text(v)}'`).join(' '),
  toJson: (v) => JSON.stringify(v ?? null),
  toString: (v) => (nil(v) ? '' : text(v)),
  indent, nindent: (n, v) => `\n${indent(n, v)}`,
  default: (d, v) => (truthy(v) ? v : d),
  coalesce: (...list) => list.find(truthy),
  required: (message, v) => (nil(v) || v === '' ? fail(message) : v),
  ternary: (a, b, test) => (test ? a : b),
  empty: (v) => !truthy(v),
  not: (v) => !truthy(v),
  and: (...list) => { const i = list.findIndex((v) => !truthy(v)); return i < 0 ? list.at(-1) : list[i]; },
  or: (...list) => list.find(truthy) ?? list.at(-1),
  eq: (a, ...list) => list.some((b) => same(a, b)),
  ne: (a, b) => !same(a, b),
  upper: (v) => words(v).toUpperCase(),
  lower: (v) => words(v).toLowerCase(),
  trim: (v) => words(v).trim(),
  trimSuffix: (s, v) => (s && words(v).endsWith(s) ? v.slice(0, -s.length) : v),
  trimPrefix: (s, v) => (words(v).startsWith(s) ? v.slice(s.length) : v),
  trunc: (n, v) => (n < 0 ? words(v).slice(n) : words(v).slice(0, n)),
  replace: (a, b, v) => words(v).replaceAll(a, b),
  contains: (part, v) => words(v).includes(part),
  hasPrefix: (part, v) => words(v).startsWith(part),
  hasSuffix: (part, v) => words(v).endsWith(part),
  int: (v) => Math.trunc(Number(v)) || 0,
  len: (v) => (typeof v === 'object' ? Object.keys(v).length : v.length),
  join: (s, list) => list.map(text).join(s),
  list: (...list) => list,
  dict: (...list) => Object.fromEntries(list.flatMap((k, i) => (i % 2 ? [] : [[k, list[i + 1]]]))),
  hasKey: (map, k) => Object.hasOwn(map, k),
  get: (map, k) => map[k] ?? '',
};

function field(value, name) {
  if (nil(value)) fail(say('`{0}` is read from something that does not exist.', name));
  if (!isMap(value)) fail(say('`{0}` is read from a value that has no fields.', name));
  if (value === value.$root && ['Files', 'Capabilities', 'Template', 'Subcharts'].includes(name)) throw new Unsure(name);
  return Object.hasOwn(value, name) ? value[name] : undefined;
}

// Compiles the text between two braces into a function of the scope { dot, root, vars }.
function pipeline(source) {
  let at = 0;
  const take = (pattern) => {
    pattern.lastIndex = at;
    const m = pattern.exec(source);
    if (m) at = pattern.lastIndex;
    return m;
  };
  const space = () => take(/\s*/y);

  function operand() {
    let m;
    let base;
    if (take(/\(/y)) { base = pipe(); if (!take(/\s*\)/y)) fail(say('A bracket is never closed.')); }
    else if ((m = take(/"(?:\\.|[^"\\])*"/y))) { const v = JSON.parse(m[0]); return () => v; }
    else if ((m = take(/`([^`]*)`/y))) { const v = m[1]; return () => v; }
    else if ((m = take(/-?\d+(?:\.\d+)?(?![\w.])/y))) { const v = Number(m[0]); return () => v; }
    else if ((m = take(/\$\w*/y))) {
      const name = m[0];
      base = (s) => (name in s.vars ? s.vars[name] : fail(say('The variable `{0}` does not exist here.', name)));
    } else if (/\.\w/y.test(source.slice(at, at + 2))) base = (s) => s.dot;
    else if (take(/\.(?!\w)/y)) return (s) => s.dot;
    else return null;
    const names = [];
    while ((m = take(/\.(\w+)/y))) names.push(m[1]);
    return (s) => names.reduce(field, base(s));
  }

  function command() {
    space();
    const word = take(/[A-Za-z]\w*/y)?.[0];
    const constants = { true: true, false: false, nil: null };
    const args = [];
    for (;;) {
      if (!take(/\s+/y) && args.length + (word ? 1 : 0) > 0) break;
      const next = operand() ?? ((m) => m && (() => constants[m[0]]))(take(/(?:true|false|nil)\b/y))
        ?? ((m) => m && (() => call(m[0], [])))(take(/[A-Za-z]\w*/y));
      if (!next) break;
      args.push(next);
    }
    if (Object.hasOwn(constants, word ?? '') && !args.length) return () => constants[word];
    if (word) return (s, ...piped) => call(word, [...args.map((a) => a(s)), ...piped]);
    if (!args.length) fail(say('Helm cannot read `{0}`.', source.trim()));
    return (s, ...piped) => {
      if (args.length > 1 || piped.length) throw new Unsure('a call without a function');
      return args[0](s);
    };
  }
  function call(name, args) {
    if (!Object.hasOwn(functions, name)) throw new Unsure(`the function \`${name}\``);
    return functions[name](...args);
  }
  function pipe() {
    const steps = [command()];
    while (take(/\s*\|/y)) steps.push(command());
    return (s) => steps.slice(1).reduce((v, step) => step(s, v), steps[0](s));
  }

  space();
  const names = take(/(\$\w+)(?:\s*,\s*(\$\w+))?\s*(:?=)/y);
  const run = pipe();
  space();
  if (at < source.length) fail(say('Helm cannot read `{0}`.', source.slice(at).trim()));
  return { run, names: names ? [names[1], names[2]].filter(Boolean) : [], sets: names?.[3] === '=' };
}

function parse(template) {
  const parts = [];
  const action = /\{\{(-(?=\s))?((?:"(?:\\.|[^"\\])*"|`[^`]*`|\/\*[\s\S]*?\*\/|[^"`])*?)((?<=\s)-)?\}\}/g;
  let at = 0;
  let trimNext = false;
  const push = (t) => parts.push({ text: t });
  for (const m of template.matchAll(action)) {
    let t = template.slice(at, m.index);
    if (trimNext) t = t.trimStart();
    if (m[1]) t = t.trimEnd();
    push(t);
    const code = m[2].trim();
    if (!/^\/\*[\s\S]*\*\/$/.test(code)) parts.push({ code });
    trimNext = Boolean(m[3]);
    at = m.index + m[0].length;
  }
  const rest = template.slice(at);
  if (rest.includes('{{')) fail(say('A `{{` is never closed.'));
  push(trimNext ? rest.trimStart() : rest);

  let i = 0;
  function block(inside) {
    const nodes = [];
    for (; i < parts.length; i++) {
      const { text: t, code } = parts[i];
      if (t !== undefined) { nodes.push({ text: t }); continue; }
      const [, word, tail] = code.match(/^(\w*)([\s\S]*)$/);
      if (word === 'end' || word === 'else') {
        if (!inside) fail(say('`{0}` stands outside of a block.', word));
        return { nodes, stop: word, tail: tail.trim() };
      }
      if (['if', 'with', 'range'].includes(word)) {
        const node = { type: word, test: pipeline(tail) };
        i++;
        let part = block(true);
        node.body = part.nodes;
        let last = node;
        while (part.stop === 'else') {
          const chain = part.tail.match(/^(if|with)\b([\s\S]*)$/);
          i++;
          if (chain) {
            const next = { type: chain[1], test: pipeline(chain[2]) };
            last.other = [next];
            last = next;
            part = block(true);
            next.body = part.nodes;
          } else { part = block(true); last.other = part.nodes; }
        }
        nodes.push(node);
      } else if (['define', 'block', 'template', 'include', 'break', 'continue'].includes(word)) throw new Unsure(`\`${word}\``);
      else nodes.push({ type: 'print', test: pipeline(code) });
    }
    if (inside) fail(say('A block is never closed with `end`.'));
    return { nodes };
  }
  return block(false).nodes;
}

export function renderHelm(template, values = {}) {
  const root = {
    Values: values,
    Release: { Name: 'demo', Namespace: 'default', Service: 'Helm', Revision: 1, IsInstall: true, IsUpgrade: false },
    Chart: { Name: 'shop', Version: '0.1.0', AppVersion: '1.4' },
  };
  Object.defineProperty(root, '$root', { value: root });
  const run = (nodes, scope) => {
    const s = { ...scope, vars: Object.create(scope.vars) };
    return nodes.map((node) => {
      if (node.text !== undefined) return node.text;
      const { type, test, body, other = [] } = node;
      const value = test.run(s);
      if (type === 'print') {
        if (!test.names.length) return text(value);
        const [name] = test.names;
        let owner = s.vars;
        if (test.sets) while (owner && !Object.hasOwn(owner, name)) owner = Object.getPrototypeOf(owner);
        if (!owner) fail(say('The variable `{0}` does not exist here.', name));
        owner[name] = value;
        return '';
      }
      const inner = (dot, set = {}) => ({ dot, vars: Object.assign(Object.create(s.vars), set) });
      if (type !== 'range') {
        const set = test.names.length ? { [test.names[0]]: value } : {};
        return truthy(value) ? run(body, inner(type === 'with' ? value : s.dot, set)) : run(other, inner(s.dot, set));
      }
      if (!nil(value) && typeof value !== 'object') {
        if (typeof value === 'number') throw new Unsure('a loop over a number');
        fail(say('`range` needs a list or a map.'));
      }
      if (!truthy(value)) return run(other, s);
      const entries = Array.isArray(value) ? value.map((v, k) => [k, v]) : Object.keys(value).sort().map((k) => [k, value[k]]);
      const [a, b] = test.names;
      return entries.map(([k, v]) => run(body, inner(v, b ? { [a]: k, [b]: v } : a ? { [a]: v } : {}))).join('');
    }).join('');
  };
  return run(parse(template), { dot: root, vars: { $: root } });
}
