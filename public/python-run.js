// Runs the Python of the hands-on tasks and reports what the checks of a task say about it.
// Used by python-worker.js. Every check runs the visitor's code again in a new namespace, so that
// one check cannot change what the next one sees.

export const HARNESS = String.raw`
import ast, asyncio, io, json, os, sys, tempfile, time, traceback, types
from asyncio import base_events, events

FILE = '<your file>'
LIMIT = 10_000  # characters of output


class _Out(io.StringIO):
    def write(self, text):
        if self.tell() + len(text) > LIMIT:
            raise RuntimeError('too much output')
        return super().write(text)


# The browser has no event loop that asyncio.run() can block on, so tasks get a small one of their own.
class _Selector:
    def select(self, timeout=None):
        if timeout is None:
            raise RuntimeError('the program waits for something that never happens')
        if timeout > 0:
            time.sleep(timeout)
        return []

    def close(self):
        pass


class _Loop(base_events.BaseEventLoop):
    def __init__(self):
        super().__init__()
        self._selector = _Selector()

    def _process_events(self, event_list):
        pass

    def _write_to_self(self):
        pass


def _run_async(main, *, debug=None, loop_factory=None):
    before = events._get_running_loop()
    if isinstance(before, _Loop):
        main.close()
        raise RuntimeError('asyncio.run() cannot be called from a running event loop')
    events._set_running_loop(None)
    loop = _Loop()
    try:
        return loop.run_until_complete(main)
    finally:
        try:
            left = asyncio.all_tasks(loop)
            for task in left:
                task.cancel()
            if left:
                loop.run_until_complete(asyncio.gather(*left, return_exceptions=True))
        finally:
            loop.close()
            events._set_running_loop(before)


asyncio.run = _run_async


def _execute(code):
    module = types.ModuleType('__main__')
    sys.modules['__main__'] = module
    out = _Out()
    saved = sys.stdout, sys.stderr, sys.stdin, os.getcwd()
    sys.stdout = sys.stderr = out
    sys.stdin = io.StringIO()
    folder = tempfile.TemporaryDirectory()
    os.chdir(folder.name)
    error = None
    try:
        exec(compile(code, FILE, 'exec'), module.__dict__)
    except SystemExit:
        pass
    except BaseException as e:
        error = _describe(e)
    finally:
        sys.stdout, sys.stderr, sys.stdin = saved[:3]
        os.chdir(saved[3])
        folder.cleanup()
    return module.__dict__, out.getvalue(), error


def _describe(e):
    if isinstance(e, SyntaxError) and e.filename == FILE:
        line, message = e.lineno, f'{type(e).__name__}: {e.msg}'
    else:
        lines = [f.lineno for f in traceback.extract_tb(e.__traceback__) if f.filename == FILE]
        line = lines[-1] if lines else None
        message = ''.join(traceback.format_exception_only(e)).strip().split('\n')[-1]
    return {'line': line, 'message': message[:300]}


# The checks run the code again with other data. The code is changed as a tree, not as text, so that
# every way to assign a value works: unpacking, two statements on a line, a literal over several lines.
_SCOPES = (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef, ast.Lambda, ast.ListComp, ast.SetComp, ast.DictComp, ast.GeneratorExp)


def _bound(node):
    """The names that a statement assigns, without those of functions and the like inside it."""
    if isinstance(node, _SCOPES) or (isinstance(node, ast.AnnAssign) and node.value is None):
        return set()
    names = {node.id} if isinstance(node, ast.Name) and isinstance(node.ctx, ast.Store) else set()
    return names.union(*map(_bound, ast.iter_child_nodes(node)))


def _assign(statements, values, inside):
    """Sets each of the values right after the statement that first assigns its name."""
    out = []
    for statement in statements:
        out.append(statement)
        is_function = isinstance(statement, (ast.FunctionDef, ast.AsyncFunctionDef))
        if is_function and not inside:
            continue
        # Look into blocks first, such as the body of \`if __name__ == "__main__":\`.
        for block in ('body', 'orelse', 'finalbody'):
            if getattr(statement, block, None) and not isinstance(statement, ast.ClassDef):
                setattr(statement, block, _assign(getattr(statement, block), values, inside))
        for handler in getattr(statement, 'handlers', []):
            handler.body = _assign(handler.body, values, inside)
        for name in [n for n in values if n in _bound(statement)]:
            out += ast.parse(f'{name} = {values.pop(name)!r}').body
    return out


def _set_names(tree, values):
    left = dict(values)
    tree.body = _assign(tree.body, left, inside=False)
    if left:  # assigned only inside a function
        tree.body = _assign(tree.body, left, inside=True)
    assert not left, left


# Replaces a value where it is written in an assignment, and nowhere else: a limit that happens to
# look like the data, as in a comparison, stays.
class _Swap(ast.NodeTransformer):
    def __init__(self, old, new):
        self.old, self.new, self.found = old, new, False

    def _replace(self, node):
        for part in ast.walk(node):
            for field, value in ast.iter_fields(part):
                if isinstance(value, list):
                    value[:] = [self._new(v) for v in value]
                elif isinstance(value, ast.AST):
                    setattr(part, field, self._new(value))
        return self._new(node)

    def _new(self, node):
        if not isinstance(node, (ast.Constant, ast.List, ast.Tuple)):
            return node
        try:
            value = ast.literal_eval(node)
        except ValueError:
            return node
        same = isinstance(value, (list, tuple)) and list(value) == self.old if isinstance(self.old, list) else value == self.old
        if not same:
            return node
        self.found = True
        return ast.parse(repr(self.new), mode='eval').body

    def visit_Assign(self, node):
        node.value = self._replace(node.value)
        return node

    visit_AnnAssign = visit_NamedExpr = lambda self, node: self.visit_Assign(node) if node.value else node


def _again(tree):
    namespace, printed, error = _execute(ast.fix_missing_locations(tree))
    assert not error, error
    return namespace, [line.rstrip() for line in printed.splitlines()]


def _rerun(code):
    # Returns what the code prints with other values for some of its variables.
    def rerun(**values):
        tree = ast.parse(code)
        _set_names(tree, values)
        return _again(tree)[1]
    return rerun


def _swapped(code):
    # Runs the code with other data in the place of what the task started with, and returns the
    # namespace, with \`printed\`. If the old data is not written out, \`name\` is set instead.
    def swapped(old, new, name):
        tree = ast.parse(code)
        swap = _Swap(old, new)
        tree = swap.visit(tree)
        if not swap.found:
            _set_names(tree, {name: new})
        namespace, printed = _again(tree)
        namespace['printed'] = printed
        return namespace
    return swapped


def run(code, checks):
    namespace, output, error = _execute(code)
    if error:
        return json.dumps({'error': error, 'output': output})
    results = []
    for test in json.loads(checks):
        namespace, printed, _ = _execute(code)
        namespace['printed'] = [line.rstrip() for line in printed.splitlines()]
        namespace['rerun'] = _rerun(code)
        namespace['swapped'] = _swapped(code)
        saved = sys.stdout, sys.stderr
        sys.stdout = sys.stderr = _Out()
        try:
            exec(compile(test, '<check>', 'exec'), namespace)
            results.append(True)
        except BaseException:
            results.append(False)
        finally:
            sys.stdout, sys.stderr = saved
    return json.dumps({'results': results, 'output': output})
`;

export function runner(pyodide) {
  const space = pyodide.globals.get('dict')();
  pyodide.runPython(HARNESS, { globals: space });
  const run = space.get('run');
  return (code, tests) => JSON.parse(run(code, JSON.stringify(tests)));
}
