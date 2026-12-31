// A small jq for the tasks: paths, pipes, commas, operators, object and array building, `if` and the
// common functions. What it does not know makes the check unsure, not wrong.
import { Unsure } from './logic.js';
import { say } from './say.js';
import { same } from './json.js';

const fail = (message) => { throw new Error(message); };
const syntax = () => fail(say('this is not a valid jq filter'));

function tokens(text) {
  const out = [];
  const pattern = /\s+|#[^\n]*|(\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|("(?:\\.|[^"\\])*")|([$@]?[A-Za-z_]\w*)|(\.\.|\/\/=|\|=|\+=|-=|\*=|\/=|==|!=|<=|>=|\/\/|[.|,:;()[\]{}?+\-*/%<>=])|(.)/gs;
  for (const m of text.matchAll(pattern)) {
    const [whole, number, string, word, sign, other] = m;
    // jq reads `?//` as one operator of its own, which this small version does not have.
    if (whole === '//' && text[m.index - 1] === '?') throw new Unsure();
    const spaced = /\s$/.test(text.slice(0, m.index));
    if (other) syntax();
    if (number) out.push({ kind: 'number', value: Number(number) });
    else if (string) {
      if (/(^|[^\\])(\\\\)*\\\(/.test(string)) throw new Unsure();
      try { out.push({ kind: 'string', value: JSON.parse(string) }); } catch { syntax(); }
    } else if (word) out.push({ kind: word[0] === '$' ? 'var' : 'word', value: word, spaced });
    else if (sign) out.push({ kind: 'sign', value: whole, spaced });
  }
  return out;
}

function parse(text) {
  const list = tokens(text);
  let at = 0;
  const next = () => list[at]?.value;
  const is = (v) => list[at] && (list[at].kind === 'sign' || list[at].kind === 'word') && list[at].value === v;
  const eat = (v) => (is(v) ? (at++, true) : false);
  const need = (v) => eat(v) || syntax();

  const pipe = (comma = true) => {
    const left = comma ? commas() : alternative();
    if (eat('as')) {
      if (list[at]?.kind !== 'var') syntax();
      const name = list[at++].value;
      need('|');
      return ['bind', left, name, pipe(comma)];
    }
    return eat('|') ? ['pipe', left, pipe(comma)] : left;
  };
  const commas = () => {
    let left = alternative();
    while (eat(',')) left = ['comma', left, alternative()];
    return left;
  };
  const alternative = () => {
    const left = assignment();
    return eat('//') ? ['alt', left, alternative()] : left;
  };
  const assignment = () => {
    const left = level(0);
    if (eat('|=')) return ['update', left, level(0)];
    if (['=', '+=', '-=', '*=', '/=', '//='].includes(next())) throw new Unsure();
    return left;
  };
  const levels = [['or'], ['and'], ['==', '!=', '<', '<=', '>', '>='], ['+', '-'], ['*', '/', '%']];
  const level = (n) => {
    if (n === levels.length) return unary();
    let left = level(n + 1);
    while (levels[n].some((op) => is(op))) {
      const op = list[at++].value;
      left = ['op', op, left, level(n + 1)];
    }
    return left;
  };
  const unary = () => (eat('-') ? ['neg', unary()] : postfix());

  // `.name`, `."name"`, `.[...]` and `?` behind a term.
  const postfix = () => {
    let step = !is('(');
    let node = term();
    step &&= node[0] === 'index';
    for (;;) {
      if (eat('[')) {
        if (eat(']')) node = ['each', node];
        else {
          const from = is(':') ? null : pipe();
          if (eat(':')) node = ['slice', node, from, is(']') ? null : pipe()];
          else node = ['index', node, from];
          need(']');
        }
        step = true;
      } else if (is('.') && !list[at].spaced && (list[at + 1]?.kind === 'word' || list[at + 1]?.kind === 'string') && !list[at + 1].spaced) {
        at++;
        node = ['index', node, ['value', list[at++].value]];
        step = true;
      } else if (is('.') && list[at + 1]?.value === '[') at++;
      else if (eat('?')) { node = [step ? 'optional' : 'try', node]; step = false; }
      else return node;
    }
  };

  const term = () => {
    const token = list[at] ?? syntax();
    if (token.kind === 'number' || token.kind === 'string') { at++; return ['value', token.value]; }
    if (token.kind === 'var') { at++; return ['var', token.value]; }
    if (eat('.')) {
      const name = list[at];
      if (name && (name.kind === 'word' || name.kind === 'string') && !name.spaced) { at++; return ['index', ['input'], ['value', name.value]]; }
      return ['input'];
    }
    if (eat('(')) { const inner = pipe(); need(')'); return inner; }
    if (eat('[')) {
      if (eat(']')) return ['value', []];
      const inner = pipe();
      need(']');
      return ['collect', inner];
    }
    if (eat('{')) {
      const pairs = [];
      while (!eat('}')) {
        const t = list[at++] ?? syntax();
        let key;
        let value;
        if (t.value === '(' && t.kind === 'sign') { key = pipe(); need(')'); }
        else if (t.kind === 'word' || t.kind === 'string') key = ['value', t.value];
        else if (t.kind === 'var') { key = ['value', t.value.slice(1)]; value = ['var', t.value]; }
        else syntax();
        if (eat(':')) value = pipe(false);
        value ??= t.value === '(' ? syntax() : ['index', ['input'], key];
        pairs.push([key, value]);
        if (!eat(',')) { need('}'); break; }
      }
      return ['object', pairs];
    }
    if (token.kind !== 'word') syntax();
    // Parts of jq that this small version leaves out.
    if (['reduce', 'foreach', 'def', 'try', 'label', 'import'].includes(token.value)) throw new Unsure();
    at++;
    if (token.value === 'true' || token.value === 'false') return ['value', token.value === 'true'];
    if (token.value === 'null') return ['value', null];
    if (token.value === 'if') {
      const branch = () => {
        const condition = pipe();
        need('then');
        const yes = pipe();
        if (eat('elif')) return ['if', condition, yes, branch()];
        const no = eat('else') ? pipe() : ['input'];
        need('end');
        return ['if', condition, yes, no];
      };
      return branch();
    }
    const args = [];
    if (eat('(')) {
      do args.push(pipe()); while (eat(';'));
      need(')');
    }
    return ['call', token.value, args];
  };

  const tree = pipe();
  if (at < list.length) syntax();
  return tree;
}

const kind = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
const truthy = (v) => v !== null && v !== false;
const ORDER = ['null', 'boolean', 'number', 'string', 'array', 'object'];
export function compare(a, b) {
  const by = ORDER.indexOf(kind(a)) - ORDER.indexOf(kind(b));
  if (by) return by;
  if (kind(a) === 'array') {
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      const c = compare(a[i], b[i]);
      if (c) return c;
    }
    return a.length - b.length;
  }
  if (kind(a) === 'object') {
    const keys = [Object.keys(a).sort(), Object.keys(b).sort()];
    return compare(...keys) || compare(keys[0].map((k) => a[k]), keys[1].map((k) => b[k]));
  }
  return a < b ? -1 : a > b ? 1 : 0;
}
const wrong = () => fail(say('this filter does not fit the data'));
const want = (v, ...kinds) => (kinds.includes(kind(v)) ? v : wrong());
const merge = (a, b) => {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = kind(v) === 'object' && kind(out[k]) === 'object' ? merge(out[k], v) : v;
  return out;
};

