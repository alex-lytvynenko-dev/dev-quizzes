// The pages that are also written to disk by build.js, so search engines and link previews can read them.
import { site } from './site.js';
import { stages, finalTest, PASS_MARK, QUIZ_LENGTH } from './stages.js';
import { escapeHtml, highlight, richText } from './logic.js';
import { base, lang, root } from './lang.js';
import { say } from './say.js';
import { fuseHtml } from './fuse.js';
import { cardHtml } from './deck.js';

export const passed = (score) => score >= PASS_MARK;
export const pre = (code, lang, cls = '') => `<pre class="${cls}" tabindex="0"><code>${highlight(code, lang)}</code></pre>`;
export const optionHtml = (o) =>
  o.startsWith('code:') ? `<span class="snippet">${escapeHtml(o.slice(5))}</span>` : `<span>${richText(o)}</span>`;
export const optionsHtml = (options) => `<div class="options">${options.map((o, n) => `<button class="option" data-n="${n}"><b>${n + 1}</b>${optionHtml(o)}</button>`).join('')}</div>`;
const host = (url) => new URL(url).host.replace(/^www\./, '');

// `best` holds the best score per stage, `marks` the last result per question.
// `done` lists the basics of an advanced quiz that are finished (fuse.js).
export function homeHtml({ best = {}, marks = {}, solved = {}, done: basicsDone = [] } = {}) {
  const open = stages.filter((s) => !passed(best[s.id] ?? 0));
  const next = open.find((s) => !s.optional);
  const extra = !next && open[0];
  const finalScore = best.final;
  const finished = finalScore >= finalTest.pass;
  const started = [best, marks, solved].some((o) => Object.keys(o).length > 0);
  const missed = stages.flatMap((s) => s.questions).filter((q) => marks[q.id] === 'wrong').length;
  const stair = (s) => {
    const score = best[s.id];
    const cls = passed(score ?? 0) ? 'passed' : s === next ? 'next' : '';
    const mastered = s.questions.filter((q) => marks[q.id] === 'right').length;
    const done = s.tasks.filter((t) => solved[t.id]).length;
    const status = [
      score === undefined ? '' : `<b class="${passed(score) ? 'pass' : ''}">${passed(score) ? '✓ ' : ''}${score}/${QUIZ_LENGTH}</b>`,
      mastered ? `<small>${say('{0} of {1} mastered', mastered, s.questions.length)}</small>` : '',
      done ? `<small>${say('{0} of {1} tasks solved', done, s.tasks.length)}</small>` : '',
    ].join('');
    return `<li class="${cls}"><a href="${base}/${s.id}/"><div><h3>${s.name}</h3><p>${s.summary}</p></div>${status ? `<span class="score">${status}</span>` : ''}</a></li>`;
  };
  return `
    <section class="hero${site.basics ? ' hero-fuse' : ''}${site.deck ? ' hero-card' : ''}"><div class="wrap"><div>
      <h1>${site.title}</h1>
      <p>${`${say('Read a recap, then answer {0} questions, picked at random each time.', QUIZ_LENGTH)} ${site.intro}`.replace('。 ', '。')}</p>
      ${next ? `<a class="btn" href="${base}/${next.id}/">${started ? say('Continue with {0}', next.name) : say('Start with {0}', next.name)}</a>` : !finished ? `<p><strong>${say('You passed every stage. Ready for the final test?')}</strong></p><a class="btn" href="${base}/final/">${say('Go to the final test')}</a>`
        : `<strong>${extra ? say('You passed the quiz. Well done!') : say('You passed everything. Well done!')}</strong>`}
      ${extra && finished ? `<p><a class="btn" href="${base}/${extra.id}/">${say('Optional: {0}', extra.name)}</a></p>` : ''}
      ${missed ? `<a class="btn ghost" href="${base}/mistakes/">${say('Practice my mistakes')} (${missed})</a>` : ''}</div>
      ${site.basics || site.deck ? '<div class="side">' : ''}<pre aria-hidden="true"><code>${highlight(site.sample.code, site.sample.lang)}</code></pre>${site.basics ? `${fuseHtml(site.basics, basicsDone, say)}</div>` : ''}${site.deck ? `${cardHtml(site.deck, say)}</div>` : ''}
    </div></section>
    ${site.parts.map((p) => `<section class="part wrap"><h2>${p.name}</h2><p>${p.summary}</p><ol class="stairs">${p.stages.map(stair).join('')}</ol></section>`).join('')}
    <section class="part wrap"><h2>${finalTest.name}</h2><p>${finalTest.stages.length === stages.length ? say('{0} questions from all stages. You pass with {1}.', finalTest.length, finalTest.pass) : say('{0} questions from the first {2} stages. You pass with {1}.', finalTest.length, finalTest.pass, finalTest.stages.length)}</p>
      <div class="row"><a class="btn" href="${base}/final/">${finalScore === undefined ? say('Go to the final test') : `${finished ? `✓ ${say('Passed')}` : say('Try again')}, ${say('best result {0}', `${finalScore}/${finalTest.length}`)}`}</a></div></section>
    <footer class="wrap">${say('Answer {0} of {1} to pass a stage. A question counts as mastered while your last answer to it was right. There are {2} questions in total, and you can open any stage at any time. Scores stay in this browser.', PASS_MARK, QUIZ_LENGTH, stages.reduce((n, s) => n + s.questions.length, 0))} ${say('More quizzes are on {0}.', `<a href="https://keeplearning.dev${root}/">keeplearning.dev</a>`)}
      ${started ? `<button class="link" id="reset">${say('Reset my scores')}</button>` : ''}
      <p class="give"><strong>${say('Support this project')}</strong> <a class="support big" href="https://ko-fi.com/alexlytvynenko"><img src="/support.svg" width="48" height="48" alt=""><span>Ko-fi</span></a> <a class="support big" href="https://github.com/sponsors/alex-lytvynenko-dev"><img src="/sponsors.svg" width="48" height="48" alt=""><span>GitHub Sponsors</span></a></p></footer>`;
}

