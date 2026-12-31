// Pure helpers, kept apart from the page so they can be tested.

export const escapeHtml = (s) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const tidy = (s) => s.trim().replace(/\s+/g, ' ');

// Judges an answer: 'right', 'case' (only the capitals are wrong) or 'wrong'.
// Typed answers may repeat what stands next to the gap, such as `replicas:` for `replicas`.
export function judge(question, given) {
  if (question.options) return given === question.options[0] ? 'right' : 'wrong';
  const text = tidy(String(given));
  if (!text) return 'wrong';
  const line = question.code.split('\n').find((l) => l.includes('____'));
  const [before, after] = line.split('____').map((s) => s.replace(/\s+/g, ' '));
  const fits = (g, answer, left, right) => {
    for (let at = g.indexOf(answer); at !== -1; at = g.indexOf(answer, at + 1)) {
      const [head, tail] = [g.slice(0, at), g.slice(at + answer.length)];
      if (left.trimStart().endsWith(head) && right.trimEnd().startsWith(tail)) return true;
    }
    return false;
  };
  const matches = (change) => question.answers.some((answer) =>
    [text, text.replace(/^(["'`])(.*)\1$/, '$2')].some((g) => fits(change(g), change(answer), change(before), change(after))));
  if (matches((s) => s)) return 'right';
  // SQL reads keywords and names with any capitals, and so does HTTP with header names and the like.
  return matches((s) => s.toLowerCase()) ? (question.lang === 'sql' || question.anyCase ? 'right' : 'case') : 'wrong';
}
export const isRight = (question, given) => judge(question, given) === 'right';

export function shuffle(list, random = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Picks `count` questions at random. `marks` holds the last result per question id, oldest first:
// 'right', 'wrong', or 'seen' from before results were kept.
// Up to three missed questions return, then come new ones, then those answered longest ago.
export const MISSED_PER_ATTEMPT = 3;
export function draw(questions, marks, count, random = Math.random) {
  const mixed = shuffle(questions, random);
  const missed = mixed.filter((q) => marks[q.id] === 'wrong');
  const fresh = mixed.filter((q) => !marks[q.id]);
  const age = Object.keys(marks);
  const known = questions.filter((q) => marks[q.id] && marks[q.id] !== 'wrong').sort((a, b) => age.indexOf(a.id) - age.indexOf(b.id));
  const order = [...missed.slice(0, MISSED_PER_ATTEMPT), ...fresh, ...missed.slice(MISSED_PER_ATTEMPT), ...known];
  return shuffle(order.slice(0, count), random);
}

// `inline code` inside a sentence.
export const richText = (s) => escapeHtml(s).replace(/`([^`]+)`/g, '<code>$1</code>');

// Light YAML colouring: comments, keys and quoted strings.
export function highlight(code, lang = 'yaml') {
  if (lang === 'hcl') return highlightHcl(code);
  if (lang === 'sql') return highlightSql(code);
  if (lang === 'dns') return highlightDns(code);
  if (lang === 'python') return highlightPython(code);
  if (lang === 'regex') return highlightRegex(code);
  if (lang === 'js') return highlightJs(code);
  if (lang === 'graphql') return highlightGraphql(code);
  return code.split('\n').map((line) => {
    const [, body, comment] = line.match(/^((?:"(?:\\.|[^"\\])*"|'[^']*'|(?<=\S)#|[^#"'])*)(#.*)?$/) ?? [null, line, ''];
    const key = body.match(/^(\s*(?:[-?] )*)([^\s"'{[|>&*!:][^:"'{]*|<<)(:)(?=\s|$)/);
    const rest = key ? body.slice(key[0].length) : body;
    const strings = rest
      .split(/("(?:\\.|[^"\\])*"|'(?:[^']|'')*')/)
      .map((part, i) => (i % 2 ? `<span class="s">${escapeHtml(part)}</span>` : escapeHtml(part)))
      .join('');
    return (
      (key ? `${escapeHtml(key[1])}<span class="k">${escapeHtml(key[2])}</span>:` : '') +
      strings +
      (comment ? `<span class="c">${escapeHtml(comment)}</span>` : '')
    );
  }).join('\n').replaceAll('____', '<span class="gap">?</span>');
}

// And for Python: comments, keywords and quoted strings.
const PYTHON_WORDS = /\b(False|None|True|and|as|assert|async|await|break|class|continue|def|del|elif|else|except|finally|for|from|global|if|import|in|is|lambda|nonlocal|not|or|pass|raise|return|try|while|with|yield)\b|(?<![.\w])(match|case|type|lazy)(?= +[\w"'([{_-])/g;
function highlightPython(code) {
  return code.split('\n').map((line) =>
    line.split(/((?:\b[rbftRBFT]{1,2})?(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|#.*$)/).map((part, i) => {
      if (i % 2) return `<span class="${part.startsWith('#') ? 'c' : 's'}">${escapeHtml(part)}</span>`;
      return escapeHtml(part).replace(PYTHON_WORDS, '<span class="k">$&</span>');
    }).join('')
  ).join('\n').replaceAll('____', '<span class="gap">?</span>');
}

// And for DNS: comments after `;` or `#`, and quoted strings.
function highlightDns(code) {
  return code.split('\n').map((line) =>
    line.split(/("(?:\\.|[^"\\])*"|(?<=^|\s)[#;].*$)/).map((part, i) =>
      (i % 2 ? `<span class="${part.startsWith('"') ? 's' : 'c'}">${escapeHtml(part)}</span>` : escapeHtml(part))).join('')
  ).join('\n').replaceAll('____', '<span class="gap">?</span>');
}

// The same colours for Terraform: comments, block types and argument names, quoted strings.
function highlightHcl(code) {
  return code.split('\n').map((line) =>
    line.split(/("(?:\\.|[^"\\])*"|#.*$)/).map((part, i) => {
      if (part.startsWith('#')) return `<span class="c">${escapeHtml(part)}</span>`;
      if (i % 2) return `<span class="s">${escapeHtml(part)}</span>`;
      const word = i === 0 && part.match(/^(\s*)([A-Za-z_][\w-]*)(?=\s*(?:=(?!=)|\{|$)|\s$)/);
      return word
        ? `${word[1]}<span class="k">${word[2]}</span>${escapeHtml(part.slice(word[0].length))}`
        : escapeHtml(part);
    }).join('')
  ).join('\n').replaceAll('____', '<span class="gap">?</span>');
}

// And for SQL: comments, keywords and quoted strings.
const KEYWORDS = /\b(SELECT|DISTINCT|FROM|WHERE|AND|OR|NOT|IN|BETWEEN|LIKE|IS|NULL|ORDER|GROUP|BY|HAVING|LIMIT|OFFSET|FETCH|JOIN|INNER|LEFT|RIGHT|FULL|OUTER|CROSS|ON|USING|AS|ASC|DESC|UNION|ALL|INTERSECT|EXCEPT|EXISTS|CASE|WHEN|THEN|ELSE|END|WITH|RECURSIVE|OVER|PARTITION|INSERT|INTO|VALUES|UPDATE|SET|DELETE|RETURNING|CONFLICT|DO|CREATE|ALTER|DROP|TABLE|VIEW|INDEX|ADD|COLUMN|PRIMARY|KEY|FOREIGN|REFERENCES|UNIQUE|CHECK|DEFAULT|CONSTRAINT|CASCADE|BEGIN|COMMIT|ROLLBACK|SAVEPOINT|EXPLAIN|ANALYZE|GRANT|FOR)\b/gi;
function highlightSql(code) {
  return code.split('\n').map((line) =>
    line.split(/('(?:[^']|'')*'|--(?:\s.*)?$)/).map((part, i) => {
      if (i % 2) return `<span class="${part.startsWith('-') ? 'c' : 's'}">${escapeHtml(part)}</span>`;
      return escapeHtml(part).replace(KEYWORDS, '<span class="k">$1</span>');
    }).join('')
  ).join('\n').replaceAll('____', '<span class="gap">?</span>');
}

// Thrown by the task checks when they meet something they cannot judge.
export class Unsure extends Error {}

export const same = (a, b) => {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => k in b && same(a[k], b[k]));
};

