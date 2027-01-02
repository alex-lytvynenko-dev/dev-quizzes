// Puts keeplearning.dev together in dist/: the start page from learn/ at the top, and each quiz
// in its own folder, made of the shared app from public/ and its content from sites/.
import { existsSync, statSync, cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { escapeHtml } from './public/logic.js';
import { background, shapes, suits } from './background.js';
import { alternates, base, languageMenu, languages, ogLocales, tagOf } from './languages.js';
import { questionPage } from './questions.js';
import { joker, shownTopics } from './topics.js';
import { backSvg, cardSvg, deck, deckHtml, hackingChip } from './hacking.js';
import { breadcrumbs, jsonLd, lastChange, learningResource, organization, sitemap, website } from './seo.js';

// Lessons are Markdown: a heading, one paragraph, an example and a link for each card.
const readLesson = (file) => readFileSync(file, 'utf8').split(/^## /m).slice(1).map((card) => {
  const m = card.match(/^(.+)\n\n(.+)\n\n```\w*\n([\s\S]*?)\n```\n\n\[Read more\]\((https:\S+)\)\s*$/);
  if (!m) throw new Error(`${file}: cannot read the card "${card.split('\n')[0]}"`);
  return { title: m[1], text: m[2], code: m[3], link: m[4] };
});

// translations/<language>/ holds a dictionary for each site, plus common.json for all of them.
const dictionary = (code, name) => (code === 'en' ? {} : Object.assign({}, ...['common', name].map((f) => `translations/${code}/${f}.json`)
  .filter((f) => !translating.includes(name) || existsSync(f)).map((f) => JSON.parse(readFileSync(f, 'utf8')))));
const template = readFileSync('page.html', 'utf8');
// TRANSLATE=recon,eks builds these English-only quizzes as translated ones, so that a translation can be
// checked before `englishOnly` is taken out of site.js (translations/batch.js).
const translating = (process.env.TRANSLATE ?? '').split(',').filter(Boolean);

// The end of the titles of listed pages. A title that it would make longer than search engines show
// goes without it.
const SITE = 'keeplearning.dev';
const withSite = (title) => (title.length > 65 ? title.slice(0, -` | ${SITE}`.length) : title);

// The subtopic that a quiz is in, if its topic has them.
const sectionOf = (topic, name) => topic.sections?.find((s) => s.quizzes.some((q) => q.id === name));

// The way from the start page to a quiz, in its header: the topic, and the subtopic.
const upLinks = (topic, section, code, say) => [[`${base(code)}/${topic.id}/`, say(topic.title)], ...(section ? [[`${base(code)}/${topic.id}/${section.id}/`, say(section.name)]] : [])]
  .map(([href, text]) => `<a class="up" href="${href}">${escapeHtml(text)}</a>&nbsp;<span aria-hidden="true">/</span> `).join('');

// A casino chip, our own drawing: eight marks on the rim, and the name in the middle. A long name
// runs around a circle inside, centred on the top, with a smaller ring in the middle.
const casinoChip = (name, color = '#a3142a', key = name) => {
  const ring = (r) => `<circle r="${r}" fill="none" stroke="${color}" stroke-width="2.5" stroke-dasharray="5 7.46"/>`;
  const label = (more, text) => `<text ${more} text-anchor="middle" font-weight="800" fill="#17150f">${text}</text>`;
  const id = `arc-${key}`;
  const middle = name.length > 4
    // The path starts at the bottom and goes clockwise, so halfway along it is the top.
    ? `${ring(23)}<path id="${id}" d="M0 38A38 38 0 1 1 0-38A38 38 0 1 1 0 38" fill="none"/>${label('font-size="22"', `<textPath href="#${id}" startOffset="50%" textLength="164" lengthAdjust="spacingAndGlyphs">${escapeHtml(name)}</textPath>`)}`
    : `${ring(51)}${label('y="14" font-size="40"', escapeHtml(name))}`;
  return `<svg viewBox="-100 -100 200 200" aria-hidden="true"><circle r="98" fill="${color}"/><circle r="85" fill="none" stroke="#fbf7ec" stroke-width="26" stroke-dasharray="30 36.76" stroke-dashoffset="15"/><circle r="70" fill="${color}" stroke="#ffd12e" stroke-width="4"/><circle r="59" fill="#fbf7ec"/>${middle}</svg>`;
};

