// Calculates HCL expressions for the hands-on tasks. Unknown functions throw `Unsure`.
import { Unsure, same } from './logic.js';

// A reference to something the file does not define, such as `aws_vpc.main.id`.
export class Ref { constructor(name) { this.name = name; } }
export class HclSet { constructor(items) { this.items = items.filter((v, i) => items.findIndex((w) => same(v, w)) === i); } }

const fail = (message) => { throw new Error(message); };
const known = (v) => { if (v instanceof Ref) throw new Unsure(v.name); return v; };
const str = (v) => {
  known(v);
  if (v === null || typeof v === 'object') fail('This value is not text.');
  return String(v);
};
const num = (v) => { known(v); const n = v === '' || typeof v === 'boolean' ? NaN : Number(v); return v === null || Number.isNaN(n) ? fail('This value is not a number.') : n; };
const bool = (v) => { known(v); return v === true || v === 'true' ? true : v === false || v === 'false' ? false : fail('This value is not true or false.'); };
const list = (v) => { known(v); return v instanceof HclSet ? v.items : Array.isArray(v) ? v : fail('This value is not a list.'); };
const map = (v) => { known(v); return v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof HclSet) ? v : fail('This value is not a map.'); };
const equal = (a, b) => {
  known(a); known(b);
  return a instanceof HclSet && b instanceof HclSet ? a.items.length === b.items.length && a.items.every((v) => b.items.some((w) => same(v, w))) : same(a, b);
};