// And for the regex examples, in JavaScript, Python and shell: comments and quoted strings.
function highlightRegex(code) {
  return code.split('\n').map((line) => {
    const [, body, comment = ''] = line.match(/^(.*?)((?<=^|\s)(?:#|\/\/)\s.*)?$/);
    const strings = body
      .split(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')/)
      .map((part, i) => (i % 2 ? `<span class="s">${escapeHtml(part)}</span>` : escapeHtml(part)))
      .join('');
    return strings + (comment ? `<span class="c">${escapeHtml(comment)}</span>` : '');
  }).join('\n').replaceAll('____', '<span class="gap">?</span>');
}

// And for JavaScript: comments, keywords and quoted strings.
const JS_WORDS = /(?<![.\w$#])(async|await|break|case|catch|class|const|continue|default|delete|do|else|export|extends|false|finally|for|from|function|if|import|in|instanceof|let|new|null|of|return|static|super|switch|this|throw|true|try|typeof|undefined|var|void|while|yield)(?![\w$]|\s*:)/g;
const GRAPHQL_WORDS = /\b(query|mutation|subscription|fragment|on|type|input|enum|interface|union|scalar|schema|implements|directive|extend|true|false|null)\b/g;

function highlightGraphql(code) {
  return code.split('\n').map((line) =>
    line.split(/("(?:\\.|[^"\\])*"|#.*$|\/\/.*$)/).map((part, i) => {
      if (i % 2) return `<span class="${part.startsWith('"') ? 's' : 'c'}">${escapeHtml(part)}</span>`;
      return escapeHtml(part).replace(GRAPHQL_WORDS, '<span class="k">$1</span>');
    }).join('')
  ).join('\n').replaceAll('____', '<span class="gap">?</span>');
}

function highlightJs(code) {
  return code.split('\n').map((line) =>
    line.split(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\/\/.*$)/).map((part, i) => {
      if (i % 2) return `<span class="${part.startsWith('//') ? 'c' : 's'}">${escapeHtml(part)}</span>`;
      return escapeHtml(part).replace(JS_WORDS, '<span class="k">$1</span>');
    }).join('')
  ).join('\n').replaceAll('____', '<span class="gap">?</span>');
}
