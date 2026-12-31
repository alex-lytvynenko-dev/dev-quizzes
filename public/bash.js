// Runs a Bash script on a small file system in memory, as far as the hands-on tasks need it.
// Whatever it cannot do exactly as Bash does is called unsure, never right or wrong.
import { parseBash } from './bash-parse.js';
import { commands, known } from './bash-commands.js';
import { Unsure } from './logic.js';

const unsure = () => { throw new Unsure(); };
export const HOME = '/home/you';
export const WORK = `${HOME}/work`;

// ---- Files ----
const dirNode = (mode = 0o755) => ({ dir: new Map(), mode });
export const normalize = (path, cwd) => {
  const parts = [];
  for (const p of (path.startsWith('/') ? path : `${cwd}/${path}`).split('/')) {
    if (p === '..') parts.pop(); else if (p && p !== '.') parts.push(p);
  }
  return `/${parts.join('/')}`;
};
export function fileSystem() {
  const root = dirNode();
  const get = (path) => path.split('/').filter(Boolean).reduce((node, name) => node?.dir?.get(name), root);
  const parent = (path) => ({ dir: get(path.slice(0, path.lastIndexOf('/')) || '/'), name: path.slice(path.lastIndexOf('/') + 1) });
  const put = (path, node) => {
    const { dir, name } = parent(path);
    if (!dir?.dir) return false;
    dir.dir.set(name, node);
    return true;
  };
  const mkdirs = (path) => path.split('/').filter(Boolean).reduce((node, name) => {
    if (!node.dir.has(name)) node.dir.set(name, dirNode());
    return node.dir.get(name);
  }, root);
  return { root, get, parent, put, mkdirs, remove: (path) => parent(path).dir?.dir?.delete(parent(path).name) };
}

// A shell pattern as a regular expression. `chars` are [character, quoted] pairs.
const special = /[.*+?^${}()|[\]\\/]/;
export const patternSource = (chars, star = '[^]*', any = '[^]') => {
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const [c, q] = chars[i];
    if (!q && c === '*') out += star;
    else if (!q && c === '?') out += any;
    else if (!q && c === '[') {
      const end = chars.findIndex(([x, xq], j) => j > i + 1 && x === ']' && !xq);
      if (end < 0) { out += '\\['; continue; }
      let set = chars.slice(i + 1, end).map((x) => x[0]).join('');
      if (set.includes('[:')) unsure();
      const not = /^[!^]/.test(set);
      if (not) set = set.slice(1);
      out += `[${not ? '^' : ''}${set.replace(/\\/g, '\\\\')}]`;
      i = end;
    } else out += special.test(c) ? `\\${c}` : c;
  }
  return out;
};
const charsOf = (text, q) => [...text].map((c) => [c, q]);
export const globMatch = (pattern, text) => new RegExp(`^${patternSource(charsOf(pattern, false))}$`).test(text);

// ---- Signals that leave a script early ----
class Exit { constructor(status) { this.status = status; } }
class Return { constructor(status) { this.status = status; } }
class Jump { constructor(kind, levels) { this.kind = kind; this.levels = levels; } }

