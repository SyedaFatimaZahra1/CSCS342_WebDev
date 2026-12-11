"""Local educational Python tracer for AlgoTrace.

This is a demonstration runner, NOT a hardened sandbox for untrusted code.
"""
import ast
import json
import subprocess
import sys

MAX_CODE_SIZE = 20_000
MAX_STEPS = 400
TIME_LIMIT = 5
MAX_LINKED_NODES = 40
ALLOWED_IMPORTS = {"math", "random", "collections"}
FORBIDDEN_NAMES = {"open", "exec", "eval", "__import__", "os", "sys", "subprocess"}


def detect_structure(code):
    try:
        tree = ast.parse(code)
    except (SyntaxError, TypeError):
        return "array"
    names, attrs = set(), set()
    methods_by_name = {}
    has_deque = False
    uses_queue = False
    for node in ast.walk(tree):
        if isinstance(node, ast.Name):
            names.add(node.id.lower())
        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            names.add(node.name.lower())
        elif isinstance(node, ast.Attribute):
            attrs.add(node.attr.lower())
        elif isinstance(node, ast.Call):
            if isinstance(node.func, ast.Name) and node.func.id == "deque":
                has_deque = True
            if isinstance(node.func, ast.Attribute) and isinstance(node.func.value, ast.Name):
                receiver = node.func.value.id.lower()
                method = node.func.attr.lower()
                methods_by_name.setdefault(receiver, set()).add(method)
                if method == "pop" and not node.args:
                    methods_by_name[receiver].add("pop_no_args")
                if method == "pop" and node.args and isinstance(node.args[0], ast.Constant) and node.args[0].value == 0:
                    uses_queue = True
    if "next" in attrs or names.intersection({"head", "tail", "node"}):
        return "linkedlist"
    if has_deque or uses_queue or names.intersection({"queue", "enqueue", "dequeue"}) or "popleft" in attrs:
        return "queue"
    if names.intersection({"stack", "push"}) or "push" in attrs:
        return "stack"
    if any("append" in methods and "pop_no_args" in methods for methods in methods_by_name.values()):
        return "stack"
    return "array"


def validate_code(code):
    if not isinstance(code, str) or not code.strip():
        return "Please provide some Python code.", None
    if len(code.encode("utf-8")) > MAX_CODE_SIZE:
        return "Code must be 20 KB or smaller.", None
    try:
        tree = ast.parse(code)
    except SyntaxError as exc:
        return exc.msg, exc.lineno
    for node in ast.walk(tree):
        if isinstance(node, (ast.Import, ast.ImportFrom)):
            modules = ([a.name.split(".")[0] for a in node.names]
                       if isinstance(node, ast.Import)
                       else ([node.module.split(".")[0]] if node.module else []))
            for module in modules:
                if module not in ALLOWED_IMPORTS:
                    return f"Importing '{module}' is not allowed.", getattr(node, "lineno", None)
            if isinstance(node, ast.ImportFrom) and node.level:
                return "Relative imports are not allowed.", node.lineno
        if isinstance(node, ast.Name) and node.id in FORBIDDEN_NAMES:
            return f"Using '{node.id}' is not allowed.", getattr(node, "lineno", None)
        if isinstance(node, ast.Attribute) and (node.attr in FORBIDDEN_NAMES or node.attr.startswith("__")):
            return f"Using '{node.attr}' is not allowed.", getattr(node, "lineno", None)
    return None, None


