// The GraphQL tasks. A `gql` task is an operation that runs against the task's schema and sample data.
// An `sdl` task is a schema that the visitor writes; its checks may run operations on it. Both use
// graphql-js, the reference implementation, in the page.
import { say } from './say.js';

let g;
export async function loadGql() {
  g ??= await import('./vendor/graphql/index.mjs');
}

// What graphql-js found wrong, in the shape that check.js shows with its line.
function problem(error) {
  const e = new Error(error.message);
  if (error.locations) Object.assign(e, { mark: { line: error.locations[0].line - 1 }, reason: error.message });
  return e;
}
const attempt = (work) => {
  try { return work(); } catch (error) { throw problem(error); }
};

// JSON as the client would receive it.
const plain = (value) => JSON.parse(JSON.stringify(value));

export function runGql(text, { schema, root, variables }) {
  const built = g.buildSchema(schema);
  const document = attempt(() => g.parse(text));
  const [invalid] = g.validate(built, document);
  if (invalid) throw problem(invalid);
  const operations = document.definitions.filter((d) => d.kind === 'OperationDefinition');
  if (operations.length !== 1) throw new Error(say('Write exactly one operation.'));
  const log = [];
  const result = plain(g.executeSync({ schema: built, document, rootValue: root(log), variableValues: variables }));
  if (result.errors) throw new Error(result.errors[0].message);
  return [[{ data: result.data, operation: operations[0], document, log, output: JSON.stringify(result.data, null, 2) }]];
}

export function readSchema(text) {
  const schema = attempt(() => g.buildSchema(text));
  const [invalid] = g.validateSchema(schema);
  if (invalid) throw problem(invalid);
  const member = (path) => {
    const [type, field, arg] = path.split('.');
    const found = schema.getType(type)?.getFields?.()[field];
    return arg ? found?.args.find((a) => a.name === arg) : found;
  };
  return [[{
    // The type of `Type.field` or `Type.field.argument` as SDL, such as `[Book!]!`.
    type: (path) => String(member(path)?.type),
    default: (path) => { const d = member(path); return d?.default ? d.default.value ?? Number(d.default.literal?.value) : d?.defaultValue; },
    fields: (name) => Object.keys(schema.getType(name)?.getFields?.() ?? {}).sort().join(),
    kind: (name) => schema.getType(name)?.astNode?.kind,
    values: (name) => (schema.getType(name)?.getValues?.() ?? []).map((v) => v.name).sort().join(),
    implements: (name) => (schema.getType(name)?.getInterfaces?.() ?? []).map((i) => i.name).join(),
    run: (source, rootValue) => plain(g.graphqlSync({ schema, source, rootValue })),
  }]];
}