// The "Quizzes" menu in a quiz's header: the other quizzes under their topics.
const quizMenu = (current, code, say) => {
  const items = (quizzes) => quizzes.filter((q) => q.id !== current)
    .map((q) => `<li><a href="https://keeplearning.dev/${q.id}${base(code)}/">${escapeHtml(say(q.menu))}</a></li>`);
  const groups = shownTopics.map((t) => {
    // A topic with subtopics lists each one, with its quizzes under it.
    const links = t.sections?.map((s) => {
      const own = items(s.quizzes);
      return `<li><a href="https://keeplearning.dev${base(code)}/${t.id}/${s.id}/">${escapeHtml(say(s.name))}</a>${own.length ? `<ul>${own.join('')}</ul>` : ''}</li>`;
    }) ?? items(t.quizzes);
    // A topic with one quiz has nothing to list on that quiz's own pages.
    return `<li class="topic"><a class="heading" href="https://keeplearning.dev${base(code)}/${t.id}/"><strong>${escapeHtml(say(t.title))}</strong><small>${escapeHtml(say(t.name))}</small></a>${links.length ? `<ul>${links.join('')}</ul>` : ''}</li>`;
  });
  return `<details class="quizzes"><summary>${escapeHtml(say('Quizzes'))}</summary><ul>${groups.join('')}</ul></details>`;
};

// The chip, the contactless mark and a suit where a card has its maker's logo. All our own drawing.
// The topics take the four suits in turn, so a new topic gets its own without extra work.
// A fool's cap with its bells, our own drawing.
const cap = '<path d="M-28 22C-28 0-34-10-44 6C-44-30-12-30-3 22Z" fill="#ffd12e"/><path d="M28 22C28 0 34-10 44 6C44-30 12-30 3 22Z" fill="#ffd12e"/><path d="M-15 22C-14-8-7-26 0-37C7-26 14-8 15 22Z" fill="#fbf7ec"/><path d="M-30 22H30V38Q0 32-30 38Z" fill="#fbf7ec"/><circle cx="-43" cy="9" r="7" fill="#fbf7ec"/><circle cx="43" cy="9" r="7" fill="#fbf7ec"/><circle cx="0" cy="-40" r="7" fill="#ffd12e"/>';
const cardTop = (suit) => `<span class="cardtop" aria-hidden="true"><svg class="chip" viewBox="0 0 46 36"><rect width="46" height="36" rx="6" fill="#e8d9a0"/><path d="M0 12H15M0 24H15M31 12H46M31 24H46M15 0V36M31 0V36M15 18H31" fill="none" stroke="#8a7530" stroke-width="1.4"/></svg><svg class="wave" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 8.5q3 3.500 0 7M10 6q5 6 0 12M15 3.500q7 8.500 0 17"/></svg><svg class="mark mark-${suit}" viewBox="-50 -50 100 100" fill="currentColor">${suit === 'joker' ? cap : `<path d="${suits[suit]}"/>`}</svg></span>`;

// A card for each topic on the start page, leading to the topic's page. The quizzes named on it lead to
// the quizzes. Links cannot be nested, so the title's link is stretched over the rest of the card.
const topicCards = (code, say) => {
  const text = (t) => escapeHtml(say(t));
  const card = (t, suit, chips) => `        <div class="site tile">
          <div class="panel panel-${t.id}">
            ${cardTop(suit)}
            <h2><a class="cover" href="${base(code)}/${t.id}/">${text(t.title)}</a></h2>
            <p>${text(t.name)}</p>
            ${chips}
          </div>
        </div>
`;
  const chips = (t) => `<div class="chips">${t.quizzes.map((q) => `<a href="/${q.id}${base(code)}/">${text(q.card ?? q.menu)}</a>`).join(' ')}</div>`;
  return `<div class="sites">
${shownTopics.filter((t) => t !== joker).map((t, i) => card(t, Object.keys(suits)[i % 4], chips(t))).join('')}${card(joker, 'joker', '<div class="chips" aria-hidden="true"><span>???</span></div>')}      </div>`;
};

