// Reads what the HTTP tasks ask for: a `curl` command, or a raw HTTP request or response. The checks
// look at what would be sent, so the order of options, the quoting and the spacing are free.
import { say } from './say.js';
import { Unsure } from './logic.js';

const fail = (line, reason) => { throw new Error(say('Line {0}: {1}', line, reason)); };

// Splits a shell command into words, as far as one call of `curl` or `dig` needs it. `env` holds the variables.
export function words(text, env) {
  const out = [];
  let word = null;
  let line = 1;
  let ended = false;
  const add = (s) => {
    if (ended) fail(line, say('Write one command. End a line with a backslash to continue it.'));
    word = (word ?? '') + s;
  };
  const end = () => { if (word !== null) out.push(word); word = null; };
  const variable = (i) => {
    const m = text.slice(i).match(/^\$(?:\{(\w+)\}|([A-Za-z_]\w*))/);
    if (!m) { if (text[i + 1] === '(') throw new Unsure(); return ['$', 1]; }
    return [env[m[1] ?? m[2]] ?? '', m[0].length];
  };
  const unclosed = () => fail(line, say('A quote is not closed.'));
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') {
      if (text[i + 1] === '\n') { line++; i++; } else add(text[++i] ?? '');
    } else if (c === "'") {
      const close = text.indexOf("'", i + 1);
      if (close < 0) unclosed();
      add(text.slice(i + 1, close));
      line += text.slice(i, close).split('\n').length - 1;
      i = close;
    } else if (c === '"') {
      add('');
      for (i++; text[i] !== '"'; i++) {
        if (i >= text.length) unclosed();
        if (text[i] === '\\' && '"\\$`\n'.includes(text[i + 1])) { i++; if (text[i] !== '\n') add(text[i]); else line++; }
        else if (text[i] === '`') throw new Unsure();
        else if (text[i] === '$') { const [v, n] = variable(i); add(v); i += n - 1; }
        else { if (text[i] === '\n') line++; add(text[i]); }
      }
    } else if (c === '$') {
      if (text[i + 1] === "'" || text[i + 1] === '"') throw new Unsure(); // $'...' and $"..."
      const [v, n] = variable(i);
      // Without quotes the shell splits the value at spaces.
      v.split(/(\s+)/).forEach((part, k) => (k % 2 ? end() : part && add(part)));
      i += n - 1;
    } else if (c === '#' && word === null) {
      while (i + 1 < text.length && text[i + 1] !== '\n') i++;
    } else if (c === ' ' || c === '\t') {
      end();
    } else if (c === '\n') {
      line++;
      end();
      if (out.length) ended = true;
    } else if ('&;|<>'.includes(c)) {
      fail(line, say('The shell reads `{0}` itself. Put quotes around the text that contains it.', c));
    } else if (c === '`') {
      throw new Unsure();
    } else add(c);
  }
  end();
  return out;
}

const VALUE = {
  '-X': 'method', '--request': 'method', '-H': 'header', '--header': 'header', '-d': 'data', '--data': 'data',
  '--data-raw': 'raw', '--data-ascii': 'data', '--data-binary': 'data', '--data-urlencode': 'urlencode', '--json': 'json',
  '-u': 'user', '--user': 'user', '--oauth2-bearer': 'bearer', '-A': 'agent', '--user-agent': 'agent', '-b': 'cookie',
  '--cookie': 'cookie', '--url': 'url', '--url-query': 'query', '-o': 'skip', '--output': 'skip', '-w': 'skip', '--write-out': 'skip',
  '-D': 'skip', '--dump-header': 'skip', '-m': 'skip', '--max-time': 'skip', '--connect-timeout': 'skip',
  '--retry': 'skip', '--retry-delay': 'skip', '--retry-max-time': 'skip',
};
const SWITCH = {
  '-G': 'get', '--get': 'get', '-I': 'head', '--head': 'head', '-k': 'insecure', '--insecure': 'insecure',
  ...Object.fromEntries(['-i', '--include', '--show-headers', '-s', '--silent', '-S', '--show-error', '-v', '--verbose',
    '-L', '--location', '-f', '--fail', '--fail-with-body', '--compressed', '--http1.1', '--http2', '--http3', '-#',
    '--progress-bar', '--no-progress-meter', '-4', '-6', '--tlsv1.2', '--tlsv1.3', '--http1.0', '-O', '--remote-name', '--retry-all-errors', '--retry-connrefused'].map((o) => [o, 'none'])),
};

