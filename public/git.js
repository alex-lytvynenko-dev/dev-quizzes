// A small model of a Git repository, as far as the hands-on tasks need it. The learner's commands
// run on it, and the tasks look at the repository that comes out, so every way of getting there counts.
// Files are whole texts: two different changes of one file count as a conflict.
import { say } from './say.js';
import { Unsure } from './logic.js';

const REAL = 'add stage am apply archive bisect blame branch bundle checkout cherry cherry-pick citool clean clone commit config describe diff difftool fetch filter-branch filter-repo format-patch fsck gc grep gui help init log ls-files ls-remote maintenance merge mergetool mv notes pull push range-diff rebase reflog remote repack replace request-pull reset restore revert rm shortlog show sparse-checkout stash status submodule switch symbolic-ref tag update-index update-ref version whatchanged worktree for-each-ref rev-parse rev-list cat-file'.split(' ');
// Commands that only show something.
const QUIET = 'blame describe diff fsck help log ls-files ls-remote reflog shortlog show status version whatchanged rev-parse rev-list for-each-ref'.split(' ');
const SHELL = 'ls cat pwd cd clear history'.split(' ');

const fail = (reason) => { throw Object.assign(new Error(reason), { reason }); };
const unsure = () => { throw new Unsure(); };

export class Repo {
  constructor(work = {}) {
    this.commits = [];
    this.work = { ...work };
    this.index = {};
    this.branches = {};
    this.tags = {};
    this.remotes = {};
    this.tracking = {};
    this.upstream = {};
    this.config = {};
    this.head = { branch: 'main' };
    this.exists = false;
    this.mergeParent = null;
  }

  // What the tasks ask.
  get branch() { return this.head.branch ?? null; }
  get headId() { return this.head.branch ? this.branches[this.head.branch] : this.head.commit; }
  tree(id) { return id === undefined ? {} : this.commits[id].tree; }
  message(id) { return this.commits[id]?.message; }
  parents(id) { return this.commits[id]?.parents ?? []; }
  // The commit and everything before it.
  history(id) {
    const seen = new Set();
    const open = id === undefined ? [] : [id];
    while (open.length) {
      const next = open.pop();
      if (!seen.has(next)) { seen.add(next); open.push(...this.commits[next].parents); }
    }
    return seen;
  }
  contains(id, part) { return this.history(id).has(part); }
  clean() { return same(this.work, this.index) && same(this.index, this.tree(this.headId)); }

  // What sets a task up.
  commit(message, parents = this.headId === undefined ? [] : [this.headId], tree = this.index) {
    const id = this.commits.push({ message, parents, tree: { ...tree } }) - 1;
    if (this.head.branch) this.branches[this.head.branch] = id; else this.head.commit = id;
    return id;
  }
  make(message, files = {}) {
    this.exists = true;
    Object.assign(this.work, files);
    Object.assign(this.index, files);
    return this.commit(message);
  }
  addRemote(name, url, branches = {}) {
    this.remotes[name] = { url, branches: { ...branches }, tags: {} };
    for (const [b, id] of Object.entries(branches)) this.tracking[`${name}/${b}`] = id;
  }
  // A commit that somebody else pushed.
  remoteCommit(remote, branch, message, files) {
    const at = this.remotes[remote].branches[branch];
    const id = this.commits.push({ message, parents: [at], tree: { ...this.tree(at), ...files } }) - 1;
    this.remotes[remote].branches[branch] = id;
    return id;
  }