// The cards on a topic's page, in a good order to take the quizzes in.
const quizCards = (quizzes, code, say) => {
  const text = (t) => escapeHtml(say(t));
  return `<div class="sites">
${quizzes.map((q) => `        <a class="site quiz" href="/${q.id}${base(code)}/">
          <img src="${base(code)}/thumbnails/${q.id}.webp" width="1800" height="860" alt="${text(q.alt)}">
          <div class="caption">
            <h2>${text(q.title)}</h2>
            <p>${text(q.text)}${code !== 'en' && englishOnly.has(q.id) ? ` <strong>${text('This quiz is available only in English.')}</strong>` : ''}</p>
          </div>
        </a>
`).join('')}      </div>`;
};
// The link in every footer and the box that it opens (public/feedback.js sends what is written there).
const ADDRESS = 'feedback@keeplearning.dev';
const mail = `<a href="mailto:${ADDRESS}">${ADDRESS}</a>`;
const feedback = (say) => {
  // The texts are written as say('…') so that translations/texts.js finds them.
  return {
    link: `<a class="feedback-open" href="mailto:${ADDRESS}">${escapeHtml(say('Feedback'))}</a>`,
    box: `<dialog id="feedback" aria-labelledby="feedback-title"><form>
  <h2 id="feedback-title">${escapeHtml(say('Feedback'))}</h2>
  <label for="feedback-message">${escapeHtml(say('Your message'))}</label>
  <textarea id="feedback-message" name="message" rows="6" maxlength="4000" required></textarea>
  <label for="feedback-email">${escapeHtml(say('Your email address, if you want a reply (optional)'))}</label>
  <input id="feedback-email" name="email" type="email" maxlength="254" autocomplete="email">
  <input class="trap" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
  <p class="note">${escapeHtml(say('Your message is sent by email to the author of this site. You can also write to {0}.')).replace('{0}', mail)}</p>
  <div aria-live="polite">
    <p data-status="sent" hidden>${escapeHtml(say('Thank you. Your message is sent.'))}</p>
    <p data-status="wait" hidden>${escapeHtml(say('Too many messages. Please try again in a minute.'))}</p>
    <p data-status="failed" hidden>${escapeHtml(say('The message could not be sent. Please write to {0}.')).replace('{0}', mail)}</p>
  </div>
  <p class="actions"><button type="submit">${escapeHtml(say('Send'))}</button> <button type="button" class="feedback-close">${escapeHtml(say('Close'))}</button></p>
</form></dialog>`,
  };
};
rmSync('dist', { recursive: true, force: true });

// Quizzes that are written in English only (`englishOnly` in their site.js), filled in as they are built.
const englishOnly = new Set();

