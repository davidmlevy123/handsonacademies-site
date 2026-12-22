/* Runs the visitor's Python off the page, so an endless loop can't freeze it (editor.js stops this worker instead). */
const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/";     // the same Python as the academies use

async function text(name) {
  const res = await fetch(new URL(name, self.location.href));
  if (!res.ok) throw new Error(`couldn't load ${name}, HTTP ${res.status}`);
  return res.text();
}

const ready = (async () => {
  const [{ loadPyodide }, turtle, harness] = await Promise.all([import(PYODIDE + "pyodide.mjs"), text("turtle.py"), text("harness.py")]);
  const py = await loadPyodide({ indexURL: PYODIDE });
  py.FS.mkdirTree("/try");
  py.FS.writeFile("/try/turtle.py", turtle);
  py.FS.writeFile("/try/try_harness.py", harness);
  py.runPython('import sys; sys.path.insert(0, "/try")');
  return py.pyimport("try_harness").run_json;
})();
ready.then(() => postMessage({ type: "ready" }), e => postMessage({ type: "fatal", error: String(e && e.message || e) }));

onmessage = async ({ data }) => {
  let run;
  try { run = await ready; } catch { return; }           // already reported as "fatal" above
  postMessage({ type: "started", id: data.id });
  postMessage({ type: "result", id: data.id, result: JSON.parse(run(data.code)) });
};
