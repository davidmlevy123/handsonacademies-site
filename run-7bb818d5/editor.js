/* The home page's editor: a small program, real Python in a worker, and the drawing on the mat.

   While only the angle differs from the program the page came with, the picture is worked out right here, so the
   slider is instant. Any other change runs in real Python (several MB), which starts downloading as soon as someone
   touches the program: a tap, a click, the keyboard, or the mouse resting on the code. */
const RUN_SECONDS = 10, MOST_SHAPES = 8000, RADIUS = 212;
const $ = id => document.getElementById(id);
const code = $("code"), paint = $("paint"), slider = $("angle"), runButton = $("run"), say = $("say"), art = $("drawing");
const SVG = "http://www.w3.org/2000/svg";
const START = code.defaultValue;
const TURN = /(\bt\.left\(\s*)(\d+(?:\.\d+)?)(\s*\))/;

/* ---------------------------------------------------------------- the drawing */
function shape(tag, attrs, words) {
  const el = document.createElementNS(SVG, tag);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  if (words !== undefined) el.textContent = words;
  return el;
}

/* ops: what the turtle recorded, see record() in Launchpad's kit/turtle.py. Returns how many shapes were left out. */
function draw(ops, bg) {
  const cleared = ops.findLastIndex(o => o[0] === "C");
  const all = ops.slice(cleared + 1).filter(o => "LFDWS".includes(o[0]));
  const shown = all.slice(0, MOST_SHAPES);
  const pts = shown.flatMap(o => o[0] === "L" ? [[o[1], o[2]], [o[3], o[4]]] : o[0] === "F" ? o[2]
    : o[0] === "D" ? [[o[1] - o[3] / 2, o[2] - o[3] / 2], [o[1] + o[3] / 2, o[2] + o[3] / 2]] : [[o[1], o[2]]]);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, far = 0;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const cx = pts.length ? (x0 + x1) / 2 : 0, cy = pts.length ? (y0 + y1) / 2 : 0;
  for (const [x, y] of pts) far = Math.max(far, Math.hypot(x - cx, y - cy));
  const k = RADIUS / Math.max(far, 1), X = x => ((x - cx) * k).toFixed(1), Y = y => ((cy - y) * k).toFixed(1);
  const out = [];
  if (bg && bg !== "white") out.push(shape("circle", { r: 236, fill: bg, stroke: "none" }));
  let run = null;                                        // lines that follow on in one colour become one path
  for (const o of shown) {
    if (o[0] === "L") {
      const width = Math.max(1.9, o[6] > 1 ? o[6] * k : 0);
      if (!run || run.colour !== o[5] || run.width !== width) out.push((run = { colour: o[5], width, d: "" }));
      run.d += `M${X(o[1])} ${Y(o[2])}L${X(o[3])} ${Y(o[4])}`;
      continue;
    }
    run = null;
    if (o[0] === "F") out.push(shape("polygon", { points: o[2].map(p => X(p[0]) + "," + Y(p[1])).join(" "), fill: o[3], stroke: "none" }));
    else if (o[0] === "D") out.push(shape("circle", { cx: X(o[1]), cy: Y(o[2]), r: Math.max(1, o[3] / 2 * k), fill: o[4], stroke: "none" }));
    else if (o[0] === "W") out.push(shape("text", { x: X(o[1]), y: Y(o[2]), fill: o[4], stroke: "none", "font-size": Math.max(12, o[6] * k),
      "text-anchor": { center: "middle", right: "end" }[o[5]] || "start" }, o[3]));
    else out.push(shape("path", { d: "M10 0-7 6-3 0-7-6z", fill: o[5], stroke: o[4], transform: `translate(${X(o[1])} ${Y(o[2])}) rotate(${-o[3]})` }));
  }
  art.replaceChildren(...out.map(o => o instanceof Element ? o : shape("path", { d: o.d, stroke: o.colour, "stroke-width": o.width })));
  return all.length - shown.length;
}

/* What the page's own program records, for any angle */
function spiral(angle) {
  const ops = [], colours = ["cyan", "magenta", "yellow", "orange"];
  let x = 0, y = 0;
  for (let i = 0; i < 120; i++) {
    const a = angle * i * Math.PI / 180, nx = x + 2 * i * Math.cos(a), ny = y + 2 * i * Math.sin(a);
    ops.push(["L", x, y, nx, ny, colours[i % 4], 1]);
    x = nx; y = ny;
  }
  return ops;
}

/* The turn in the code, marked on the protractor from 0 at the right */
function mark() {
  const m = code.value.match(TURN), arc = $("arc");
  slider.disabled = !m;
  if (!m) return arc.setAttribute("d", "");
  const deg = Math.min(359.9, Number(m[2])), a = deg * Math.PI / 180;
  if (document.activeElement !== slider) slider.value = m[2];
  arc.setAttribute("d", `M262 0A262 262 0 ${deg > 180 ? 1 : 0} 0 ${(262 * Math.cos(a)).toFixed(1)} ${(-262 * Math.sin(a)).toFixed(1)}`);
}

