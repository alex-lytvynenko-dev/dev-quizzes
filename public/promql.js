// A small PromQL for the tasks. The sample data is the text that the task shows, one series on a line:
// `name{label="value"} 42` is a gauge that stays at 42, and `name{label="value"} +5/s` a counter that
// has grown by 5 a second for an hour. Because every series is this regular, a range needs no samples.
// What it does not know makes the check unsure, not wrong. Only English quizzes use it.
import { Unsure } from './logic.js';

const fail = (message) => { throw new Error(message); };

export function parseSeries(input) {
  return input.split('\n').filter((line) => line.trim() && !line.startsWith('#')).map((line) => {
    const [, name, labels = '', rate, value] = line.match(/^(\w+)(?:\{(.*)\})?\s+(?:\+([\d.]+)\/s|(-?[\d.]+))$/) ?? fail(`bad sample line: ${line}`);
    return {
      labels: { __name__: name, ...Object.fromEntries([...labels.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]])) },
      counter: rate !== undefined,
      slope: Number(rate ?? 0),
      value: rate === undefined ? Number(value) : Number(rate) * 3600,
    };
  });
}

const units = { ms: 0.001, s: 1, m: 60, h: 3600, d: 86400, w: 604800, y: 31536000 };
const seconds = (text) => [...text.matchAll(/(\d+)(ms|[smhdwy])/g)].reduce((sum, m) => sum + m[1] * units[m[2]], 0);

function tokens(text) {
  const out = [];
  const pattern = /\s+|#[^\n]*|((?:\d+(?:ms|[smhdwy]))+(?![\w.]))|(\d+(?:\.\d*)?(?:[eE][+-]?\d+)?|\.\d+)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`[^`]*`)|([A-Za-z_][\w:]*|:[\w:]+)|(=~|!~|!=|==|<=|>=|[=<>+\-*/%^(){}[\],:@])|(.)/gs;
  for (const [, duration, number, string, word, sign, other] of text.matchAll(pattern)) {
    if (other) fail(`unexpected character ${JSON.stringify(other)}`);
    if (duration) out.push({ kind: 'duration', value: seconds(duration) });
    else if (number) out.push({ kind: 'number', value: Number(number) });
    else if (string) out.push({ kind: 'string', value: string.slice(1, -1).replace(string[0] === '`' ? /(?!)/ : /\\(.)/g, (_, c) => ({ n: '\n', t: '\t', '\\': '\\', '"': '"', "'": "'" })[c] ?? fail(`unknown escape \\${c} in a string: double the backslash`)) });
    else if (word) out.push({ kind: 'word', value: word });
    else if (sign) out.push({ kind: 'sign', value: sign });
  }
  return out;
}

const AGGREGATIONS = ['sum', 'min', 'max', 'avg', 'count', 'topk', 'bottomk', 'group', 'quantile', 'stddev', 'stdvar', 'count_values', 'limitk', 'limit_ratio'];
const POWER = { or: 1, and: 2, unless: 2, '==': 3, '!=': 3, '<': 3, '>': 3, '<=': 3, '>=': 3, '+': 4, '-': 4, '*': 5, '/': 5, '%': 5, atan2: 5, '^': 6 };