function operate(op, a, b) {
  if (op === 'and') return truthy(a) && truthy(b);
  if (op === 'or') return truthy(a) || truthy(b);
  if (op === '==') return same(a, b);
  if (op === '!=') return !same(a, b);
  if (op === '<') return compare(a, b) < 0;
  if (op === '<=') return compare(a, b) <= 0;
  if (op === '>') return compare(a, b) > 0;
  if (op === '>=') return compare(a, b) >= 0;
  if (op === '+') {
    if (a === null) return b;
    if (b === null) return a;
    if (kind(a) !== kind(b)) wrong();
    if (kind(a) === 'array') return [...a, ...b];
    if (kind(a) === 'object') return { ...a, ...b };
    return kind(a) === 'boolean' ? wrong() : a + b;
  }
  if (op === '-' && kind(a) === 'array') { want(b, 'array'); return a.filter((x) => !b.some((y) => same(x, y))); }
  if (op === '*' && kind(a) === 'string' && kind(b) === 'number') return b < 0 || a.length * b > 10000 ? wrong() : a.repeat(b);
  if (op === '*' && kind(a) === 'object') return merge(a, want(b, 'object'));
  if (op === '/' && kind(a) === 'string') { want(b, 'string'); return a ? a.split(b) : []; }
  want(a, 'number');
  want(b, 'number');
  if (op === '-') return a - b;
  if (op === '*') return a * b;
  // jq divides the remainder with whole numbers.
  if (op === '%') return Math.trunc(b) ? Math.trunc(a) % Math.trunc(b) : wrong();
  return b ? a / b : wrong();
}

const read = (from, key) => {
  if (from === null) return ['string', 'number'].includes(typeof key) ? null : wrong();
  if (typeof key === 'string') return Object.hasOwn(want(from, 'object'), key) ? from[key] : null;
  want(from, 'array');
  const i = Math.trunc(want(key, 'number'));
  return from[i < 0 ? from.length + i : i] ?? null;
};

