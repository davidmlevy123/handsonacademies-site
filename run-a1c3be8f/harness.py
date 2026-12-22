"""Runs the visitor's program for the home page's editor, inside the browser's Python (Pyodide, see worker.js)."""
import contextlib
import json
import sys
import traceback

FILE = "main.py"
OUT_LIMIT = 20_000


class TooMuchOutput(Exception):
    pass


class _Out:
    def __init__(self):
        self.parts, self.n = [], 0

    def write(self, s):
        self.n += len(s)
        if self.n > OUT_LIMIT:
            raise TooMuchOutput("This program printed too much. Is there a loop that never ends?")
        self.parts.append(s)
        return len(s)

    def flush(self):
        pass


def _no_input(prompt=""):
    raise RuntimeError("input() works in the course's lab, but not in this small editor")


def run(code):
    """{out, error, line, drawing}: error is None when the program ran to its end. The program starts with a turtle
    called t, so the editor can show just the interesting lines."""
    sys.modules.pop("turtle", None)              # a fresh turtle for every run
    import turtle
    out, error, line = _Out(), None, None
    names = {"__name__": "__main__", "input": _no_input, "turtle": turtle, "t": turtle.Turtle()}
    try:
        with contextlib.redirect_stdout(out):
            exec(compile(code, FILE, "exec"), names)
    except SystemExit:
        pass
    except SyntaxError as e:
        error, line = f"{type(e).__name__}: {e.msg}", e.lineno
    except BaseException as e:                   # whatever the visitor's program raised is shown to them
        error = str(e) if isinstance(e, TooMuchOutput) else "".join(traceback.format_exception_only(e)).strip()
        mine = [f.lineno for f in traceback.extract_tb(e.__traceback__) if f.filename == FILE]
        line = mine[-1] if mine else None
    drawing = turtle.record()
    return {"out": "".join(out.parts), "error": error, "line": line, "bg": drawing["bg"], "ops": drawing["ops"],
            "truncated": drawing["truncated"]}


def run_json(code):
    return json.dumps(run(code))
