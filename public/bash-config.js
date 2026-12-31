// Reads systemd unit files and crontab lines, as far as the hands-on tasks need them.
import { parseBash } from './bash-parse.js';
import { Unsure } from './logic.js';
import { say } from './say.js';

const fail = (line, reason) => { throw Object.assign(new Error(reason), { mark: { line }, reason }); };

export function parseUnit(text) {
  const sections = {};
  let section = null;
  text.split('\n').forEach((raw, i) => {
    const line = raw.trim();
    if (!line || /^[#;]/.test(line)) return;
    if (line.endsWith('\\')) throw new Unsure();
    const head = line.match(/^\[(.+)\]$/);
    if (head) { section = (sections[head[1]] ??= {}); return; }
    const pair = line.match(/^([^=\s]+)\s*=\s*(.*)$/);
    if (!section) fail(i, say('A unit file starts with a section such as `[Unit]`.'));
    if (!pair) fail(i, say('Each line here is a name, `=` and a value.'));
    (section[pair[1]] ??= []).push(pair[2]);
  });
  const get = (s, key) => sections[s]?.[key]?.at(-1);
  return { get, words: (s, key) => (sections[s]?.[key] ?? []).flatMap((v) => v.split(/\s+/)) };
}

const plain = (word) => (word.every((p) => p.s !== undefined) ? word.map((p) => p.s).join('') : null);

// One crontab line: five times, then a command that `sh` runs.
export function parseCron(text) {
  const lines = text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  if (lines.length !== 1) throw new Unsure();
  const m = lines[0].match(/^(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(.+)$/);
  if (!m) fail(0, say('A crontab line has five times and then a command.'));
  const limits = [[0, 59], [0, 23], [1, 31], [1, 12], [0, 7]];
  const time = m.slice(1, 6).map((field, i) => {
    if (field === '*' || field === '*/1') return '*';
    if (/^\d+$/.test(field)) {
      if (Number(field) < limits[i][0] || Number(field) > limits[i][1]) fail(0, say('One of the times is out of range.'));
      return String(Number(field));
    }
    if (!/^[\d*/,A-Za-z-]+$/.test(field)) fail(0, say('A crontab line has five times and then a command.'));
    return field;
  }).join(' ');
  const source = m[6];
  if (/&>/.test(source) || source.includes('%')) return { time, command: source, out: 'other', err: 'other' };
  const { list } = parseBash(source);
  const [item] = list;
  const simple = item?.first.commands[0];
  if (list.length !== 1 || item.rest.length || item.background || item.first.commands.length !== 1 || simple.type !== 'simple') throw new Unsure();
  const words = simple.words.map(plain);
  if (words.includes(null)) throw new Unsure();
  if (/^(\/usr)?(\/bin\/)?(ba)?sh$/.test(words[0])) words.shift();
  let out = 'mail';
  let err = 'mail';
  for (const r of simple.redirects) {
    const target = plain(r.target);
    if (r.op === '>&' && target === '1' && r.fd === 2) err = out;
    else if (r.op === '>&' && target === '2' && (r.fd ?? 1) === 1) out = err;
    else if (r.op === '>' || r.op === '>>') {
      const to = `${r.op === '>>' ? 'append' : 'replace'}:${target}`;
      if (r.fd === 2) err = to; else out = to;
    } else throw new Unsure();
  }
  return { time, command: words.join(' '), out, err };
}
