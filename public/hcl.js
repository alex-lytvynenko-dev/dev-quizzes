// A small reader for HCL, enough to check the hands-on tasks: blocks, labels and arguments.
// `attrs` holds the expressions as text, without the spaces that do not matter. `get` calculates one.
import { say } from './say.js';
import { evaluate } from './hcl-eval.js';

export function tidyHcl(text) {
  return text.split(/("(?:\\.|[^"\\])*")/).map((part, i) => (i % 2 ? part
    : part.replace(/#.*|\/\/.*|\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').replace(/ ?([^\w\s"]) ?/g, '$1')))
    .join('').trim().replace(/,(?=[\]})])/g, '');
}

export function parseHcl(text) {
  let at = 0;
  const line = () => text.slice(0, at).split('\n').length;
  const fail = (message) => { throw new Error(say('Line {0}: {1}', line(), message)); };
  const take = (pattern) => {
    pattern.lastIndex = at;
    const m = pattern.exec(text);
    if (m) at = pattern.lastIndex;
    return m?.[0];
  };
  const space = () => take(/(?:\s|#.*|\/\/.*|\/\*[\s\S]*?\*\/)*/y);
  const inline = () => take(/[ \t]*/y);

  function expression() {
    const from = at;
    // <<EOT ... EOT
    const [, tag] = /^<<-?(\w+)[ \t]*\n/.exec(text.slice(at)) ?? [];
    if (tag) return take(new RegExp(`<<-?${tag}[\\s\\S]*?\\n[ \\t]*${tag}(?=\\s|$)`, 'y')) ?? fail(say('The text never ends with `{0}`.', tag));
    const open = [];
    while (at < text.length) {
      if (take(/"(?:\\.|[^"\\\n])*"/y) || take(/#.*|\/\/.*/y)) continue;
      const c = text[at];
      if (c === '"') fail(say('This text has no closing quote.'));
      if ('([{'.includes(c)) open.push(c);
      else if (')]}'.includes(c)) {
        if (!open.length) break;
        if (open.pop() !== '([{'[')]}'.indexOf(c)]) fail(say('Unexpected `{0}`.', c));
      } else if (c === '\n' && !open.length) break;
      at++;
    }
    if (open.length) fail(say('A `{0}` is never closed.', open.pop()));
    const raw = text.slice(from, at);
    if (!tidyHcl(raw)) fail(say('A value is missing after the equals sign.'));
    return raw;
  }

  function body(nested) {
    const result = { attrs: {}, raw: {}, blocks: [] };
    for (;;) {
      space();
      if (at >= text.length) { if (nested) fail(say('A `{` is never closed.')); return result; }
      if (text[at] === '}') { if (!nested) fail(say('Unexpected `}`.')); at++; return result; }
      const name = take(/[A-Za-z_][\w-]*/y) ?? fail(say('Expected the name of an argument or a block.'));
      inline();
      if (text[at] === '=' && text[at + 1] !== '=') {
        at++;
        inline();
        if (name in result.attrs) fail(say('`{0}` is set twice.', name));
        result.raw[name] = expression();
        result.attrs[name] = tidyHcl(result.raw[name]);
        continue;
      }
      const labels = [];
      for (let label; (label = take(/"[^"\n]*"|[A-Za-z_][\w-]*/y)); inline()) labels.push(label.replaceAll('"', ''));
      if (text[at] !== '{') fail(say('Expected `=` or `{` after `{0}`.', name));
      at++;
      result.blocks.push({ type: name, labels, ...body(true) });
    }
  }

  // The variables (with their defaults) and locals of the file. `given` supplies the rest.
  const scope = (given) => {
    const all = (type) => root.blocks.filter((b) => b.type === type);
    const inside = { ...given, var: {}, local: {} };
    for (const v of all('variable')) if ('default' in v.raw) inside.var[v.labels[0]] = evaluate(v.raw.default);
    Object.assign(inside.var, given.var);
    Object.assign(inside.local, given.local);
    let depth = 0;
    for (const block of all('locals')) for (const [name, raw] of Object.entries(block.raw)) {
      Object.defineProperty(inside.local, name, {
        enumerable: true,
        get() {
          if (++depth > 50) throw new Error('Locals refer to each other in a circle.');
          try { return evaluate(raw, inside); } finally { depth--; }
        },
      });
    }
    return inside;
  };
  const add = (node) => ({
    ...node,
    blocks: node.blocks.map(add),
    // find('resource', 'aws_vpc') returns the first matching block, or undefined.
    find(type, ...labels) { return this.all(type, ...labels)[0]; },
    all(type, ...labels) { return this.blocks.filter((b) => b.type === type && labels.every((l, i) => b.labels[i] === l)); },
    // get('name', { var: { env: 'dev' } }) calculates an argument.
    get(name, given = {}) { return name in this.raw ? evaluate(this.raw[name], scope(given)) : undefined; },
  });
  const root = add(body(false));
  return root;
}
