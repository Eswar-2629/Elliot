import ast
import json
import logging
import platform
import shutil
import signal
import subprocess
import sys
import tempfile
from pathlib import Path

from .config import COACH_SANDBOX_MEMORY_MB, COACH_SANDBOX_TIME_SECONDS

try:
    import resource
except ImportError:
    resource = None

logger = logging.getLogger("elliot.interviews.sandbox")
ALLOWED_IMPORTS = {"bisect", "collections", "functools", "heapq", "itertools", "math", "operator", "re", "statistics"}
BLOCKED_CALLS = {"__import__", "compile", "eval", "exec", "getattr", "globals", "input", "locals", "open", "setattr", "vars"}
BLOCKED_MODULES = {
    "builtins", "ctypes", "importlib", "multiprocessing", "os", "pathlib", "resource", "shutil",
    "signal", "socket", "subprocess", "sys", "threading", "urllib",
}

RUNNER = r'''
import contextlib
import io
import json
import sys
from pathlib import Path

source = Path("/work/solution.py").read_text(encoding="utf-8")
namespace = {"__name__": "candidate_solution"}
with contextlib.redirect_stdout(io.StringIO()):
    exec(compile(source, "solution.py", "exec"), namespace, namespace)
function = namespace.get("solution") or namespace.get("solve")
if not callable(function):
    raise TypeError("Define a callable named solution(...) or solve(...)")
tests = json.loads(Path("/work/tests.json").read_text(encoding="utf-8"))
results = []
for index, case in enumerate(tests):
    args = case["input"]
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            actual = function(*args)
        expected = case["expected"]
        passed = actual == expected
        results.append({"case": index + 1, "passed": passed, "expected": expected, "actual": actual})
    except Exception as exc:
        results.append({"case": index + 1, "passed": False, "error": f"{type(exc).__name__}: {exc}"})
print(json.dumps(results, ensure_ascii=False))
'''


def _validate_code(code: str) -> None:
    if not code.strip() or len(code) > 40000:
        raise ValueError("Submit non-empty Python code up to 40,000 characters.")
    try:
        tree = ast.parse(code)
    except SyntaxError as exc:
        raise ValueError(f"Python syntax error on line {exc.lineno}: {exc.msg}") from exc
    for node in ast.walk(tree):
        if isinstance(node, (ast.Import, ast.ImportFrom)):
            if isinstance(node, ast.Import):
                names = [alias.name.split(".", 1)[0] for alias in node.names]
            else:
                names = [node.module.split(".", 1)[0]] if node.module else []
                if any(alias.name == "*" for alias in node.names):
                    raise ValueError("Wildcard imports are blocked by the coding sandbox.")
            blocked = set(names) & BLOCKED_MODULES
            not_allowed = set(names) - ALLOWED_IMPORTS
            if blocked or not_allowed:
                raise ValueError(f"Import blocked by the coding sandbox: {', '.join(sorted(blocked | not_allowed))}")
        if isinstance(node, ast.Name) and (node.id in BLOCKED_CALLS or node.id.startswith("__")):
            raise ValueError(f"Use of '{node.id}' is blocked by the coding sandbox.")
        if isinstance(node, ast.Attribute) and node.attr.startswith("__"):
            raise ValueError("Dunder attribute access is blocked by the coding sandbox.")


def _limits() -> None:
    if resource is None:
        raise RuntimeError("Resource limits are unavailable on this operating system.")
    memory = COACH_SANDBOX_MEMORY_MB * 1024 * 1024
    resource.setrlimit(resource.RLIMIT_CPU, (COACH_SANDBOX_TIME_SECONDS, COACH_SANDBOX_TIME_SECONDS + 1))
    resource.setrlimit(resource.RLIMIT_AS, (memory, memory))
    resource.setrlimit(resource.RLIMIT_FSIZE, (2 * 1024 * 1024, 2 * 1024 * 1024))
    resource.setrlimit(resource.RLIMIT_NOFILE, (32, 32))