let budget = 0;
function run(node, input, vars) {
  if (--budget < 0) throw new Unsure();
  const [type, a, b, c] = node;
  const all = (n, v = input) => run(n, v, vars);
  switch (type) {
    case 'input': return [input];
    case 'value': return [a];
    case 'var': return Object.hasOwn(vars, a) ? [vars[a]] : syntax();
    case 'pipe': return all(a).flatMap((v) => all(b, v));
    case 'comma': return [...all(a), ...all(b)];
    case 'bind': return all(a).flatMap((v) => run(c, input, { ...vars, [b]: v }));
    case 'alt': {
      const found = all(a).filter(truthy);
      return found.length ? found : all(b);
    }
    case 'neg': return all(a).map((v) => -want(v, 'number'));
    case 'op': return all(c).flatMap((right) => all(b).map((left) => operate(a, left, right)));
    case 'index': return all(a).flatMap((from) => all(b).map((key) => read(from, key)));
    case 'each': return all(a).flatMap((v) => Object.values(want(v, 'array', 'object')));
    case 'slice': return all(a).map((v) => (v === null ? null : want(v, 'array', 'string').slice(b ? Math.floor(all(b)[0] ?? 0) : 0, c && all(c)[0] !== null ? Math.ceil(all(c)[0]) : undefined)));
    case 'try': try { return all(a); } catch (e) { if (e instanceof Unsure) throw e; return []; }
    case 'optional': {
      const quiet = (make) => { try { return make(); } catch (e) { if (e instanceof Unsure) throw e; return []; } };
      if (a[0] === 'each') return run(a[1], input, vars).flatMap((v) => quiet(() => Object.values(want(v, 'array', 'object'))));
      return run(a[1], input, vars).flatMap((from) => all(a[2]).flatMap((key) => quiet(() => [read(from, key)])));
    }
    case 'collect': return [all(a)];
    case 'object': return a.reduce((objects, [key, value]) => objects.flatMap((o) => all(key).flatMap((k) => all(value).map((v) => ({ ...o, [want(k, 'string')]: v })))), [{}]);
    case 'if': return all(a).flatMap((v) => all(truthy(v) ? b : c));
    case 'update': return [update(a, input, (v) => run(b, v, vars), vars)];
    case 'call': return call(a, b, input, vars);
    default: throw new Unsure();
  }
}

// `path |= filter`
function update(path, input, change, vars) {
  const [type, from, key] = path;
  if (type === 'input') {
    const out = change(input);
    if (!out.length) throw new Unsure();
    return out[0];
  }
  if (type === 'pipe') return update(from, input, (v) => [update(key, v, change, vars)], vars);
  if (type === 'index') {
    const keys = run(key, input, vars);
    if (keys.length !== 1) throw new Unsure();
    return update(from, input, (v) => {
      const k = keys[0];
      if (kind(v) === 'array' || (v === null && typeof k === 'number')) {
        const out = [...(v ?? [])];
        const i = Math.trunc(want(k, 'number'));
        const to = i < 0 ? out.length + i : i;
        if (to < 0 || to > 10000) wrong();
        while (out.length < to) out.push(null);
        out[to] = update(['input'], out[to] ?? null, change, vars);
        return [out];
      }
      const object = v === null ? {} : want(v, 'object');
      return [{ ...object, [want(k, 'string')]: update(['input'], read(object, k), change, vars) }];
    }, vars);
  }
  if (type === 'each') {
    return update(from, input, (v) => {
      const one = (x) => update(['input'], x, change, vars);
      return [kind(v) === 'array' ? v.map(one) : Object.fromEntries(Object.entries(want(v, 'object')).map(([k, x]) => [k, one(x)]))];
    }, vars);
  }
  throw new Unsure();
}