// What such a quiz shows in the other languages: a page that says so, in that language.
function buildNotice(name, code, site) {
  const dir = `dist/${name}${base(code)}`;
  const say = (text) => dictionary(code, 'learn')[text] ?? text;
  const topic = shownTopics.find((t) => t.quizzes.some((q) => q.id === name));
  const section = sectionOf(topic, name);
  const back = section ? [`${base(code)}/${topic.id}/${section.id}/`, say(section.name)] : [`${base(code)}/${topic.id}/`, say(topic.title)];
  const contact = feedback(say);
  const title = `${site.name} | ${site.name}`;
  const values = {
    class: name, name: site.name, color: site.color, title, description: say('This quiz is available only in English.'), lang: tagOf(code),
    url: `${site.url}${base(code)}/`, site: `/${name}`, image: `${site.url}/preview.png`,
    prefix: `/${name}${base(code)}`, hub: `${base(code)}/`, robots: 'noindex', noscript: '',
  };
  const content = `<div class="narrow page"><h1 lang="en">${escapeHtml(site.name)}</h1><p class="lead">${escapeHtml(say('This quiz is available only in English.'))}</p><div class="row page-actions"><a class="btn main" href="/${name}/" hreflang="en">${escapeHtml(say('Open the quiz in English'))}</a><a class="btn" href="${back[0]}">${escapeHtml(back[1])}</a></div></div>`;
  const html = template
    .replace(/\{\{(\w+)\}\}/g, (_, key) => escapeHtml(values[key]))
    // Nothing on this page needs the quiz.
    .replace(/<script type="module"[^>]*><\/script>\n/, '')
    .replace(/<noscript>.*?<\/noscript>/, '')
    .replace('<!-- alternates -->\n', '')
    .replace('<!-- locales -->', () => ogLocales(code).split('\n')[0])
    .replace('<!-- data -->\n', '')
    .replace('<!-- topic -->', () => upLinks(topic, section, code, say))
    .replace('<!-- quizzes -->', () => quizMenu(name, code, say))
    .replace('<!-- menu -->', () => languageMenu(code, '/', say('Language'), `/${name}`))
    .replace('<!-- content -->', () => content)
    .replace('<!-- feedback -->', () => contact.link)
    .replace('<!-- feedback box -->', () => contact.box);
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/index.html`, html);
}

async function buildSite(name, code) {
  const root = `dist/${name}`;
  const dir = `${root}${base(code)}`;
  cpSync('public', dir, { recursive: true });
  cpSync(`sites/${name}`, dir, { recursive: true });
  // The path in front of every page of this quiz in this language.
  const prefix = `/${name}${base(code)}`;
  if (code !== 'en') {
    // One copy of these at the top is enough.
    for (const f of ['icon.svg', 'style.css', 'language.js', 'feedback.js', 'preview.png']) rmSync(`${dir}/${f}`, { force: true });
    // The quiz's translated pictures.
    if (!translating.includes(name) || existsSync(`translations/${code}/${name}`)) cpSync(`translations/${code}/${name}`, dir, { recursive: true });
  }
  rmSync(`${dir}/_headers`, { force: true }); // only the one at the top of dist/ counts
  writeFileSync(`${dir}/lang.js`, `export const lang = '${code}';\nexport const root = '${base(code)}';\nexport const base = '${prefix}';\nexport const dictionary = ${JSON.stringify(dictionary(code, name))};\n`);
  const lessons = Object.fromEntries(readdirSync(`sites/${name}/lessons`).map((f) => [f.replace('.md', ''), readLesson(`sites/${name}/lessons/${f}`)]));
  rmSync(`${dir}/lessons`, { recursive: true });
  writeFileSync(`${dir}/lessons.js`, `export const lessons = ${JSON.stringify(lessons)};\nexport const cards = ${readFileSync(`sites/${name}/cards.json`, 'utf8')};\n`);
  rmSync(`${dir}/cards.json`);
  mkdirSync(`${dir}/vendor`);
  cpSync('node_modules/js-yaml/dist/js-yaml.mjs', `${dir}/vendor/js-yaml.mjs`);
  cpSync('node_modules/js-yaml/LICENSE', `${dir}/vendor/js-yaml-LICENSE.txt`);

  // The reader of JavaScript for the Node.js tasks.
  if (name === 'nodejs') {
    cpSync('node_modules/acorn/dist/acorn.mjs', `${dir}/vendor/acorn.mjs`);
    cpSync('node_modules/acorn/LICENSE', `${dir}/vendor/acorn-LICENSE.txt`);
  }

  // graphql-js for the tasks of the GraphQL quiz: its ES modules, without the development build.
  if (name === 'graphql') {
    cpSync('node_modules/graphql', `${dir}/vendor/graphql`, { recursive: true, filter: (f) => !f.includes('__dev__') && (statSync(f).isDirectory() || f.endsWith('.mjs') || f.endsWith('LICENSE')) });
  }

  // The database for the SQL tasks, only for the quiz that has them.
  if (name === 'sql' || name === 'detection') {
    // Made into a module; `require` is what it uses when the tests run it in Node.
    writeFileSync(`${dir}/vendor/sql-wasm.js`, `const require = globalThis.process?.getBuiltinModule;\nconst __dirname = '';\nlet module;\n${readFileSync('node_modules/sql.js/dist/sql-wasm.js', 'utf8')}\nexport default initSqlJs;\n`);
    cpSync('node_modules/sql.js/dist/sql-wasm.wasm', `${dir}/vendor/sql-wasm.wasm`);
    cpSync('node_modules/sql.js/LICENSE', `${dir}/vendor/sql-js-LICENSE.txt`);
  }

  // The JavaScript engine for the tasks of the JavaScript and GraphQL quizzes (QuickJS as plain JavaScript): one copy for
  // each language, because the worker imports it from beside itself.
  if (name === 'javascript' || name === 'graphql') {
    const core = 'node_modules/quickjs-emscripten-core';
    mkdirSync(`${dir}/vendor/quickjs`);
    for (const f of readdirSync(`${core}/dist`).filter((f) => f.endsWith('.mjs'))) {
      writeFileSync(`${dir}/vendor/quickjs/${f === 'index.mjs' ? 'core.mjs' : f}`, readFileSync(`${core}/dist/${f}`, 'utf8').replaceAll('"@jitl/quickjs-ffi-types"', '"./ffi-types.mjs"'));
    }
    cpSync('node_modules/@jitl/quickjs-ffi-types/dist/index.mjs', `${dir}/vendor/quickjs/ffi-types.mjs`);
    cpSync('node_modules/@jitl/quickjs-asmjs-mjs-release-sync/dist/index.mjs', `${dir}/vendor/quickjs/variant.mjs`);
    // The licenses of the binding and of the engine inside it, both MIT.
    writeFileSync(`${dir}/vendor/quickjs/LICENSE.txt`, `${readFileSync(`${core}/LICENSE`, 'utf8')}\nQuickJS copyright (c) 2017-2021 Fabrice Bellard and Charlie Gordon, under the same MIT license.\n`);
  }

  // Python for the tasks of the Python quiz: one copy for all languages, loaded by python-worker.js.
  if (name === 'python' && code === 'en') {
    for (const f of ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json']) {
      cpSync(`node_modules/pyodide/${f}`, `${dir}/vendor/pyodide/${f}`);
    }
    cpSync('public/vendor-pyodide-LICENSE.txt', `${dir}/vendor/pyodide/LICENSE.txt`);
  }
  rmSync(`${dir}/vendor-pyodide-LICENSE.txt`);

  if (translating.includes(name)) writeFileSync(`${dir}/site.js`, readFileSync(`${dir}/site.js`, 'utf8').replace(/^ *englishOnly: true,\n/m, ''));
  const { site } = await import(`./${dir}/site.js`);
  const { stages, finalTest } = await import(`./${dir}/stages.js`);
  const { homeHtml, lessonHtml, finalHtml, quickOptions } = await import(`./${dir}/views.js`);
  const { say } = await import(`./${dir}/say.js`);
  const total = stages.reduce((n, s) => n + s.questions.length, 0);
  // The topic of this quiz, for the path in the header and in the breadcrumbs.
  const topic = shownTopics.find((t) => t.quizzes.some((q) => q.id === name));
  const topicPath = `${base(code)}/${topic.id}/`;
  const section = sectionOf(topic, name);
  const trail = [[say(topic.search ?? topic.name), `https://keeplearning.dev${topicPath}`], ...(section ? [[say(section.name), `https://keeplearning.dev${topicPath}${section.id}/`]] : [])];

  const contact = feedback(say);
  const write = (path, { title, description, content = '', index = false, data, onlyFrom }) => {
    // The page that the other languages lead to, if this one is in one language only.
    const other = site.englishOnly ? '/' : onlyFrom;
    const values = {
      class: site.deck ? `${name} deck-quiz` : name, name: site.name, color: site.color, title, description, lang: tagOf(code),
      url: `${site.url}${base(code)}${path}`, site: `/${name}`, image: `${site.url}${base(code)}/preview.png`,
      prefix, hub: `${base(code)}/`, robots: index ? 'index, follow' : 'noindex', noscript: say('The quiz needs JavaScript.'),
    };
    const html = template
      .replace(/\{\{(\w+)\}\}/g, (_, key) => escapeHtml(values[key]))
      // The pages with all questions are plain text and work without JavaScript.
      .replace(/<noscript>.*?<\/noscript>/, (notice) => (onlyFrom ? '' : notice))
      .replace('<!-- alternates -->\n', () => (other ? '' : `${alternates(site.url, path)}\n`))
      .replace('<!-- locales -->', () => (other ? ogLocales(code).split('\n')[0] : ogLocales(code)))
      .replace('<!-- data -->\n', () => (data ? `${jsonLd([organization, ...data])}\n` : ''))
      .replace('<!-- topic -->', () => upLinks(topic, section, code, say))
      .replace('<!-- quizzes -->', () => quizMenu(name, code, say))
      // A page in one language only sends readers of the others to the page it came from.
      .replace('<!-- menu -->', () => languageMenu(code, other ?? path, say('Language'), `/${name}`)
        .replace(`href="${prefix}${other}" hreflang="${tagOf(code)}"`, `href="${prefix}${path}" hreflang="${tagOf(code)}"`))
      .replace('<!-- content -->', () => content)
      .replace('<!-- feedback -->', () => contact.link)
      .replace('<!-- feedback box -->', () => contact.box);
    mkdirSync(`${dir}${path}`, { recursive: true });
    writeFileSync(`${dir}${path}index.html`, html);
  };

  const page = (title) => `${title} | ${site.name}`;
  // Titles of the pages that search engines list.
  const listed = (title) => withSite(`${title} | ${SITE}`);
  const home = `${site.url}${base(code)}/`;
  const lesson = (path, name, description, level) => {
    const url = `${site.url}${base(code)}${path}`;
    return [learningResource({ url, name, description, lang: tagOf(code), level }), breadcrumbs([...trail, [site.name, home], [name, url]])];
  };
  const description = site.seoDescription ? say(site.seoDescription, total) : `${site.description} ${say('Hands-on tasks and {0} questions, no account.', total)}`.replace('。 ', '。');
  write('/', { title: listed(site.seoTitle ?? site.name), description, content: homeHtml(), index: true, data: [website({ url: home, name: site.name, lang: tagOf(code) })] });
  for (const s of stages) {
    const text = `${s.summary}. ${say('A recap with {0} examples and a quiz with {1} questions.', s.lesson.length, s.questions.length)}`;
    write(`/${s.id}/`, {
      title: listed(s.seoTitle ?? `${site.name}: ${s.name}`),
      description: text, content: lessonHtml(s), index: true, data: lesson(`/${s.id}/`, s.name, text, s.level),
    });
    write(`/${s.id}/quiz/`, { title: page(say('Quiz: {0}', s.name)), description: say('Ten random questions about {0}.', s.name) });
    write(`/${s.id}/tasks/`, { title: page(say('Hands-on: {0}', s.name)), description: say('Short tasks about {0}, checked in the browser.', s.name) });
  }
  const withQuestions = [];
  for (const s of site.questionPages && code === 'en' ? stages : []) {
    const found = questionPage(name, s, prefix, quickOptions);
    if (!found) continue;
    const path = `/${s.id}/questions/`;
    write(path, { ...found, title: listed(found.title), index: true, onlyFrom: `/${s.id}/`,
      data: [{ ...learningResource({ url: `${site.url}${path}`, name: found.title, description: found.description, lang: tagOf(code), level: s.level }), learningResourceType: 'questions and answers' }, breadcrumbs([...trail, [site.name, home], [s.name, `${site.url}/${s.id}/`], [found.title, `${site.url}${path}`]])] });
    withQuestions.push(path);
  }
  const final = say('The final test of the {0}: {1} questions from {2} stages. Can you answer {3} of them?', site.name, finalTest.length, finalTest.stages.length, finalTest.pass);
  write('/final/', { title: listed(say('{0}: final test', site.name)), description: final, content: finalHtml(), index: true, data: lesson('/final/', finalTest.name, final, finalTest.stages.at(-1).level) });
  write('/final/quiz/', { title: page(finalTest.name), description: say('Questions from every stage.') });
  write('/mistakes/', { title: page(say('My mistakes')), description: say('Practice the questions you missed.') });
  const missing = `<div class="narrow page"><h1>${say('This page does not exist')}</h1><div class="row page-actions"><a class="btn main" href="${prefix}/">${say('All stages')}</a></div></div>`;
  write('/404/', { title: page(say('Not found')), description: say('This page does not exist'), content: missing });
  // There is no page to switch to, so the menu leads home.
  writeFileSync(`${dir}/404.html`, readFileSync(`${dir}/404/index.html`, 'utf8').replaceAll('/404/', '/'));
  rmSync(`${dir}/404`, { recursive: true });
  // Each page with the files that it is made from, for the dates in the sitemap.
  const from = `sites/${name}`;
  const stageFiles = readdirSync(from).filter((f) => f.startsWith('stages-')).map((f) => `${from}/${f}`);
  return {
    site,
    url: site.url,
    pages: [['/', [from]], ...stages.map((s) => [`/${s.id}/`, [`${from}/lessons/${s.id}.md`, ...stageFiles]]), ['/final/', stageFiles]],
    questions: withQuestions.map((path) => [path, [...stageFiles, `${from}/pool`]]),
  };
}