const pattern = (p) => {
  const flags = p.match(/^\(\?([a-z]+)\)/)?.[1] ?? '';
  if (/[^ims]/.test(flags)) throw new Unsure('this pattern');
  try { return new RegExp(p.replace(/^\(\?[a-z]+\)/, '').replace(/\(\?P</g, '(?<').replace(/\\A/g, '^').replace(/\\z/g, '$'), flags); } catch { throw new Unsure('this pattern'); }
};
const found = (m) => (m.groups ? { ...m.groups } : m.length > 1 ? m.slice(1).map((v) => v ?? null) : m[0]);
const format = (f, ...args) => {
  let n = 0;
  const result = str(f).replace(/%(.)/g, (_, verb) => {
    if (verb === '%') return '%';
    if (n >= args.length) fail('`format` has too few arguments.');
    const v = known(args[n++]);
    if (verb === 's' || verb === 'v') return str(v);
    if (verb === 'd') return String(num(v));
    if (verb === 'q') return JSON.stringify(str(v));
    throw new Unsure('this `format`');
  });
  return n < args.length ? fail('`format` has too many arguments.') : result;
};

const functions = {
  format,
  upper: (v) => str(v).toUpperCase(),
  lower: (v) => str(v).toLowerCase(),
  trimspace: (v) => str(v).trim(),
  trimprefix: (v, p) => (str(v).startsWith(p) ? str(v).slice(p.length) : str(v)),
  trimsuffix: (v, p) => (p && str(v).endsWith(p) ? str(v).slice(0, -p.length) : str(v)),
  startswith: (v, p) => str(v).startsWith(str(p)),
  endswith: (v, p) => str(v).endsWith(str(p)),
  strcontains: (v, p) => str(v).includes(str(p)),
  replace: (v, a, b) => {
    const m = str(a).match(/^\/(.*)\/$/s);
    if (m) throw new Unsure('`replace` with a pattern');
    return str(v).replaceAll(a, () => str(b));
  },
  substr: (v, from, n) => (from < 0 ? str(v).slice(from) : str(v).slice(from)).slice(0, n < 0 ? undefined : n),
  join: (s, ...lists) => lists.flatMap(list).map(str).join(str(s)),
  split: (s, v) => str(v).split(str(s)),
  regex: (p, v) => { const m = pattern(str(p)).exec(str(v)); return m ? found(m) : fail('The pattern does not match.'); },
  regexall: (p, v) => { const r = pattern(str(p)); return [...str(v).matchAll(new RegExp(r.source, `${r.flags}g`))].map(found); },
  contains: (l, v) => list(l).some((w) => equal(w, v)),
  length: (v) => { known(v); return typeof v === 'string' ? [...v].length : v instanceof HclSet ? v.items.length : Object.keys(v ?? fail('This value is null.')).length; },
  keys: (v) => Object.keys(map(v)).sort(),
  values: (v) => Object.keys(map(v)).sort().map((k) => v[k]),
  lookup: (m, k, d) => (Object.hasOwn(map(m), k) ? m[k] : d === undefined ? fail('The key does not exist.') : d),
  merge: (...maps) => Object.assign({}, ...maps.filter((m) => m !== null).map(map)),
  concat: (...lists) => lists.flatMap(list),
  flatten: (l) => list(l).flatMap(function deep(v) { return Array.isArray(v) || v instanceof HclSet ? list(v).flatMap(deep) : [known(v)]; }),
  distinct: (l) => new HclSet(list(l)).items,
  compact: (l) => list(l).filter((v) => v !== null && v !== ''),
  reverse: (l) => [...list(l)].reverse(),
  sort: (l) => list(l).map(str).sort(),
  element: (l, i) => { const a = list(l); return a.length ? a[((i % a.length) + a.length) % a.length] : fail('The list is empty.'); },
  index: (l, v) => { const i = list(l).findIndex((w) => equal(w, v)); return i < 0 ? fail('The list does not contain the value.') : i; },
  one: (l) => { const a = list(l); return a.length > 1 ? fail('The list has more than one item.') : a[0] ?? null; },
  zipmap: (k, v) => Object.fromEntries(list(k).map((key, i) => [key, list(v)[i]])),
  setunion: (...sets) => new HclSet(sets.flatMap(list)),
  alltrue: (l) => list(l).every(bool),
  anytrue: (l) => list(l).some(bool),
  coalesce: (...values) => values.find((v) => known(v) !== null && v !== '') ?? fail('Every value is empty.'),
  toset: (v) => new HclSet(list(v)),
  tolist: (v) => [...list(v)],
  tomap: (v) => map(v),
  tostring: (v) => (v === null ? null : str(v)),
  tonumber: (v) => (v === null ? null : num(v)),
  tobool: (v) => (v === null ? null : bool(v)),
  max: (...n) => Math.max(...n.map(num)),
  min: (...n) => Math.min(...n.map(num)),
};

// Reads an expression and returns a function of the scope.
function compile(text) {
  let at = 0;
  const take = (p) => { p.lastIndex = at; const m = p.exec(text); if (m) at = p.lastIndex; return m; };
  const space = () => take(/(?:\s|#.*|\/\/.*|\/\*[\s\S]*?\*\/)*/y);
  const sign = (p) => { space(); return take(p)?.[0]; };
  const need = (p, what) => sign(p) ?? fail(`\`${what}\` is missing in \`${text}\`.`);
  const operators = [
    [/\|\|/y], [/&&/y], [/==|!=/y], [/<=|>=|<|>/y], [/\+|-/y], [/\*|\/(?!\/)|%/y],
  ];
  const apply = {
    '==': equal, '!=': (a, b) => !equal(a, b),
    '<': (a, b) => num(a) < num(b), '>': (a, b) => num(a) > num(b), '<=': (a, b) => num(a) <= num(b), '>=': (a, b) => num(a) >= num(b),
    '+': (a, b) => num(a) + num(b), '-': (a, b) => num(a) - num(b), '*': (a, b) => num(a) * num(b), '/': (a, b) => num(a) / num(b), '%': (a, b) => num(a) % num(b),
  };

  function expression() {
    const test = binary(0);
    if (!sign(/\?/y)) return test;
    const yes = expression();
    need(/:/y, ':');
    const no = expression();
    return (s) => (bool(test(s)) ? yes(s) : no(s));
  }
  function binary(level) {
    if (level === operators.length) return unary();
    let left = binary(level + 1);
    for (let op; (op = sign(operators[level][0]));) {
      const a = left;
      const b = binary(level + 1);
      const o = op;
      left = o === '||' ? (s) => bool(a(s)) || bool(b(s)) : o === '&&' ? (s) => bool(a(s)) && bool(b(s)) : (s) => apply[o](a(s), b(s));
    }
    return left;
  }
  function unary() {
    if (sign(/!(?!=)/y)) { const v = unary(); return (s) => !bool(v(s)); }
    if (sign(/-/y)) { const v = unary(); return (s) => -num(v(s)); }
    return postfix(primary());
  }
  const get = (v, key) => {
    if (v instanceof Ref) return new Ref(`${v.name}${typeof key === 'number' ? `[${key}]` : `.${key}`}`);
    if (v === null || typeof v !== 'object' || v instanceof HclSet) fail('This value has no parts.');
    return Object.hasOwn(v, key) && !(Array.isArray(v) && key === 'length') ? v[key] : fail(`\`${key}\` does not exist.`);
  };
  function postfix(first) {
    let value = first;
    for (;;) {
      let m;
      if (take(/\[\*\]|\.\*/y)) {
        const all = value;
        const rest = postfix((s) => s.$item);
        return (s) => { const v = known(all(s)); return (v === null ? [] : Array.isArray(v) || v instanceof HclSet ? list(v) : [v]).map((item) => rest({ ...s, $item: item })); };
      }
      const v = value;
      if ((m = take(/\.([A-Za-z_][\w-]*|\d+)/y))) { const key = /^\d/.test(m[1]) ? Number(m[1]) : m[1]; value = (s) => get(v(s), key); }
      else if (take(/\[/y)) { const key = expression(); need(/\]/y, ']'); value = (s) => get(v(s), known(key(s))); }
      else return value;
    }
  }
  function string() {
    const parts = [];
    let plain = '';
    for (;;) {
      if (at >= text.length) fail('A text has no closing quote.');
      if (take(/"/y)) break;
      const m = take(/\\u([0-9a-fA-F]{4})/y);
      if (m) plain += String.fromCharCode(parseInt(m[1], 16));
      else if (take(/\$\$\{/y)) plain += '${';
      else if (take(/%%\{/y)) plain += '%{';
      else if (take(/%\{/y)) throw new Unsure('a directive in a text');
      else if (take(/\$\{~?/y)) { if (plain) parts.push(plain); plain = ''; parts.push(expression()); need(/~?\}/y, '}'); }
      else if (text[at] === '\\') { plain += { n: '\n', t: '\t', r: '\r', '"': '"', '\\': '\\' }[text[at + 1]] ?? fail('This escape does not exist.'); at += 2; }
      else plain += text[at++];
    }
    if (plain || !parts.length) parts.push(plain);
    if (parts.length === 1 && typeof parts[0] === 'function') return parts[0];
    return (s) => parts.map((p) => (typeof p === 'string' ? p : str(p(s)))).join('');
  }
  function forLoop(close) {
    const [, a, b] = take(/\s+([A-Za-z_]\w*)(?:\s*,\s*([A-Za-z_]\w*))?\s+in\s+/y) ?? fail('Terraform cannot read this `for`.');
    const from = expression();
    need(/:/y, ':');
    const first = expression();
    const second = close === '}' && (need(/=>/y, '=>'), expression());
    if (sign(/\.\.\./y)) throw new Unsure('grouping in `for`');
    const only = sign(/if\b/y) && expression();
    need(close === '}' ? /\}/y : /\]/y, close);
    return (s) => {
      const v = known(from(s));
      const entries = v instanceof HclSet ? v.items.map((x) => [x, x]) : Array.isArray(v) ? v.map((x, i) => [i, x]) : Object.keys(map(v)).sort().map((k) => [k, v[k]]);
      const scopes = entries.map(([k, x]) => ({ ...s, ...(b ? { [a]: k, [b]: x } : { [a]: x }) })).filter((t) => !only || bool(only(t)));
      return second ? Object.fromEntries(scopes.map((t) => [str(first(t)), second(t)])) : scopes.map(first);
    };
  }
  function primary() {
    space();
    let m;
    if (take(/\(/y)) { const v = expression(); need(/\)/y, ')'); return v; }
    if (take(/"/y)) return string();
    if (text.startsWith('<<', at)) throw new Unsure('a text over several lines');
    if ((m = take(/\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/y))) { const n = Number(m[0]); return () => n; }
    if (take(/\[/y)) {
      if (sign(/for\b/y)) return forLoop(']');
      const items = [];
      while (!sign(/\]/y)) { items.push(expression()); if (!sign(/,/y)) { need(/\]/y, ']'); break; } }
      return (s) => items.map((v) => v(s));
    }
    if (take(/\{/y)) {
      if (sign(/for\b/y)) return forLoop('}');
      const items = [];
      while (!sign(/\}/y)) {
        const name = take(/[A-Za-z_][\w-]*(?=\s*[=:])/y)?.[0];
        const key = name ? () => name : expression();
        need(/=|:/y, '=');
        items.push([key, expression()]);
        sign(/,/y);
      }
      return (s) => Object.fromEntries(items.map(([k, v]) => [str(k(s)), v(s)]));
    }
    m = take(/[A-Za-z_][\w-]*/y);
    if (!m) fail(`Terraform cannot read \`${text}\`.`);
    const name = m[0];
    if (take(/::/y)) throw new Unsure('a function of a provider');
    if (take(/\(/y)) {
      const args = [];
      let spread = false;
      while (!sign(/\)/y)) { args.push(expression()); if (sign(/\.\.\./y)) spread = true; if (!sign(/,/y)) { need(/\)/y, ')'); break; } }
      // Both functions accept an expression that fails, but not one that this file cannot judge.
      const works = (v, s) => { try { return [v(s)]; } catch (e) { if (e instanceof Unsure) throw e; return null; } };
      if (name === 'can') return (s) => works(args[0], s) !== null;
      if (name === 'try') return (s) => { for (const v of args) { const r = works(v, s); if (r) return r[0]; } return fail('Nothing in `try` works.'); };
      if (!Object.hasOwn(functions, name)) throw new Unsure(`the function \`${name}\``);
      return (s) => { const v = args.map((x) => x(s)); return functions[name](...(spread ? [...v.slice(0, -1), ...list(v.at(-1))] : v)); };
    }
    if (name === 'true' || name === 'false') return () => name === 'true';
    if (name === 'null') return () => null;
    return (s) => (name in s ? s[name] : new Ref(name));
  }

  const value = expression();
  space();
  return at < text.length ? fail(`Terraform cannot read \`${text.slice(at)}\`.`) : value;
}

export const evaluate = (text, scope = {}) => compile(text)(scope);
