// Checks the hands-on tasks. A task has a `kind` (yaml, helm, hcl, dockerfile, run, git, sql, shell, unit,
// cron, curl, message, dig, zone, sheet, json, jsonl, jq, schema, gql, sdl, promql, python, javascript or regex) and a list of [requirement, test] pairs. The tests get the parsed file. For Helm they get the
// rendered result and the values, once for each entry in `cases`. For Git they get the repository after
// the commands ran on what `setup` prepares. For SQL they get what the database returned and holds, see
// sql.js. For PromQL they get the result of the query
// on the sample data, see promql.js. Regular expression tasks
// have data for tests and run in a worker, see regex.js. For shell scripts they get what happened when the script ran, also once for each case. Python
// tasks are different: their tests are Python too and run after the code, see python.js. Node.js code is
// read and not run, see jsread.js.
import { loadAll } from './vendor/js-yaml.mjs';
import { parseHcl } from './hcl.js';
import { renderHelm } from './helm.js';
import { parseDockerfile, parseRun } from './dockerfile.js';
import { runScript } from './bash.js';
import { parseCron, parseUnit } from './bash-config.js';
import { runGit } from './git.js';
import { parseCurl, parseMessage } from './http.js';
import { parseDig, parseZone } from './dns.js';
import { parseSheet } from './ip.js';
import { runJq } from './jq.js';
import { parseJson, parseJsonLines } from './json.js';
import { loadJs, parseCode } from './jsread.js';
import { Unsure } from './logic.js';
import { say } from './say.js';
import { site } from './site.js';
import { loadSql, sqlInputs } from './sql.js';
import { loadGql, readSchema, runGql } from './gql.js';
import { printSamples, runPromql } from './promql.js';
import { checkPython } from './python.js';
import { checkRegex } from './regex.js';
import { checkJavaScript } from './javascript.js';

// The database is large, so only the pages with SQL tasks load it.
if (Object.values(site.tasks).flat().some((t) => t.kind === 'sql')) await loadSql();
// The same for the reader of JavaScript, which only the Node.js quiz has.
if (Object.values(site.tasks).flat().some((t) => t.kind === 'node')) await loadJs();

// And for graphql-js, which only the GraphQL quiz has.
if (Object.values(site.tasks).flat().some((t) => t.kind === 'gql' || t.kind === 'sdl')) await loadGql();

const load = (text) => loadAll(text).filter((d) => d !== null && d !== undefined);
const readers = {
  yaml: (text) => { const docs = load(text); return [[docs[0], { docs, text }]]; },
  hcl: (text) => [[parseHcl(text)]],
  dockerfile: (text) => [[parseDockerfile(text)]],
  run: (text) => [[parseRun(text)]],
  shell: (text, { cases }) => cases.map((c) => [runScript(text, c), c]),
  unit: (text) => [[parseUnit(text)]],
  cron: (text) => [[parseCron(text)]],
  sql: sqlInputs,
  gql: runGql,
  promql: (text, { input }) => [[runPromql(text, input)]],
  sdl: readSchema,
  curl: (text, { env }) => [[parseCurl(text, env)]],
  message: (text) => [[parseMessage(text)]],
  dig: (text) => [[parseDig(text)]],
  zone: (text) => [[parseZone(text)]],
  sheet: (text) => [[parseSheet(text)]],
  git: (text, { setup }) => [[runGit(text, setup)]],
  json: (text) => { const { value, duplicates } = parseJson(text); return [[value, { text, duplicates }]]; },
  jsonl: (text) => [[parseJsonLines(text), { text }]],
  schema: (text) => [[parseJson(text).value]],
  node: (text) => [[parseCode(text)]],
  // The filter runs on the input that is shown and on a second one, so that a written out answer fails.
  jq: (text, { cases }) => cases.map((data) => [runJq(text, data), data]),
  helm: (text, { cases }) => cases.map(({ values }) => {
    const result = renderHelm(text, values);
    try { return [load(result)[0], values]; } catch (e) { throw new Error(say('Helm renders this, but the result is not valid YAML: {0}.', say(e.reason))); }
  }),
};

// `ok` is true, false or 'unsure'. For Python the answer comes later, as a promise.
export function checkTask(task, text) {
  if (task.kind === 'python') return checkPython(task, text);
  if (task.kind === 'regex') return checkRegex(task, text);
  if (task.kind === 'javascript') return checkJavaScript(task, text);
  let inputs;
  try { inputs = readers[task.kind](text, task); } catch (e) {
    if (e instanceof Unsure) return { checks: task.checks.map(([label]) => ({ text: label, ok: 'unsure' })) };
    return { error: e.mark ? say('Line {0}: {1}', e.mark.line + 1, say(e.reason)) : e.message };
  }
  return {
    output: task.kind === 'sql' || task.kind === 'gql' ? inputs[0][0].output : task.kind === 'promql' ? printSamples(inputs[0][0]) : task.kind === 'jq' ? inputs[0][0].map((v) => JSON.stringify(v, null, 2)).join('\n') : undefined,
    checks: task.checks.map(([label, test]) => {
      const results = inputs.map((input) => {
        // A missing key makes the test throw, which means the requirement is not met.
        try { return Boolean(test(...input)); } catch (e) { return e instanceof Unsure && 'unsure'; }
      });
      return { text: label, ok: results.includes(false) ? false : results.includes('unsure') ? 'unsure' : true };
    }),
  };
}
