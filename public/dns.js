// Reads what the DNS tasks ask for: a `dig` command, or a zone file. The checks look at what would be
// asked or served, so the order of the words, the spacing and the way to write a name are free.
import { say } from './say.js';
import { words } from './http.js';
import { Unsure } from './logic.js';

const fail = (line, reason) => { throw new Error(say('Line {0}: {1}', line, reason)); };

const TYPES = ['A', 'AAAA', 'CNAME', 'MX', 'NS', 'TXT', 'SOA', 'PTR', 'SRV', 'CAA'];
// Types that exist, and that the zone reader leaves alone.
const MORE_TYPES = ['DS', 'DNSKEY', 'RRSIG', 'NSEC', 'NSEC3', 'HTTPS', 'SVCB', 'NAPTR', 'TLSA', 'SSHFP', 'DNAME', 'ANY', 'AXFR', 'IXFR'];
const isType = (word) => TYPES.includes(word.toUpperCase()) || MORE_TYPES.includes(word.toUpperCase());

const ipv4 = (s) => /^((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/.test(s);
// An IPv6 address in its shortest form, or undefined.
const ipv6 = (s) => {
  if (!/^[0-9a-f:.]+$/i.test(s) || !s.includes(':')) return undefined;
  try { return new URL(`http://[${s}]`).hostname.slice(1, -1); } catch { return undefined; }
};
// A name in lower case with its final dot, as it is asked for.
const full = (name) => `${name.toLowerCase().replace(/\.$/, '')}.`;

// The name that holds the PTR record of an address.
function reverseName(address) {
  if (ipv4(address)) return `${address.split('.').reverse().join('.')}.in-addr.arpa.`;
  const short = ipv6(address);
  if (short === undefined) return undefined;
  const [head, tail] = short.split('::').map((part) => (part ? part.split(':') : []));
  const groups = tail ? [...head, ...Array(8 - head.length - tail.length).fill('0'), ...tail] : head;
  return `${groups.map((g) => g.padStart(4, '0')).join('').split('').reverse().join('.')}.ip6.arpa.`;
}

// Options of dig that change what is asked or how, and options that change only what is printed.
const QUERY = { short: 'short', trace: 'trace', recurse: 'recurse', rec: 'recurse', rdflag: 'recurse', tcp: 'tcp', vc: 'tcp', dnssec: 'dnssec', do: 'dnssec', cdflag: 'cd', cd: 'cd' };
const PRINT = ['all', 'answer', 'authority', 'additional', 'question', 'comments', 'stats', 'cmd', 'multiline', 'multi', 'nssearch', 'identify', 'ttlid', 'ttlunits', 'yaml', 'qr', 'edns', 'cookie', 'adflag', 'aaonly', 'time', 'tries', 'retry', 'bufsize', 'split', 'class', 'crypto', 'rrcomments', 'onesoa', 'expandaaaa'];

export function parseDig(text) {
  const list = words(text, {});
  if (list[0] !== 'dig') fail(1, say('The command starts with `dig`.'));
  const got = { names: [], flags: { recurse: true } };
  // The sections that dig still prints after `+noall`.
  let sections;
  const unknown = (option) => fail(1, say('This check does not know the option `{0}`.', option));
  const value = (v) => v ?? fail(1, say('An option is missing its value.'));
  for (let i = 1; i < list.length; i++) {
    const w = list[i];
    if (w.startsWith('@')) got.server = w.slice(1).toLowerCase().replace(/\.$/, '');
    else if (w.startsWith('+')) {
      const [, no, option] = w.match(/^\+(no)?([a-z]+)(?:=\d+)?$/) ?? fail(1, say('This check does not know the option `{0}`.', w));
      if (Object.hasOwn(QUERY, option)) got.flags[QUERY[option]] = !no;
      else if (!PRINT.includes(option)) unknown(w);
      if (option === 'all') sections = no ? new Set() : undefined;
      else if (['answer', 'authority', 'additional', 'question', 'comments', 'stats', 'cmd'].includes(option)) sections?.[no ? 'delete' : 'add'](option);
    } else if (/^-[tqxpc]./.test(w)) {
      // A value may follow without a space: `-tAAAA`.
      list.splice(i--, 1, w.slice(0, 2), w.slice(2));
    } else if (w === '-x') {
      const address = value(list[++i]);
      got.reverse = reverseName(address) ?? fail(1, say('`-x` takes an IP address.'));
    } else if (w === '-t') {
      const type = value(list[++i]);
      if (!isType(type)) throw new Unsure();
      got.type = type.toUpperCase();
    } else if (w === '-q') got.names.push(value(list[++i]));
    else if (w === '-p') { if (value(list[++i]) !== '53') throw new Unsure(); }
    else if (w === '-c') { if (value(list[++i]).toUpperCase() !== 'IN') throw new Unsure(); }
    else if (w === '-4' || w === '-6') continue;
    else if (w.startsWith('-')) unknown(w);
    else if (isType(w)) got.type = w.toUpperCase();
    else if (w.toUpperCase() !== 'IN') got.names.push(w);
  }
  if (got.names.length + (got.reverse ? 1 : 0) > 1) fail(1, say('Ask one question: one name, and at most one type.'));
  const name = got.reverse ?? (got.names.length ? full(got.names[0]) : '.');
  // With no name, dig asks for the name servers of the root.
  const type = got.type ?? (got.reverse ? 'PTR' : got.names.length ? 'A' : 'NS');
  return { server: got.server, name, type, ...got.flags, answerOnly: sections?.size === 1 && sections.has('answer') };
}

// Splits a zone file into entries. Parentheses join lines, and `;` starts a comment outside quotes.
function entries(text) {
  const out = [];
  let entry = null;
  let word = null;
  let depth = 0;
  let line = 1;
  let atStart = true;
  const add = (c) => {
    entry ??= { line, words: [], blank: false };
    word ??= { text: '', quoted: false };
    word.text += c;
  };
  const end = () => { if (word) entry.words.push(word); word = null; };
  const source = `${text.replace(/\r\n/g, '\n')}\n`;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === '\n') {
      end();
      if (!depth) { if (entry?.words.length) out.push(entry); entry = null; atStart = true; }
      line++;
      continue;
    }
    if (atStart && (c === ' ' || c === '\t')) entry ??= { line, words: [], blank: true };
    atStart = false;
    if (c === ';') { end(); while (source[i + 1] !== '\n') i++; }
    else if (c === ' ' || c === '\t') end();
    else if (c === '(' || c === ')') {
      end();
      entry ??= { line, words: [], blank: false };
      depth += c === '(' ? 1 : -1;
      if (depth < 0) fail(line, say('A parenthesis is not opened.'));
    } else if (c === '"') {
      end();
      add('');
      word.quoted = true;
      for (i++; source[i] !== '"'; i++) {
        if (source[i] === '\n') fail(line, say('A quote is not closed.'));
        if (source[i] === '\\') i++;
        add(source[i]);
      }
      end();
    } else if (c === '\\') add(source[++i]);
    else add(c);
  }
  if (depth) fail(line - 1, say('A parenthesis is not closed.'));
  return out;
}

