import { site } from './site.js';
import { say, sayCode, sayOption } from './say.js';

export const PASS_MARK = 8;
export const QUIZ_LENGTH = 10;

const slug = (title) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// A stage sets `ids` where another quiz already has its id, as question ids are unique across quizzes.
// Puts each stage together: lessons, hands-on tasks, its first ten questions and the pool.
export const stages = site.parts.flatMap((part) => part.stages);
for (const part of site.parts) for (const stage of part.stages) stage.optional = part.optional;
for (const stage of stages) {
  stage.lesson = site.lessons[stage.id];
  stage.tasks = site.tasks[stage.id];
  stage.questions.push(...(site.pool[stage.id] ?? []).map((q, i) => ({ id: `${stage.ids ?? stage.id}-${i + 1}`, ...q })));
  for (const q of stage.questions) Object.assign(q, { lang: stage.lang, stage });
  // cards.json says which questions belong to which lesson card.
  const byId = new Map(stage.questions.map((q) => [q.id, q]));
  for (const card of stage.lesson) {
    card.id = slug(card.title);
    card.questions = (site.cards[stage.id][card.title] ?? []).map((id) => byId.get(id));
    for (const q of card.questions) q.card = card;
  }
}

// Everything above works with the English texts, so ids and addresses are the same in each language.
export function translate(item, texts, codes = [], lang) {
  for (const key of texts) if (item[key]) item[key] = say(item[key]);
  for (const key of codes) if (item[key]) item[key] = sayCode(item[key], lang);
}
translate(site, ['name', 'description', 'title', 'seoTitle', 'seoDescription', 'intro']);
translate(site.sample, ['code']);
for (const part of site.parts) translate(part, ['name', 'summary']);
for (const stage of stages) {
  translate(stage, ['name', 'heading', 'summary', 'seoTitle', 'level']);
  for (const card of stage.lesson) translate(card, ['title', 'text'], ['code'], stage.lang);
  for (const q of stage.questions) {
    translate(q, ['q', 'why'], ['code'], q.lang);
    q.options = q.options?.map((o) => sayOption(o, q.lang));
  }
  for (const t of stage.tasks) {
    translate(t, ['title', 'text'], ['start', 'solution'], stage.lang);
    t.checks = t.checks.map(([label, test]) => [say(label), test]);
  }
}

// The final test takes the same number of questions from every stage that is not optional.
// A site with many stages sets its own length and pass mark in `finalTest`.
const tested = stages.filter((s) => !s.optional);
export const finalTest = {
  id: 'final', name: say('Final test'), final: true, stages: tested, length: 20, pass: 16,
  questions: tested.flatMap((s) => s.questions),
  ...site.finalTest,
};