const encode = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`).replaceAll('%20', '+');
const urlencoded = (v) => {
  const at = v.indexOf('=');
  if (at < 0 && v.includes('@')) throw new Unsure();
  return at < 0 ? encode(v) : `${v.slice(0, at)}${at ? '=' : ''}${encode(v.slice(at + 1))}`;
};
const base64 = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const json = (text) => { try { return JSON.parse(text); } catch { return undefined; } };

export function parseCurl(text, env = {}) {
  const list = words(text, env);
  if (list[0] !== 'curl') fail(1, say('The command starts with `curl`.'));
  const got = { headers: [], data: [], query: [], urls: [] };
  const unknown = (name) => fail(1, say('This check does not know the option `{0}`.', name));
  const take = (kind, value) => {
    if (value === undefined) fail(1, say('An option is missing its value.'));
    if (kind === 'header') got.headers.push(value);
    else if (kind === 'data' || kind === 'raw') { if (kind === 'data' && value.startsWith('@')) throw new Unsure(); got.data.push(value); }
    else if (kind === 'urlencode') got.data.push(urlencoded(value));
    else if (kind === 'query') { if (value.startsWith('+')) throw new Unsure(); got.query.push(urlencoded(value)); }
    else if (kind === 'json') { if (value.startsWith('@')) throw new Unsure(); got.json = (got.json ?? '') + value; }
    else if (kind === 'url') got.urls.push(value);
    else if (kind !== 'skip') got[kind] = value;
  };
  for (let i = 1; i < list.length; i++) {
    const w = list[i];
    if (w.startsWith('--')) {
      if (VALUE[w]) take(VALUE[w], list[++i]);
      else if (SWITCH[w]) got[SWITCH[w]] = true;
      else unknown(w);
    } else if (w.length > 1 && w.startsWith('-')) {
      // Short options may share one dash, and a value may follow without a space: `-sS`, `-XPOST`.
      for (let j = 1; j < w.length; j++) {
        const name = `-${w[j]}`;
        if (VALUE[name]) { take(VALUE[name], w.slice(j + 1) || list[++i]); break; }
        if (!SWITCH[name]) unknown(name);
        got[SWITCH[name]] = true;
      }
    } else got.urls.push(w);
  }
  if (got.urls.length !== 1) fail(1, got.urls.length ? say('Give one address. Put quotes around values with spaces.') : say('The address is missing.'));

  const address = /^[a-z][a-z0-9+.-]*:\/\//i.test(got.urls[0]) ? got.urls[0] : `http://${got.urls[0]}`;
  if (/[{}[\]]/.test(address.replace(/^[^/]*\/\/\[[^\]]*\]/, ''))) throw new Unsure();
  // curl refuses an address with a space in it.
  if (/\s/.test(address)) fail(1, say('Write a space in an address as `%20`, or let `--data-urlencode` do it.'));
  let url;
  try { url = new URL(address); } catch { fail(1, say('This address cannot be read.')); }
  if (!['http:', 'https:'].includes(url.protocol)) fail(1, say('This address cannot be read.'));

  const sent = got.json ?? (got.data.length ? got.data.join('&') : undefined);
  const added = [...(got.get && sent !== undefined ? [sent] : []), ...got.query];
  if (added.length) url = new URL(`${url.href.split('#')[0]}${url.search ? '&' : '?'}${added.join('&')}`);
  const body = got.get ? undefined : sent;
  const headers = new Map([['host', url.host], ['accept', '*/*']]);
  if (body !== undefined) headers.set('content-type', got.json !== undefined ? 'application/json' : 'application/x-www-form-urlencoded');
  if (got.json !== undefined) headers.set('accept', 'application/json');
  if (got.user !== undefined) headers.set('authorization', `Basic ${base64(got.user.includes(':') ? got.user : `${got.user}:`)}`);
  if (got.bearer !== undefined) headers.set('authorization', `Bearer ${got.bearer}`);
  if (got.agent !== undefined) headers.set('user-agent', got.agent);
  if (got.cookie !== undefined) { if (!got.cookie.includes('=')) throw new Unsure(); headers.set('cookie', got.cookie); }
  const seen = new Set();
  for (const line of got.headers) {
    if (line.startsWith('@')) throw new Unsure();
    const m = line.match(/^([!#$%&'*+.^_`|~0-9A-Za-z-]+)(?::\s*(.*?)\s*|;)$/);
    if (!m) fail(1, say('A header is written as `Name: value`.'));
    const name = m[1].toLowerCase();
    // `Name:` removes a header, `Name;` sends it without a value.
    if (m[2] === '') headers.delete(name);
    else headers.set(name, seen.has(name) ? `${headers.get(name)}, ${m[2] ?? ''}` : m[2] ?? '');
    seen.add(name);
  }
  const method = got.method ?? (got.head ? 'HEAD' : body !== undefined ? 'POST' : 'GET');
  return {
    method, url, body, insecure: Boolean(got.insecure),
    header: (name) => headers.get(name.toLowerCase()),
    get json() { return json(body); },
  };
}

// A request or a response, as it is sent: a first line, headers, an empty line and the body.
export function parseMessage(text) {
  const lines = text.replace(/\r\n/g, '\n').replace(/^\n+/, '').split('\n');
  const first = lines[0].trimEnd();
  const response = first.match(/^HTTP\/(1\.0|1\.1|2|3) ([1-5]\d\d)(?: (.*))?$/);
  const request = first.match(/^([A-Z]+) (\S+) HTTP\/(1\.0|1\.1|2|3)$/);
  if (!response && !request) fail(1, say('The first line is a request line such as `GET /books HTTP/1.1`, or a status line such as `HTTP/1.1 200 OK`.'));
  const headers = [];
  let i = 1;
  for (; i < lines.length && lines[i].trim() !== ''; i++) {
    const m = lines[i].match(/^([!#$%&'*+.^_`|~0-9A-Za-z-]+):[ \t]*(.*?)[ \t]*$/);
    if (!m) fail(i + 1, say('A header is a name, a colon and a value, with no space before the colon. An empty line goes between the headers and the body.'));
    headers.push([m[1].toLowerCase(), m[2]]);
  }
  const body = lines.slice(i + 1).join('\n').trim();
  const all = (name) => headers.filter(([n]) => n === name.toLowerCase()).map(([, v]) => v);
  return {
    ...(response ? { status: Number(response[2]) } : { method: request[1], target: request[2] }),
    body, all,
    header: (name) => (all(name).length ? all(name).join(', ') : undefined),
    get json() { return json(body); },
  };
}
