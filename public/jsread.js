// The JavaScript tasks of the Node.js quiz. The code is read, never run: the security header forbids
// eval, and a browser has no Node.js. acorn turns the text into a tree, and the checks look at that.
let acorn;
export async function loadJs() {
  acorn = await import('./vendor/acorn.mjs');
}

const isNode = (v) => v && typeof v.type === 'string';
const children = (node) => Object.values(node).flat().filter(isNode);
// All the nodes under and including `node`.
export const inside = (node) => (node ? [node, ...children(node).flatMap(inside)] : []);

// `a.b.c` for a name or a chain of members, else ''.
export const path = (node) => {
  if (!node) return '';
  if (node.type === 'Identifier') return node.name;
  if (node.type === 'MetaProperty') return `${node.meta.name}.${node.property.name}`;
  if (node.type === 'ChainExpression') return path(node.expression);
  if (node.type !== 'MemberExpression') return '';
  const object = path(node.object);
  const property = node.computed ? string(node.property) : node.property.name;
  return object && property !== undefined ? `${object}.${property}` : '';
};
// The text of a string literal, or of a template without gaps.
export const string = (node) => {
  if (node?.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node?.type === 'TemplateLiteral' && !node.expressions.length) return node.quasis[0].value.cooked;
  return undefined;
};
export const isFunction = (node) => /Function/.test(node?.type ?? '');

export function parseCode(text) {
  let tree;
  try {
    tree = acorn.parse(text, { ecmaVersion: 'latest', sourceType: 'module', allowHashBang: true });
  } catch (e) {
    const reason = e.message.replace(/ \(\d+:\d+\)$/, '');
    throw Object.assign(new Error(reason), { reason, mark: { line: e.loc.line - 1 } });
  }
  const nodes = inside(tree);
  const of = (type) => nodes.filter((n) => n.type === type);
  // What is imported from a module: each with the name that it has there ('default' or '*' too) and here.
  const imports = (...from) => of('ImportDeclaration').filter((d) => from.includes(d.source.value))
    .flatMap((d) => d.specifiers.map((s) => ({ local: s.local.name, imported: s.type === 'ImportDefaultSpecifier' ? 'default' : s.type === 'ImportNamespaceSpecifier' ? '*' : s.imported.name ?? s.imported.value })));
  // The ways to write a function of a module here: `readFile`, `fs.readFile`, or `readFile` taken out of `fs`.
  const takenFrom = (object, name) => of('VariableDeclarator').filter((d) => d.id.type === 'ObjectPattern' && path(d.init) === object)
    .flatMap((d) => d.id.properties.filter((p) => p.key?.name === name).map((p) => p.value.name));
  const names = (name, ...from) => imports(...from).flatMap(({ local, imported }) => (imported === name ? [local]
    : imported === '*' || imported === 'default' ? [`${local}.${name}`, ...takenFrom(local, name)] : []));
  const calls = (...wanted) => of('CallExpression').filter((c) => wanted.flat().includes(path(c.callee)));
  // What a name stands for: the value of a constant, or a function declaration.
  const value = (node) => {
    if (node?.type !== 'Identifier') return node;
    return of('FunctionDeclaration').find((f) => f.id.name === node.name)
      ?? of('VariableDeclarator').find((d) => d.id.name === node.name)?.init ?? node;
  };
  return { tree, nodes, of, imports, names, calls, value };
}