function parse(text) {
  const list = tokens(text);
  let at = 0;
  const is = (v) => list[at] && list[at].kind !== 'string' && list[at].value === v;
  const eat = (v) => (is(v) ? (at++, true) : false);
  const need = (v) => eat(v) || fail(list[at] ? `expected "${v}" before "${list[at].value}"` : `expected "${v}" at the end`);
  const word = () => (list[at]?.kind === 'word' ? list[at++].value : fail('expected a label name'));

  const names = () => {
    need('(');
    const out = [];
    while (!eat(')')) { out.push(word()); if (!is(')')) need(','); }
    return out;
  };

  const binary = (min) => {
    let left = unary();
    for (;;) {
      const op = list[at]?.kind === 'string' ? undefined : list[at]?.value;
      const power = Object.hasOwn(POWER, op) ? POWER[op] : 0;
      if (!power || power < min) return left;
      at++;
      const node = { type: 'binary', op, left };
      node.bool = eat('bool');
      if (is('on') || is('ignoring')) {
        node.matching = list[at++].value;
        node.labels = names();
        if (is('group_left') || is('group_right')) {
          node.group = list[at++].value;
          node.extra = is('(') ? names() : [];
        }
      }
      node.right = binary(op === '^' ? power : power + 1);
      left = node;
    }
  };

  const unary = () => {
    if (eat('-')) return { type: 'binary', op: '*', left: { type: 'number', value: -1 }, right: binary(6) };
    if (eat('+')) return unary();
    return postfix(primary());
  };

  const postfix = (node) => {
    for (;;) {
      if (is('offset') || is('@')) throw new Unsure();
      if (!eat('[')) return node;
      const range = list[at]?.kind === 'duration' ? list[at++].value : fail('a range needs a duration, such as [5m]');
      if (is(':')) throw new Unsure(); // a subquery
      need(']');
      if (node.type !== 'selector' || node.range) fail('a range such as [5m] can only follow a selector, so take the rate first and aggregate afterwards');
      node.range = range;
    }
  };

  const matchers = () => {
    const out = [];
    while (!eat('}')) {
      const label = word();
      const op = ['=', '!=', '=~', '!~'].find(eat) ?? fail(`expected =, !=, =~ or !~ after ${label}`);
      const value = list[at]?.kind === 'string' ? list[at++].value : fail(`the value of ${label} must be in quotes`);
      out.push({ label, op, value });
      if (!is('}')) need(',');
    }
    return out;
  };

  const primary = () => {
    const token = list[at] ?? fail('the query is not finished');
    if (eat('(')) { const inner = binary(1); need(')'); return { type: 'paren', inner }; }
    if (token.kind === 'number') { at++; return { type: 'number', value: token.value }; }
    if (token.kind === 'string') { at++; return { type: 'string', value: token.value }; }
    if (eat('{')) {
      const found = matchers();
      if (!found.length) fail('a selector needs a metric name or a matcher');
      return { type: 'selector', matchers: found };
    }
    if (token.kind !== 'word') fail(`unexpected "${token.value}"`);
    at++;
    const name = token.value;
    if (AGGREGATIONS.includes(name) && (is('(') || is('by') || is('without'))) {
      let grouping;
      const group = () => { if (is('by') || is('without')) grouping = { kind: list[at++].value, labels: names() }; };
      group();
      const args = callArgs();
      if (!grouping) group();
      return { type: 'aggregation', name, args, grouping };
    }
    if (is('(')) return { type: 'call', name, args: callArgs() };
    if (name === 'Inf' || name === 'NaN') return { type: 'number', value: name === 'Inf' ? Infinity : NaN };
    return { type: 'selector', matchers: [{ label: '__name__', op: '=', value: name }, ...(eat('{') ? matchers() : [])] };
  };

  const callArgs = () => {
    need('(');
    const out = [];
    while (!eat(')')) { out.push(binary(1)); if (!is(')')) need(','); }
    return out;
  };

  const tree = binary(1);
  if (at < list.length) fail(`unexpected "${list[at].value}"`);
  return tree;
}

const regex = (source) => { try { return new RegExp(`^(?:${source})$`, 's'); } catch { return fail(`not a valid regular expression: ${source}`); } };
const matches = (labels, { label, op, value }) => {
  const got = labels[label] ?? '';
  if (op === '=') return got === value;
  if (op === '!=') return got !== value;
  return regex(value).test(got) === (op === '=~');
};
const without = (labels, drop) => Object.fromEntries(Object.entries(labels).filter(([k]) => !drop.includes(k)));
const only = (labels, keep) => Object.fromEntries(Object.entries(labels).filter(([k]) => keep.includes(k)));
const key = (labels) => JSON.stringify(Object.entries(labels).sort());
const unnamed = (sample, value = sample.value) => ({ labels: without(sample.labels, ['__name__']), value });
const vector = (v) => (Array.isArray(v) ? v : fail('an instant vector is expected here'));
const scalar = (v) => (typeof v === 'number' ? v : fail('a number is expected here'));

const OPERATORS = {
  '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b, '%': (a, b) => a % b, '^': (a, b) => a ** b,
  '==': (a, b) => a === b, '!=': (a, b) => a !== b, '<': (a, b) => a < b, '>': (a, b) => a > b, '<=': (a, b) => a <= b, '>=': (a, b) => a >= b,
};