/* ---------------------------------------------------------------- the editor: a textarea over its coloured copy */
const TOKEN = /(#.*)|("(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|\b(import|as|from|for|in|if|elif|else|while|def|return|and|or|not|True|False|None|break|continue|class|try|except)\b|\b(\d+(?:\.\d+)?)\b/g;
const KIND = ["", "c", "s", "k", "n"];
function colour() {
  const parts = [];
  let at = 0;
  for (const m of code.value.matchAll(TOKEN)) {
    const span = document.createElement("span");
    span.className = KIND[m.findIndex((g, i) => i > 0 && g !== undefined)];
    span.textContent = m[0];
    parts.push(code.value.slice(at, m.index), span);
    at = m.index + m[0].length;
  }
  paint.replaceChildren(...parts, code.value.slice(at) + "\n");
  code.rows = Math.min(14, Math.max(8, code.value.split("\n").length));
  $("reset").hidden = code.value === START;
  sync();
  mark();
}
function sync() { paint.style.transform = `translate(${-code.scrollLeft}px, ${-code.scrollTop}px)`; }
function tell(kind, text) { say.className = kind; say.textContent = text; }

/* The angle, if that is all that was changed; otherwise null */
function onlyAngle() {
  const m = code.value.match(TURN);
  return m && code.value.trimEnd().replace(TURN, "$1#$3") === START.trimEnd().replace(TURN, "$1#$3") ? Number(m[2]) : null;
}
function changed() {
  stopRun();
  colour();
  const angle = onlyAngle();
  if (angle !== null) { draw(spiral(angle)); tell("", ""); } else { python(); tell("", "Press Run to see what it draws."); }
}
code.addEventListener("scroll", sync);
/* A head start, so that Run is quick: the first download is the slow part */
const program = code.closest(".program");
let resting = 0;
program.addEventListener("pointerdown", () => python());
program.addEventListener("focusin", () => python());
code.addEventListener("pointerenter", e => { if (e.pointerType === "mouse" && !navigator.connection?.saveData) resting = setTimeout(python, 250); });
code.addEventListener("pointerleave", () => clearTimeout(resting));
code.addEventListener("input", changed);
code.addEventListener("keydown", e => {
  if (e.key !== "Enter" || e.isComposing) return;
  e.preventDefault();
  if (e.ctrlKey || e.metaKey) return go();
  const line = code.value.slice(0, code.selectionStart).split("\n").pop();
  code.setRangeText("\n" + line.match(/^ */)[0] + (/:\s*$/.test(line) ? "    " : ""), code.selectionStart, code.selectionEnd, "end");
  changed();
});
let soon = 0;
slider.addEventListener("input", () => {
  code.value = code.value.replace(TURN, (_, a, n, b) => a + slider.value + b);
  changed();
  if (onlyAngle() === null) { clearTimeout(soon); soon = setTimeout(go, 250); }
});
$("reset").addEventListener("click", () => { code.value = START; changed(); code.focus(); });

/* ---------------------------------------------------------------- Python */
let worker = null, isReady = false, runId = 0, timer = 0, busy = false;
function python() {
  if (worker) return worker;
  isReady = false;
  worker = new Worker(new URL("worker.js", import.meta.url), { type: "module" });
  worker.onmessage = ({ data: m }) => {
    if (m.type === "ready") { isReady = true; return; }
    if (m.type === "fatal") return broken(m.error);
    if (m.id !== runId) return;
    if (m.type === "started") {
      tell("", "Running…");
      timer = setTimeout(() => { drop(); idle(); tell("bad", `Stopped after ${RUN_SECONDS} seconds. Is there a loop that never ends?`); }, RUN_SECONDS * 1000);
    } else { clearTimeout(timer); idle(); show(m.result); }
  };
  worker.onerror = e => broken(e.message || "the worker didn't start");
  return worker;
}
function drop() { clearTimeout(timer); if (worker) worker.terminate(); worker = null; }
function idle() { busy = false; runButton.disabled = false; }
function stopRun() { clearTimeout(soon); if (busy) { if (isReady) drop(); runId++; idle(); } }
function broken(why) {
  const asked = busy;
  drop(); idle();
  console.error("Python didn't load:", why);
  if (asked) tell("bad", "Python couldn't load. Check your connection and press Run to try again.");
}
function go() {
  if (busy) return;
  const angle = onlyAngle();
  if (angle !== null) { draw(spiral(angle)); return tell("", "Done. Now change something else, like a colour."); }
  busy = true;
  runButton.disabled = true;
  const w = python();
  tell("", isReady ? "Running…" : "Getting Python ready. The first time can take a minute on a slow connection…");
  w.postMessage({ id: ++runId, code: code.value });
}
runButton.addEventListener("click", go);

function show(r) {
  const left = draw(r.ops, r.bg), printed = r.out.trimEnd();
  if (r.error) return tell("bad", (r.line ? `Line ${r.line}: ` : "") + r.error);
  const notes = [];
  if (printed) notes.push("Printed: " + (printed.length > 300 ? printed.slice(0, 300) + "…" : printed));
  if (left || r.truncated) notes.push(`That's a big drawing: only the first ${MOST_SHAPES} shapes are shown.`);
  if (!r.ops.some(o => "LFDWS".includes(o[0]))) notes.push("It ran, but nothing was drawn.");
  tell("", notes.join("\n") || "Done. Real Python drew that.");
}

code.value = START;                                       // some browsers bring back old text after a reload
colour();
draw(spiral(Number(START.match(TURN)[2])));
$("controls").hidden = false;
code.readOnly = false;
