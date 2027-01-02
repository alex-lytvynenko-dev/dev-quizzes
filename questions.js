// Pages that show every question of a stage with its answer, for search engines and for reading.
// A trial, in English only: https://keeplearning.dev/<quiz>/<stage>/questions/.
// To add a stage, give it a title here and name it in `questionPages` in its quiz's site.js.
import { escapeHtml, highlight, richText } from './public/logic.js';

const TITLES = {
  yaml: {
    beginner: 'YAML basics',
    elementary: 'YAML lists, nesting and quotes',
    intermediate: 'YAML multiline strings and anchors',
    advanced: 'YAML tags and schemas',
    professional: 'YAML security and production',
  },
  sql: {
    select: 'SQL SELECT, WHERE and NULL',
    joins: 'SQL joins and GROUP BY',
    design: 'SQL INSERT, UPDATE and table design',
    subqueries: 'SQL subqueries and window functions',
    indexes: 'SQL indexes and transactions',
  },
  eks: {
    identity: 'EKS access, IRSA and Pod Identity',
    networking: 'EKS networking, VPC CNI and max pods',
    compute: 'EKS nodes, Karpenter and Auto Mode',
    upgrades: 'EKS cluster upgrades and add-ons',
    troubleshooting: 'EKS troubleshooting and NotReady nodes',
  },
  'ai-attacks': {
    'ai-attacks-injection': 'Prompt injection attacks',
    'ai-attacks-agents': 'AI agent and MCP security',
  },
  'supply-chain': {
    'supply-chain-dependencies': 'Typosquatting and dependency confusion',
  },
  'web-exploitation': {
    'web-oauth': 'OAuth and OpenID Connect security',
  },
  'cloud-attacks': {
    'cloud-attacks-k8s': 'Kubernetes RBAC and cluster security',
  },
};

const pre = (code, lang) => `<pre tabindex="0"><code>${highlight(code, lang)}</code></pre>`;
const isCode = (text) => text.startsWith('code:');
const optionHtml = (o) => (isCode(o) ? `<code class="snippet">${escapeHtml(o.slice(5))}</code>` : richText(o));

function answerHtml(q) {
  if (!q.options) return `<p><code>${escapeHtml(q.answers[0])}</code></p>`;
  const [answer] = q.options;
  return isCode(answer) ? pre(answer.slice(5), q.lang) : `<p>${richText(answer)}</p>`;
}

const questionHtml = (options) => (q) => `<article id="${q.id}"><h3>${richText(q.q)}</h3>${q.code ? pre(q.code, q.lang) : ''}${
  q.options ? `<ul class="choices">${options(q).map((o) => `<li>${optionHtml(o)}</li>`).join('')}</ul>` : '<p class="note">Fill the marked gap.</p>'}
    <details class="answer"><summary>Show the answer</summary><div class="verdict good">${answerHtml(q)}<p>${richText(q.why)}</p></div></details></article>`;

// The page of one stage, or nothing if it has none. `options` puts the options of a question in order.
export function questionPage(site, stage, prefix, options) {
  const subject = TITLES[site]?.[stage.id];
  if (!subject) return null;
  const count = stage.questions.length;
  const title = `${subject}: ${count} questions and answers`;
  const actions = `<a class="btn main" href="${prefix}/${stage.id}/quiz/">Take the quiz: 10 questions</a><a class="btn" href="${prefix}/${stage.id}/tasks/">Hands-on tasks</a>`;
  // Under the cards that explain them; a question that no card explains comes last.
  const groups = stage.lesson.map((card) => ({ name: richText(card.title), id: card.id, questions: card.questions })).filter((g) => g.questions.length);
  const rest = stage.questions.filter((q) => !q.card);
  if (rest.length) groups.push({ name: 'More questions', questions: rest });
  return {
    title,
    description: `${stage.summary}. ${count} questions with answers and explanations. Free, no account.`,
    content: `<div class="narrow page questions">
    <h1>${escapeHtml(title)}</h1><p class="lead">${escapeHtml(stage.summary)}. Think of your answer first, then open ours.</p>
    <div class="row page-actions">${actions}</div>
    ${groups.map((g) => `<section><h2>${g.name}</h2>${g.id ? `<p class="more"><a href="${prefix}/${stage.id}/#${g.id}">Recap with an example</a></p>` : ''}${g.questions.map(questionHtml(options)).join('')}</section>`).join('\n    ')}
    <div class="row">${actions}<a class="btn" href="${prefix}/">All stages</a></div>
  </div>`,
  };
}