function binaryOp(node, left, right) {
  const { op, bool, matching, labels = [], group, extra = [] } = node;
  const set = ['and', 'or', 'unless'].includes(op);
  const signature = (s) => key(matching === 'on' ? only(s.labels, labels) : without(s.labels, ['__name__', ...labels]));
  if (set) {
    const other = new Set(vector(right).map(signature));
    if (op === 'and') return vector(left).filter((s) => other.has(signature(s)));
    if (op === 'unless') return vector(left).filter((s) => !other.has(signature(s)));
    const mine = new Set(vector(left).map(signature));
    return [...left, ...right.filter((s) => !mine.has(signature(s)))];
  }
  const apply = OPERATORS[op];
  if (!apply) throw new Unsure();
  const comparison = POWER[op] === 3;
  if (typeof left === 'number' && typeof right === 'number') {
    if (comparison && !bool) fail('a comparison of two numbers needs bool');
    return Number(apply(left, right));
  }
  const one = (sample, a, b, result) => {
    // A filtering comparison keeps the left value, and the name unless on() names other labels.
    if (comparison && !bool) return apply(a, b) ? [{ labels: result, value: typeof left === 'number' ? sample.value : a }] : [];
    return [{ labels: without(result, ['__name__']), value: Number(apply(a, b)) }];
  };
  if (typeof right === 'number') return vector(left).flatMap((s) => one(s, s.value, right, s.labels));
  // With the number first, a comparison still keeps the series.
  if (typeof left === 'number') return vector(right).flatMap((s) => one(s, left, s.value, s.labels));
  const [many, single] = group === 'group_right' ? [right, left] : [left, right];
  const index = new Map();
  for (const s of vector(single)) {
    if (index.has(signature(s))) fail('several series on one side have the same labels for matching: use on() or ignoring(), with group_left or group_right for many-to-one');
    index.set(signature(s), s);
  }
  const used = new Set();
  return vector(many).flatMap((s) => {
    const other = index.get(signature(s));
    if (!other) return [];
    if (!group && used.has(signature(s))) fail('many series match one: say group_left or group_right');
    used.add(signature(s));
    let result = s.labels;
    if (!group && matching === 'on') result = only(result, labels);
    if (!group && matching === 'ignoring') result = without(result, labels);
    for (const label of extra) result = other.labels[label] !== undefined ? { ...result, [label]: other.labels[label] } : without(result, [label]);
    const [a, b] = group === 'group_right' ? [other.value, s.value] : [s.value, other.value];
    return one(s, a, b, result);
  });
}

function aggregate({ name, grouping }, args) {
  const samples = vector(args.at(-1));
  const parameter = args.length > 1 ? scalar(args[0]) : undefined;
  const groups = new Map();
  for (const s of samples) {
    const labels = !grouping ? {} : grouping.kind === 'by' ? only(s.labels, grouping.labels) : without(s.labels, ['__name__', ...grouping.labels]);
    const id = key(labels);
    if (!groups.has(id)) groups.set(id, { labels, members: [] });
    groups.get(id).members.push(s);
  }
  return [...groups.values()].flatMap(({ labels, members }) => {
    const values = members.map((s) => s.value);
    const sum = values.reduce((a, b) => a + b, 0);
    if (name === 'topk' || name === 'bottomk') {
      if (parameter === undefined) fail(`${name} takes a number first, such as ${name}(3, ...)`);
      return [...members].sort((a, b) => (name === 'topk' ? b.value - a.value : a.value - b.value)).slice(0, parameter);
    }
    const value = { sum, avg: sum / values.length, min: Math.min(...values), max: Math.max(...values), count: values.length, group: 1 }[name];
    if (value === undefined) throw new Unsure();
    return [{ labels, value }];
  });
}