const UNITS = { s: 1, m: 60, h: 3600, d: 86400, w: 604800 };
// A time such as `3600`, `1h` or `1h30m` in seconds, or undefined.
const seconds = (text) => (/^(\d+|(\d+[smhdw])+)$/i.test(text)
  ? [...text.toLowerCase().matchAll(/(\d+)([smhdw]?)/g)].reduce((sum, [, n, unit]) => sum + Number(n) * UNITS[unit || 's'], 0) : undefined);

// A zone file for `zone`. Returns its records with full names, such as
// { name: 'www.example.com.', ttl: 3600, type: 'A', data: ['192.0.2.10'] }.
export function parseZone(text, zone = 'example.com.') {
  let origin = zone;
  let defaultTtl;
  let lastTtl;
  let owner;
  const records = [];
  for (const { line, words: list, blank } of entries(text)) {
    const absolute = (name) => {
      if (name === '@') return origin;
      const lower = name.toLowerCase();
      if (/\.\./.test(lower) || (lower.startsWith('.') && lower !== '.')) fail(line, say('`{0}` is not a domain name.', name));
      return lower.endsWith('.') ? lower : `${lower}.${origin === '.' ? '' : origin}`;
    };
    const first = list[0].text;
    if (!blank && first.startsWith('$')) {
      const directive = first.toUpperCase();
      if (directive === '$TTL') defaultTtl = seconds(list[1]?.text ?? '') ?? fail(line, say('`$TTL` takes a time, such as `3600` or `1h`.'));
      else if (directive === '$ORIGIN' && list[1]?.text.endsWith('.')) origin = list[1].text.toLowerCase();
      else throw new Unsure();
      continue;
    }
    let i = 0;
    if (!blank) owner = absolute(list[i++].text);
    if (owner === undefined) fail(line, say('The first record needs a name.'));
    let ttl;
    for (; i < list.length; i++) {
      const w = list[i].text;
      if (seconds(w) !== undefined) ttl = seconds(w);
      else if (w.toUpperCase() !== 'IN') break;
    }
    const type = list[i]?.text.toUpperCase();
    if (!type) fail(line, say('A record is a name, an optional TTL, `IN`, a type and its data.'));
    if (MORE_TYPES.includes(type)) throw new Unsure();
    if (!TYPES.includes(type)) fail(line, say('`{0}` is not a record type that this check knows.', list[i].text));
    const data = list.slice(i + 1);
    const count = (n) => { if (data.length !== n) fail(line, say('A record of type `{0}` has {1} values here, not {2}.', type, n, data.length)); };
    const number = (n, max = 65535) => (/^\d+$/.test(data[n].text) && Number(data[n].text) <= max ? data[n].text : fail(line, say('`{0}` is not a number that fits here.', data[n].text)));
    let values;
    if (type === 'A') {
      count(1);
      values = [ipv4(data[0].text) ? data[0].text : fail(line, say('An `A` record holds an IPv4 address.'))];
    } else if (type === 'AAAA') {
      count(1);
      values = [ipv6(data[0].text) ?? fail(line, say('An `AAAA` record holds an IPv6 address.'))];
    } else if (['CNAME', 'NS', 'PTR'].includes(type)) {
      count(1);
      values = [absolute(data[0].text)];
    } else if (type === 'MX') {
      count(2);
      values = [number(0), absolute(data[1].text)];
    } else if (type === 'SRV') {
      count(4);
      values = [number(0), number(1), number(2), absolute(data[3].text)];
    } else if (type === 'TXT') {
      if (!data.length) fail(line, say('A `TXT` record needs a text.'));
      if (data.some((w) => w.text.length > 255)) fail(line, say('One string of a `TXT` record holds at most 255 characters.'));
      // Without quotes, a `;` would start a comment and cut the rest off.
      values = [data.map((w) => w.text).join('')];
    } else if (type === 'CAA') {
      count(3);
      values = [number(0, 255), data[1].text.toLowerCase(), data[2].text];
    } else { // SOA
      count(7);
      const time = (n) => String(seconds(data[n].text) ?? fail(line, say('`{0}` is not a number that fits here.', data[n].text)));
      values = [absolute(data[0].text), absolute(data[1].text), number(2, 4294967295), time(3), time(4), time(5), time(6)];
    }
    lastTtl = ttl ?? lastTtl;
    records.push({ name: owner, ttl: ttl ?? defaultTtl ?? lastTtl, type, data: values, line });
  }
  for (const r of records) {
    if (r.type !== 'CNAME') continue;
    if (r.name === zone) fail(r.line, say('The top of the zone already has SOA and NS records, so it cannot have a `CNAME`.'));
    if (records.some((o) => o !== r && o.name === r.name)) fail(r.line, say('A name with a `CNAME` record can have no other records.'));
  }
  return {
    records,
    // The data of the records of one name and type, each as one text.
    get: (name, type) => records.filter((r) => r.name === name && r.type === type).map((r) => r.data.join(' ')),
  };
}
