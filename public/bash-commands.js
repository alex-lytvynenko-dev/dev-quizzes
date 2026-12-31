// The programs that bash.js can run. Each gets its arguments and returns an exit status.
// An option or a form that is not handled here makes the check unsure.
import { globMatch } from './bash.js';
import { Unsure } from './logic.js';

const unsure = () => { throw new Unsure(); };
// Real programs that are not imitated. Other unknown names are "command not found".
export const known = new Set('sh bash zsh sudo su ssh scp rsync curl wget tar gzip gunzip zip unzip apt apt-get dnf yum systemctl journalctl ps top htop kill pkill pgrep ss netstat ip ping dig chown chgrp df du free mount umount date sleep env printenv which man install diff cmp stat file readlink realpath truncate dd split paste join comm column fold nl od xxd md5sum sha256sum base64 rename nano vim vi less more id whoami groups uname hostname useradd usermod passwd crontab nohup timeout watch jobs fg bg wait time yes shuf numfmt bc expr python python3 perl node git docker make ln mapfile readarray getopts command type hash alias let builtin shopt umask ulimit kill history fuser lsof service logger nc openssl getent flock stdbuf tac rev'.split(' '));

// Splits "-abc value file" into flags, values and the rest.
const options = (args, flags, valued = '', long = {}) => {
  const set = {};
  const rest = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--') { rest.push(...args.slice(i + 1)); break; }
    if (a.startsWith('--')) {
      const [name, ...value] = a.slice(2).split('=');
      const short = long[name];
      if (!short) unsure();
      if (valued.includes(short)) set[short] = [...(set[short] ?? []), value.length ? value.join('=') : args[++i] ?? unsure()];
      else set[short] = true;
    } else if (a.startsWith('-') && a.length > 1) {
      for (let j = 1; j < a.length; j++) {
        const c = a[j];
        if (valued.includes(c)) { set[c] = [...(set[c] ?? []), a.slice(j + 1) || args[++i] || (args[i] === '' ? '' : unsure())]; break; }
        if (!flags.includes(c)) unsure();
        set[c] = true;
      }
    } else rest.push(a);
  }
  return [set, rest];
};

const lines = (text) => { const list = text.split('\n'); if (list.at(-1) === '') list.pop(); return list; };
const count = (v) => (/^\d+$/.test(v) ? Number(v) : unsure());
const write = (io, list) => { if (list.length) io.out.write(`${list.join('\n')}\n`); };
const base = (path) => path.replace(/(?<=.)\/+$/, '').split('/').at(-1) || '/';
const join = (dir, name) => `${dir.replace(/\/$/, '')}/${name}`;

// The text of the named files, or of standard input.
const read = (names, { fs, io, path }, program) => {
  let status = 0;
  const texts = [];
  for (const name of names.length ? names : ['-']) {
    if (name === '-') { texts.push([name, io.in.all()]); continue; }
    const node = name === '' ? undefined : fs.get(path(name));
    if (node?.content === undefined) { io.err.write(`${program}: ${name}: ${node ? 'Is a directory' : 'No such file or directory'}\n`); status = 1; }
    else if (!(node.mode & 0o400)) { io.err.write(`${program}: ${name}: Permission denied\n`); status = 1; }
    else texts.push([name, node.content]);
  }
  return { texts, status };
};

// grep and sed patterns as JavaScript. Basic expressions swap the meaning of \+ and +, and so on.
const regex = (pattern, extended, flags = '') => {
  let out = '';
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '\\') {
      const d = pattern[++i];
      if (!extended && '+?|(){}'.includes(d)) out += d;
      else if ('wWsSb'.includes(d)) out += `\\${d}`;
      else if (d === '<' || d === '>') out += '\\b';
      else if (/\d/.test(d)) out += `\\${d}`;
      else if (/[a-zA-Z]/.test(d)) unsure();
      else out += `\\${d}`;
    } else if (c === '[') {
      let j = i + 1;
      if (pattern[j] === '^') j++;
      if (pattern[j] === ']') j++;
      while (j < pattern.length && pattern[j] !== ']') j = pattern.startsWith('[:', j) ? pattern.indexOf(':]', j) + 2 || unsure() : j + 1;
      if (j >= pattern.length) unsure();
      const classes = { digit: '0-9', alpha: 'a-zA-Z', alnum: 'a-zA-Z0-9', space: '\\s', upper: 'A-Z', lower: 'a-z' };
      out += pattern.slice(i, j + 1).replace(/\\/g, '\\\\').replace(/\[:(\w+):\]/g, (_, n) => classes[n] ?? unsure());
      i = j;
    } else if (!extended && '+?|(){}'.includes(c)) out += `\\${c}`;
    else if (!extended && c === '*' && (i === 0 || pattern[i - 1] === '^')) out += '\\*';
    else out += c;
  }
  try { return new RegExp(out, flags); } catch { return unsure(); }
};

