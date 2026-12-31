// Reads the answers of the IP address tasks: one `name: value` on each line. The helpers read the
// values, so the checks do not care how an address or a mask is written.
import { say } from './say.js';

const fail = (line, reason) => { throw new Error(say('Line {0}: {1}', line, reason)); };

export function parseSheet(text) {
  const out = {};
  text.split('\n').forEach((raw, i) => {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) return;
    const m = line.match(/^([\w./-]+)\s*:(.*)$/);
    if (!m) fail(i + 1, say('Write each answer as `name: value`.'));
    const key = m[1].toLowerCase();
    if (Object.hasOwn(out, key)) fail(i + 1, say('This name appears twice.'));
    out[key] = m[2].trim().replace(/^(["'`])(.*)\1$/, '$2').trim();
  });
  return out;
}

// An IPv4 address as a number, or null. Leading zeros are refused: some programs read them as octal.
export function v4(text = '') {
  const parts = text.split('.');
  if (parts.length !== 4 || !parts.every((p) => /^(0|[1-9]\d{0,2})$/.test(p) && Number(p) <= 255)) return null;
  return parts.reduce((n, p) => n * 256 + Number(p), 0);
}
export const show4 = (n) => [24, 16, 8, 0].map((s) => Math.floor(n / 2 ** s) % 256).join('.');

export const size4 = (prefix) => 2 ** (32 - prefix);
export const maskOf = (prefix) => 2 ** 32 - size4(prefix);
export const networkOf = (address, prefix) => address - (address % size4(prefix));

// A mask written as `/26`, `26` or `255.255.255.192`, as a prefix length, or null.
export function prefixOf(text = '') {
  const short = text.match(/^\/?\s*(\d{1,2})$/);
  if (short) return Number(short[1]) <= 32 ? Number(short[1]) : null;
  const mask = v4(text);
  if (mask === null) return null;
  for (let p = 0; p <= 32; p++) if (maskOf(p) === mask) return p;
  return null;
}

// `10.0.0.0/8` or `10.0.0.0 255.0.0.0` as [address, prefix], or null.
export function cidr4(text = '') {
  const [a, b, ...rest] = text.split(/\s*\/\s*|\s+/);
  const address = v4(a);
  const prefix = b === undefined ? null : prefixOf(b);
  return rest.length || address === null || prefix === null ? null : [address, prefix];
}

// A range such as `10.0.0.1 - 10.0.0.6` or `10.0.0.1 to 10.0.0.6` as two numbers.
export const range4 = (text = '') => text.split(/\s*(?:-|–|—|\.\.\.?|\bto\b)\s*/).map(v4);

// A count such as `4094` or `4,094`.
export const count = (text = '') => (/^\d{1,3}([ ,.']?\d{3})*$/.test(text) ? Number(text.replace(/\D/g, '')) : null);

// 32 bits, with dots, spaces or nothing between the octets.
export function bits(text = '') {
  const groups = text.split(/[ .]+/);
  if (groups.length === 4 && groups.every((g) => /^[01]{8}$/.test(g))) return parseInt(groups.join(''), 2);
  return /^[01]{32}$/.test(text) ? parseInt(text, 2) : null;
}

// An IPv6 address as a BigInt, or null.
export function v6(text = '') {
  const halves = text.toLowerCase().split('::');
  if (halves.length > 2) return null;
  const [head, tail] = halves.map((h) => (h ? h.split(':') : []));
  const groups = tail ? [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail] : head;
  if (groups.length !== 8 || (tail && head.length + tail.length > 7) || !groups.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return null;
  return groups.reduce((n, g) => (n << 16n) | BigInt(`0x${g}`), 0n);
}
export const long6 = (n) => Array.from({ length: 8 }, (_, i) => ((n >> BigInt(112 - 16 * i)) & 0xffffn).toString(16).padStart(4, '0')).join(':');
// The recommended short form (RFC 5952): the first longest run of two or more zero groups is `::`.
export function short6(n) {
  const groups = long6(n).split(':').map((g) => g.replace(/^0+(?=.)/, ''));
  let best = [0, 1];
  for (let i = 0; i < 8; i++) {
    let j = i;
    while (groups[j] === '0') j++;
    if (j - i > best[1]) best = [i, j - i];
  }
  const [at, length] = best;
  return length < 2 ? groups.join(':') : `${groups.slice(0, at).join(':')}::${groups.slice(at + length).join(':')}`;
}
// `2001:db8::/32` as [address, prefix], or null.
export function cidr6(text = '') {
  const m = text.match(/^([^/\s]+)\s*\/\s*(\d{1,3})$/);
  const address = m ? v6(m[1]) : null;
  return address === null || Number(m[2]) > 128 ? null : [address, Number(m[2])];
}