const sitemaps = [];
const turned = {}; // the Hacking cards that have a quiz, with its address
for (const name of readdirSync('sites').filter((n) => !n.startsWith('.'))) {
  let result;
  let questions = []; // only English has these pages
  for (const { code } of languages) {
    if (englishOnly.has(name)) { buildNotice(name, code, result.site); continue; }
    result = await buildSite(name, code);
    if (code === 'en') questions = result.questions;
    if (result.site.englishOnly) englishOnly.add(name);
  }
  if (result.site.deck) turned[result.site.deck] = name;
  const dated = result.pages.map(([path, files]) => [path, (code) => lastChange(code === 'en' ? files : [...files, `translations/${code}/${name}.json`])]);
  const english = questions.map(([path, files]) => [path, lastChange(files)]);
  if (englishOnly.has(name)) english.unshift(...dated.map(([path, lastmod]) => [path, lastmod('en')]));
  writeFileSync(`dist/${name}/sitemap.xml`, sitemap(result.url, englishOnly.has(name) ? [] : dated, english));
  sitemaps.push(`${result.url}/sitemap.xml`);
}

// The cards of the Hacking deck, face up and face down.
mkdirSync('dist/cards/hacking', { recursive: true });
for (const { key } of deck) {
  writeFileSync(`dist/cards/hacking/${key}.svg`, cardSvg(key));
  writeFileSync(`dist/cards/hacking/back-${key}.svg`, backSvg(key));
}

