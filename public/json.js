// The JSON tasks: a reader that says in which line a file is wrong, and small versions of JSON
// Patch and JSON Schema for the checks. JSON.parse reads the values, since its own messages differ
// from browser to browser.
import { Unsure } from './logic.js';
import { say } from './say.js';

// Reads one JSON value. `duplicates` lists the names that an object repeats.
export function parseJson(text, firstLine = 0) {
  let at = 0;
  const duplicates = [];
  const fail = (reason) => {
    const error = new Error(reason);
    Object.assign(error, { reason, mark: { line: firstLine + text.slice(0, at).split('\n').length - 1 } });
    throw error;
  };
  const space = () => {
    while (' \t\n\r'.includes(text[at] ?? '.')) at++;
    if (text.startsWith('//', at) || text.startsWith('/*', at)) fail(say('JSON has no comments'));
  };
  const string = () => {
    at++;
    let out = '';
    for (;;) {
      const c = text[at];
      if (c === undefined) fail(say('a string is not closed'));
      if (c === '"') { at++; return out; }
      if (c < ' ') fail(say('a line break or tab inside a string must be escaped'));
      if (c === '\\') {
        const escape = text.slice(at).match(/^\\(["\\/bfnrt]|u[0-9a-fA-F]{4})/);
        if (!escape) fail(say('this escape does not exist'));
        out += JSON.parse(`"${escape[0]}"`);
        at += escape[0].length;
      } else { out += c; at++; }
    }
  };
  const value = (depth) => {
    space();
    if (depth > 200) fail(say('this is nested too deeply'));
    const c = text[at];
    if (c === undefined) fail(say('the text ends too early'));
    if (c === '"') return string();
    if (c === "'") fail(say('text needs double quotes'));
    if (c === '{' || c === '[') {
      const object = c === '{';
      const close = object ? '}' : ']';
      const out = [];
      at++;
      space();
      if (text[at] === close) { at++; return object ? {} : []; }
      for (;;) {
        space();
        if (object) {
          if (text[at] !== '"') fail(say('every name needs double quotes'));
          const name = string();
          space();
          if (text[at] !== ':') fail(say('a colon is missing after a name'));
          at++;
          if (out.some(([n]) => n === name)) duplicates.push(name);
          out.push([name, value(depth + 1)]);
        } else out.push(value(depth + 1));
        space();
        if (text[at] === close) { at++; return object ? Object.fromEntries(out) : out; }
        if (text[at] !== ',') fail(at >= text.length ? say('the text ends too early') : say('a comma or a closing bracket is missing'));
        at++;
        space();
        if (text[at] === close) fail(say('the last item must not have a comma after it'));
      }
    }
    const word = text.slice(at).match(/^[^\s,:\]}[{"]+/)?.[0] ?? c;
    if (/^(true|false|null)$/.test(word)) { at += word.length; return JSON.parse(word); }
    if (/^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/.test(word)) { at += word.length; return Number(word); }
    return fail(/^[+.\d-]/.test(word) ? say('this is not a valid number') : say('this is not a JSON value'));
  };
  const result = value(0);
  space();
  if (at < text.length) fail(say('there is more text after the end of the value'));
  return { value: result, duplicates };
}

// JSON Lines: one value on each line. A final line break is fine.
export const parseJsonLines = (text) => text.replace(/\n$/, '').split('\n').map((line, i) => parseJson(line, i).value);

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const same = (a, b) => {
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (!isObject(a)) return a === b;
  return isObject(b) && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => Object.hasOwn(b, k) && same(a[k], b[k]));
};

// JSON Patch (RFC 6902). Throws when an operation cannot be applied.
export function applyPatch(document, patch) {
  const root = { '': structuredClone(document) };
  const steps = (pointer) => {
    if (typeof pointer !== 'string' || (pointer && !pointer.startsWith('/'))) throw new Error('pointer');
    return ['', ...pointer.split('/').slice(1).map((s) => s.replace(/~1/g, '/').replace(/~0/g, '~'))];
  };
  const find = (pointer) => {
    const path = steps(pointer);
    const key = path.pop();
    const parent = path.reduce((o, k) => { if (!o || !Object.hasOwn(o, k)) throw new Error('path'); return o[k]; }, root);
    if (parent === null || typeof parent !== 'object') throw new Error('path');
    return [parent, key];
  };
  const get = (pointer) => {
    const [parent, key] = find(pointer);
    if (!Object.hasOwn(parent, key)) throw new Error('missing');
    return parent[key];
  };
  const index = (list, key, end) => {
    if (key === '-' && end) return list.length;
    if (!/^(0|[1-9]\d*)$/.test(key) || Number(key) > list.length - (end ? 0 : 1)) throw new Error('index');
    return Number(key);
  };
  const add = (pointer, value) => {
    const [parent, key] = find(pointer);
    if (Array.isArray(parent)) parent.splice(index(parent, key, true), 0, value);
    else parent[key] = value;
  };
  const remove = (pointer) => {
    const [parent, key] = find(pointer);
    get(pointer);
    if (Array.isArray(parent)) parent.splice(index(parent, key), 1);
    else delete parent[key];
  };
  for (const { op, path, from, value } of patch) {
    if (op === 'add') add(path, value);
    else if (op === 'remove') remove(path);
    else if (op === 'replace') { get(path); remove(path); add(path, value); }
    else if (op === 'move') { const moved = get(from); remove(from); add(path, moved); }
    else if (op === 'copy') add(path, structuredClone(get(from)));
    else if (op === 'test') { if (!same(get(path), value)) throw new Error('test'); }
    else throw new Error('op');
  }
  return root[''];
}

// The part of JSON Schema 2020-12 that the tasks need. A keyword that it does not know makes the
// check unsure rather than wrong.
const NOTES = new Set(['$schema', '$id', '$defs', '$comment', 'title', 'description', 'examples', 'default', 'format', 'deprecated']);
const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
// Some validators accept escapes that Unicode mode refuses, such as `\@`.
const regExp = (p) => { try { return new RegExp(p, 'u'); } catch { return new RegExp(p); } };
export function valid(schema, data, root = schema) {
  if (typeof schema === 'boolean') return schema;
  if (!isObject(schema)) throw new Unsure();
  const ok = (s, v) => valid(s, v, root);
  const rules = {
    type: (t) => [t].flat().some((x) => (x === 'integer' ? Number.isInteger(data) : x === typeOf(data))),
    const: (c) => same(c, data),
    enum: (list) => list.some((c) => same(c, data)),
    required: (names) => !isObject(data) || names.every((n) => Object.hasOwn(data, n)),
    properties: (p) => !isObject(data) || Object.entries(p).every(([n, s]) => !Object.hasOwn(data, n) || ok(s, data[n])),
    additionalProperties: (s) => !isObject(data) || Object.keys(data).filter((n) => !Object.hasOwn(schema.properties ?? {}, n)).every((n) => ok(s, data[n])),
    minLength: (n) => typeof data !== 'string' || [...data].length >= n,
    maxLength: (n) => typeof data !== 'string' || [...data].length <= n,
    pattern: (p) => typeof data !== 'string' || regExp(p).test(data),
    minimum: (n) => typeof data !== 'number' || data >= n,
    maximum: (n) => typeof data !== 'number' || data <= n,
    exclusiveMinimum: (n) => typeof data !== 'number' || data > n,
    exclusiveMaximum: (n) => typeof data !== 'number' || data < n,
    items: (s) => !Array.isArray(data) || data.every((v) => ok(s, v)),
    minItems: (n) => !Array.isArray(data) || data.length >= n,
    maxItems: (n) => !Array.isArray(data) || data.length <= n,
    uniqueItems: (u) => !u || !Array.isArray(data) || data.every((v, i) => data.findIndex((w) => same(v, w)) === i),
    allOf: (list) => list.every((s) => ok(s, data)),
    anyOf: (list) => list.some((s) => ok(s, data)),
    oneOf: (list) => list.filter((s) => ok(s, data)).length === 1,
    not: (s) => !ok(s, data),
    $ref: (ref) => {
      const target = ref.startsWith('#') && ref.slice(1).split('/').slice(1).reduce((o, k) => o?.[k.replace(/~1/g, '/').replace(/~0/g, '~')], root);
      if (target === undefined || target === false) throw new Unsure();
      return ok(target, data);
    },
  };
  return Object.entries(schema).every(([key, value]) => {
    if (Object.hasOwn(rules, key)) return rules[key](value);
    if (NOTES.has(key)) return true;
    throw new Unsure();
  });
}