def _bubblewrap_command(workdir: Path) -> list[str] | None:
    bwrap = shutil.which("bwrap")
    resolved_python = Path(sys.executable).resolve()
    if platform.system() != "Linux" or not bwrap:
        return None
    if not any(resolved_python.is_relative_to(Path(root)) for root in ("/usr", "/usr/local", "/bin")):
        return None
    command = [bwrap, "--unshare-net", "--unshare-pid", "--clearenv"]
    for root in ("/usr", "/bin", "/lib", "/lib64", "/usr/local"):
        if Path(root).exists():
            command.extend(["--ro-bind", root, root])
    cache = Path("/etc/ld.so.cache")
    if cache.exists():
        command.extend(["--ro-bind", str(cache), str(cache)])
    command.extend([
        "--proc", "/proc", "--dev", "/dev", "--tmpfs", "/tmp",
        "--bind", str(workdir), "/work", "--chdir", "/work",
        "--setenv", "PATH", "/usr/local/bin:/usr/bin:/bin",
        "--setenv", "HOME", "/tmp",
        "--setenv", "PYTHONIOENCODING", "utf-8",
        "--", str(resolved_python), "-I", "-c", RUNNER,
    ])
    return command


def run_test_cases(code: str, tests: list[dict]) -> dict:
    try:
        _validate_code(code)
    except ValueError as exc:
        logger.warning("Coding sandbox refused submission: %s", exc)
        raise
    command_builder = _bubblewrap_command
    if platform.system() != "Linux" or not shutil.which("bwrap"):
        return {
            "sandbox_available": False, "executed": False, "passed": 0, "total": len(tests), "results": [],
            "message": "OS-level isolation is unavailable. Code was not executed; use AI review only.",
        }

    try:
        with tempfile.TemporaryDirectory(prefix="elliot-coach-") as directory:
            workdir = Path(directory).resolve()
            (workdir / "solution.py").write_text(code, encoding="utf-8")
            (workdir / "tests.json").write_text(json.dumps(tests, ensure_ascii=False), encoding="utf-8")
            command = command_builder(workdir)
            if command is None:
                return {
                    "sandbox_available": False, "executed": False, "passed": 0, "total": len(tests), "results": [],
                    "message": "The Python runtime cannot be isolated safely on this OS. Code was not executed; use AI review only.",
                }
            try:
                completed = subprocess.run(
                    command, stdin=subprocess.DEVNULL, capture_output=True, text=True,
                    timeout=COACH_SANDBOX_TIME_SECONDS + 2, check=False,
                    env={"PATH": "/usr/local/bin:/usr/bin:/bin", "HOME": "/tmp", "PYTHONIOENCODING": "utf-8"},
                    preexec_fn=_limits,
                )
            except subprocess.TimeoutExpired:
                logger.warning("Coding sandbox timed out")
                return {
                    "sandbox_available": True, "executed": True, "timed_out": True,
                    "passed": 0, "total": len(tests), "results": [],
                    "message": f"Execution exceeded {COACH_SANDBOX_TIME_SECONDS} seconds and was stopped.",
                }
            if completed.returncode != 0:
                if "Creating new namespace failed" in completed.stderr or "Operation not permitted" in completed.stderr:
                    logger.warning("OS refused sandbox namespace; submission was not executed")
                    return {
                        "sandbox_available": False, "executed": False, "passed": 0,
                        "total": len(tests), "results": [],
                        "message": "OS-level isolation could not be established. Code was not executed; use AI review only.",
                    }
                if completed.returncode in {-signal.SIGXCPU, 128 + signal.SIGXCPU}:
                    return {
                        "sandbox_available": True, "executed": True, "timed_out": True,
                        "passed": 0, "total": len(tests), "results": [],
                        "message": f"CPU time exceeded {COACH_SANDBOX_TIME_SECONDS} seconds and execution was stopped.",
                    }
                error = completed.stderr.strip()[:1200] or f"Sandbox exited with status {completed.returncode}"
                logger.warning("Coding sandbox failed returncode=%s", completed.returncode)
                return {
                    "sandbox_available": True, "executed": True, "passed": 0, "total": len(tests),
                    "results": [], "message": error,
                }
            try:
                results = json.loads(completed.stdout)
            except json.JSONDecodeError as exc:
                logger.exception("Coding sandbox returned invalid output")
                raise RuntimeError("Sandbox returned invalid test output") from exc
            return {
                "sandbox_available": True, "executed": True,
                "passed": sum(1 for item in results if item.get("passed")),
                "total": len(tests), "results": results,
                "message": "Executed with network disabled, a temporary working directory, and process time/memory limits. This is a safety measure, not a guarantee.",
            }
    except OSError:
        logger.exception("Coding sandbox failed to start")
        raise