// The start page, keeplearning.dev. [[Text]] in its pages is translated.
const start = 'https://keeplearning.dev';
cpSync('learn', 'dist', { recursive: true });
rmSync('dist/page.html');
cpSync('public/language.js', 'dist/language.js');
cpSync('public/feedback.js', 'dist/feedback.js');
cpSync('public/_headers', 'dist/_headers');
// The start page takes the theme, the background and the language menu from the quizzes' styles.
const shared = readFileSync('public/style.css', 'utf8').match(/\/\* Theme:[\s\S]*?\/\* Language menu \*\/[\s\S]*?\n\n/)[0];
// The security header blocks style attributes, so each topic's color is a rule here.
const topicColors = [...shownTopics, joker].map((t) => `.panel-${t.id} { background: ${t.color}; }\n`).join('');
const boxStyle = readFileSync('public/style.css', 'utf8').match(/\/\* Feedback \*\/[\s\S]*?\n\n/)[0];
writeFileSync('dist/home.css', readFileSync('learn/home.css', 'utf8') + topicColors + shared + boxStyle);
mkdirSync('dist/bg');
for (const shape of Object.keys(shapes)) {
  for (const theme of ['light', 'dark']) writeFileSync(`dist/bg/${shape}-${theme}.svg`, background(shape, theme));
}
const startPage = readFileSync('learn/page.html', 'utf8');
const topicPage = readFileSync('learn/topic.html', 'utf8').replace('{{footer}}', () => startPage.match(/<footer>[\s\S]*<\/footer>/)[0]);
rmSync('dist/topic.html');
for (const { code } of languages) {
  const words = dictionary(code, 'learn');
  const say = (text) => words[text] ?? text;
  const contact = feedback(say);
  const write = (path, template, more) => {
    const values = { feedback: contact.link, feedbackBox: contact.box, lang: tagOf(code), base: base(code), path, alternates: alternates(start, path), menu: languageMenu(code, path, say('Language')), locales: ogLocales(code), ...more };
    mkdirSync(`dist${base(code)}${path}`, { recursive: true });
    writeFileSync(`dist${base(code)}${path}index.html`, template
      .replace(/\[\[(.+?)\]\]/g, (_, text) => escapeHtml(say(text)))
      .replace(/\{\{(\w+)\}\}/g, (_, key) => values[key])
      .replace(/(<title>|<meta property="og:title" content=")(.*? \| keeplearning\.dev)(?=<\/title>|">)/g, (_, open, title) => open + withSite(title)));
  };
  const home = `${start}${base(code)}/`;
  if (code !== 'en') cpSync(`translations/${code}/learn`, `dist${base(code)}`, { recursive: true });
  // The picture of a quiz in English only is the same in every language.
  if (code !== 'en') {
    mkdirSync(`dist${base(code)}/thumbnails`, { recursive: true });
    for (const name of englishOnly) cpSync(`learn/thumbnails/${name}.webp`, `dist${base(code)}/thumbnails/${name}.webp`);
  }
  writeFileSync(`dist${base(code)}/404.html`, readFileSync('learn/404.html', 'utf8')
    .replace(/\[\[(.+?)\]\]/g, (_, text) => escapeHtml(say(text))).replaceAll('{{lang}}', tagOf(code)).replaceAll('{{base}}', base(code)));
  write('/', startPage, { topics: topicCards(code, say), data: jsonLd([organization, website({ url: home, name: 'keeplearning.dev', lang: tagOf(code) })]) });
  write(`/${joker.id}/`, topicPage, {
    up: '', title: escapeHtml(say(joker.title)), name: escapeHtml(say(joker.name)), search: escapeHtml(say(joker.search)), description: escapeHtml(say(joker.description)),
    robots: '', about: '',
    // Alex's line stays right under the title, as large as it was when the page had nothing else.
    quizzes: `<p class="empty">${escapeHtml(say(joker.about))}</p><ul class="subtopics">${joker.sections.map((s) => `<li><a href="${base(code)}/${joker.id}/${s.id}/" aria-label="${escapeHtml(say(s.name))}">${s.deck ? hackingChip(say) : casinoChip(say(s.name), s.color, s.id)}</a></li>`).join('')}</ul>`,
    data: jsonLd([organization, breadcrumbs([['keeplearning.dev', home], [say(joker.search), `${start}${base(code)}/${joker.id}/`]])]),
  });
  for (const s of joker.sections) {
    write(`/${joker.id}/${s.id}/`, topicPage, {
      up: `<span class="up"><span aria-hidden="true">/</span> <a href="${base(code)}/${joker.id}/">${escapeHtml(say(joker.title))}</a></span>`,
      title: escapeHtml(say(s.name)), name: escapeHtml(say(s.long)), search: escapeHtml(say(s.search)), description: escapeHtml(say(s.description)),
      robots: '', about: '', quizzes: s.deck ? deckHtml(Object.fromEntries(Object.entries(turned).map(([key, name]) => [key, `/${name}${base(code)}/`])), say) : quizCards(s.quizzes, code, say),
      data: jsonLd([organization, breadcrumbs([['keeplearning.dev', home], [say(joker.search), `${start}${base(code)}/${joker.id}/`], [say(s.name), `${start}${base(code)}/${joker.id}/${s.id}/`]])]),
    });
  }
  for (const t of shownTopics.filter((t) => t !== joker)) {
    write(`/${t.id}/`, topicPage, {
      up: '', robots: '', about: `<p class="about">${escapeHtml(say(t.about))}</p>`,
      title: escapeHtml(say(t.title)), name: escapeHtml(say(t.name)), search: escapeHtml(say(t.search ?? t.name)), description: escapeHtml(say(t.description)), quizzes: quizCards(t.quizzes, code, say),
      data: jsonLd([organization, breadcrumbs([['keeplearning.dev', home], [say(t.search ?? t.name), `${start}${base(code)}/${t.id}/`]])]),
    });
  }
}
const startFiles = ['learn/page.html', 'topics.js'];
const topicFiles = ['learn/page.html', 'learn/topic.html', 'topics.js'];
writeFileSync('dist/sitemap.xml', sitemap(start, [['/', startFiles], ...shownTopics.map((t) => [`/${t.id}/`, topicFiles]), ...joker.sections.map((x) => [`/${joker.id}/${x.id}/`, topicFiles])]
  .map(([path, files]) => [path, (code) => lastChange(code === 'en' ? files : [...files, `translations/${code}/learn.json`])])));
writeFileSync('dist/robots.txt', `User-agent: *\nAllow: /\n\n${[`${start}/sitemap.xml`, ...sitemaps].map((url) => `Sitemap: ${url}`).join('\n')}\n`);