const octal = (mode, spec, isDir) => {
  if (/^[0-7]{1,4}$/.test(spec)) return parseInt(spec, 8);
  let result = mode;
  for (const clause of spec.split(',')) {
    const m = clause.match(/^([ugoa]*)((?:[-+=][rwxX]*)+)$/);
    if (!m) unsure();
    const who = m[1] || 'a';
    const mask = (who.includes('a') ? 0o777 : 0) | (who.includes('u') ? 0o700 : 0) | (who.includes('g') ? 0o070 : 0) | (who.includes('o') ? 0o007 : 0);
    for (const [, op, perms] of m[2].matchAll(/([-+=])([rwxX]*)/g)) {
      let bits = (perms.includes('r') ? 0o444 : 0) | (perms.includes('w') ? 0o222 : 0) | (perms.includes('x') || (perms.includes('X') && (isDir || result & 0o111)) ? 0o111 : 0);
      if (!m[1] && perms.includes('w')) bits &= ~0o022;
      bits &= mask;
      result = op === '+' ? result | bits : op === '-' ? result & ~bits : (result & ~mask) | bits;
    }
  }
  return result;
};

const walk = (node, shown, path, visit, depth = 0) => {
  visit(node, shown, path, depth);
  if (node.dir) for (const [name, child] of [...node.dir].sort(([a], [b]) => (a < b ? -1 : 1))) walk(child, join(shown, name), join(path, name), visit, depth + 1);
};
const copy = (node) => (node.dir ? { dir: new Map([...node.dir].map(([k, v]) => [k, copy(v)])), mode: node.mode } : { content: node.content, mode: node.mode });

// cp and mv share the rules about where things land.
const transfer = (program, args, ctx, move) => {
  const { fs, io, path } = ctx;
  const [set, names] = options(args, move ? 'fn' : 'rRapfn', 't', { 'target-directory': 't', recursive: 'r', 'no-clobber': 'n', force: 'f' });
  const target = set.t ? set.t[0] : names.pop();
  if (target === undefined || !names.length) { io.err.write(`${program}: missing file operand\n`); return 1; }
  const into = fs.get(path(target))?.dir;
  if ((names.length > 1 || set.t || target.endsWith('/')) && !into) { io.err.write(`${program}: target '${target}' is not a directory\n`); return 1; }
  let status = 0;
  for (const name of names) {
    const from = name === '' ? '' : path(name);
    const node = from && fs.get(from);
    if (!node) { io.err.write(`${program}: cannot stat '${name}': No such file or directory\n`); status = 1; continue; }
    if (name.endsWith('/') && !node.dir) unsure();
    const recursive = set.r || set.R || set.a;
    if (node.dir && !move && !recursive) { io.err.write(`${program}: -r not specified; omitting directory '${name}'\n`); status = 1; continue; }
    // "cp -r dir/. place" copies what is inside.
    const contents = !move && /(^|\/)\.$/.test(name);
    const to = into && !contents ? join(path(target), base(from)) : path(target);
    if (to === from || to.startsWith(`${from}/`)) { io.err.write(`${program}: '${name}' and '${target}' are the same file or inside it\n`); status = 1; continue; }
    const old = fs.get(to);
    if (old && set.n) continue;
    if (old?.dir && !node.dir) unsure();
    if (old && !old.dir && node.dir) { io.err.write(`${program}: cannot overwrite non-directory\n`); status = 1; continue; }
    if (old?.dir && node.dir) {
      if (move) { if (old.dir.size) { io.err.write(`${program}: cannot move: Directory not empty\n`); status = 1; continue; } } else {
        for (const [k, v] of node.dir) old.dir.set(k, copy(v));
        continue;
      }
    }
    const node2 = move ? node : copy(node);
    if (!move && old && !old.dir) node2.mode = old.mode;
    if (!fs.put(to, node2)) { io.err.write(`${program}: cannot create '${target}': No such file or directory\n`); status = 1; continue; }
    if (move) fs.remove(from);
  }
  return status;
};