export function runScript(script, { args = [], files = {}, stdin = '' } = {}) {
  const tree = parseBash(script);
  const fs = fileSystem();
  fs.mkdirs(WORK);
  fs.mkdirs('/tmp');
  fs.mkdirs('/etc');
  for (const [name, spec] of Object.entries(files)) {
    const path = normalize(name, WORK);
    const { content = '', mode, dir } = typeof spec === 'string' ? { content: spec } : spec;
    if (dir) fs.mkdirs(path).mode = mode ?? 0o755;
    else {
      fs.mkdirs(path.slice(0, path.lastIndexOf('/')));
      fs.put(path, { content, mode: mode ?? 0o644 });
    }
  }

  let steps = 0;
  let written = 0;
  let temps = 0;
  let grown = 0; // all text that was expanded, so that a doubling variable cannot fill the memory
  const step = () => { if (++steps > 4000) unsure(); };
  const buffer = () => {
    const chunks = [];
    return { write: (s) => { written += s.length; if (written > 200000) unsure(); chunks.push(s); }, text: () => chunks.join('') };
  };
  const input = (data) => ({ data, pos: 0, all() { const rest = this.data.slice(this.pos); this.pos = this.data.length; return rest; } });
  const sh = { vars: new Map([['HOME', HOME], ['PWD', WORK], ['IFS', ' \t\n'], ['USER', 'you']]), args, cwd: WORK, functions: new Map(), flags: {}, status: 0, traps: {}, locals: [] };
  const clone = (s) => ({ ...s, vars: new Map(s.vars), functions: new Map(s.functions), flags: { ...s.flags }, traps: {}, locals: [...s.locals] });
  const complain = (io, text) => io.err.write(`bash: ${text}\n`);

  // ---- Expansion ----
  const lookup = (s, name, io) => {
    if (name === '?') return String(s.status);
    if (name === '#') return String(s.args.length);
    if (name === '$') return '4242';
    if (name === '0') return 'script.sh';
    if (name === '!' || name === '-') unsure();
    if (/^\d+$/.test(name)) return s.args[Number(name) - 1];
    if (name === '_' || name === 'RANDOM' || name === 'SECONDS' || name === 'BASH_SOURCE' || name === 'PIPESTATUS') unsure();
    return s.vars.get(name);
  };
  const unbound = (s, name, io) => {
    if (!s.flags.u) return;
    complain(io, `${name}: unbound variable`);
    throw new Exit(1);
  };

  // The pieces of one word, as fields of [character, quoted] pairs.
  const expand = (s, parts, io, { split = true } = {}) => {
    const fields = [[]];
    let present = false; // a field exists, even an empty one
    const push = (text, q) => { if ((grown += text.length) > 200000) unsure(); fields.at(-1).push(...charsOf(text, q)); if (q || text) present = true; };
    const breakField = () => { if (present) fields.push([]); present = false; };
    const addExpanded = (text, q) => {
      if (q || !split) { push(text, q); return; }
      const ifs = s.vars.get('IFS') ?? ' \t\n';
      for (const c of text) {
        if (!ifs.includes(c)) push(c, false);
        else if (' \t\n'.includes(c)) breakField();
        else { present = true; breakField(); }
      }
    };
    for (const part of parts) {
      if (part.s !== undefined) push(part.s, part.q);
      else if (part.cmd) {
        const out = buffer();
        const inner = clone(s);
        inner.flags.e = false; // as in Bash without `inherit_errexit`
        inner.status = runSub(inner, part.cmd, { ...io, out });
        s.status = inner.status;
        s.substituted = inner.status;
        addExpanded(out.text().replace(/\n+$/, ''), part.q);
      } else if (part.arith !== undefined) addExpanded(String(arithmetic(s, part.arith, io)), part.q);
      else if (part.name === '@' || part.name === '*') {
        if (part.op || part.length) unsure();
        if (part.name === '*' && part.q) push(s.args.join((s.vars.get('IFS') ?? ' ')[0] ?? ''), true);
        else s.args.forEach((a, i) => {
          if (i) { if (part.q && split) { fields.push([]); present = false; } else if (split) breakField(); else push(' ', true); }
          addExpanded(a, part.q);
          if (part.q) present = true;
        });
      } else {
        let value = lookup(s, part.name, io);
        const word = () => expand(s, part.arg, io, { split: false })[0]?.map((c) => c[0]).join('') ?? '';
        const { op } = part;
        if (part.length) { if (value === undefined) unbound(s, part.name, io); value = String((value ?? '').length); }
        else if (!op) { if (value === undefined) unbound(s, part.name, io); }
        else if (op.endsWith('-') || op.endsWith('=') || op.endsWith('?') || op.endsWith('+')) {
          const empty = value === undefined || (op[0] === ':' && value === '');
          const kind = op.at(-1);
          if (kind === '+') value = empty ? '' : word();
          else if (empty && kind === '?') {
            complain(io, `${part.name}: ${word() || 'parameter null or not set'}`);
            throw new Exit(1);
          } else if (empty) {
            value = word();
            if (kind === '=') { if (/^\d+$/.test(part.name)) unsure(); s.vars.set(part.name, value); }
          }
        } else {
          if (value === undefined) unbound(s, part.name, io);
          value ??= '';
          if (op[0] === '/') {
            const source = patternSource(expand(s, part.arg.pattern, io, { split: false })[0] ?? []);
            const to = expand(s, part.arg.to, io, { split: false })[0]?.map((c) => c[0]).join('') ?? '';
            if (source) value = value.replace(new RegExp(source, op === '//' ? 'g' : ''), () => to);
          } else {
            const re = new RegExp(`^${patternSource(expand(s, part.arg, io, { split: false })[0] ?? [])}$`);
            const cuts = [...Array(value.length + 1).keys()];
            const longest = op.length === 2;
            if (op[0] === '#') {
              const n = (longest ? cuts.reverse() : cuts).find((k) => re.test(value.slice(0, k)));
              if (n !== undefined) value = value.slice(n);
            } else {
              const n = (longest ? cuts : cuts.reverse()).find((k) => re.test(value.slice(k)));
              if (n !== undefined) value = value.slice(0, n);
            }
          }
        }
        addExpanded(value ?? '', part.q);
      }
    }
    if (!present) fields.pop();
    // "$@" without arguments leaves nothing behind, not an empty field.
    if (!s.args.length && parts.some((p) => p.name === '@') && parts.every((p) => p.name === '@' || p.s === '')) return [];
    return fields;
  };

  const text = (field) => field.map((c) => c[0]).join('');
  const glob = (s, field) => {
    if (!field.some(([c, q]) => !q && (c === '*' || c === '?' || c === '['))) return [text(field)];
    const all = text(field);
    const absolute = all.startsWith('/');
    let found = [{ shown: absolute ? '/' : '', path: absolute ? '/' : s.cwd }];
    const segments = [[]];
    for (const c of field) if (c[0] === '/') segments.push([]); else segments.at(-1).push(c);
    if (absolute) segments.shift();
    segments.forEach((segment, n) => {
      const last = n === segments.length - 1;
      const wild = segment.some(([c, q]) => !q && '*?['.includes(c));
      const re = new RegExp(`^${patternSource(segment, '[^/]*', '[^/]')}$`);
      found = found.flatMap(({ shown, path }) => {
        const node = fs.get(path);
        if (!node?.dir) return [];
        const names = wild ? [...node.dir.keys()].filter((name) => re.test(name) && (!name.startsWith('.') || segment[0][0] === '.')).sort()
          : [text(segment)].filter((name) => name === '' || name === '.' || name === '..' || node.dir.has(name));
        return names.map((name) => ({ shown: `${shown}${name}${last ? '' : '/'}`, path: normalize(name || '.', path) }))
          .filter((m) => last || fs.get(m.path)?.dir);
      });
    });
    return found.length ? found.map((m) => m.shown) : [all];
  };

  // {a,b} and {1..3}, only in unquoted text.
  const braces = (parts) => {
    for (const [n, part] of parts.entries()) {
      if (part.s === undefined || part.q) continue;
      const m = part.s.match(/\{([^{}]*,[^{}]*)\}|\{(-?\d+)\.\.(-?\d+)\}/);
      // Nested braces and quotes inside braces are not imitated.
      if (/\{[^{}]*\{/.test(part.s)) unsure();
      if (!m) { if (/\{[^}]*$/.test(part.s) && parts.slice(n + 1).some((p) => p.s?.includes('}'))) unsure(); continue; }
      let list = m[1]?.split(',');
      if (!list) {
        const [from, to] = [Number(m[2]), Number(m[3])];
        if (Math.abs(to - from) > 200 || /^-?0\d/.test(m[2]) || /^-?0\d/.test(m[3])) unsure();
        list = Array.from({ length: Math.abs(to - from) + 1 }, (_, k) => String(from + (to >= from ? k : -k)));
      }
      return list.flatMap((item) => braces([...parts.slice(0, n), { s: part.s.slice(0, m.index) + item + part.s.slice(m.index + m[0].length), q: false }, ...parts.slice(n + 1)]));
    }
    return [parts];
  };

  const words = (s, list, io) => list.flatMap((w) => braces(w)).flatMap((parts) => {
    const [first] = parts;
    const tilde = first?.s !== undefined && !first.q && /^~(\/|$)/.test(first.s);
    if (first?.s?.startsWith('~') && !first.q && !tilde) unsure();
    const all = tilde ? [{ s: HOME, q: true }, { ...first, s: first.s.slice(1) }, ...parts.slice(1)] : parts;
    return expand(s, all, io).flatMap((f) => glob(s, f));
  });
  const single = (s, parts, io) => {
    const [first] = parts;
    const all = first?.s?.startsWith('~') && !first.q ? [{ s: HOME, q: true }, { ...first, s: first.s.slice(1) }, ...parts.slice(1)] : parts;
    return text(expand(s, all, io, { split: false })[0] ?? []);
  };

  // ---- Arithmetic ----
  const arithmetic = (s, source, io) => {
    const tokens = source.replace(/\$\{?(\w+|#|\?)\}?/g, (_, n) => (/^[A-Za-z_]/.test(n) ? n : ` ${lookup(s, n, io) ?? 0} `))
      .match(/\s*(\d+|[A-Za-z_]\w*|\*\*|\+\+|--|<=|>=|==|!=|&&|\|\||[-+*/%]=|[-+*/%<>!=()?:])|\s*\S/g)?.map((t) => t.trim()) ?? [];
    let p = 0;
    const levels = [['||'], ['&&'], ['==', '!='], ['<', '>', '<=', '>='], ['+', '-'], ['*', '/', '%'], ['**']];
    const value = (name) => {
      const v = s.vars.get(name);
      if (v === undefined) { unbound(s, name, io); return 0; }
      if (!/^\s*(-?([1-9]\d*|0))?\s*$/.test(v)) unsure();
      return Number(v);
    };
    const apply = (op, a, b) => {
      if ((op === '/' || op === '%') && b === 0) { complain(io, 'division by 0'); throw new Exit(1); }
      const n = { '||': () => a || b ? 1 : 0, '&&': () => a && b ? 1 : 0, '==': () => +(a === b), '!=': () => +(a !== b), '<': () => +(a < b), '>': () => +(a > b), '<=': () => +(a <= b), '>=': () => +(a >= b), '+': () => a + b, '-': () => a - b, '*': () => a * b, '/': () => Math.trunc(a / b), '%': () => a % b, '**': () => a ** b }[op]();
      if (!Number.isSafeInteger(n)) unsure();
      return n;
    };
    const atom = () => {
      const t = tokens[p++];
      if (t === '(') { const v = expression(); if (tokens[p++] !== ')') unsure(); return v; }
      if (t === '!') return +!atom();
      if (t === '-') return -atom();
      if (t === '+') return atom();
      if (t === '++' || t === '--') { const name = tokens[p++]; const v = value(name) + (t === '++' ? 1 : -1); s.vars.set(name, String(v)); return v; }
      if (/^(0|[1-9]\d*)$/.test(t)) return Number(t);
      if (/^[A-Za-z_]/.test(t ?? '')) {
        const op = tokens[p];
        if (op === '++' || op === '--') { p++; const v = value(t); s.vars.set(t, String(v + (op === '++' ? 1 : -1))); return v; }
        if (op === '=' || /^[-+*/%]=$/.test(op ?? '')) { p++; const right = expression(); const v = op === '=' ? right : apply(op[0], value(t), right); s.vars.set(t, String(v)); return v; }
        return value(t);
      }
      return unsure();
    };
    const binary = (level) => {
      if (level === levels.length) return atom();
      let left = binary(level + 1);
      while (levels[level].includes(tokens[p])) { const op = tokens[p++]; left = apply(op, left, binary(level + 1)); }
      return left;
    };
    const expression = () => {
      const test = binary(0);
      if (tokens[p] !== '?') return test;
      p++;
      const a = expression();
      if (tokens[p++] !== ':') unsure();
      const b = expression();
      return test ? a : b;
    };
    const result = tokens.length ? expression() : 0;
    if (p !== tokens.length) unsure();
    return result;
  };

  // ---- [[ … ]] ----
  const condition = (s, list, io) => {
    let p = 0;
    const or = () => { let v = and(); while (list[p]?.op === '||') { p++; const r = and(); v ||= r; } return v; };
    const and = () => { let v = not(); while (list[p]?.op === '&&') { p++; const r = not(); v &&= r; } return v; };
    const not = () => {
      if (list[p]?.raw === '!') { p++; return !not(); }
      if (list[p]?.op === '(') { p++; const v = or(); p++; return v; }
      const a = list[p++];
      if (!a?.word) unsure();
      const b = list[p];
      const unary = /^-[a-zA-Z]$/.test(a.raw ?? '') && b?.word;
      if (unary) { p++; return testArgs(s, [a.raw, single(s, b.word, io)], io); }
      const op = b?.op ?? (['=', '==', '!=', '-eq', '-ne', '-lt', '-le', '-gt', '-ge'].includes(b?.raw) ? b.raw : null);
      if (!op || op === '&&' || op === '||' || op === ')') return single(s, a.word, io) !== '';
      p++;
      const right = list[p++];
      if (!right?.word) unsure();
      const left = single(s, a.word, io);
      const chars = expand(s, right.word, io, { split: false })[0] ?? [];
      if (op === '=' || op === '==') return new RegExp(`^${patternSource(chars)}$`).test(left);
      if (op === '!=') return !new RegExp(`^${patternSource(chars)}$`).test(left);
      if (op === '=~') {
        const source = chars.map(([c, q]) => (q && special.test(c) ? `\\${c}` : c)).join('');
        if (source.includes('[[:')) unsure();
        try { return new RegExp(source).test(left); } catch { return unsure(); }
      }
      if (op === '<') return left < text(chars);
      if (op === '>') return left > text(chars);
      return testArgs(s, [left, op, text(chars)], io);
    };
    const result = or();
    if (p !== list.length) unsure();
    return result;
  };

  // test and [ … ]. Returns true, false, or throws `2` for a usage error.
  const testArgs = (s, a, io) => {
    if (a.length === 0) return false;
    if (a[0] === '!' && a.length > 1 && a.length !== 3) return !testArgs(s, a.slice(1), io);
    if (a.length === 1) return a[0] !== '';
    if (a.length === 2) {
      const [op, v] = a;
      if (op === '-z') return v === '';
      if (op === '-n') return v !== '';
      const node = v === '' ? undefined : fs.get(normalize(v, s.cwd));
      const files = { '-e': () => Boolean(node), '-f': () => node?.content !== undefined, '-d': () => Boolean(node?.dir), '-r': () => Boolean(node && node.mode & 0o400), '-w': () => Boolean(node && node.mode & 0o200), '-x': () => Boolean(node && node.mode & 0o100), '-s': () => Boolean(node && (node.dir || node.content)) };
      if (files[op]) return files[op]();
      if (op === '-L' || op === '-h') return false;
      return unsure();
    }
    if (a.length === 3) {
      const [x, op, y] = a;
      if (op === '=' || op === '==') return x === y;
      if (op === '!=') return x !== y;
      const numbers = { '-eq': (m, n) => m === n, '-ne': (m, n) => m !== n, '-lt': (m, n) => m < n, '-le': (m, n) => m <= n, '-gt': (m, n) => m > n, '-ge': (m, n) => m >= n };
      if (numbers[op]) {
        if (![x, y].every((v) => /^\s*-?\d+\s*$/.test(v))) { complain(io, '[: integer expression expected'); throw 2; }
        return numbers[op](Number(x), Number(y));
      }
      if (x === '!') return !testArgs(s, [op, y], io);
    }
    if (a.includes('-a') || a.includes('-o')) return unsure();
    complain(io, '[: too many arguments');
    throw 2;
  };

  // ---- Running ----
  const redirect = (s, list, io) => {
    const next = { ...io };
    const closers = [];
    for (const r of list) {
      if (r.op === '<<' || r.op === '<<-') { next.in = input(text(expand(s, r.body, io, { split: false })[0] ?? [])); continue; }
      if (r.op === '<<<') { next.in = input(`${single(s, r.target, io)}\n`); continue; }
      const found = r.op === '>&' || r.op === '<&' ? [single(s, r.target, io)] : words(s, [r.target], io);
      if (found.length !== 1) { complain(io, 'ambiguous redirect'); return null; }
      const [name] = found;
      if (r.op === '>&' && /^[12]$/.test(name)) {
        const from = name === '1' ? next.out : next.err;
        if ((r.fd ?? 1) === 1) next.out = from; else if (r.fd === 2) next.err = from; else unsure();
        continue;
      }
      if (r.op === '<&' || r.op === '<>' || (r.fd !== null && r.fd > 2) || name === '-') unsure();
      const both = r.op === '&>' || r.op === '&>>' || (r.op === '>&' && r.fd === null);
      const path = name === '' ? '' : normalize(name, s.cwd);
      if (r.op === '<') {
        const node = path === '/dev/null' ? { content: '' } : fs.get(path);
        if (node?.content === undefined) { complain(io, `${name}: No such file or directory`); return null; }
        next.in = input(node.content);
        continue;
      }
      let sink;
      if (path === '/dev/null') sink = { write: () => {} };
      else {
        if (path.startsWith('/dev/')) unsure();
        let node = fs.get(path);
        if (node?.dir || (!node && (name === '' || name.endsWith('/') || !fs.parent(path).dir?.dir))) { complain(io, `${name}: cannot write to this`); return null; }
        if (!node) { node = { content: '', mode: 0o644 }; fs.put(path, node); }
        if (!(node.mode & 0o200)) { complain(io, `${name}: Permission denied`); return null; }
        if (!r.op.endsWith('>>')) node.content = '';
        sink = { write: (t) => { written += t.length; if (written > 200000) unsure(); node.content += t; } };
      }
      if (both) { next.out = sink; next.err = sink; }
      else if ((r.fd ?? 1) === 2) next.err = sink;
      else next.out = sink;
    }
    return next;
  };

  const runSub = (s, tree, io, checked) => {
    try { return runList(s, tree, io, checked); } catch (e) {
      if (e instanceof Exit || e instanceof Return) return e.status;
      throw e;
    } finally { exitTrap(s, io); }
  };
  const exitTrap = (s, io) => {
    const trap = s.traps.EXIT;
    if (!trap) return;
    delete s.traps.EXIT;
    const last = s.status;
    try { runList(s, parseBash(trap), io); } catch (e) { if (!(e instanceof Exit)) throw e; s.trapExit = e.status; return; }
    s.status = last;
  };

  // `checked` means that a failure here is looked at, so `set -e` does not act on it.
  const runList = (s, { list }, io, checked = false) => {
    for (const item of list) {
      if (item.background) unsure();
      const all = [[null, item.first], ...item.rest];
      let skippedLast = false;
      for (const [n, [op, pipeline]] of all.entries()) {
        if ((op === '&&' && s.status !== 0) || (op === '||' && s.status === 0)) { skippedLast = true; continue; }
        skippedLast = false;
        const last = n === all.length - 1;
        runPipeline(s, pipeline, io, checked || !last || pipeline.negate);
      }
      if (s.flags.e && !checked && !skippedLast && s.status !== 0) {
        const tail = all.at(-1)[1];
        const [command] = tail.commands;
        // A compound command has already stopped the script itself, if it had to.
        if (!tail.negate && (tail.commands.length > 1 || ['simple', 'subshell', 'test', 'arith'].includes(command.type))) throw new Exit(s.status);
      }
    }
    return s.status;
  };

  const runPipeline = (s, { commands: list, negate }, io, checked) => {
    if (list.length === 1) runCommand(s, list[0], io, checked);
    else {
      let data = io.in;
      const statuses = list.map((command, n) => {
        const last = n === list.length - 1;
        const out = last ? io.out : buffer();
        const inner = clone(s);
        const status = runSub(inner, { list: [{ first: { commands: [command], negate: false }, rest: [] }] }, { in: data, out, err: command.both ? out : io.err }, checked);
        if (!last) data = input(out.text());
        return status;
      });
      s.status = s.flags.pipefail ? [...statuses].reverse().find((x) => x !== 0) ?? 0 : statuses.at(-1);
    }
    if (negate) s.status = s.status ? 0 : 1;
  };

  const loop = (run) => {
    try { run(); } catch (e) {
      if (!(e instanceof Jump)) throw e;
      if (e.levels > 1) unsure();
      return e.kind;
    }
    return 'next';
  };

  const runCommand = (s, node, io, checked) => {
    step();
    if (node.type === 'function') { s.functions.set(node.name, node.body); s.status = 0; return; }
    if (node.type === 'simple') { simple(s, node, io, checked); return; }
    const inner = redirect(s, node.redirects, io);
    if (!inner) { s.status = 1; return; }
    switch (node.type) {
      case 'group': runList(s, node.body, inner, checked); break;
      case 'subshell': { const child = clone(s); child.status = runSub(child, node.body, inner, checked); s.status = child.status; break; }
      case 'if': {
        const branch = node.branches.find(([test]) => runList(s, test, inner, true) === 0);
        if (branch) runList(s, branch[1], inner, checked);
        else if (node.otherwise) runList(s, node.otherwise, inner, checked);
        else s.status = 0;
        break;
      }
      case 'while': {
        let status = 0;
        for (;;) {
          step();
          if ((runList(s, node.test, inner, true) === 0) === node.until) break;
          const next = loop(() => runList(s, node.body, inner, checked));
          status = s.status;
          if (next === 'break') break;
        }
        s.status = status;
        break;
      }
      case 'for': {
        const list = node.words ? words(s, node.words, inner) : [...s.args];
        s.status = 0;
        for (const value of list) {
          step();
          s.vars.set(node.name, value);
          if (loop(() => runList(s, node.body, inner, checked)) === 'break') break;
        }
        break;
      }
      case 'case': {
        const value = single(s, node.subject, inner);
        const arm = node.arms.find((a) => a.patterns.some((p) => new RegExp(`^${patternSource(expand(s, p, inner, { split: false })[0] ?? [])}$`).test(value)));
        s.status = 0;
        if (arm) runList(s, arm.body, inner, checked);
        break;
      }
      case 'test': s.status = condition(s, node.words, inner) ? 0 : 1; break;
      case 'arith': s.status = arithmetic(s, node.expr, inner) ? 0 : 1; break;
      default: unsure();
    }
  };

  const simple = (s, node, io, checked) => {
    s.substituted = null;
    // `local x=$1` and its relatives keep the value in one piece, like an assignment.
    const declares = ['local', 'export', 'readonly'].includes(node.words[0]?.map((p) => (p.q ? '' : p.s)).join(''));
    const argv = node.words.flatMap((w) => (declares && /^[A-Za-z_]\w*=/.test(w[0]?.s ?? '') && !w[0].q ? [single(s, w, io)] : words(s, [w], io)));
    const assigned = node.assigns.map(({ name, append, value }) => [name, (append ? s.vars.get(name) ?? '' : '') + single(s, value, io)]);
    if (!argv.length) {
      for (const [name, value] of assigned) s.vars.set(name, value);
      s.status = redirect(s, node.redirects, io) ? s.substituted ?? 0 : 1;
      return;
    }
    const inner = redirect(s, node.redirects, io);
    if (!inner) { s.status = 1; return; }
    // `VAR=x command` sets the variable for that command only.
    const saved = assigned.map(([name, value]) => { const old = s.vars.get(name); s.vars.set(name, value); return [name, old]; });
    try { s.status = dispatch(s, argv, inner, checked); } finally {
      for (const [name, old] of saved) if (old === undefined) s.vars.delete(name); else s.vars.set(name, old);
    }
  };

  const dispatch = (s, argv, io, checked) => {
    const [name, ...rest] = argv;
    const body = s.functions.get(name);
    if (body) {
      const before = s.args;
      s.args = rest;
      s.locals.push(new Map());
      try {
        runCommand(s, body, io, checked);
        return s.status;
      } catch (e) {
        if (e instanceof Return) return e.status;
        throw e;
      } finally {
        for (const [key, old] of s.locals.pop()) if (old === undefined) s.vars.delete(key); else s.vars.set(key, old);
        s.args = before;
      }
    }
    if (builtins[name]) return builtins[name](s, rest, io, checked);
    if (commands[name]) return commands[name](rest, { s, fs, io, run: (list, streams) => { step(); return dispatch(clone(s), list, streams ?? io, true); }, path: (p) => normalize(p, s.cwd), temp: () => temps++ });
    if (known.has(name) || name.includes('/')) return unsure();
    complain(io, `${name}: command not found`);
    return 127;
  };

  const number = (v, fallback) => (v === undefined ? fallback : /^\d+$/.test(v) ? Number(v) : unsure());
  const builtins = {
    ':': () => 0,
    true: () => 0,
    false: () => 1,
    exit: (s, a) => { throw new Exit(a.length ? number(a[0]) % 256 : s.status); },
    return: (s, a) => { if (!s.locals.length) unsure(); throw new Return(a.length ? number(a[0]) % 256 : s.status); },
    break: (s, a) => { throw new Jump('break', number(a[0], 1)); },
    continue: (s, a) => { throw new Jump('next', number(a[0], 1)); },
    cd: (s, a, io) => {
      const list = a.filter((x) => x !== '--');
      if (list.length > 1 || list[0] === '-') unsure();
      const to = list.length ? list[0] : HOME;
      if (to === '') return 0;
      const path = normalize(to, s.cwd);
      if (!fs.get(path)?.dir) { complain(io, `cd: ${to}: No such file or directory`); return 1; }
      s.cwd = path;
      s.vars.set('PWD', path);
      return 0;
    },
    pwd: (s, a, io) => { io.out.write(`${s.cwd}\n`); return 0; },
    shift: (s, a) => { const n = number(a[0], 1); if (n > s.args.length) return 1; s.args = s.args.slice(n); return 0; },
    set: (s, a) => {
      for (let i = 0; i < a.length; i++) {
        if (a[i] === '--') { s.args = a.slice(i + 1); break; }
        const m = a[i].match(/^([-+])([euxo]+)$/);
        if (!m) unsure();
        const on = m[1] === '-';
        for (const c of m[2]) {
          if (c !== 'o') { s.flags[c] = on; continue; }
          const option = { errexit: 'e', nounset: 'u', pipefail: 'pipefail', xtrace: 'x' }[a[++i]];
          if (!option) unsure();
          s.flags[option] = on;
        }
      }
      return 0;
    },
    local: (s, a, io) => {
      const frame = s.locals.at(-1);
      if (!frame) { complain(io, 'local: can only be used in a function'); return 1; }
      for (const item of a) {
        const m = item.match(/^([A-Za-z_]\w*)(?:=([^]*))?$/);
        if (!m) unsure();
        if (!frame.has(m[1])) frame.set(m[1], s.vars.get(m[1]));
        if (m[2] === undefined) s.vars.delete(m[1]); else s.vars.set(m[1], m[2]);
      }
      return 0;
    },
    readonly: (s, a) => builtins.export(s, a),
    declare: () => unsure(),
    export: (s, a) => {
      for (const item of a) {
        const m = item.match(/^([A-Za-z_]\w*)(?:=([^]*))?$/);
        if (!m) unsure();
        if (m[2] !== undefined) s.vars.set(m[1], m[2]);
      }
      return 0;
    },
    unset: (s, a) => { for (const name of a) { if (name.startsWith('-')) unsure(); s.vars.delete(name); } return 0; },
    read: (s, a, io) => {
      let i = 0;
      while (a[i]?.startsWith('-')) { if (a[i] !== '-r') unsure(); i++; }
      const names = a.slice(i).length ? a.slice(i) : ['REPLY'];
      const { in: source } = io;
      if (source.pos >= source.data.length) { for (const n of names) s.vars.set(n, ''); return 1; }
      const end = source.data.indexOf('\n', source.pos);
      let line = source.data.slice(source.pos, end < 0 ? source.data.length : end);
      source.pos = end < 0 ? source.data.length : end + 1;
      if (line.includes('\\') && !a.includes('-r')) unsure();
      const ifs = s.vars.get('IFS') ?? ' \t\n';
      if (a.slice(i).length) {
        // Splitting at blanks, or at characters that are all something else.
        const marks = ifs.replace(/\s/g, '');
        if (marks && marks !== ifs) unsure();
        if (ifs && !marks) line = line.trim();
        names.forEach((n, k) => {
          const at = !ifs ? -1 : line.search(marks ? new RegExp(`[${marks.replace(/[\\\]^-]/g, '\\$&')}]`) : /\s/);
          if (k === names.length - 1) {
            // One separator at the very end goes.
            s.vars.set(n, marks && at === line.length - 1 && at >= 0 ? line.slice(0, -1) : line);
            return;
          }
          s.vars.set(n, at < 0 ? line : line.slice(0, at));
          line = at < 0 ? '' : line.slice(at + 1);
          if (!marks) line = line.trimStart();
        });
      } else s.vars.set('REPLY', line);
      return end < 0 ? 1 : 0;
    },
    trap: (s, a) => {
      const [action, ...signals] = a[0] === '--' ? a.slice(1) : a;
      if (!signals.length || action.startsWith('-')) unsure();
      for (const signal of signals) {
        const key = signal === '0' ? 'EXIT' : signal.replace(/^SIG/, '');
        if (!['EXIT', 'INT', 'TERM', 'HUP'].includes(key)) unsure();
        s.traps[key] = action;
      }
      return 0;
    },
    test: (s, a, io) => { try { return testArgs(s, a, io) ? 0 : 1; } catch (e) { if (e === 2) return 2; throw e; } },
    '[': (s, a, io) => {
      if (a.at(-1) !== ']') { complain(io, '[: missing `]\''); return 2; }
      return builtins.test(s, a.slice(0, -1), io);
    },
    source: () => unsure(),
    '.': () => unsure(),
    eval: () => unsure(),
    exec: () => unsure(),
  };

  const out = buffer();
  const err = buffer();
  const io = { in: input(stdin), out, err };
  try { runList(sh, tree, io); } catch (e) {
    if (e instanceof Exit || e instanceof Return) sh.status = e.status;
    else if (e instanceof Jump || e instanceof RangeError) unsure(); // too deep
    else throw e;
  }
  exitTrap(sh, io);

  const node = (path) => fs.get(normalize(path, WORK));
  return {
    status: sh.trapExit ?? sh.status,
    out: out.text(),
    err: err.text(),
    flags: sh.flags,
    temps,
    file: (path) => node(path)?.content,
    isDir: (path) => Boolean(node(path)?.dir),
    exists: (path) => Boolean(node(path)),
    mode: (path) => node(path)?.mode,
    list: (path) => [...(node(path)?.dir?.keys() ?? [])].sort(),
  };
}