function histogramQuantile(q, samples) {
  const groups = new Map();
  for (const s of samples) {
    if (s.labels.le === undefined) continue;
    const labels = without(s.labels, ['__name__', 'le']);
    if (!groups.has(key(labels))) groups.set(key(labels), { labels, buckets: [] });
    groups.get(key(labels)).buckets.push([s.labels.le === '+Inf' ? Infinity : Number(s.labels.le), s.value]);
  }
  return [...groups.values()].map(({ labels, buckets }) => {
    buckets.sort((a, b) => a[0] - b[0]);
    const total = buckets.at(-1)[1];
    if (buckets.length < 2 || buckets.at(-1)[0] !== Infinity || !total) return { labels, value: NaN };
    const rank = q * total;
    const i = buckets.findIndex(([, count]) => count >= rank);
    if (i === buckets.length - 1) return { labels, value: buckets.at(-2)[0] };
    const [upper, count] = buckets[i];
    const [lower, below] = i ? buckets[i - 1] : [0, 0];
    return { labels, value: lower + (upper - lower) * ((rank - below) / (count - below)) };
  });
}

const SIMPLE = { abs: Math.abs, ceil: Math.ceil, floor: Math.floor, sqrt: Math.sqrt };

function call(node, args, run) {
  const { name } = node;
  // The selector with a range, for the functions that take one.
  const range = (i = 0) => {
    let arg = node.args[i];
    while (arg?.type === 'paren') arg = arg.inner;
    if (arg?.type !== 'selector' || !arg.range) fail(`${name} needs a range, such as ${name}(x[5m])`);
    return { found: run.select(arg), seconds: arg.range };
  };
  if (['rate', 'irate', 'increase', 'delta', 'deriv', 'predict_linear', 'avg_over_time', 'min_over_time', 'max_over_time', 'last_over_time'].includes(name)) {
    const { found, seconds: span } = range();
    if (name.endsWith('_over_time')) {
      if (found.some((s) => s.counter)) throw new Unsure();
      return found.map((s) => (name === 'last_over_time' ? { labels: s.labels, value: s.value } : unnamed(s)));
    }
    if (name === 'predict_linear') return found.map((s) => unnamed(s, s.value + s.slope * scalar(run.value(node.args[1]))));
    const factor = name === 'increase' || name === 'delta' ? span : 1;
    return found.map((s) => unnamed(s, s.slope * factor));
  }
  const values = args();
  if (name === 'histogram_quantile') return histogramQuantile(scalar(values[0]), vector(values[1]));
  if (name in SIMPLE) return vector(values[0]).map((s) => unnamed(s, SIMPLE[name](s.value)));
  if (name === 'round') return vector(values[0]).map((s) => unnamed(s, Math.round(s.value / (values[1] ?? 1)) * (values[1] ?? 1)));
  if (name === 'clamp_max') return vector(values[0]).map((s) => unnamed(s, Math.min(s.value, scalar(values[1]))));
  if (name === 'clamp_min') return vector(values[0]).map((s) => unnamed(s, Math.max(s.value, scalar(values[1]))));
  if (name === 'sort' || name === 'sort_desc') return [...vector(values[0])].sort((a, b) => (name === 'sort' ? a.value - b.value : b.value - a.value));
  if (name === 'vector') return [{ labels: {}, value: scalar(values[0]) }];
  if (name === 'scalar') return vector(values[0]).length === 1 ? values[0][0].value : NaN;
  throw new Unsure();
}

// The result of a query on the sample data: a list of { labels, value }.
export function runPromql(query, input) {
  const series = parseSeries(input);
  const run = {
    select: (node) => series.filter((s) => node.matchers.every((m) => matches(s.labels, m))),
    value(node) {
      if (node.type === 'number') return node.value;
      if (node.type === 'paren') return run.value(node.inner);
      if (node.type === 'selector') return node.range ? fail('this is a range vector: pass it to a function such as rate()') : run.select(node).map((s) => ({ labels: s.labels, value: s.value }));
      if (node.type === 'binary') return binaryOp(node, run.value(node.left), run.value(node.right));
      if (node.type === 'aggregation') return aggregate(node, node.args.map(run.value));
      if (node.type === 'call') return call(node, () => node.args.map(run.value), run);
      throw new Unsure();
    },
  };
  const result = run.value(parse(query));
  return typeof result === 'number' ? [{ labels: {}, value: result }] : result;
}

// The result as the task page prints it.
export const printSamples = (samples) => samples.map(({ labels }, i) => {
  const { __name__: name = '', ...rest } = labels;
  return `${name}{${Object.entries(rest).map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(', ')}}  ${Number(samples[i].value.toFixed(4))}`;
}).join('\n') || 'empty result';