// A multiple choice question after every few cards, about one of the cards above it.
// The order of the options depends on the id, so the page looks the same each time.
const EVERY = 4;
function quickQuestion(lesson, end) {
  if (end % EVERY || lesson.length - end < 2) return null;
  return lesson.slice(end - EVERY, end).flatMap((c) => c.questions).find((q) => q.options && (q.code ?? '').split('\n').length < 9);
}
export function quickOptions(q) {
  const shift = [...q.id].reduce((n, c) => n + c.charCodeAt(0), 0) % q.options.length;
  return [...q.options.slice(shift), ...q.options.slice(0, shift)];
}
const quickHtml = (q) => `<section class="quick" data-q="${q.id}"><p class="label">${say('Quick question')}</p><h2>${richText(q.q)}</h2>${q.code ? pre(q.code, q.lang) : ''}${optionsHtml(quickOptions(q))}<div class="report" aria-live="polite"></div></section>`;

// `answered` is the number of questions already answered in an unfinished attempt.
export function lessonHtml(stage, answered = 0) {
  const start = `<a class="btn main" href="${base}/${stage.id}/quiz/">${answered ? say('Continue, {0} of {1} answered', answered, QUIZ_LENGTH) : say('Start {0} questions', QUIZ_LENGTH)}</a>`;
  const cards = stage.lesson.map((l, i) => {
    const quick = quickQuestion(stage.lesson, i + 1);
    return `<section class="lesson" id="${l.id}"><div><h2>${richText(l.title)}</h2><p>${richText(l.text)}</p><p class="more"><a href="${escapeHtml(l.link)}">${say('Read more on {0}', host(l.link))}</a></p></div>${pre(l.code, stage.lang)}</section>${quick ? quickHtml(quick) : ''}`;
  });
  return `<div class="wrap page">
    <h1>${stage.heading ?? stage.name}</h1><p class="lead">${stage.summary}</p>
    <div class="row page-actions">${start}<a class="btn" href="${base}/${stage.id}/tasks/">${say('Hands-on tasks')}</a></div>
    <details class="contents"><summary>${say('Contents: {0} examples', stage.lesson.length)}</summary><ol>${stage.lesson.map((l) => `<li><a href="#${l.id}">${richText(l.title)}</a></li>`).join('')}</ol></details>
    ${cards.join('')}
    <div class="row">${start}<a class="btn" href="${base}/${stage.id}/tasks/">${say('Hands-on tasks')}</a><a class="btn" href="${base}/">${say('All stages')}</a></div>
    <p class="note">${say('Questions are picked at random from {0}, so every attempt is different. Up to three that you missed before come back.', stage.questions.length)}${site.questionPages?.includes(stage.id) && lang === 'en' ? ` <a href="${base}/${stage.id}/questions/">Read all ${stage.questions.length} questions with answers</a>` : ''}</p>
  </div>`;
}

export function finalHtml(answered = 0) {
  const { length, pass, stages: from } = finalTest;
  return `<div class="narrow page">
    <h1>${site.name}: ${finalTest.name}</h1>
    <p class="lead">${say('{0} questions, {1} from each of these {2} stages. You pass with {3} right answers.', length, length / from.length, from.length, pass)}</p>
    <ul class="topics">${from.map((s) => `<li><a href="${base}/${s.id}/">${s.name}</a>: ${s.summary}</li>`).join('')}</ul>
    <div class="row page-actions"><a class="btn main" href="${base}/final/quiz/">${answered ? say('Continue, {0} of {1} answered', answered, length) : say('Start the final test')}</a><a class="btn" href="${base}/">${say('All stages')}</a></div>
    <p class="note">${say('The result shows how you did in each stage. You can take the test as often as you like.')}</p>
  </div>`;
}