# The child process traces only code compiled with this filename. Snapshots are
# taken at the NEXT trace event, so they show the state after the pending line.
WORKER_CODE = r'''
import builtins, collections, json, math, random, re, sys
source = sys.argv[1]
MAX_STEPS, MAX_NODES = 400, 40
filename = "<algotrace_user>"
safe_modules = {"math": math, "random": random, "collections": collections}
def safe_import(name, globals=None, locals=None, fromlist=(), level=0):
    root = name.split(".")[0]
    if level or root not in safe_modules:
        raise ImportError("This import is not allowed.")
    return safe_modules[root]
safe_builtins = {name: getattr(builtins, name) for name in (
    "abs", "all", "any", "bool", "dict", "enumerate", "filter", "float",
    "int", "len", "list", "map", "max", "min", "print", "range", "reversed",
    "round", "set", "slice", "sorted", "str", "sum", "tuple", "zip",
    "isinstance", "hasattr", "getattr", "setattr", "type", "object", "property",
    "staticmethod", "classmethod", "super", "Exception", "ValueError", "TypeError",
    "IndexError", "KeyError", "ZeroDivisionError", "AssertionError", "RuntimeError",
    "StopIteration", "__build_class__")}
safe_builtins["__import__"] = safe_import

def short(value):
    try: result = repr(value)
    except Exception: result = "<value>"
    return result if len(result) <= 100 else result[:97] + "..."

def linked_items(value):
    result, seen, current = [], set(), value
    while current is not None and len(result) < MAX_NODES:
        marker = id(current)
        if marker in seen:
            result.append("<cycle>"); break
        seen.add(marker)
        if not hasattr(current, "next"): break
        if hasattr(current, "data"): item = current.data
        elif hasattr(current, "value"): item = current.value
        else: item = short(current)
        result.append(short(item))
        current = current.next
    return result

def snapshot(frame):
    variables, structures, seen_structures = {}, [], set()
    combined = dict(frame.f_globals)
    combined.update(frame.f_locals)
    def add_structure(name, value):
        marker = (name, id(value))
        if marker in seen_structures: return
        seen_structures.add(marker)
        lower = name.lower()
        if isinstance(value, collections.deque): kind = "queue"
        elif lower in stack_names: kind = "stack"
        elif lower in queue_names: kind = "queue"
        else: kind = "array"
        structures.append({"name": name, "kind": kind,
                           "items": [short(x) for x in list(value)[:MAX_NODES]],
                           "head_index": None, "changed": []})
    for name, value in combined.items():
        if name.startswith("__") or name == "builtins": continue
        if isinstance(value, (str, int, float, bool, type(None), list, tuple, collections.deque)):
            variables[name] = short(value)
        if isinstance(value, (list, tuple, collections.deque)):
            add_structure(name, value)
        elif hasattr(value, "next"):
            variables[name] = short(value)
            structures.append({"name": name, "kind": "linkedlist", "items": linked_items(value),
                               "head_index": 0, "changed": []})
        elif hasattr(value, "__dict__") and not isinstance(value, type):
            # Include list attributes on ordinary class instances (e.g. obj.items).
            try: attributes = vars(value).items()
            except Exception: attributes = []
            for attr_name, attr_value in attributes:
                if isinstance(attr_value, (list, tuple, collections.deque)):
                    add_structure(name + "." + attr_name, attr_value)
                elif hasattr(attr_value, "next"):
                    structures.append({"name": name + "." + attr_name, "kind": "linkedlist",
                                       "items": linked_items(attr_value), "head_index": 0, "changed": []})
    return variables, structures

# Build a conservative operation lookup using syntax, not broad substring matches.
try:
    parsed = __import__('ast').parse(source)
except Exception:
    parsed = None
line_ops = {}
stack_names, queue_names = {"stack", "s"}, {"queue", "q"}
if parsed:
    methods_by_name = {}
    for candidate in __import__('ast').walk(parsed):
        if isinstance(candidate, __import__('ast').Call) and isinstance(candidate.func, __import__('ast').Attribute) and isinstance(candidate.func.value, __import__('ast').Name):
            receiver = candidate.func.value.id.lower()
            method = candidate.func.attr.lower()
            methods_by_name.setdefault(receiver, set()).add(method)
            if method == "pop" and not candidate.args:
                methods_by_name[receiver].add("pop_no_args")
            if method == "pop" and candidate.args and isinstance(candidate.args[0], __import__('ast').Constant) and candidate.args[0].value == 0:
                queue_names.add(receiver)
            if candidate.func.attr in ("popleft", "appendleft"):
                queue_names.add(receiver)
    for receiver, methods in methods_by_name.items():
        if "append" in methods and "pop_no_args" in methods: stack_names.add(receiver)
    for node in __import__('ast').walk(parsed):
        if not hasattr(node, "lineno"): continue
        op = None
        if isinstance(node, __import__('ast').Call):
            f = node.func
            if isinstance(f, __import__('ast').Attribute):
                attr = f.attr
                target = f.value.id.lower() if isinstance(f.value, __import__('ast').Name) else ""
                if attr == "append":
                    op = "push" if target in stack_names else ("enqueue" if target in queue_names else "append")
                elif attr == "popleft" or (attr == "pop" and node.args and isinstance(node.args[0], __import__('ast').Constant) and node.args[0].value == 0): op = "dequeue"
                elif attr == "pop": op = "pop" if target in stack_names else "delete"
                elif attr == "insert": op = "insert"
                elif attr in ("remove",): op = "delete"
                elif attr in ("enqueue",): op = "enqueue"
                elif attr in ("dequeue",): op = "dequeue"
                elif attr in ("push",): op = "push"
            elif isinstance(f, __import__('ast').Name):
                if f.id == "enqueue": op = "enqueue"
                elif f.id == "dequeue": op = "dequeue"
                elif f.id == "push": op = "push"
        ast = __import__('ast')
        if isinstance(node, ast.Assign):
            targets = node.targets
            if any(isinstance(target, ast.Attribute) and target.attr == "next" for target in targets):
                value = node.value
                if isinstance(value, ast.Attribute) and value.attr == "next":
                    # head.next = head.next.next skips and therefore deletes a node.
                    if ast.unparse(value.value) == ast.unparse(targets[0]):
                        op = "delete"
                elif isinstance(value, ast.Call):
                    op = "insert"
                elif isinstance(value, ast.Name) and value.id.lower() != "previous":
                    op = "insert"
        if isinstance(node, ast.Delete): op = "delete"
        if isinstance(node, ast.For) and isinstance(node.iter, ast.Name): op = "traverse"
        if op: line_ops[node.lineno] = op

steps, previous, pending = [], {}, {}
truncated = False
recording = True

def append_pending(frame):
    global truncated, recording
    frame_key = id(frame)
    if frame_key not in pending or not recording: return
    if len(steps) >= MAX_STEPS:
        truncated = True
        recording = False
        pending.pop(frame_key, None)
        return
    variables, structures = snapshot(frame)
    for structure in structures:
        key = structure["name"]
        old = previous.get(key, [])
        new = structure["items"]
        structure["changed"] = [i for i in range(max(len(old), len(new)))
            if (old[i] if i < len(old) else None) != (new[i] if i < len(new) else None)]
        previous[key] = list(new)
    line_no, func = pending.pop(frame_key)
    operation = line_ops.get(line_no)
    # Resolve append more accurately from the named receiver's current structure kind.
    if operation == "append":
        line = source.splitlines()[line_no - 1] if line_no <= len(source.splitlines()) else ""
        m = re.search(r"\b([A-Za-z_]\w*)\.append\s*\(", line)
        if m:
            found = next((s for s in structures if s["name"] == m.group(1)), None)
            if found and found["kind"] == "stack": operation = "push"
            elif found and found["kind"] == "queue": operation = "enqueue"
    steps.append({"index": len(steps), "line": line_no, "event": "line", "func": func,
                  "variables": variables, "structures": structures,
                  "operation": operation or "other", "explanation": ""})

def trace(frame, event, arg):
    if frame.f_code.co_filename != filename: return trace
    if not recording: return trace
    if event == "line":
        append_pending(frame)  # Previous line has now executed.
        if recording: pending[id(frame)] = (frame.f_lineno, frame.f_code.co_name)
    elif event == "return":
        append_pending(frame)  # Flush final executed line in this frame.
    return trace

namespace = {"__builtins__": safe_builtins, "__name__": "__main__"}
try:
    compiled = compile(source, filename, "exec")
    sys.settrace(trace)
    exec(compiled, namespace, namespace)
    sys.settrace(None)
    print(json.dumps({"ok": True, "steps": steps, "truncated": truncated}))
except BaseException as exc:
    sys.settrace(None)
    line = None
    tb = exc.__traceback__
    while tb:
        if tb.tb_frame.f_code.co_filename == filename: line = tb.tb_lineno
        tb = tb.tb_next
    print(json.dumps({"ok": False, "message": str(exc) or type(exc).__name__,
                      "line": line, "steps": []}))
'''