export const commands = {
  echo: (args, { io }) => {
    let i = 0;
    let newline = true;
    while (/^-[neE]+$/.test(args[i] ?? '')) { if (args[i].includes('e')) unsure(); if (args[i].includes('n')) newline = false; i++; }
    io.out.write(args.slice(i).join(' ') + (newline ? '\n' : ''));
    return 0;
  },
  printf: (args, { io }) => {
    const [format, ...values] = args[0] === '--' ? args.slice(1) : args;
    if (format === undefined || format === '-v') unsure();
    const escapes = { n: '\n', t: '\t', '\\': '\\', '"': '"' };
    const unescaped = format.replace(/\\([^])/g, (_, c) => escapes[c] ?? (c === '0' ? '\0' : unsure()));
    let used = 0;
    let status = 0;
    const once = () => unescaped.replace(/%(-?\d*)([%sdqi])|%/g, (all, width, kind) => {
      if (all === '%%') return '%';
      if (kind === 'q' || !kind) return unsure();
      let v = values[used++] ?? (kind === 's' ? '' : '0');
      if (kind !== 's' && !/^-?\d+$/.test(v)) { io.err.write('printf: invalid number\n'); status = 1; v = '0'; }
      return width.startsWith('-') ? v.padEnd(-Number(width)) : v.padStart(Number(width || 0));
    });
    do { const before = used; io.out.write(once()); if (used === before) break; } while (used < values.length);
    return status;
  },
  cat: (args, ctx) => {
    const [set, names] = options(args, 'n');
    const { texts, status } = read(names, ctx, 'cat');
    const all = texts.map((t) => t[1]).join('');
    ctx.io.out.write(set.n ? lines(all).map((l, i) => `${String(i + 1).padStart(6)}\t${l}\n`).join('') : all);
    return status;
  },
  tee: (args, { fs, io, path }) => {
    const [set, names] = options(args, 'a', '', { append: 'a' });
    const data = io.in.all();
    let status = 0;
    for (const name of names) {
      const old = fs.get(path(name));
      if (old?.dir || !fs.put(path(name), { content: (set.a ? old?.content ?? '' : '') + data, mode: old?.mode ?? 0o644 })) status = 1;
    }
    io.out.write(data);
    return status;
  },
  touch: (args, { fs, io, path }) => {
    const [, names] = options(args, '');
    let status = 0;
    for (const name of names) if (!fs.get(path(name)) && !fs.put(path(name), { content: '', mode: 0o644 })) { io.err.write(`touch: cannot touch '${name}': No such file or directory\n`); status = 1; }
    return status;
  },
  mkdir: (args, { fs, io, path }) => {
    const [set, names] = options(args, 'p', 'm', { parents: 'p', mode: 'm' });
    if (!names.length) { io.err.write('mkdir: missing operand\n'); return 1; }
    let status = 0;
    for (const name of names) {
      const full = path(name);
      const old = fs.get(full);
      const fail = (reason) => { io.err.write(`mkdir: cannot create directory '${name}': ${reason}\n`); status = 1; };
      if (old) { if (!set.p || !old.dir) fail('File exists'); continue; }
      if (set.p) {
        const parts = full.split('/').filter(Boolean);
        if (parts.some((_, i) => fs.get(`/${parts.slice(0, i + 1).join('/')}`)?.content !== undefined)) { fail('Not a directory'); continue; }
        fs.mkdirs(full);
      } else if (!fs.put(full, { dir: new Map(), mode: 0o755 })) fail('No such file or directory');
      if (set.m && fs.get(full)) fs.get(full).mode = octal(0o777, set.m[0], true);
    }
    return status;
  },
  rmdir: (args, { fs, io, path }) => {
    const [set, names] = options(args, 'p');
    if (set.p) unsure();
    let status = 0;
    for (const name of names) {
      const node = fs.get(path(name));
      if (!node?.dir || node.dir.size) { io.err.write(`rmdir: failed to remove '${name}'\n`); status = 1; } else fs.remove(path(name));
    }
    return status;
  },
  rm: (args, { fs, io, path }) => {
    const [set, names] = options(args, 'rRfd', '', { recursive: 'r', force: 'f', dir: 'd' });
    let status = 0;
    if (!names.length && !set.f) { io.err.write('rm: missing operand\n'); return 1; }
    for (const name of names) {
      const fail = (reason) => { io.err.write(`rm: cannot remove '${name}': ${reason}\n`); status = 1; };
      const node = name === '' ? undefined : fs.get(path(name));
      if (!node || (name.endsWith('/') && !node.dir)) { if (!set.f) fail('No such file or directory'); continue; }
      if (/(^|\/)\.\.?\/?$/.test(name) || path(name) === '/') { fail('refused'); continue; }
      if (node.dir && !set.r && !set.R && !(set.d && !node.dir.size)) { fail('Is a directory'); continue; }
      fs.remove(path(name));
    }
    return status;
  },
  mv: (args, ctx) => transfer('mv', args, ctx, true),
  cp: (args, ctx) => transfer('cp', args, ctx, false),
  chmod: (args, { fs, io, path }) => {
    const recursive = args.includes('-R') || args.includes('--recursive');
    const [spec, ...names] = args.filter((a) => !['-R', '--recursive', '--'].includes(a));
    if (spec === undefined || !names.length) { io.err.write('chmod: missing operand\n'); return 1; }
    let status = 0;
    for (const name of names) {
      const node = fs.get(path(name));
      if (!node) { io.err.write(`chmod: cannot access '${name}': No such file or directory\n`); status = 1; continue; }
      const change = (n) => { n.mode = octal(n.mode, spec, Boolean(n.dir)); };
      if (recursive) walk(node, name, path(name), change); else change(node);
    }
    return status;
  },
  ls: (args, { fs, io, path, s }) => {
    const [set, names] = options(args, '1aAd');
    let status = 0;
    const files = [];
    const dirs = [];
    for (const name of names.length ? names : ['.']) {
      const node = fs.get(path(name));
      if (!node) { io.err.write(`ls: cannot access '${name}': No such file or directory\n`); status = 2; } else if (node.dir && !set.d) dirs.push([name, node]); else files.push(name);
    }
    write(io, files.sort());
    dirs.forEach(([name, node], i) => {
      if (files.length || i) io.out.write('\n');
      if (files.length || dirs.length > 1) io.out.write(`${name}:\n`);
      const found = [...node.dir.keys()].filter((n) => set.a || set.A || !n.startsWith('.'));
      if (found.some((n) => /[A-Z]/.test(n))) unsure();
      write(io, [...(set.a ? ['.', '..'] : []), ...found.sort()]);
    });
    return status;
  },
  basename: (args, { io }) => {
    if (args.length > 2 || args[0]?.startsWith('-')) unsure();
    let name = base(args[0] ?? unsure());
    if (args[1] && name.endsWith(args[1]) && name !== args[1]) name = name.slice(0, -args[1].length);
    write(io, [name]);
    return 0;
  },
  dirname: (args, { io }) => {
    if (args.length !== 1 || args[0].startsWith('-')) unsure();
    const p = args[0].replace(/(?<=.)\/+$/, '');
    write(io, [p.includes('/') ? p.slice(0, p.lastIndexOf('/')).replace(/\/+$/, '') || '/' : '.']);
    return 0;
  },
  seq: (args, { io }) => {
    if (!args.length || args.length > 3 || !args.every((a) => /^-?\d+$/.test(a))) unsure();
    const [from, by, to] = args.length === 3 ? args.map(Number) : [args.length === 2 ? Number(args[0]) : 1, 1, Number(args.at(-1))];
    if (!by || Math.abs((to - from) / by) > 1000) unsure();
    const out = [];
    for (let n = from; by > 0 ? n <= to : n >= to; n += by) out.push(n);
    write(io, out);
    return 0;
  },
  mktemp: (args, { fs, io, temp }) => {
    const [set, rest] = options(args, 'd', '', { directory: 'd' });
    if (rest.length) unsure();
    const name = `/tmp/tmp.Ab3k${temp()}`;
    fs.put(name, set.d ? { dir: new Map(), mode: 0o700 } : { content: '', mode: 0o600 });
    write(io, [name]);
    return 0;
  },
  head: (args, ctx) => cut10('head', args, ctx),
  tail: (args, ctx) => cut10('tail', args, ctx),
  wc: (args, ctx) => {
    const [set, names] = options(args, 'lwc', '', { lines: 'l', words: 'w', bytes: 'c' });
    const chosen = ['l', 'w', 'c'].filter((k) => set[k]);
    const kinds = chosen.length ? chosen : ['l', 'w', 'c'];
    const { texts, status } = read(names, ctx, 'wc');
    const rows = texts.map(([name, t]) => [name, { l: t.split('\n').length - 1, w: t.split(/\s+/).filter(Boolean).length, c: new TextEncoder().encode(t).length }]);
    if (names.length > 1) rows.push(['total', Object.fromEntries(['l', 'w', 'c'].map((k) => [k, rows.reduce((n, r) => n + r[1][k], 0)]))]);
    const stdin = !names.length;
    const width = kinds.length === 1 && rows.length === 1 && names.length < 2 ? 1 : stdin ? 7 : Math.max(...rows.map((r) => String(r[1].c).length));
    write(ctx.io, rows.map(([name, n]) => kinds.map((k) => String(n[k]).padStart(width)).join(' ') + (stdin ? '' : ` ${name}`)));
    return status;
  },
  grep: (args, ctx) => {
    const [set, rest] = options(args, 'cvinEFowqhHlxsr', 'e', { count: 'c', 'invert-match': 'v', 'ignore-case': 'i', 'line-number': 'n', 'extended-regexp': 'E', 'fixed-strings': 'F', 'only-matching': 'o', quiet: 'q', 'word-regexp': 'w', regexp: 'e' });
    if (set.r || set.l) unsure();
    const pattern = set.e ? (set.e.length === 1 ? set.e[0] : unsure()) : rest.shift();
    if (pattern === undefined) return 2;
    if (pattern.includes('\n')) unsure();
    let re = set.F ? new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) : regex(pattern, set.E);
    if (set.w) re = new RegExp(`(?<![A-Za-z0-9_])(?:${re.source})(?![A-Za-z0-9_])`);
    if (set.x) re = new RegExp(`^(?:${re.source})$`);
    if (set.i) re = new RegExp(re.source, 'i');
    const { texts, status } = read(rest, ctx, 'grep');
    const named = set.H || (rest.length > 1 && !set.h);
    let found = false;
    for (const [name, t] of texts) {
      const prefix = named ? `${name}:` : '';
      const hits = lines(t).map((l, i) => [l, i]).filter(([l]) => re.test(l) !== Boolean(set.v));
      found ||= hits.length > 0;
      if (set.q) continue;
      if (set.c) write(ctx.io, [`${prefix}${hits.length}`]);
      else if (set.o) write(ctx.io, set.v ? [] : hits.flatMap(([l, i]) => [...l.matchAll(new RegExp(re.source, `g${re.flags}`))].filter((m) => m[0]).map((m) => `${prefix}${set.n ? `${i + 1}:` : ''}${m[0]}`)));
      else write(ctx.io, hits.map(([l, i]) => `${prefix}${set.n ? `${i + 1}:` : ''}${l}`));
    }
    return set.q && found ? 0 : status ? 2 : found ? 0 : 1;
  },
  cut: (args, ctx) => {
    const [set, names] = options(args, 's', 'dfc', { delimiter: 'd', fields: 'f', characters: 'c' });
    const spec = (set.f ?? set.c)?.[0];
    if (!spec || (set.f && set.c)) unsure();
    const delimiter = set.d ? set.d[0] : '\t';
    if (delimiter.length !== 1) { ctx.io.err.write('cut: the delimiter must be a single character\n'); return 1; }
    const ranges = spec.split(',').map((r) => {
      const m = r.match(/^(\d*)(-?)(\d*)$/);
      if (!m || (!m[1] && !m[3])) unsure();
      return [Number(m[1] || 1), m[2] ? Number(m[3] || Infinity) : Number(m[1])];
    });
    const keep = (i) => ranges.some(([a, b]) => i + 1 >= a && i + 1 <= b);
    const { texts, status } = read(names, ctx, 'cut');
    for (const [, t] of texts) {
      write(ctx.io, lines(t).flatMap((l) => {
        if (set.c) return [[...l].filter((_, i) => keep(i)).join('')];
        if (!l.includes(delimiter)) return set.s ? [] : [l];
        return [l.split(delimiter).filter((_, i) => keep(i)).join(delimiter)];
      }));
    }
    return status;
  },
  sort: (args, ctx) => {
    const [set, names] = options(args, 'nrufbs', 'kto', { numeric: 'n', 'numeric-sort': 'n', reverse: 'r', unique: 'u', key: 'k', 'field-separator': 't', output: 'o' });
    const { texts, status } = read(names, ctx, 'sort');
    if (status) return 2;
    const keys = (set.k ?? []).map((k) => {
      const m = k.match(/^(\d+)([nrfb]*)(?:,(\d+)([nrfb]*))?$/) ?? unsure();
      return { from: Number(m[1]), to: m[3] ? Number(m[3]) : Infinity, flags: m[2] + (m[4] ?? '') };
    });
    const number = (v) => parseFloat(v.match(/^\s*(-?(\d+(\.\d*)?|\.\d+))/)?.[1] ?? '0');
    const part = (line, { from, to }) => (set.t ? line.split(set.t[0]) : line.match(/\s*\S+/g) ?? []).slice(from - 1, to).join(set.t?.[0] ?? '');
    const compare = (x, y, flags) => {
      if (flags.includes('n')) return number(x) - number(y);
      let [a, b] = flags.includes('b') ? [x.trimStart(), y.trimStart()] : [x, y];
      if (flags.includes('f')) [a, b] = [a.toUpperCase(), b.toUpperCase()];
      return a < b ? -1 : a > b ? 1 : 0;
    };
    const global = ['n', 'r', 'f', 'b'].filter((f) => set[f]).join('');
    const byKeys = (a, b) => {
      for (const k of keys.length ? keys : [null]) {
        const flags = k?.flags || global;
        const c = compare(k ? part(a, k) : a, k ? part(b, k) : b, flags);
        if (c) return flags.includes('r') ? -c : c;
      }
      return 0;
    };
    let list = texts.flatMap((t) => lines(t[1])).sort((a, b) => byKeys(a, b) || (set.s || set.u ? 0 : compare(a, b, '') * (set.r ? -1 : 1)));
    if (set.u) list = list.filter((l, i) => !i || byKeys(list[i - 1], l));
    if (set.o) {
      const file = ctx.path(set.o[0]);
      if (!ctx.fs.put(file, { content: list.map((l) => `${l}\n`).join(''), mode: ctx.fs.get(file)?.mode ?? 0o644 })) return 2;
    } else write(ctx.io, list);
    return 0;
  },
  uniq: (args, ctx) => {
    const [set, names] = options(args, 'cdui', '', { count: 'c', repeated: 'd', unique: 'u' });
    if (names.length > 1) unsure();
    const { texts, status } = read(names, ctx, 'uniq');
    const groups = [];
    for (const l of texts.flatMap((t) => lines(t[1]))) {
      const same = (a) => (set.i ? a.toLowerCase() === l.toLowerCase() : a === l);
      if (groups.length && same(groups.at(-1)[0])) groups.at(-1)[1]++; else groups.push([l, 1]);
    }
    write(ctx.io, groups.filter(([, n]) => (!set.d || n > 1) && (!set.u || n === 1)).map(([l, n]) => (set.c ? `${String(n).padStart(7)} ${l}` : l)));
    return status;
  },
  tr: (args, { io }) => {
    const [set, sets] = options(args, 'ds');
    const classes = { upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', lower: 'abcdefghijklmnopqrstuvwxyz', digit: '0123456789', space: ' \t\n\v\f\r' };
    const chars = (spec) => [...spec.replace(/\[:(\w+):\]/g, (_, n) => classes[n] ?? unsure())
      .replace(/\\([^])/g, (_, c) => ({ n: '\n', t: '\t', '\\': '\\' }[c] ?? unsure()))
      .replace(/([^])-([^])/g, (_, a, b) => Array.from({ length: b.charCodeAt(0) - a.charCodeAt(0) + 1 }, (__, i) => String.fromCharCode(a.charCodeAt(0) + i)).join(''))];
    if (!sets.length || sets.length > 2 || (!set.d && !set.s && sets.length !== 2) || (set.d && (set.s || sets.length !== 1))) unsure();
    const from = chars(sets[0]);
    const to = sets[1] !== undefined ? chars(sets[1]) : null;
    let data = io.in.all();
    if (set.d) data = [...data].filter((c) => !from.includes(c)).join('');
    else if (to) data = [...data].map((c) => (from.includes(c) ? to[Math.min(from.lastIndexOf(c), to.length - 1)] : c)).join('');
    if (set.s) { const squeeze = to ?? from; data = [...data].filter((c, i, all) => !(i && c === all[i - 1] && squeeze.includes(c))).join(''); }
    io.out.write(data);
    return 0;
  },
  sed: (args, ctx) => {
    const [set, rest] = options(args, 'nEri', 'e', { quiet: 'n', silent: 'n', expression: 'e', 'regexp-extended': 'E', 'in-place': 'i' });
    const scripts = set.e ?? [rest.shift() ?? unsure()];
    const extended = set.E || set.r;
    const program = [];
    let text = scripts.join('\n');
    const address = () => {
      let m;
      if ((m = text.match(/^\d+/))) { text = text.slice(m[0].length); return { line: Number(m[0]) }; }
      if (text[0] === '$') { text = text.slice(1); return { last: true }; }
      if ((m = text.match(/^\/((?:\\.|[^/\\])*)\//))) { text = text.slice(m[0].length); return { re: regex(m[1], extended) }; }
      return null;
    };
    for (;;) {
      text = text.replace(/^[;\s]+/, '');
      if (!text) break;
      const from = address();
      let to = null;
      if (from && text[0] === ',') { text = text.slice(1); to = address() ?? unsure(); }
      text = text.replace(/^\s+/, '');
      const negate = text[0] === '!';
      if (negate) text = text.slice(1);
      const name = text[0];
      text = text.slice(1);
      const command = { from, to, negate, name, on: false };
      if (name === 's') {
        const d = text[0];
        const part = `((?:\\\\.|[^${d === ']' || d === '\\' || d === '^' ? unsure() : d}\\\\])*)`;
        const m = text.match(new RegExp(`^[${d}]${part}[${d}]${part}[${d}]([gip\\d]*)`)) ?? unsure();
        text = text.slice(m[0].length);
        const unescape = (v) => v.split(`\\${d}`).join(d);
        command.all = m[3].includes('g');
        command.print = m[3].includes('p');
        command.nth = Number(m[3].match(/\d+/)?.[0] ?? 1);
        command.re = regex(unescape(m[1]), extended, m[3].includes('i') ? 'gi' : 'g');
        command.with = unescape(m[2]);
      } else if (!'pdq'.includes(name)) unsure();
      program.push(command);
    }
    if (set.i && !rest.length) unsure();
    const { texts, status } = read(rest, ctx, 'sed');
    const run = (input) => {
      const out = [];
      const list = lines(input);
      let quit = false;
      for (const [n, original] of list.entries()) {
        let line = original;
        let deleted = false;
        for (const c of program) {
          const at = (a) => (a.line !== undefined ? a.line === n + 1 : a.last ? n === list.length - 1 : a.re.test(line));
          let match = !c.from;
          if (c.from && !c.to) match = at(c.from);
          else if (c.from) {
            if (c.on) { match = true; if (at(c.to) || (c.to.line !== undefined && n + 1 >= c.to.line)) c.on = false; }
            else if (at(c.from)) { match = true; c.on = !(c.to.line !== undefined && c.to.line <= n + 1); }
          }
          if (match === c.negate) continue;
          if (c.name === 'p') out.push(line);
          else if (c.name === 'd') { deleted = true; break; }
          else if (c.name === 'q') { quit = true; break; }
          else {
            let seen = 0;
            let changed = false;
            line = line.replace(c.re, (...m) => {
              seen++;
              if (c.all ? seen < c.nth : seen !== c.nth) return m[0];
              changed = true;
              const groups = m.slice(0, m.findIndex((v) => typeof v === 'number'));
              return c.with.replace(/\\([^])|&/g, (all, x) => (all === '&' ? m[0] : /\d/.test(x) ? groups[x] ?? '' : x === 'n' ? '\n' : x === 't' ? '\t' : /[a-zA-Z]/.test(x) ? unsure() : x));
            });
            if (changed && c.print) out.push(line);
          }
        }
        if (!deleted && !set.n) out.push(line);
        if (quit) break;
      }
      return out.map((l) => `${l}\n`).join('');
    };
    if (set.i) for (const [name, t] of texts) ctx.fs.get(ctx.path(name)).content = run(t);
    else ctx.io.out.write(run(texts.map((t) => t[1]).join('')));
    return status ? 2 : 0;
  },
  // Only the common one-liners: an optional condition and a print of fields.
  awk: (args, ctx) => {
    const [set, rest] = options(args, '', 'F');
    const program = (rest.shift() ?? unsure()).trim();
    const item = '(?:\\$\\d+|\\$NF|NF|NR|"[^"\\\\]*")';
    const m = program.match(new RegExp(`^(END|/(?:\\\\.|[^/])*/|(?:\\$\\d+|NR)\\s*(?:==|!=|>=|<=|>|<)\\s*(?:\\d+|"[^"]*"))?\\s*(?:\\{\\s*print((?:\\s*,?\\s*${item})*)\\s*;?\\s*\\})?$`)) ?? unsure();
    const [whole, when, what] = m;
    if (!whole) unsure();
    const separator = set.F?.[0];
    if (separator && (separator.length > 1 && separator !== '\\t')) unsure();
    const { texts, status } = read(rest, ctx, 'awk');
    const list = texts.flatMap((t) => lines(t[1]));
    const out = [];
    const evaluate = (line, nr) => {
      const fields = separator ? (line ? line.split(separator === '\\t' ? '\t' : separator) : []) : line.split(/[ \t]+/).filter(Boolean);
      const value = (v) => (v === 'NF' ? fields.length : v === 'NR' ? nr : v === '$0' ? line : v === '$NF' ? fields.at(-1) ?? line : v.startsWith('$') ? fields[v.slice(1) - 1] ?? '' : v.slice(1, -1));
      return { value };
    };
    const print = (value) => {
      if (what === undefined || !what.trim()) return value('$0');
      return [...what.matchAll(new RegExp(`(\\s*,)?\\s*(${item})`, 'g'))].map((x, i) => (i && x[1] ? ' ' : '') + value(x[2])).join('');
    };
    if (when === 'END') {
      if (what === undefined || /\$/.test(what)) unsure();
      out.push(print(evaluate('', list.length).value));
    } else {
      list.forEach((line, i) => {
        const { value } = evaluate(line, i + 1);
        if (when?.startsWith('/') && !regex(when.slice(1, -1), true).test(line)) return;
        if (when && !when.startsWith('/')) {
          const [, left, op, right] = when.match(/^(\$\d+|NR)\s*([=!<>]{1,2})\s*(.*)$/);
          let a = value(left);
          let b = right.startsWith('"') ? right.slice(1, -1) : Number(right);
          if (typeof b === 'number' && /^-?\d+(\.\d+)?$/.test(String(a).trim())) a = Number(a); else b = String(b);
          if (!{ '==': a === b, '!=': a !== b, '>': a > b, '<': a < b, '>=': a >= b, '<=': a <= b }[op]) return;
        }
        out.push(print(value));
      });
    }
    write(ctx.io, out);
    return status ? 2 : 0;
  },
  find: (args, ctx) => {
    const { fs, io, path, run } = ctx;
    let i = 0;
    const starts = [];
    while (i < args.length && !/^[-!(]/.test(args[i])) starts.push(args[i++]);
    const tests = [];
    const actions = [];
    let max = Infinity;
    let min = 0;
    let negate = false;
    const value = () => args[++i] ?? unsure();
    for (; i < args.length; i++) {
      const a = args[i];
      const add = (test) => { const not = negate; negate = false; tests.push((...x) => test(...x) !== not); };
      if (a === '!' || a === '-not') negate = !negate;
      else if (a === '-maxdepth') max = count(value());
      else if (a === '-mindepth') min = count(value());
      else if (a === '-name' || a === '-iname') { const p = value(); add((n, shown) => (a === '-name' ? globMatch(p, base(shown)) : globMatch(p.toLowerCase(), base(shown).toLowerCase()))); }
      else if (a === '-type') { const t = value(); if (t !== 'f' && t !== 'd') unsure(); add((n) => (t === 'd' ? Boolean(n.dir) : !n.dir)); }
      else if (a === '-empty') add((n) => (n.dir ? !n.dir.size : !n.content));
      else if (a === '-print') actions.push({ print: true });
      else if (a === '-print0') actions.push({ print: true, zero: true });
      else if (a === '-delete') actions.push({ remove: true });
      else if (a === '-exec') {
        const command = [];
        while (++i < args.length && args[i] !== ';' && !(args[i] === '+' && args[i - 1] === '{}')) command.push(args[i]);
        if (i === args.length) { io.err.write('find: missing argument to `-exec\'\n'); return 1; }
        actions.push({ command, many: args[i] === '+' });
      } else unsure();
    }
    let status = 0;
    const found = [];
    for (const start of starts.length ? starts : ['.']) {
      const node = fs.get(path(start));
      if (!node) { io.err.write(`find: '${start}': No such file or directory\n`); status = 1; continue; }
      walk(node, start, path(start), (n, shown, full, depth) => { if (depth <= max && depth >= min && tests.every((t) => t(n, shown))) found.push({ n, shown, full }); });
    }
    if (!actions.length) actions.push({ print: true });
    if (actions.length > 1 && actions.some((a) => a.remove)) unsure();
    // Deleting goes from the bottom up.
    if (actions[0].remove) found.reverse();
    const batches = new Map();
    for (const { n, shown, full } of found) {
      for (const a of actions) {
        if (a.print) io.out.write(`${shown}${a.zero ? '\0' : '\n'}`);
        else if (a.remove) {
          if (n.dir?.size) { io.err.write(`find: cannot delete '${shown}': Directory not empty\n`); status = 1; }
          else if (shown !== '.') fs.remove(full);
        } else if (a.many) batches.set(a, [...(batches.get(a) ?? []), shown]);
        else if (run(a.command.map((c) => c.split('{}').join(shown))) !== 0) break;
      }
    }
    for (const [a, list] of batches) if (run([...a.command.slice(0, -1), ...list])) status = 1;
    return status;
  },
  xargs: (args, { io, run }) => {
    let i = 0;
    let replace = null;
    let size = Infinity;
    let zero = false;
    let skipEmpty = false;
    for (; args[i]?.startsWith('-'); i++) {
      if (args[i] === '-0') zero = true;
      else if (args[i] === '-r') skipEmpty = true;
      else if (args[i].startsWith('-I')) replace = args[i].slice(2) || args[++i];
      else if (args[i].startsWith('-n')) size = count(args[i].slice(2) || args[++i]);
      else unsure();
    }
    const command = args.slice(i).length ? args.slice(i) : ['echo'];
    const data = io.in.all();
    if (!zero && /["'\\]/.test(data)) unsure();
    const items = zero ? data.split('\0').filter(Boolean) : replace ? lines(data).map((l) => l.trimStart()).filter(Boolean) : data.split(/\s+/).filter(Boolean);
    const quiet = { in: { data: '', pos: 0, all: () => '' }, out: io.out, err: io.err };
    let status = 0;
    if (replace) for (const item of items) { if (run(command.map((c) => c.split(replace).join(item)), quiet)) status = 123; }
    else if (items.length || !skipEmpty) {
      for (let at = 0; at === 0 || at < items.length; at += size) if (run([...command, ...items.slice(at, size === Infinity ? undefined : at + size)], quiet)) status = 123;
    }
    return status;
  },
};

// head and tail: the first or last lines, ten unless said otherwise.
function cut10(program, args, ctx) {
  const list = args.map((a) => (/^-\d+$/.test(a) ? `-n${a.slice(1)}` : a));
  const [set, names] = options(list, 'qf', 'nc', { lines: 'n', bytes: 'c' });
  if (set.f || set.c) unsure();
  const spec = set.n?.[0] ?? '10';
  const m = spec.match(/^([+-]?)(\d+)$/) ?? unsure();
  const n = Number(m[2]);
  const { texts, status } = read(names, ctx, program);
  texts.forEach(([name, t], i) => {
    if (texts.length > 1 && !set.q) ctx.io.out.write(`${i ? '\n' : ''}==> ${name} <==\n`);
    const all = lines(t);
    let chosen;
    if (program === 'head') chosen = m[1] === '-' ? all.slice(0, Math.max(all.length - n, 0)) : all.slice(0, n);
    else chosen = m[1] === '+' ? all.slice(Math.max(n - 1, 0)) : n ? all.slice(-n) : [];
    write(ctx.io, chosen);
  });
  return status;
}
