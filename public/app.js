import { site } from './site.js';
import { stages, finalTest, PASS_MARK, QUIZ_LENGTH } from './stages.js';
import { draw, escapeHtml, isRight, judge, richText, shuffle } from './logic.js';
import { finalHtml, homeHtml, lessonHtml, optionHtml, optionsHtml, passed, pre, quickOptions } from './views.js';
import { editor } from './editor.js';
import { passMark, scoreKey } from './fuse.js';
import { base } from './lang.js';
import { say } from './say.js';

const main = document.getElementById('main');
const where = document.getElementById('where');

// Everything is kept in this browser only. The quizzes share one address, so each needs its own keys.
const own = site.url.endsWith('/yaml') ? '' : site.url.slice(site.url.lastIndexOf('/'));
const BEST = `yaml-quiz${own}`; // best score per stage
const MARKS = `yaml-quiz-marks${own}`; // last result per question, oldest first
const ATTEMPTS = `yaml-quiz-attempts${own}`; // unfinished and last attempts per stage
const TASKS = `yaml-quiz-tasks${own}`; // solved tasks
const DRAFTS = `yaml-quiz-drafts${own}`; // edited task files
const load = (key) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? {}; } catch { return {}; }
};
const save = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode: play without saving */ }
};
// Older versions kept only which questions were answered.
const OLD_SEEN = 'yaml-quiz-seen';
const old = Object.values(load(OLD_SEEN)).flat();
if (old.length) {
  save(MARKS, { ...Object.fromEntries(old.map((id) => [id, 'seen'])), ...load(MARKS) });
  localStorage.removeItem(OLD_SEEN);
}
const mark = (id, ok) => {
  const { [id]: _, ...rest } = load(MARKS);
  save(MARKS, { ...rest, [id]: ok ? 'right' : 'wrong' });
};
const missedIn = (questions) => { const marks = load(MARKS); return questions.filter((q) => marks[q.id] === 'wrong'); };
const everyQuestion = stages.flatMap((s) => s.questions);

const answerHtml = (q) => {
  const a = q.options ? q.options[0] : q.answers[0];
  if (!q.options) return `<code>${escapeHtml(a)}</code>`;
  return a.startsWith('code:') ? pre(a.slice(5), q.lang) : richText(a);
};

// Leads to the card that explains the answer, or to the whole lesson.
const cardLink = (q) => `<a href="${base}/${q.stage.id}/${q.card ? `#${q.card.id}` : ''}">${say('Read: {0}', richText(q.card ? q.card.title : q.stage.name))}</a>`;
const ISSUES = 'https://github.com/alex-lytvynenko-dev/dev-quizzes/issues/new';
const reportLink = (id, text) => {
  const body = `${text}\n\n${say('Where: {0}', `${site.name}, ${id}`)}\n\n${say('What is wrong?')}\n\n`;
  return `<a href="${escapeHtml(`${ISSUES}?${new URLSearchParams({ title: say('Mistake in {0}', id), body })}`)}" target="_blank" rel="noopener">${say('Report a mistake on GitHub')}</a>`;
};
const helpHtml = (q, ok) => `<p class="help">${ok ? '' : cardLink(q)} ${reportLink(q.id, q.q)}</p>`;

function show(html, { title, label } = {}) {
  if (title) document.title = `${title} | ${site.name}`;
  if (label) where.innerHTML = label;
  main.innerHTML = html;
  window.scrollTo(0, 0);
}

function home() {
  // The basics of an advanced quiz that are finished: their final test is passed, in this browser.
  const done = (site.basics ?? []).filter((b) => (load(scoreKey(b.id)).final ?? 0) >= passMark(b)).map((b) => b.id);
  main.innerHTML = homeHtml({ best: load(BEST), marks: load(MARKS), solved: load(TASKS), done });
  document.getElementById('reset')?.addEventListener('click', () => {
    if (confirm(say('Reset all your scores?'))) { [BEST, MARKS, ATTEMPTS, TASKS, DRAFTS].forEach((key) => save(key, {})); home(); }
  });
}

