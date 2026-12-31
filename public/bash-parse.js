// Reads a Bash script into a tree for bash.js. What it does not know is called unsure, not wrong.
import { Unsure } from './logic.js';
import { say } from './say.js';

const unsure = () => { throw new Unsure(); };
const RESERVED = ['then', 'elif', 'else', 'fi', 'do', 'done', 'esac', '}'];

export function parseBash(source) {
  const src = source.replace(/\r\n/g, '\n');
  let i = 0;
  let peeked = null;
  const heredocs = [];
  const fail = (reason) => { throw Object.assign(new Error(reason), { mark: { line: src.slice(0, i).split('\n').length - 1 }, reason }); };
  const unclosed = () => fail(say('A quote or bracket is never closed.'));

  // Parts of a word: { s, q } is text, the others are expanded when the script runs.
  const dollar = (q) => {
    i++; // the $
    if (src.startsWith('((', i)) return { arith: until('((', '))').trim(), q };
    if (src[i] === '(') { i++; return { cmd: sub(), q }; }
    if (src[i] === '{') {
      i++;
      const length = src[i] === '#' && src[i + 1] !== '}';
      if (length) i++;
      const name = src.slice(i).match(/^(\w+|[@*#?$!-])/)?.[0];
      if (!name) unsure();
      i += name.length;
      let op = null;
      let arg = null;
      if (src[i] !== '}') {
        op = src.slice(i).match(/^(:-|:=|:\?|:\+|##|#|%%|%|\/\/|\/|-|=|\?|\+)/)?.[0];
        if (!op || length) unsure();
        i += op.length;
        arg = readWord(op[0] === '/' ? '}/' : '}', q);
        if (op[0] === '/' && src[i] === '/') { i++; arg = { pattern: arg, to: readWord('}', q) }; }
        else if (op[0] === '/') arg = { pattern: arg, to: [] };
      }
      if (src[i] !== '}') unclosed();
      i++;
      return { name, op, arg, length, q };
    }
    const name = src.slice(i).match(/^([A-Za-z_]\w*|[0-9@*#?$!-])/)?.[0];
    if (!name) return { s: '$', q };
    i += name.length;
    return { name, q };
  };

  const until = (open, close) => {
    let depth = 0;
    const start = i + open.length;
    for (let j = start; j < src.length; j++) {
      if (src[j] === '(') depth++;
      else if (src[j] === ')') {
        if (depth) depth--;
        else if (src.startsWith(close, j)) { i = j + close.length; return src.slice(start, j); }
        else unsure();
      }
    }
    return unclosed();
  };

  // $( … ): a script of its own up to the closing bracket.
  const sub = () => {
    const outer = peeked;
    peeked = null;
    const list = parseList([')']);
    if (next().op !== ')') unclosed();
    peeked = outer;
    return list;
  };

  const backtick = (q) => {
    const end = src.indexOf('`', i + 1);
    if (end < 0) unclosed();
    const inner = src.slice(i + 1, end);
    i = end + 1;
    return { cmd: parseBash(inner), q };
  };

  const double = (parts, end) => {
    let text = '';
    const flush = () => { parts.push({ s: text, q: true }); text = ''; };
    while (i < src.length && src[i] !== end) {
      const c = src[i];
      if (c === '\\' && '$`"\\\n'.includes(src[i + 1])) { if (src[i + 1] !== '\n') text += src[i + 1]; i += 2; }
      else if (c === '$') { flush(); parts.push(dollar(true)); }
      else if (c === '`') { flush(); parts.push(backtick(true)); }
      else { text += c; i++; }
    }
    if (end && i >= src.length) unclosed();
    flush();
  };

  // A word ends at a blank or an operator, or, inside ${…}, at `stop`.
  const readWord = (stop, quoted) => {
    const parts = [];
    let text = '';
    const flush = () => { if (text) parts.push({ s: text, q: Boolean(quoted) }); text = ''; };
    while (i < src.length) {
      const c = src[i];
      if (stop ? stop.includes(c) : ' \t\n;&|<>()'.includes(c)) break;
      if (c === '\\') { if (src[i + 1] !== '\n') { flush(); parts.push({ s: src[i + 1] ?? '', q: true }); } i += 2; }
      else if (c === "'" && !quoted) {
        const end = src.indexOf("'", i + 1);
        if (end < 0) unclosed();
        flush(); parts.push({ s: src.slice(i + 1, end), q: true }); i = end + 1;
      } else if (c === '"') { flush(); i++; double(parts, '"'); i++; }
      else if (c === '$' && src[i + 1] === "'") unsure();
      else if (c === '$') { flush(); parts.push(dollar(Boolean(quoted))); }
      else if (c === '`') { flush(); parts.push(backtick(Boolean(quoted))); }
      else { text += c; i++; }
    }
    flush();
    return parts;
  };

  const lex = () => {
    for (;;) {
      if (src[i] === ' ' || src[i] === '\t') i++;
      else if (src.startsWith('\\\n', i)) i += 2;
      else if (src[i] === '#') while (i < src.length && src[i] !== '\n') i++;
      else break;
    }
    if (i >= src.length) return { op: 'end' };
    if (src[i] === '\n') {
      i++;
      for (const doc of heredocs.splice(0)) {
        const lines = [];
        for (;;) {
          if (i >= src.length) unclosed();
          const end = src.indexOf('\n', i);
          let line = src.slice(i, end < 0 ? src.length : end);
          i = end < 0 ? src.length : end + 1;
          if (doc.strip) line = line.replace(/^\t+/, '');
          if (line === doc.end) break;
          lines.push(`${line}\n`);
        }
        const body = lines.join('');
        if (doc.literal) doc.redirect.body = [{ s: body, q: true }];
        else {
          const rest = parseBash.body(body);
          doc.redirect.body = rest;
        }
      }
      return { op: '\n' };
    }
    const redirect = src.slice(i).match(/^(\d?)(<<<|<<-|<<|>>|>&|<&|>\||<>|>|<)|^(&>>|&>)/);
    if (redirect) {
      if (src[i + redirect[0].length] === '(') unsure();
      i += redirect[0].length;
      return { redirect: redirect[2] ?? redirect[3], fd: redirect[1] ? Number(redirect[1]) : null };
    }
    const op = src.slice(i).match(/^(&&|\|\||;;&|;;|;&|\|&|[;&|()])/)?.[0];
    if (op) { i += op.length; return { op }; }
    const start = i;
    const word = readWord();
    return { word, raw: src.slice(start, i) };
  };
  const peek = () => (peeked ??= lex());
  const next = () => { const t = peek(); peeked = null; return t; };
  const newlines = () => { while (peek().op === '\n') next(); };
  const is = (t, text) => t.op === text || t.raw === text;
  const expect = (text) => { if (!is(next(), text)) fail(say('Something such as `then`, `fi` or `done` is missing or in the wrong place.')); };

  const parseList = (ends) => {
    const items = [];
    for (;;) {
      newlines();
      const t = peek();
      if (t.op === 'end' || ends.some((e) => is(t, e))) break;
      const item = parseAndOr();
      items.push(item);
      const sep = peek();
      if (sep.op === ';' || sep.op === '\n') next();
      else if (sep.op === '&') { next(); item.background = true; }
      else if (sep.op !== 'end' && !ends.some((e) => is(sep, e))) fail(say('This is not valid Bash.'));
    }
    return { list: items };
  };
  const body = (ends) => {
    const list = parseList(ends);
    if (!list.list.length) fail(say('This is not valid Bash.'));
    return list;
  };

  const parseAndOr = () => {
    const first = parsePipeline();
    const rest = [];
    while (peek().op === '&&' || peek().op === '||') {
      const { op } = next();
      newlines();
      rest.push([op, parsePipeline()]);
    }
    return { first, rest };
  };

  const parsePipeline = () => {
    let negate = false;
    while (peek().raw === '!') { next(); negate = !negate; }
    const commands = [parseCommand()];
    while (peek().op === '|' || peek().op === '|&') {
      const both = next().op === '|&';
      if (both) commands.at(-1).both = true;
      newlines();
      commands.push(parseCommand());
    }
    return { commands, negate };
  };

  const redirection = () => {
    const t = next();
    const target = next();
    if (!target.word) fail(say('This is not valid Bash.'));
    const r = { op: t.redirect, fd: t.fd, target: target.word };
    if (r.op === '<<' || r.op === '<<-') heredocs.push({ redirect: r, strip: r.op === '<<-', literal: /["'\\]/.test(target.raw), end: target.raw.replace(/["'\\]/g, '') });
    return r;
  };

  const parseCommand = () => {
    const t = peek();
    const compound = (node) => {
      node.redirects = [];
      while (peek().redirect) node.redirects.push(redirection());
      return node;
    };
    if (t.op === '(') {
      next();
      if (src[i] === '(') { i--; return compound({ type: 'arith', expr: until('((', '))') }); }
      const inner = body([')']);
      expect(')');
      return compound({ type: 'subshell', body: inner });
    }
    switch (t.raw) {
      case '{': { next(); const inner = body(['}']); expect('}'); return compound({ type: 'group', body: inner }); }
      case 'if': {
        next();
        const branches = [];
        let otherwise = null;
        for (;;) {
          const test = body(['then']);
          expect('then');
          branches.push([test, body(['elif', 'else', 'fi'])]);
          const word = next().raw;
          if (word === 'elif') continue;
          if (word === 'else') { otherwise = body(['fi']); expect('fi'); } else if (word !== 'fi') fail(say('Something such as `then`, `fi` or `done` is missing or in the wrong place.'));
          return compound({ type: 'if', branches, otherwise });
        }
      }
      case 'while': case 'until': {
        next();
        const test = body(['do']);
        expect('do');
        const inner = body(['done']);
        expect('done');
        return compound({ type: 'while', until: t.raw === 'until', test, body: inner });
      }
      case 'for': {
        next();
        const name = next().raw;
        if (!/^[A-Za-z_]\w*$/.test(name ?? '')) unsure();
        newlines();
        let words = null;
        if (peek().raw === 'in') {
          next();
          words = [];
          while (peek().word) words.push(next().word);
        }
        if (peek().op === ';') next();
        newlines();
        expect('do');
        const inner = body(['done']);
        expect('done');
        return compound({ type: 'for', name, words, body: inner });
      }
      case 'case': {
        next();
        const subject = next().word;
        newlines();
        expect('in');
        const arms = [];
        for (;;) {
          newlines();
          if (peek().raw === 'esac') break;
          if (peek().op === '(') next();
          const patterns = [next().word];
          while (peek().op === '|') { next(); patterns.push(next().word); }
          if (!patterns.every(Boolean)) fail(say('This is not valid Bash.'));
          expect(')');
          const inner = parseList([';;', 'esac', ';&', ';;&']);
          arms.push({ patterns, body: inner });
          if (peek().op === ';;') next();
          else if (peek().op === ';&' || peek().op === ';;&') unsure();
        }
        expect('esac');
        return compound({ type: 'case', subject, arms });
      }
      case '[[': {
        next();
        const words = [];
        for (;;) {
          const x = next();
          if (x.raw === ']]') break;
          if (x.op === 'end') unclosed();
          if (x.op === '\n') continue;
          if (x.raw === '=~') {
            words.push({ op: '=~' });
            while (src[i] === ' ') i++;
            const start = i;
            let depth = 0;
            const parts = [];
            while (i < src.length && (depth || !' \n'.includes(src[i]))) {
              if (src[i] === '"' || src[i] === "'" || src[i] === '$') { if (src[i] === '$' && !/[\w{(]/.test(src[i + 1] ?? '')) { parts.push({ s: '$', q: false }); i++; } else parts.push(...readWord(' \n()|', false)); continue; }
              if (src[i] === '\\') { parts.push({ s: src.slice(i, i + 2), q: false }); i += 2; continue; }
              if (src[i] === '(') depth++;
              if (src[i] === ')') depth--;
              parts.push({ s: src[i++], q: false });
            }
            if (i === start) fail(say('This is not valid Bash.'));
            words.push({ word: parts });
          } else if (x.redirect) words.push({ op: x.redirect });
          else words.push(x.word ? { word: x.word, raw: x.raw } : { op: x.op });
        }
        return compound({ type: 'test', words });
      }
      case 'function': case 'select': case 'coproc': case 'time': if (t.raw !== 'function') unsure(); break;
      default:
    }
    if (t.raw === 'function') next();
    if (RESERVED.includes(t.raw)) fail(say('Something such as `then`, `fi` or `done` is missing or in the wrong place.'));
    const node = { type: 'simple', assigns: [], words: [], redirects: [] };
    for (;;) {
      const x = peek();
      if (x.redirect) node.redirects.push(redirection());
      else if (x.word) {
        next();
        const assign = !node.words.length && x.raw.match(/^([A-Za-z_]\w*)(\+?)=/);
        if (assign) {
          if (x.raw.length === assign[0].length && src[i] === '(') unsure();
          const [first, ...rest] = x.word;
          node.assigns.push({ name: assign[1], append: Boolean(assign[2]), value: [{ ...first, s: first.s.slice(assign[0].length) }, ...rest] });
        } else if (!node.words.length && /^[A-Za-z_]\w*\[/.test(x.raw)) unsure();
        else node.words.push(x.word);
      } else if (x.op === '(' && node.words.length === 1 && !node.assigns.length) {
        next();
        expect(')');
        newlines();
        const name = node.words[0].map((p) => p.s).join('');
        return { type: 'function', name, body: parseCommand(), redirects: [] };
      } else break;
    }
    if (!node.words.length && !node.assigns.length && !node.redirects.length) fail(say('This is not valid Bash.'));
    return node;
  };

  // The text of a here-document: expansions work, quotes are plain characters.
  if (parseBash.plain) {
    parseBash.plain = false;
    const parts = [];
    double(parts, '');
    return parts;
  }
  const tree = parseList([]);
  if (peek().op !== 'end') fail(say('This is not valid Bash.'));
  return tree;
}
parseBash.body = (text) => { parseBash.plain = true; return parseBash(text); };
