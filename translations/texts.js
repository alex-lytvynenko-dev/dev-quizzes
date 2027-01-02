// Lists every text that a translation has to cover, from the English build.
// `node translations/texts.js de` prints the texts that are missing in German as JSON.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { commentOf } from '../public/say.js';
import { joker, shownTopics, topics } from '../topics.js';
import { deck } from '../public/deck.js';

// Text that consists of code or numbers only stays as it is.
export const isProse = (text) => /[A-Za-z]{2,}/.test(text.replace(/`[^`]*`/g, ''));
const comments = (code, lang) => (code ?? '').split('\n').map((l) => l.match(commentOf(lang))?.[2]).filter((t) => t && isProse(t));

const calls = (file) => [...readFileSync(file, 'utf8').matchAll(/\bsay\('((?:\\.|[^'\\])*)'/g)].map((m) => JSON.parse(`"${m[1].replace(/\\'/g, "'").replace(/"/g, '\\"')}"`));
export const common = () => [...new Set([
  ...['build.js', ...readdirSync('public').filter((f) => f.endsWith('.js')).map((f) => `public/${f}`)].flatMap(calls),
  ...[...topics, joker].flatMap((t) => [t.title, t.name, ...(t.search ? [t.search] : [])]),
  ...joker.sections.flatMap((s) => [s.search, s.name]),
  // The names in the "Quizzes" menu, on the topics' cards and on the Hacking deck.
  ...shownTopics.flatMap((t) => t.quizzes.flatMap((q) => [q.menu, ...(q.card ? [q.card] : [])])),
  ...deck.map((c) => c.name),
])];
export const learn = () => [...new Set([
  ...['learn/page.html', 'learn/topic.html'].flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/\[\[(.+?)\]\]/g)].map((m) => m[1])),
  ...[...topics, joker].flatMap((t) => [t.description, t.about]),
  ...joker.sections.map((s) => s.description),
  ...shownTopics.flatMap((t) => t.quizzes.flatMap((q) => [q.title, q.text, q.alt])),
])];

// Pairs of an id and its texts, in reading order.
export async function content(name) {
  const { site } = await import(`../dist/${name}/site.js`);
  const { stages } = await import(`../dist/${name}/stages.js`);
  const entries = [['site', [site.name, site.description, site.title, site.seoTitle, site.seoDescription, site.intro, site.sample.code, ...site.parts.flatMap((p) => [p.name, p.summary])].filter(Boolean)]];
  for (const s of stages) {
    entries.push([s.id, [s.name, s.heading, s.summary, s.seoTitle, s.level].filter(Boolean)]);
    for (const l of s.lesson) entries.push([`card ${l.id}`, [l.title, l.text, ...comments(l.code, s.lang)]]);
    for (const q of s.questions) {
      const options = (q.options ?? []).flatMap((o) => (o.startsWith('code:') ? comments(o.slice(5), q.lang) : isProse(o) ? [o] : []));
      entries.push([q.id, [q.q, ...comments(q.code, q.lang), ...options, q.why]]);
    }
    for (const t of s.tasks) entries.push([t.id, [t.title, t.text, ...comments(t.start, s.lang), ...comments(t.solution, s.lang), ...t.checks.map((c) => c[0])]]);
  }
  return entries;
}

export async function missing(code) {
  const read = (f) => (existsSync(`translations/${code}/${f}.json`) ? JSON.parse(readFileSync(`translations/${code}/${f}.json`, 'utf8')) : {});
  const shared = read('common');
  const result = {};
  const lists = { common: common(), learn: learn() };
  for (const name of readdirSync('sites').filter((n) => !n.startsWith('.'))) {
    const { site } = await import(`../dist/${name}/site.js`);
    if (!site.englishOnly) lists[name] = (await content(name)).flatMap(([, texts]) => texts);
  }
  for (const [name, texts] of Object.entries(lists)) {
    const own = read(name);
    const open = [...new Set(texts)].filter((t) => !Object.hasOwn(own, t) && !Object.hasOwn(shared, t));
    if (open.length) result[name] = Object.fromEntries(open.map((t) => [t, '']));
  }
  return result;
}
if (process.argv[1]?.endsWith('texts.js')) console.log(JSON.stringify(await missing(process.argv[2]), null, 1));