const list = (v) => want(v, 'array');
const items = (v) => Object.values(want(v, 'array', 'object'));
function call(name, args, input, vars) {
  const f = (v = input, n = 0) => run(args[n], v, vars);
  const keyed = () => list(input).map((v) => [f(v), v]).sort((x, y) => compare(x[0], y[0]));
  const groups = () => keyed().reduce((out, [k, v]) => {
    if (out.length && !compare(out.at(-1)[0], k)) out.at(-1)[1].push(v);
    else out.push([k, [v]]);
    return out;
  }, []).map(([, group]) => group);
  const entries = () => (Array.isArray(input) ? input.map((value, key) => ({ key, value })) : Object.entries(want(input, 'object')).map(([key, value]) => ({ key, value })));
  const object = (pairs) => Object.fromEntries(items(pairs).map((e) => want(e, 'object')).map((e) => [want(e.key ?? e.Key ?? e.name ?? e.Name ?? null, 'string'), Object.hasOwn(e, 'value') ? e.value : e.Value ?? null]));
  const add = (items) => items.reduce((sum, v) => operate('+', sum, v), null);
  const text = () => want(input, 'string');
  const only = (kinds) => (kinds.includes(kind(input)) ? [input] : []);
  const contains = (a, b) => {
    if (kind(a) !== kind(b)) return false;
    if (kind(a) === 'string') return a.includes(b);
    if (kind(a) === 'array') return b.every((y) => a.some((x) => kind(x) === kind(y) && contains(x, y)));
    if (kind(a) === 'object') return Object.entries(b).every(([k, v]) => Object.hasOwn(a, k) && contains(a[k], v));
    return same(a, b);
  };
  const functions = {
    'length/0': () => [input === null ? 0 : typeof input === 'number' ? Math.abs(input) : typeof input === 'string' ? [...input].length : typeof input === 'boolean' ? wrong() : Object.keys(input).length],
    'keys/0': () => [Array.isArray(input) ? input.map((_, i) => i) : Object.keys(want(input, 'object')).sort()],
    'has/1': () => f().map((k) => {
      if (input === null) return false;
      want(k, kind(want(input, 'array', 'object')) === 'array' ? 'number' : 'string');
      return Object.hasOwn(input, k);
    }),
    'select/1': () => f().filter(truthy).map(() => input),
    'map/1': () => [items(input).flatMap((v) => f(v))],
    'map_values/1': () => [update(['each', ['input']], input, (v) => f(v), vars)],
    'add/0': () => [add(items(input))],
    'sort/0': () => [[...list(input)].sort(compare)],
    'sort_by/1': () => [keyed().map(([, v]) => v)],
    'group_by/1': () => [groups()],
    'unique/0': () => [[...list(input)].sort(compare).filter((v, i, all) => !i || compare(v, all[i - 1]))],
    'unique_by/1': () => [groups().map((g) => g[0])],
    'reverse/0': () => [input === null ? [] : [...list(input)].reverse()],
    'min/0': () => [[...list(input)].sort(compare)[0] ?? null],
    'max/0': () => [[...list(input)].sort(compare).at(-1) ?? null],
    'min_by/1': () => [keyed()[0]?.[1] ?? null],
    'max_by/1': () => [keyed().at(-1)?.[1] ?? null],
    'first/0': () => [read(input, 0)],
    'last/0': () => [read(input, -1)],
    'first/1': () => f().slice(0, 1),
    'to_entries/0': () => [entries()],
    'from_entries/0': () => [object(input)],
    'with_entries/1': () => [object(entries().flatMap((e) => f(e)))],
    'tostring/0': () => [typeof input === 'string' ? input : JSON.stringify(input)],
    'tonumber/0': () => [Number.isFinite(Number(input)) && ['number', 'string'].includes(kind(input)) && input !== '' ? Number(input) : wrong()],
    'join/1': () => f().map((s) => {
      const parts = items(input).map((v) => (v === null ? '' : String(want(v, 'string', 'number', 'boolean'))));
      return parts.join(parts.length > 1 ? want(s, 'string', 'null') ?? '' : '');
    }),
    'split/1': () => f().map((s) => operate('/', text(), want(s, 'string'))),
    'contains/1': () => f().map((v) => (kind(input) === kind(v) ? contains(input, v) : wrong())),
    'any/0': () => [items(input).some(truthy)],
    'all/0': () => [items(input).every(truthy)],
    'any/1': () => [items(input).some((v) => f(v).some(truthy))],
    'all/1': () => [items(input).every((v) => f(v).every(truthy))],
    'not/0': () => [!truthy(input)],
    'empty/0': () => [],
    'type/0': () => [kind(input)],
    'ascii_downcase/0': () => [text().replace(/[A-Z]/g, (c) => c.toLowerCase())],
    'ascii_upcase/0': () => [text().replace(/[a-z]/g, (c) => c.toUpperCase())],
    'startswith/1': () => f().map((s) => text().startsWith(want(s, 'string'))),
    'endswith/1': () => f().map((s) => text().endsWith(want(s, 'string'))),
    'range/1': () => f().flatMap((n) => (n > 1000 ? fail(say('this filter does not fit the data')) : Array.from({ length: Math.max(0, Math.ceil(want(n, 'number'))) }, (_, i) => i))),
    'flatten/0': () => [items(input).flat(Infinity)],
    'numbers/0': () => only(['number']),
    'strings/0': () => only(['string']),
    'booleans/0': () => only(['boolean']),
    'arrays/0': () => only(['array']),
    'objects/0': () => only(['object']),
    'nulls/0': () => only(['null']),
    'values/0': () => (input === null ? [] : [input]),
    'floor/0': () => [Math.floor(want(input, 'number'))],
  };
  const key = `${name}/${args.length}`;
  if (!Object.hasOwn(functions, key)) throw new Unsure();
  return functions[key]();
}

// Runs `filter` on `input` and returns the list of its outputs.
export function runJq(filter, input) {
  if (!filter.trim()) syntax();
  const tree = parse(filter);
  budget = 100000;
  return run(tree, input, {});
}
