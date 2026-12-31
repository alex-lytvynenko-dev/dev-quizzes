import { dictionary } from './lang.js';

// Translates a text. {0}, {1} and so on stand for the values that follow.
export const say = (text, ...values) =>
  (Object.hasOwn(dictionary, text) ? dictionary[text] : text).replace(/\{(\d)\}/g, (all, n) => values[n] ?? all);

// Translates the comments of an example. The rest of it is the same in every language.
export const COMMENT = /((?:^|\s)#\s*)(\S.*?)(\s*)$/;
// In SQL, comments start with `--`.
const SQL_COMMENT = /((?:^|\s)--\s+)(\S.*?)(\s*)$/;
// Zone files start a comment with `;` and commands with `#`, but not inside quotes, as in a DMARC record.
const DNS_COMMENT = /^((?:"(?:\\.|[^"\\])*"|[^"])*?(?:^|\s)[#;]\s+)(\S.*?)(\s*)$/;
// The regex examples are JavaScript, Python and shell, and JavaScript comments read the same way.
const REGEX_COMMENT = /((?:^|\s)(?:#|\/\/)\s+)(\S.*?)(\s*)$/;
export const commentOf = (lang) => ({ sql: SQL_COMMENT, dns: DNS_COMMENT, regex: REGEX_COMMENT, js: REGEX_COMMENT, graphql: REGEX_COMMENT })[lang] ?? COMMENT;
export const sayCode = (code, lang) => code?.split('\n').map((line) =>
  line.replace(commentOf(lang), (all, before, text, after) => (Object.hasOwn(dictionary, text) ? before + dictionary[text] + after : all))).join('\n');
export const sayOption = (o, lang) => (o.startsWith('code:') ? `code:${sayCode(o.slice(5), lang)}` : say(o));
