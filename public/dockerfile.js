// Reads Dockerfiles and `docker run` commands, as far as the hands-on tasks need it.
import { say } from './say.js';

const fail = (line, reason) => { throw Object.assign(new Error(reason), { mark: { line: line - 1 }, reason }); };
const INSTRUCTIONS = ['FROM', 'RUN', 'CMD', 'LABEL', 'EXPOSE', 'ENV', 'ADD', 'COPY', 'ENTRYPOINT', 'VOLUME', 'USER', 'WORKDIR', 'ARG', 'HEALTHCHECK', 'SHELL', 'STOPSIGNAL', 'ONBUILD'];

// Lines that end in a backslash go together. Comment lines and empty lines are left out.
const logicalLines = (text) => {
  const result = [];
  let open = null;
  text.split('\n').forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const more = line.endsWith('\\');
    const part = more ? line.slice(0, -1).trim() : line;
    if (open) open.text += ` ${part}`; else open = { line: i + 1, text: part };
    if (!more) { result.push(open); open = null; }
  });
  if (open) result.push(open);
  return result;
};

// Each instruction: { op, args, flags, exec }. `exec` is the list of the exec form, or null.
export function parseDockerfile(text) {
  const stages = [];
  for (const { line, text: full } of logicalLines(text)) {
    const [, word, rest] = full.match(/^(\S+)\s*(.*)$/);
    const op = word.toUpperCase();
    if (!INSTRUCTIONS.includes(op)) fail(line, say('This is not a Dockerfile instruction.'));
    if (!rest) fail(line, say('The instruction needs something after it.'));
    const flags = {};
    let args = rest;
    for (let m; (m = args.match(/^--([\w-]+)(?:=(\S+))?\s+/));) { flags[m[1]] = m[2] ?? true; args = args.slice(m[0].length); }
    let exec = null;
    if (args.startsWith('[')) { try { exec = JSON.parse(args); } catch { exec = null; } }
    if (op === 'FROM') {
      const [image, as, name] = args.split(/\s+/);
      stages.push({ image, name: as?.toUpperCase() === 'AS' ? name : null, steps: [] });
    } else if (!stages.length && op !== 'ARG') fail(line, say('A Dockerfile starts with FROM.'));
    stages.at(-1)?.steps.push({ op, args, flags, exec });
  }
  if (!stages.length) fail(1, say('A Dockerfile starts with FROM.'));
  return { stages, last: stages.at(-1) };
}

const VALUE = { '-p': 'publish', '--publish': 'publish', '-e': 'env', '--env': 'env', '-v': 'volume', '--volume': 'volume', '--mount': 'mount', '--name': 'name', '--network': 'network', '--net': 'network', '--restart': 'restart', '-m': 'memory', '--memory': 'memory', '--cpus': 'cpus', '-u': 'user', '--user': 'user', '-w': 'workdir', '--workdir': 'workdir', '--env-file': 'envFile', '--entrypoint': 'entrypoint', '--tmpfs': 'tmpfs', '--cap-drop': 'capDrop', '--cap-add': 'capAdd', '--security-opt': 'securityOpt' };
const SWITCH = { '-d': 'detach', '--detach': 'detach', '--rm': 'rm', '-i': 'interactive', '-t': 'tty', '--read-only': 'readOnly', '--init': 'init', '--privileged': 'privileged', '-P': 'publishAll' };

// `docker run [options] image [command]`. Each option that takes a value is a list.
export function parseRun(text) {
  const lines = logicalLines(text);
  if (lines.length !== 1) fail(lines[1]?.line ?? 1, say('Write one command. End a line with a backslash to continue it.'));
  const words = [...lines[0].text.matchAll(/(?:"[^"]*"|'[^']*'|[^\s"'])+/g)].map((m) => m[0].replace(/"([^"]*)"|'([^']*)'/g, (_, a, b) => a ?? b));
  if (words[0] === 'docker' && words[1] === 'container') words.splice(1, 1);
  if (words[0] !== 'docker' || words[1] !== 'run') fail(1, say('The command starts with `docker run`.'));
  const result = { image: null, command: [] };
  for (const key of Object.values(VALUE)) result[key] = [];
  let i = 2;
  // `--name=web`, `-p8080:80` and groups such as `-dp 8080:80` are all allowed.
  const unknown = () => fail(1, say('There is an option that this check does not know.'));
  const valueOf = (name, joined) => {
    const value = joined ?? words[++i];
    if (value === undefined) fail(1, say('An option is missing its value.'));
    result[VALUE[name]].push(value);
  };
  for (; i < words.length && words[i].startsWith('-'); i++) {
    if (words[i].startsWith('--')) {
      const [, name, joined] = words[i].match(/^([^=]+)(?:=(.*))?$/);
      if (VALUE[name]) valueOf(name, joined);
      else if (SWITCH[name]) result[SWITCH[name]] = joined !== 'false';
      else unknown();
      continue;
    }
    const group = words[i].slice(1);
    if (!group) unknown();
    for (let j = 0; j < group.length; j++) {
      const name = `-${group[j]}`;
      const rest = group.slice(j + 1);
      if (VALUE[name]) { valueOf(name, rest ? rest.replace(/^=/, '') : undefined); break; }
      if (!SWITCH[name]) unknown();
      if (rest.startsWith('=')) { result[SWITCH[name]] = rest !== '=false'; break; }
      result[SWITCH[name]] = true;
    }
  }
  result.image = words[i] ?? null;
  result.command = words.slice(i + 1);
  return result;
}
