// Runs the SQL of the hands-on tasks in a real database, SQLite compiled to WebAssembly, served
// from this site. Every check gets a fresh database, so a task is judged by what its SQL returns
// and changes, never by how it is written.
import { say } from './say.js';

let SQL;
export async function loadSql() {
  if (SQL) return;
  const { default: init } = await import('./vendor/sql-wasm.js');
  const wasm = new URL('./vendor/sql-wasm.wasm', import.meta.url);
  // The tests run in Node, which reads the file instead of fetching it.
  SQL = await init(wasm.protocol === 'file:'
    ? { wasmBinary: globalThis.process.getBuiltinModule('node:fs').readFileSync(wasm) }
    : { locateFile: () => wasm.href });
}

// A query that never ends would freeze the page.
const MAX_ROWS = 2000;

// Runs a script and returns the result of its last statement that has columns.
function run(db, script) {
  let result;
  for (const statement of db.iterateStatements(script)) {
    const columns = statement.getColumnNames();
    const rows = [];
    while (statement.step()) {
      if (rows.length === MAX_ROWS) throw new Error(say('The query returns too many rows.'));
      rows.push(statement.get());
    }
    if (columns.length) result = { columns, rows };
  }
  return result;
}

function open(setup) {
  const db = new SQL.Database();
  // As in PostgreSQL: LIKE minds the capitals, and foreign keys are checked.
  db.exec('PRAGMA case_sensitive_like = ON; PRAGMA foreign_keys = ON;');
  db.exec(setup);
  return db;
}

const inTransaction = (db) => {
  try { db.exec('BEGIN'); } catch { return true; }
  db.exec('ROLLBACK');
  return false;
};

const cell = (v) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v);
const norm = (rows, ordered) => {
  const lines = rows.map((r) => JSON.stringify(r.map(cell)));
  return JSON.stringify(ordered ? lines : lines.sort());
};

function attempt(script, setup) {
  const db = open(setup);
  let result;
  let error;
  try { result = run(db, script); } catch (e) { error = e.message; }
  const pending = inTransaction(db);
  // A script that stopped at an error never reached its COMMIT, so that is not held against it.
  const unfinished = pending && !error;
  // What was not committed is lost, as when the connection closes.
  if (pending) db.exec('ROLLBACK');
  const table = (query) => run(db, query)?.rows ?? [];
  // Whether the database refuses a statement. Nothing of it stays.
  const fails = (statement) => {
    db.exec('SAVEPOINT probe');
    try { db.exec(statement); return false; } catch { return true; } finally { db.exec('ROLLBACK TO probe; RELEASE probe'); }
  };
  return { db, result, error, unfinished, table, fails };
}

// PostgreSQL reads "Berlin" as a name, SQLite as text if there is no such name.
const DOUBLE_QUOTED_TEXT = /(?:=|<|>|\blike|\bin\s*\()\s*"[^"]*"(?!\s*\.)/i;
const bare = (text) => text.replace(/--.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/'(?:[^']|'')*'/g, "''");

// SQLite knows only `BEGIN`. PostgreSQL and the standard also say `START TRANSACTION`.
const standard = (text) => text.replace(/(^|;)(\s*)START\s+TRANSACTION\b/gi, '$1$2BEGIN');

// One input for the checks of a task for each set of extra rows in `task.cases`.
export function sqlInputs(text, task) {
  if (DOUBLE_QUOTED_TEXT.test(bare(text))) throw new Error(say('Put text in single quotes. Double quotes are for names.'));
  return (task.cases ?? ['']).map((extra) => {
    const setup = `${task.setup}\n${extra}`;
    const mine = attempt(standard(text), setup);
    const want = attempt(task.solution, setup);
    if (mine.error && !want.error) throw new Error(say('The database says: {0}', mine.error));
    const output = task.show ? { columns: run(mine.db, task.show).columns, rows: mine.table(task.show) } : mine.result;
    return [{
      ...mine,
      output,
      want,
      // The same number of columns and the same rows as the solution, in its order if `ordered`.
      rows: (ordered) => Boolean(mine.result) && mine.result.columns.length === want.result.columns.length
        && norm(mine.result.rows, ordered) === norm(want.result.rows, ordered),
      columns: () => mine.result?.columns.length === want.result.columns.length,
      // The same answer to `query` as after the solution.
      same: (query) => norm(mine.table(query), true) === norm(want.table(query), true),
    }];
  });
}

// The tables that a task starts with, to show above the editor.
export function sqlTables(task) {
  const db = open(task.setup);
  return task.tables.map((name) => ({ name, ...run(db, `SELECT * FROM ${name}`) }));
}