// Coming back with the Back button shows the page as it was left, so look at the scores again.
if (site.basics) addEventListener('pageshow', (e) => { if (e.persisted && main.querySelector('.fuse')) home(); });

// An attempt is stored as question ids plus one result for each answered question.
function openAttempt(stage) {
  const saved = load(ATTEMPTS)[stage.id];
  const questions = saved?.ids.map((id) => stage.questions.find((q) => q.id === id));
  return questions?.length && questions.every(Boolean) ? { questions, results: saved.ok } : null;
}
const saveAttempt = (stage, { questions, results }) =>
  save(ATTEMPTS, { ...load(ATTEMPTS), [stage.id]: { ids: questions.map((q) => q.id), ok: results } });

function newAttempt(stage) {
  if (stage.final) return { questions: shuffle(stage.stages.flatMap((s) => shuffle(s.questions).slice(0, stage.length / stage.stages.length))), results: [] };
  const questions = stage.practice
    ? shuffle(missedIn(stage.questions)).slice(0, QUIZ_LENGTH)
    : draw(stage.questions, load(MARKS), QUIZ_LENGTH);
  return { questions, results: [] };
}

function colour(box, q, options, given) {
  box.querySelectorAll('.option').forEach((el) => {
    el.disabled = true;
    const o = options[el.dataset.n];
    const state = isRight(q, o) ? 'right' : o === given ? 'wrong' : '';
    if (!state) return;
    el.classList.add(state);
    el.querySelector('b').textContent = state === 'right' ? '✓' : '✗';
  });
}