  find(name) {
    const m = name.match(/^(.*?)((?:[~^]\d*)*)$/);
    const root = m[1] === '@' || m[1] === 'HEAD' ? this.headId
      : /^@\{u(pstream)?\}$/.test(m[1]) ? this.tracking[this.upstream[this.branch]]
        : this.branches[m[1]] ?? this.tracking[m[1]] ?? this.tags[m[1]]?.id ?? this.branches[m[1].replace(/^refs\/heads\//, '')];
    if (m[1].includes('@{') && !/^@\{u(pstream)?\}$/.test(m[1])) unsure();
    // Names that Git sets on the side, which this model does not keep.
    if (/^(ORIG|FETCH|MERGE|CHERRY_PICK)_HEAD$/.test(m[1])) unsure();
    let id = root;
    for (const [, sign, n] of m[2].matchAll(/([~^])(\d*)/g)) {
      const count = n === '' ? 1 : Number(n);
      if (sign === '^') id = count === 0 ? id : this.commits[id]?.parents[count - 1];
      else for (let i = 0; i < count; i++) id = this.commits[id]?.parents[0];
    }
    return id;
  }
  need(name) {
    const id = this.find(name);
    if (id === undefined) fail(say('There is no commit, branch or tag with this name.'));
    return id;
  }
  // The newest commit that two histories share.
  base(a, b) {
    const other = this.history(b);
    return [...this.history(a)].filter((id) => other.has(id)).sort((x, y) => y - x)[0];
  }
  // Applies what changed from `base` to `theirs` to `ours`.
  combine(base, ours, theirs) {
    const result = { ...ours };
    for (const file of new Set([...Object.keys(base), ...Object.keys(theirs)])) {
      if (base[file] === theirs[file]) continue;
      if (ours[file] !== base[file] && ours[file] !== theirs[file]) unsure();
      if (theirs[file] === undefined) delete result[file]; else result[file] = theirs[file];
    }
    return result;
  }
  // Moves the files to another commit and keeps what is not committed.
  move(tree) {
    const from = this.tree(this.headId);
    this.index = this.combine(from, this.index, tree);
    this.work = this.combine(from, this.work, tree);
  }
  dirty() {
    const tree = this.tree(this.headId);
    return !same(this.index, tree) || Object.keys(tree).some((f) => this.work[f] !== tree[f]);
  }
}

const same = (a, b) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => a[k] === b[k]);

// Words of a command line, and the commands on it. Quotes keep words together.
function split(line) {
  const commands = [[]];
  for (const [token] of line.matchAll(/&&|;|#.*|\|\||[|<>]+|(?:"(?:\\.|[^"\\])*"|'[^']*'|\\.|[^\s"';&|<>])+|\S/g)) {
    if (token.startsWith('#')) break;
    if (token === '&&' || token === ';') commands.push([]);
    else if (/^[|<>&]/.test(token)) unsure();
    else if (token === '"' || token === "'") fail(say('A quote is not closed.'));
    else commands.at(-1).push(token.replace(/"((?:\\.|[^"\\])*)"|'([^']*)'|\\(.)/g, (_, a, b, c) => a?.replace(/\\(["\\$`])/g, '$1') ?? b ?? c));
  }
  return commands.filter((c) => c.length);
}

// Sorts words into options and the rest. `spec` maps each name of an option to the key it sets;
// a key that ends in `=` takes a value.
function options(words, spec) {
  const flags = {};
  const rest = [];
  let paths = null;
  const set = (key, value) => (key.endsWith('=') ? (flags[key.slice(0, -1)] ??= []).push(value) : (flags[key] = true));
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    if (paths) paths.push(word);
    else if (word === '--') paths = [];
    else if (word.startsWith('--')) {
      const [, name, value] = word.match(/^([^=]+)(?:=(.*))?$/);
      const key = spec[name];
      if (!key) unsure();
      if (key.endsWith('=')) set(key, value ?? words[++i] ?? fail(say('An option is missing its value.')));
      else set(key);
    } else if (word.startsWith('-') && word.length > 1) {
      for (let j = 1; j < word.length; j++) {
        const key = spec[`-${word[j]}`];
        if (!key) unsure();
        if (!key.endsWith('=')) { set(key); continue; }
        set(key, word.slice(j + 1) || (words[++i] ?? fail(say('An option is missing its value.'))));
        break;
      }
    } else rest.push(word);
  }
  return { flags, rest: [...rest, ...(paths ?? [])], before: rest, paths };
}

// The files that a path stands for.
function match(path, ...trees) {
  const all = [...new Set(trees.flatMap(Object.keys))];
  const name = path.replace(/^\.\//, '').replace(/\/$/, '');
  if (['.', ':/', '*', ''].includes(name)) return all;
  const pattern = new RegExp(`^${name.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}(/.*)?$`);
  return all.filter((f) => pattern.test(f));
}
const files = (paths, ...trees) => paths.flatMap((p) => {
  const found = match(p, ...trees);
  if (!found.length) fail(say('There is no file with this name.'));
  return found;
});
const put = (to, from, names) => { for (const f of names) if (from[f] === undefined) delete to[f]; else to[f] = from[f]; };

// .env and the like stay out of `git add .` when .gitignore names them.
const ignored = (repo, file) => (repo.work['.gitignore'] ?? '').split('\n').map((l) => l.trim()).some((p) => p && !p.startsWith('#') && match(p.replace(/^\//, ''), { [file]: 1 }).length);

function switchTo(repo, name, { create, reset, detach, start }) {
  if (create) {
    if (repo.branches[create] !== undefined && !reset) fail(say('A branch with this name already exists.'));
    const from = start === undefined ? repo.headId : repo.need(start);
    repo.move(repo.tree(from));
    if (from !== undefined) repo.branches[create] = from;
    repo.head = { branch: create };
    if (repo.tracking[start] !== undefined) repo.upstream[create] = start;
    return;
  }
  if (name === '-') { if (!repo.previous) unsure(); switchTo(repo, repo.previous, {}); return; }
  const remote = Object.keys(repo.tracking).find((r) => r.endsWith(`/${name}`));
  if (repo.branches[name] !== undefined && !detach) { repo.move(repo.tree(repo.branches[name])); repo.head = { branch: name }; return; }
  if (remote && !detach) { switchTo(repo, null, { create: name, start: remote }); return; }
  const id = repo.need(name);
  repo.move(repo.tree(id));
  repo.head = { commit: id };
}

function merge(repo, id, { ffOnly, noFf, message }) {
  const head = repo.headId;
  if (repo.contains(head, id)) return;
  if (repo.contains(id, head) && !noFf) {
    repo.move(repo.tree(id));
    if (repo.branch) repo.branches[repo.branch] = id; else repo.head.commit = id;
    return;
  }
  if (ffOnly) fail(say('A fast-forward is not possible here.'));
  if (repo.dirty()) unsure();
  const tree = repo.combine(repo.tree(repo.base(head, id)), repo.tree(head), repo.tree(id));
  repo.move(tree);
  repo.commit(message ?? 'Merge', [head, id], tree);
}

// Applies the change of one commit, or its opposite.
function replay(repo, id, reverse, message) {
  const [parent, second] = repo.parents(id);
  if (second !== undefined) unsure();
  const [from, to] = reverse ? [repo.tree(id), repo.tree(parent)] : [repo.tree(parent), repo.tree(id)];
  const tree = repo.combine(from, repo.tree(repo.headId), to);
  repo.move(tree);
  repo.commit(message ?? (reverse ? `Revert "${repo.message(id)}"` : repo.message(id)), undefined, tree);
}

function rebase(repo, onto) {
  if (repo.dirty()) fail(say('Commit or stash your changes first.'));
  const head = repo.headId;
  const theirs = repo.history(onto);
  if (repo.contains(head, onto)) return;
  const own = [...repo.history(head)].filter((id) => !theirs.has(id) && repo.parents(id).length < 2).sort((a, b) => a - b);
  repo.move(repo.tree(onto));
  if (repo.branch) repo.branches[repo.branch] = onto; else repo.head.commit = onto;
  for (const id of own) replay(repo, id, false);
}

function push(repo, args) {
  const { flags, rest } = options(args, { '-u': 'upstream', '--set-upstream': 'upstream', '-f': 'force', '--force': 'force', '--force-with-lease': 'force', '--tags': 'tags', '--follow-tags': 'follow', '-d': 'delete', '--delete': 'delete' });
  const tracked = repo.upstream[repo.branch];
  const remote = rest[0] ?? tracked?.split('/')[0] ?? 'origin';
  const to = repo.remotes[remote] ?? fail(say('There is no remote with this name.'));
  // `git push origin tag v1` means the tag `v1`.
  const specs = rest.slice(1).filter((word, i, all) => word !== 'tag' || i === all.length - 1);
  if (!specs.length && !flags.tags) {
    if (!repo.branch) fail(say('There is no branch to push.'));
    const auto = repo.config['push.autosetupremote'] === 'true';
    // Without an upstream, `-u` alone does not tell Git which branch to push.
    if (!tracked) {
      if (!auto) fail(say('This branch has no upstream yet. Name the remote and the branch.'));
      flags.upstream = true;
    }
    specs.push(tracked && !flags.upstream ? `${repo.branch}:${tracked.slice(remote.length + 1)}` : repo.branch);
  }
  for (let spec of specs) {
    const force = flags.force || spec.startsWith('+');
    spec = spec.replace(/^\+/, '');
    if (flags.delete || spec.startsWith(':')) {
      const name = spec.replace(/^:/, '');
      if (to.branches[name] === undefined && !to.tags[name]) fail(say('The remote has nothing with this name.'));
      delete to.branches[name]; delete to.tags[name]; delete repo.tracking[`${remote}/${name}`];
      continue;
    }
    let [from, name] = spec.split(':');
    const tag = from.replace(/^refs\/tags\//, '');
    if (repo.tags[tag] && repo.branches[from] === undefined) { to.tags[name?.replace(/^refs\/tags\//, '') ?? tag] = repo.tags[tag]; continue; }
    if (from === 'HEAD' || from === '@') { from = repo.branch ?? from; name ??= repo.branch; }
    name ??= from;
    from = from.replace(/^refs\/heads\//, '');
    name = name.replace(/^refs\/heads\//, '');
    const id = repo.need(from);
    const old = to.branches[name];
    if (old !== undefined && !repo.contains(id, old) && !force) fail(say('The push is rejected: the remote has commits that you do not have.'));
    to.branches[name] = id;
    repo.tracking[`${remote}/${name}`] = id;
    if (flags.upstream) repo.upstream[from] = `${remote}/${name}`;
    if (flags.follow) for (const [t, v] of Object.entries(repo.tags)) if (v.annotated && repo.contains(id, v.id)) to.tags[t] = v;
  }
  if (flags.tags) Object.assign(to.tags, repo.tags);
}

function fetch(repo, remote = repo.upstream[repo.branch]?.split('/')[0] ?? 'origin') {
  const from = repo.remotes[remote] ?? fail(say('There is no remote with this name.'));
  for (const [branch, id] of Object.entries(from.branches)) repo.tracking[`${remote}/${branch}`] = id;
  Object.assign(repo.tags, from.tags);
}

const commands = {
  stage(repo, args) { commands.add(repo, args); },
  init(repo, args) {
    const { flags, rest } = options(args, { '-b': 'branch=', '--initial-branch': 'branch=', '-q': 'quiet', '--quiet': 'quiet' });
    if (rest.length && rest[0] !== '.') unsure();
    if (repo.exists) return;
    repo.exists = true;
    repo.head = { branch: flags.branch?.[0] ?? 'main' };
  },
  config(repo, args) {
    const words = args.filter((a) => !['--global', '--local', '--add', 'set'].includes(a));
    if (words.length === 2) repo.config[words[0].toLowerCase()] = words[1];
  },
  add(repo, args) {
    const { flags, rest } = options(args, { '-A': 'all', '--all': 'all', '-u': 'update', '--update': 'update', '-f': 'force', '--force': 'force', '-v': 'verbose', '--verbose': 'verbose' });
    if (!rest.length && !flags.all && !flags.update) fail(say('Say which files to add.'));
    const paths = rest.length ? rest : ['.'];
    for (const p of paths) {
      let found = files([p], repo.work, repo.index);
      if (flags.update) found = found.filter((f) => repo.index[f] !== undefined);
      // A file that is ignored is left out, unless it is named or already tracked.
      else if (!flags.force) found = found.filter((f) => f === p || repo.index[f] !== undefined || !ignored(repo, f));
      put(repo.index, repo.work, found);
    }
  },
  rm(repo, args) {
    const { flags, rest } = options(args, { '--cached': 'cached', '-r': 'recursive', '-f': 'force', '--force': 'force', '-q': 'quiet' });
    for (const f of files(rest, repo.index)) {
      delete repo.index[f];
      if (!flags.cached) delete repo.work[f];
    }
  },
  mv(repo, args) {
    const [from, to] = args;
    if (args.length !== 2 || repo.index[from] === undefined) unsure();
    repo.work[to] = repo.work[from]; repo.index[to] = repo.index[from];
    delete repo.work[from]; delete repo.index[from];
  },
  commit(repo, args) {
    const { flags, rest } = options(args, { '-m': 'message=', '--message': 'message=', '-a': 'all', '--all': 'all', '--amend': 'amend', '--no-edit': 'keep', '-v': 'verbose', '-q': 'quiet', '-n': 'skip', '--no-verify': 'skip', '-s': 'sign', '--signoff': 'sign', '--allow-empty': 'empty' });
    if (flags.all) put(repo.index, repo.work, Object.keys(repo.index));
    if (rest.length) {
      // `git commit -m "..." file` commits that file only.
      const names = files(rest, repo.index);
      const only = { ...repo.tree(repo.headId) };
      put(only, repo.work, names); put(repo.index, repo.work, names);
      return commands.finish(repo, flags, only);
    }
    return commands.finish(repo, flags, repo.index);
  },
  finish(repo, flags, tree) {
    let message = flags.message?.join('\n\n');
    const head = repo.headId;
    if (flags.amend) {
      if (head === undefined) fail(say('There is no commit to change yet.'));
      message ??= repo.message(head);
      repo.commit(message, repo.parents(head), tree);
      return;
    }
    if (repo.mergeParent !== null) unsure();
    if (!flags.empty && same(tree, repo.tree(head))) fail(say('There is nothing staged to commit.'));
    if (message === undefined) fail(say('Give the message with -m, because no editor can open here.'));
    repo.commit(message, undefined, tree);
  },
  restore(repo, args) {
    const { flags, rest } = options(args, { '--staged': 'staged', '-S': 'staged', '--worktree': 'worktree', '-W': 'worktree', '--source': 'source=', '-s': 'source=' });
    if (!rest.length) fail(say('Say which files to restore.'));
    const source = flags.source ? repo.tree(repo.need(flags.source[0])) : flags.staged ? repo.tree(repo.headId) : repo.index;
    const found = files(rest, source, repo.index);
    if (flags.staged) put(repo.index, source, found);
    if (flags.worktree || !flags.staged) put(repo.work, source, found);
  },
  reset(repo, args) {
    const { flags, before, paths } = options(args, { '--soft': 'soft', '--mixed': 'mixed', '--hard': 'hard', '--keep': 'keep', '-q': 'quiet' });
    if (flags.keep) unsure();
    const rest = [...before];
    const target = rest.length && repo.find(rest[0]) !== undefined ? rest.shift() : 'HEAD';
    const id = repo.find(target);
    const named = [...rest, ...(paths ?? [])];
    if (named.length) {
      if (flags.soft || flags.hard) fail(say('A reset of single files takes no mode.'));
      put(repo.index, repo.tree(id), files(named, repo.tree(id), repo.index));
      return;
    }
    if (id === undefined) { if (before.length) repo.need(before[0]); repo.index = {}; return; }
    if (flags.hard) {
      const tracked = { ...repo.tree(repo.headId), ...repo.index };
      put(repo.work, repo.tree(id), [...Object.keys(tracked), ...Object.keys(repo.tree(id))]);
    }
    if (!flags.soft) repo.index = { ...repo.tree(id) };
    if (repo.branch) repo.branches[repo.branch] = id; else repo.head.commit = id;
  },
  switch(repo, args) {
    const { flags, rest } = options(args, { '-c': 'create=', '--create': 'create=', '-C': 'force=', '--detach': 'detach', '-d': 'detach', '-q': 'quiet' });
    const create = flags.create?.[0] ?? flags.force?.[0];
    if (!create && !rest.length && !args.includes('-')) fail(say('Say which branch to switch to.'));
    const name = args.length === 1 && args[0] === '-' ? '-' : rest[0];
    if (!create && !flags.detach && repo.branches[name] === undefined && name !== '-' && !Object.keys(repo.tracking).some((r) => r.endsWith(`/${name}`))) fail(say('There is no branch with this name.'));
    remember(repo, () => switchTo(repo, name, { create, reset: flags.force, detach: flags.detach, start: create ? rest[0] : undefined }));
  },
  checkout(repo, args) {
    const { flags, before, paths, rest } = options(args, { '-b': 'create=', '-B': 'force=', '--detach': 'detach', '-q': 'quiet', '-t': 'track', '--track': 'track' });
    const create = flags.create?.[0] ?? flags.force?.[0];
    if (create) return remember(repo, () => switchTo(repo, null, { create, reset: flags.force, start: before[0] }));
    if (flags.track) unsure();
    const first = before[0];
    const isName = paths === null && rest.length === 1 && (first === '-' || repo.find(first) !== undefined || Object.keys(repo.tracking).some((r) => r.endsWith(`/${first}`)));
    if (isName || args.join() === '-') return remember(repo, () => switchTo(repo, args.join() === '-' ? '-' : first, { detach: flags.detach }));
    const source = first !== undefined && repo.find(first) !== undefined ? repo.tree(repo.find(first)) : null;
    const named = [...before.slice(source ? 1 : 0), ...(paths ?? [])];
    if (!named.length) fail(say('There is no commit, branch or tag with this name.'));
    const found = files(named, source ?? repo.index);
    if (source) put(repo.index, source, found);
    put(repo.work, source ?? repo.index, found);
    return undefined;
  },
  branch(repo, args) {
    const { flags, rest } = options(args, { '-d': 'delete', '--delete': 'delete', '-D': 'force', '-f': 'force2', '--force': 'force2', '-m': 'move', '--move': 'move', '-M': 'move', '-u': 'upstream=', '--set-upstream-to': 'upstream=', '-a': 'list', '--all': 'list', '-r': 'list', '--remotes': 'list', '-v': 'list', '--merged': 'list', '--no-merged': 'list', '--list': 'list', '--show-current': 'list' });
    if (flags.delete || flags.force) {
      for (const name of rest) {
        if (repo.branches[name] === undefined) fail(say('There is no branch with this name.'));
        if (name === repo.branch) fail(say('You cannot delete the branch you are on.'));
        const merged = repo.contains(repo.headId, repo.branches[name]) || repo.contains(repo.tracking[repo.upstream[name]], repo.branches[name]);
        if (!merged && !flags.force && !flags.force2) fail(say('This branch is not merged, so Git does not delete it with -d.'));
        delete repo.branches[name]; delete repo.upstream[name];
      }
    } else if (flags.move) {
      const [from, to] = rest.length === 1 ? [repo.branch, rest[0]] : rest;
      if (repo.branches[from] !== undefined) repo.branches[to] = repo.branches[from];
      delete repo.branches[from];
      if (repo.branch === from) repo.head = { branch: to };
    } else if (flags.upstream) {
      const name = rest[0] ?? repo.branch;
      if (repo.tracking[flags.upstream[0]] === undefined) fail(say('There is no remote branch with this name.'));
      repo.upstream[name] = flags.upstream[0];
    } else if (rest.length && !flags.list) {
      const [name, start] = rest;
      if (repo.branches[name] !== undefined && !flags.force2) fail(say('A branch with this name already exists.'));
      if (name === repo.branch) fail(say('You cannot move the branch you are on.'));
      repo.branches[name] = start === undefined ? repo.need('HEAD') : repo.need(start);
    }
  },
  merge(repo, args) {
    const { flags, rest } = options(args, { '--no-ff': 'noFf', '--ff-only': 'ffOnly', '--ff': 'ff', '-m': 'message=', '--message': 'message=', '--no-edit': 'keep', '--abort': 'abort', '-q': 'quiet' });
    if (flags.abort) fail(say('There is no merge to stop.'));
    if (rest.length !== 1) unsure();
    merge(repo, repo.need(rest[0]), { ffOnly: flags.ffOnly, noFf: flags.noFf, message: flags.message?.[0] ?? `Merge ${rest[0]}` });
  },
  rebase(repo, args) {
    const { flags, rest } = options(args, { '-q': 'quiet' });
    if (flags.onto || rest.length > 2) unsure();
    if (rest[1]) switchTo(repo, rest[1], {});
    const onto = rest[0] ?? repo.upstream[repo.branch] ?? fail(say('Say what to rebase on.'));
    rebase(repo, repo.need(onto));
  },
  'cherry-pick'(repo, args) {
    const { rest } = options(args, { '-x': 'note' });
    for (const name of rest) replay(repo, repo.need(name), false);
  },
  revert(repo, args) {
    const { rest } = options(args, { '--no-edit': 'keep' });
    if (!rest.length) fail(say('Say which commit to revert.'));
    if (repo.dirty()) fail(say('Commit or stash your changes first.'));
    for (const name of rest) replay(repo, repo.need(name), true);
  },
  remote(repo, args) {
    const [verb, name, url] = args;
    if (verb === 'add') {
      if (repo.remotes[name]) fail(say('This remote exists already.'));
      if (!name || !url) unsure();
      repo.addRemote(name, url);
    } else if (verb === 'set-url') {
      if (!repo.remotes[name]) fail(say('There is no remote with this name.'));
      repo.remotes[name].url = url;
    } else if (verb !== undefined && !['-v', '--verbose', 'show', 'get-url'].includes(verb)) unsure();
  },
  fetch(repo, args) {
    const { rest } = options(args, { '-p': 'prune', '--prune': 'prune', '--all': 'all', '--tags': 'tags', '-q': 'quiet' });
    fetch(repo, rest[0]);
  },
  pull(repo, args) {
    const { flags, rest } = options(args, { '--rebase': 'rebase', '-r': 'rebase', '--no-rebase': 'merge', '--ff-only': 'ffOnly', '--ff': 'ff', '--no-edit': 'keep', '-q': 'quiet' });
    const [remote, branch] = rest;
    if (remote && !repo.remotes[remote]) fail(say('There is no remote with this name.'));
    const from = branch ? `${remote}/${branch}` : repo.upstream[repo.branch] ?? fail(say('This branch has no upstream yet. Name the remote and the branch.'));
    fetch(repo, from.split('/')[0]);
    const id = repo.need(from);
    const useRebase = flags.rebase || (!flags.merge && !flags.ffOnly && repo.config['pull.rebase'] === 'true');
    if (useRebase) { rebase(repo, id); return; }
    const split = !repo.contains(id, repo.headId) && !repo.contains(repo.headId, id);
    if (split && !flags.merge && !flags.ffOnly && repo.config['pull.rebase'] !== 'false') fail(say('Both sides have new commits. Say how to join them: merge or rebase.'));
    merge(repo, id, { ffOnly: flags.ffOnly, message: `Merge ${from}` });
  },
  push,
  tag(repo, args) {
    const { flags, rest } = options(args, { '-a': 'annotate', '--annotate': 'annotate', '-m': 'message=', '--message': 'message=', '-d': 'delete', '--delete': 'delete', '-f': 'force', '-l': 'list', '--list': 'list', '-n': 'list' });
    if (flags.list || !rest.length) return;
    const [name, at] = rest;
    if (flags.delete) { delete repo.tags[name]; return; }
    if (repo.tags[name] && !flags.force) fail(say('A tag with this name already exists.'));
    if (flags.annotate && !flags.message) fail(say('Give the message with -m, because no editor can open here.'));
    repo.tags[name] = { id: repo.need(at ?? 'HEAD'), annotated: Boolean(flags.annotate || flags.message), message: flags.message?.join('\n\n') };
  },
};
const remember = (repo, change) => { const from = repo.branch; change(); if (from && from !== repo.branch) repo.previous = from; };

// Runs one command. `words` starts with `git`.
export function git(repo, words) {
  const [program, command, ...args] = words;
  if (SHELL.includes(program)) return;
  if (program !== 'git') unsure();
  if (command === '--version' || QUIET.includes(command)) return;
  if (command?.startsWith('-')) unsure();
  if (!REAL.includes(command)) fail(say('This is not a Git command.'));
  if (command !== 'init' && command !== 'config' && !repo.exists) fail(say('This folder is not a repository yet.'));
  if (!Object.hasOwn(commands, command) || command === 'finish') unsure();
  commands[command](repo, args);
}

// Runs the learner's commands on the repository that `setup` prepares.
export function runGit(text, setup) {
  const repo = new Repo();
  setup(repo);
  // Lines that end in a backslash go together.
  text.replace(/\\\n/g, ' ').split('\n').forEach((line, i) => {
    try {
      for (const words of split(line)) git(repo, words[0] === '$' ? words.slice(1) : words);
    } catch (e) {
      if (e.reason) e.mark = { line: i };
      throw e;
    }
  });
  return repo;
}