def _error_result(message, line, code):
    return {"ok": False, "error": {"message": message, "line": line},
            "structure": detect_structure(code), "total_steps": 0,
            "operations": {"push": 0, "pop": 0, "enqueue": 0, "dequeue": 0,
                           "insert": 0, "delete": 0, "append": 0, "other": 0},
            "truncated": False, "steps": []}


def run_trace(code):
    error, line = validate_code(code)
    if error:
        return _error_result(error, line, code if isinstance(code, str) else "")
    try:
        result = subprocess.run([sys.executable, "-c", WORKER_CODE, code],
                                capture_output=True, text=True, timeout=TIME_LIMIT,
                                encoding="utf-8", errors="replace")
        if not result.stdout.strip():
            return _error_result(result.stderr.strip() or "The program could not be traced.", None, code)
        data = json.loads(result.stdout.strip().splitlines()[-1])
    except subprocess.TimeoutExpired:
        return _error_result("The program took longer than 5 seconds and was stopped.", None, code)
    except Exception as exc:
        return _error_result("Tracing failed: " + str(exc), None, code)
    if not data.get("ok"):
        return _error_result(data.get("message", "Program error."), data.get("line"), code)
    from .explain import explain_step
    steps = data.get("steps", [])
    operations = {"push": 0, "pop": 0, "enqueue": 0, "dequeue": 0,
                  "insert": 0, "delete": 0, "append": 0, "other": 0}
    for step in steps:
        operation = step.get("operation")
        operations[operation if operation in operations else "other"] += 1
        step["explanation"] = explain_step(step)
    return {"ok": True, "error": None, "structure": detect_structure(code),
            "total_steps": len(steps), "operations": operations,
            "truncated": bool(data.get("truncated", False)), "steps": steps}