function quiz(stage, attempt = newAttempt(stage)) {
  const { questions, results } = attempt;
  if (!questions.length) return show(`<div class="narrow page"><h1>${say('No mistakes left')}</h1><p class="lead">${say('Questions you miss are collected here until you answer them correctly.')}</p><div class="row page-actions"><a class="btn main" href="${base}/">${say('All stages')}</a></div></div>`);
  if (results.length === questions.length) return result(stage, attempt);
  saveAttempt(stage, attempt);
  const i = results.length;
  const q = questions[i];
  const options = q.options && shuffle(q.options);
  show(`<div class="narrow page quiz">
    <div class="steps" role="img" aria-label="${say('Question {0} of {1}', i + 1, questions.length)}">${questions.map((_, n) => `<i class="${n < i ? (results[n] ? 'ok' : 'no') : n === i ? 'now' : ''}"></i>`).join('')}</div>
    <h1 tabindex="-1">${richText(q.q)}</h1>
    ${q.code ? pre(q.code, q.lang, 'question') : ''}
    ${options
      ? optionsHtml(options)
      : `<form class="fill" autocomplete="off"><label for="answer">${say('What belongs in the marked gap?')}</label><div class="row"><input id="answer" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done"><button class="btn main">${say('Check')}</button></div><p id="hint" role="status"></p><button type="button" class="link" id="skip">${say('Show me the answer')}</button></form>`}
    <div id="feedback" aria-live="polite"></div>
  </div>`, { label: `<span class="wide">${stage.name}, </span>${say('{0} of {1}', i + 1, questions.length)}` });
  main.querySelector('h1').focus({ preventScroll: true });

  const finish = (given) => {
    if (results.length > i) return;
    const ok = isRight(q, given);
    results.push(ok);
    mark(q.id, ok);
    saveAttempt(stage, attempt);
    main.querySelectorAll('.steps i')[i].className = ok ? 'ok' : 'no';
    main.querySelectorAll('.option, .fill input, .fill button').forEach((el) => { el.disabled = true; });
    const hint = document.getElementById('hint');
    if (hint) hint.textContent = '';
    if (options) colour(main, q, options, given);
    const last = results.length === questions.length;
    const reveal = !q.options && !ok ? say('The answer is {0}.', answerHtml(q)) : '';
    const box = document.getElementById('feedback');
    box.innerHTML = `<div class="verdict ${ok ? 'good' : 'bad'}"><strong>${ok ? say('Correct') : say('Not quite.')}</strong><p>${reveal} ${richText(q.why)}</p></div>${helpHtml(q, ok)}
      <button class="btn main" id="next">${last ? say('See my result') : say('Next question')}</button>`;
    const next = document.getElementById('next');
    next.addEventListener('click', () => quiz(stage, attempt));
    next.focus({ preventScroll: true });
    next.scrollIntoView({ block: 'nearest' });
  };

  main.querySelectorAll('.option').forEach((el) => el.addEventListener('click', () => finish(options[el.dataset.n])));
  let hinted = false;
  main.querySelector('.fill')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const value = main.querySelector('#answer').value;
    if (!value.trim()) return;
    if (!hinted && judge(q, value) === 'case') {
      hinted = true;
      document.getElementById('hint').textContent = say('Almost. Check the capital letters and try once more.');
      main.querySelector('#answer').focus();
      return;
    }
    finish(value);
  });
  document.getElementById('skip')?.addEventListener('click', () => finish(''));
}

function result(stage, { questions, results }) {
  const score = results.filter(Boolean).length;
  const missed = questions.filter((_, i) => !results[i]);
  const points = `${score}/${results.length}`;
  const actions = [];
  let title;
  let line;
  let share = '';
  let topics = '';
  if (stage.practice) {
    const left = missedIn(stage.questions).length;
    title = left ? say('Practice done') : say('No mistakes left');
    line = left ? (left === 1 ? say('One question is still open.') : say('{0} questions are still open.', left)) : say('You have answered every missed question correctly.');
    if (left) actions.push(`<button class="btn main" id="again">${say('Practice again')}</button>`);
  } else if (stage.final) {
    const best = load(BEST);
    save(BEST, { ...best, final: Math.max(score, best.final ?? 0) });
    const won = score >= stage.pass;
    title = won ? say('Final test passed') : say('Not there yet');
    line = won ? say('You know your way around {0} stages of the {1}. Well done!', stage.stages.length, site.name) : say('You need {0} to pass. The list shows where to read on.', stage.pass);
    topics = `<ul class="topics">${stage.stages.map((s) => {
      const own = questions.map((q, i) => [q, results[i]]).filter(([q]) => q.stage === s);
      const right = own.filter(([, ok]) => ok).length;
      return `<li><a href="${base}/${s.id}/">${s.name}</a><span class="steps" role="img" aria-label="${say('{0} of {1} right', right, own.length)}">${own.map((_, i) => `<i class="${i < right ? 'ok' : 'no'}"></i>`).join('')}</span><b>${right}/${own.length}</b></li>`;
    }).join('')}</ul>`;
    share = `${won ? say('I passed the final test of the {0} with {1}. Can you beat that?', site.name, points) : say('I took the final test of the {0} with {1}. Can you beat that?', site.name, points)} ${location.origin}${base}/final/`;
    actions.push(`<button class="btn ${won ? 'main' : ''}" id="copy">${say('Copy my result')}</button>`, `<button class="btn ${won ? '' : 'main'}" id="again">${say('Try again')}</button>`);
    if (missed.length) actions.push(`<a class="btn" href="${base}/mistakes/">${say('Practice my mistakes')}</a>`);
  } else {
    share = `${say('I scored {0} in "{1}" on the {2}.', points, stage.name, site.name)} ${location.origin}${base}/${stage.id}/`;
    const best = load(BEST);
    save(BEST, { ...best, [stage.id]: Math.max(score, best[stage.id] ?? 0) });
    const next = stages[stages.indexOf(stage) + 1];
    const won = passed(score);
    const marks = load(MARKS);
    title = won ? say('Stage passed') : say('Not there yet');
    line = (!won ? say('You need {0} to pass. Look at the answers below, then try again.', PASS_MARK)
      : !next ? (stage.optional ? say('You passed this optional stage. Well done!') : say('You passed the last stage. The final test is next.'))
        : next.optional ? say('You passed the last stage. The final test is next, and {0} is an optional extra.', next.name)
          : say('You passed {0}. Next up is {1}.', stage.name, next.name))
      + ` ${say('You have mastered {0} of the {1} questions in this stage.', stage.questions.filter((q) => marks[q.id] === 'right').length, stage.questions.length)}`;
    if (won && next && !next.optional) actions.push(`<a class="btn main" href="${base}/${next.id}/">${say('Go to {0}', next.name)}</a>`);
    else if (won) actions.push(`<a class="btn main" href="${base}/final/">${say('Go to the final test')}</a>`);
    actions.push(`<button class="btn ${won ? '' : 'main'}" id="again">${say('Try again')}</button>`);
    if (missed.length) actions.push(`<a class="btn" href="${base}/mistakes/">${say('Practice my mistakes')}</a>`);
    actions.push(`<a class="btn" href="${base}/${stage.id}/tasks/">${say('Hands-on tasks')}</a>`, `<button class="btn" id="copy">${say('Copy my result')}</button>`);
  }
  actions.push(`<a class="btn" href="${base}/">${say('All stages')}</a>`);
  show(`<div class="narrow page">
    <p class="total">${score}/${results.length}</p><h1>${title}</h1><p class="lead">${line}</p>${topics}
    <div class="row page-actions">${actions.join('')}</div>
    ${missed.length ? `<section class="review"><h2>${say('What you missed')}</h2>${missed.map((q) => `<article><h3>${richText(q.q)}</h3>${q.code ? pre(q.code, q.lang) : ''}<div class="verdict good"><strong>${say('Answer')}</strong>${answerHtml(q)}</div><p>${richText(q.why)}</p>${helpHtml(q)}</article>`).join('')}</section>` : ''}
  </div>`, { label: `<span class="wide">${stage.name}, </span>${say('result')}` });
  document.getElementById('again')?.addEventListener('click', () => quiz(stage));
  document.getElementById('copy')?.addEventListener('click', async (e) => {
    try { await navigator.clipboard.writeText(share); e.target.textContent = say('Copied'); } catch { e.target.textContent = say('Copying is blocked here'); }
  });
}

function lesson(stage, answered) {
  main.innerHTML = lessonHtml(stage, answered);
  main.querySelectorAll('.quick').forEach((el) => {
    const q = stage.questions.find((x) => x.id === el.dataset.q);
    const options = quickOptions(q);
    el.querySelectorAll('.option').forEach((button) => button.addEventListener('click', () => {
      const given = options[button.dataset.n];
      const ok = isRight(q, given);
      colour(el, q, options, given);
      el.querySelector('.report').innerHTML = `<div class="verdict ${ok ? 'good' : 'bad'}"><strong>${ok ? say('Correct') : say('Not quite.')}</strong><p>${richText(q.why)}</p></div>`;
    }));
  });
  // The cards were just drawn again, so a link to one of them needs a second look.
  if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}

async function tasks(stage) {
  const { checkTask } = await import('./check.js');
  const sql = stage.tasks.some((t) => t.kind === 'sql') ? await import('./sql.js') : null;
  const python = stage.tasks.some((t) => t.kind === 'python') ? await import('./python.js') : null;
  const js = stage.tasks.some((t) => t.kind === 'javascript');
  const code = python || js; // the file is a program, not a configuration
  const table = ({ columns, rows }) => `<div class="data"><table><thead><tr>${columns.map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr></thead><tbody>${
    rows.slice(0, 12).map((r) => `<tr>${r.map((v) => `<td>${v === null ? '<i>NULL</i>' : escapeHtml(String(v))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${
    rows.length > 12 ? `<p class="note">${say('{0} rows in total.', rows.length)}</p>` : ''}`;
  const data = (t) => (t.input ? pre(t.input, t.inputLang ?? 'json') : t.tables ? sql.sqlTables(t).map((d) => `<details class="tables" open><summary><code>${d.name}</code></summary>${table(d)}</details>`).join('') : '');
  const done = load(TASKS);
  const drafts = load(DRAFTS);
  show(`<div class="wrap page">
    <h1>${say('Hands-on: {0}', stage.name)}</h1><p class="lead">${say('Edit the file and check it. Everything runs in your browser, and your changes are kept there.')}${sql ? ` ${say('Your SQL runs in a real database, SQLite, which lacks some PostgreSQL features.')}` : ''}${python ? ` ${say('Your Python runs in your browser, in CPython 3.14. The first check downloads it, about 6 MB.')}` : ''}${stage.tasks.some((t) => t.kind === 'regex') ? ` ${say('Your pattern runs in your browser, as a JavaScript regular expression.')}` : ''}${js ? ` ${say('Your JavaScript runs in your browser, in a separate engine (QuickJS) that cannot reach this page. The first check loads it, about 1 MB.')}` : ''}</p>
    ${stage.tasks.map((t, i) => `<section class="task" data-i="${i}"><h2>${richText(t.title)} <span class="done"${done[t.id] ? '' : ' hidden'}>✓ ${say('solved')}</span></h2><p>${richText(t.text)}</p>${data(t)}
      <div class="editor"><textarea spellcheck="false" autocapitalize="off" autocorrect="off" aria-label="${escapeHtml(say('Your file for: {0}', t.title))}" rows="${Math.max(t.start.split('\n').length, t.solution.split('\n').length) + 1}">${escapeHtml(drafts[t.id] ?? t.start)}</textarea></div>
      <div class="row"><button class="btn main check">${say('Check')}</button><button class="btn solution">${say('Show a solution')}</button><button class="btn restart">${say('Start over')}</button></div>
      <div class="report" aria-live="polite"></div><p class="help">${reportLink(t.id, t.title)}</p></section>`).join('')}
    <div class="row page-actions"><a class="btn main" href="${base}/${stage.id}/quiz/">${say('Start {0} questions', QUIZ_LENGTH)}</a><a class="btn" href="${base}/${stage.id}/">${say('Read the recap')}</a><a class="btn" href="${base}/">${say('All stages')}</a></div>
  </div>`);
  if (stage.tasks.some((t) => t.kind === 'node')) main.querySelector('.lead').append(` ${say('Code is read, not run: the check looks at how it is built.')}`);
  if (stage.tasks.some((t) => t.kind === 'gql' || t.kind === 'sdl')) main.querySelector('.lead').append(` ${say('Your GraphQL is checked in your browser by graphql-js, the reference implementation.')}`);
  main.querySelectorAll('.task').forEach((el) => {
    const task = stage.tasks[el.dataset.i];
    const area = el.querySelector('textarea');
    const report = el.querySelector('.report');
    const keep = (text) => {
      const { [task.id]: _, ...rest } = load(DRAFTS);
      save(DRAFTS, text === task.start ? rest : { ...rest, [task.id]: text });
    };
    const { refresh } = editor(area, keep, python ? { step: '    ' } : undefined);
    // Python is loaded when somebody starts on a task, not when the page opens.
    let revealed = false;
    const solve = () => { save(TASKS, { ...load(TASKS), [task.id]: true }); el.querySelector('.done').hidden = false; };
    const solution = (intro) => `<p class="note">${intro}</p>${pre(task.solution, stage.lang)}`;
    const button = el.querySelector('.check');
    let runs = 0; // a click on another button makes a running check out of date
    button.addEventListener('click', async () => {
      const mine = ++runs;
      let result;
      if (code) {
        button.disabled = true;
        report.innerHTML = `<p class="note">${say('Running your code…')}</p>`;
      }
      try { result = await checkTask(task, area.value); } catch (e) { result = { error: e.message }; }
      button.disabled = false;
      if (mine !== runs) return;
      const { error, checks, output } = result;
      const missing = error || checks.some((c) => !c.ok);
      const unsure = !missing && checks.some((c) => c.ok === 'unsure');
      if (!missing && !unsure && !revealed) solve();
      const title = error ? (code ? say('This code does not work yet') : say('This file does not work yet')) : missing ? say('Not yet.') : unsure ? say('This may be right, but the check does not know this way to write it') : say('Solved');
      const sign = (ok) => (ok === 'unsure' ? ['maybe', '?'] : ok ? ['yes', '✓'] : ['no', '✗']);
      report.innerHTML = `<div class="verdict ${missing ? 'bad' : unsure ? 'open' : 'good'}"><strong>${title}</strong>${
        error ? `<p>${richText(error)}</p>` : `<ul>${checks.map((c) => `<li class="${sign(c.ok)[0]}">${sign(c.ok)[1]} ${richText(c.text)}</li>`).join('')}</ul>`}</div>${
        output ? `<p class="note">${code ? say('Your code printed:') : task.show ? say('The table now:') : say('Your result:')}</p>${typeof output === 'string' ? `<pre tabindex="0"><code>${escapeHtml(output)}</code></pre>` : table(output)}` : ''}${
        unsure ? `${solution(say('Compare it with this solution.'))}<div class="row"><button class="btn mine">${say('Mine does the same')}</button></div>` : ''}`;
      report.querySelector('.mine')?.addEventListener('click', (e) => { solve(); e.target.disabled = true; e.target.textContent = `✓ ${say('Counted as solved')}`; });
    });
    el.querySelector('.solution').addEventListener('click', () => { runs++; revealed = true; report.innerHTML = solution(say('One way to solve it:')); });
    el.querySelector('.restart').addEventListener('click', () => { runs++; revealed = false; area.value = task.start; keep(task.start); refresh(); report.innerHTML = ''; area.focus(); });
  });
}

document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches('input, textarea') || e.target.closest('dialog')) return;
  main.querySelector(`.quiz .option[data-n="${Number(e.key) - 1}"]:enabled`)?.click();
});

function route() {
  // Links from the first version of the site, such as #/helm/quiz.
  const legacy = location.hash.match(/^#\/([\w-]+)(\/quiz)?$/);
  if (legacy) {
    const target = Object.keys(site.moved ?? {}).find((url) => site.moved[url].includes(legacy[1]));
    if (target || stages.some((s) => s.id === legacy[1])) return location.replace(`${target ?? base}/${legacy[1]}${legacy[2] ?? ''}/`);
  }
  const [id, view] = location.pathname.slice(base.length).split('/').filter(Boolean);
  const stage = id === 'final' ? finalTest : id === 'mistakes' ? { id, name: say('My mistakes'), questions: everyQuestion, practice: true } : stages.find((s) => s.id === id);
  if (!id) return home();
  if (!stage) return;
  if (view === 'questions') return; // complete as built (questions.js)
  if (view === 'tasks') return tasks(stage);
  const attempt = openAttempt(stage);
  const answered = attempt?.results.length ?? 0;
  const open = answered < (attempt?.questions.length ?? 0);
  if (view === 'quiz' || stage.practice) {
    // A finished attempt is shown again after a reload, but a click on "Start" begins a new one.
    const returning = performance.getEntriesByType('navigation')[0]?.type !== 'navigate';
    quiz(stage, open || (attempt && returning) ? attempt : undefined);
  } else if (stage.final) main.innerHTML = finalHtml(open ? answered : 0);
  else lesson(stage, open ? answered : 0);
}
route();
window.addEventListener('hashchange', () => { if (location.hash.startsWith('#/')) route(); });
// Coming back with the browser's back button shows current scores.
window.addEventListener('pageshow', (e) => { if (e.persisted) route(); });
