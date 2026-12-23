(function () {
  "use strict";
  var root = document.documentElement;

  /* light and dark */
  var theme = document.getElementById("theme");
  function label() {
    theme.setAttribute("aria-label", root.dataset.theme === "light" ? "Switch to dark mode" : "Switch to light mode");
  }
  theme.addEventListener("click", function () {
    root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
    // Storage can be blocked by the browser; the switch still works, it just isn't remembered
    try { localStorage.setItem("academies.theme", root.dataset.theme); } catch (e) { }
    label();
  });
  label();

  /* the recording plays by itself (it has no sound) once it's on screen, unless the visitor asked for less movement */
  var demo = document.getElementById("demo");
  if (demo && "IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    var seen = new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting) return;
      seen.disconnect();
      demo.play().catch(function (e) { console.warn("The recording waits for a click:", e.message); });
    }, { threshold: .6 });
    seen.observe(demo);
  }

  /* the course cards move: they lean towards the mouse or the finger, and their picture runs. A tap or a click shows
     that for a moment before the course's page opens. Without this script, or for a visitor who asked for less
     movement, a card is a plain link. */
  var TAU = 2 * Math.PI;
  /* Gradient's picture (mission 0.1): the same sum as in the course, with the wave moving outwards */
  function swirl(card) {
    var box = card.querySelector(".picture"), W = 744, H = 324, STEPS = 1024;
    var canvas = document.createElement("canvas"), g = canvas.getContext("2d");
    canvas.width = W; canvas.height = H;
    var phase = new Uint16Array(W * H), colours = new Uint32Array(STEPS), image = g.createImageData(W, H);
    var out = new Uint32Array(image.data.buffer), shift = 0, last = 0;
    for (var j = 0; j < H; j++) for (var i = 0; i < W; i++) {
      var x = 2 * i / (W - 1) - 1, y = (2 * j / (H - 1) - 1) * H / W;
      var p = (20 * Math.sqrt(x * x + y * y) + 3 * Math.atan2(y, x)) / TAU;
      phase[j * W + i] = Math.floor((p - Math.floor(p)) * STEPS) % STEPS;
    }
    for (var s = 0; s < STEPS; s++) {
      var c = [0, 2, 4].map(function (k) { return Math.round(255 * (.5 + .5 * Math.cos(s / STEPS * TAU + k))); });
      colours[s] = (255 << 24 | c[2] << 16 | c[1] << 8 | c[0]) >>> 0;
    }
    function frame(now) {
      shift += Math.min(50, now - last) / 1000 * STEPS * .9; last = now;
      var by = STEPS - Math.floor(shift) % STEPS;
      for (var n = 0; n < out.length; n++) out[n] = colours[(phase[n] + by) % STEPS];
      g.putImageData(image, 0, 0);
      if (!canvas.isConnected) box.append(canvas);
      if (card.classList.contains("go")) requestAnimationFrame(frame); else last = 0;
    }
    return function () { if (!last) { last = performance.now(); requestAnimationFrame(frame); } };
  }
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) document.querySelectorAll(".card").forEach(function (card) {
    var link = card.querySelector("h4 a"), run = null, leaving = 0;
    function go() {
      card.classList.add("go");
      if (card.dataset.course === "gradient") { run = run || swirl(card); run(); }
    }
    function lean(e, most) {
      var r = card.getBoundingClientRect();
      card.style.setProperty("--ry", ((e.clientX - r.left) / r.width - .5) * 2 * most + "deg");
      card.style.setProperty("--rx", (.5 - (e.clientY - r.top) / r.height) * 2 * most + "deg");
    }
    function rest() {
      ["--rx", "--ry", "--press"].forEach(function (v) { card.style.removeProperty(v); });
      if (!leaving) card.classList.remove("go");
    }
    card.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") go(); });
    card.addEventListener("pointermove", function (e) { if (e.pointerType === "mouse") lean(e, 4); });
    card.addEventListener("pointerdown", function (e) { lean(e, 7); card.style.setProperty("--press", ".97"); });
    card.addEventListener("pointerup", function () { card.style.removeProperty("--press"); });
    card.addEventListener("pointerleave", rest);
    card.addEventListener("pointercancel", rest);
    link.addEventListener("click", function (e) {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;      // a new tab or window: leave it to the browser
      e.preventDefault();
      if (leaving) return;
      var seen = card.classList.contains("go");                          // a mouse has watched it already
      leaving = setTimeout(function () { location.href = link.href; }, seen ? 180 : 750);
      go();
    });
    window.addEventListener("pageshow", function () { leaving = 0; rest(); });       // back from the course's page
  });

  /* a course page's screenshots, opened large: arrow keys or buttons to move, Esc, the X or a click outside to leave.
     Without this script (or with Ctrl+click) each one is a plain link to its picture. */
  var viewer = document.getElementById("viewer");
  if (viewer) {
    var links = Array.prototype.slice.call(document.querySelectorAll(".shots a")), at = 0;
    var big = viewer.querySelector("img");
    var show = function (i) {
      at = (i + links.length) % links.length;
      big.src = links[at].href;
      big.alt = links[at].querySelector("img").alt;
      viewer.querySelector("p").textContent = links[at].parentNode.querySelector("figcaption").textContent;
      viewer.querySelector("small").textContent = (at + 1) + " of " + links.length;
    };
    links.forEach(function (a, i) {
      a.addEventListener("click", function (e) {
        if (e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        show(i);
        viewer.showModal();                       // Esc closes it: that's built into <dialog>
      });
    });
    viewer.querySelectorAll("[data-go]").forEach(function (b) {
      b.hidden = links.length < 2;
      b.addEventListener("click", function () { show(at + Number(b.dataset.go)); });
    });
    viewer.querySelector(".close").addEventListener("click", function () { viewer.close(); });
    viewer.addEventListener("click", function (e) { if (e.target === viewer) viewer.close(); });
    viewer.addEventListener("keydown", function (e) {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      show(at + (e.key === "ArrowRight" ? 1 : -1));
    });
    viewer.addEventListener("close", function () { links[at].focus(); });
  }

  /* the star ratings: read from each course's database (public_reviews() in its supabase/reviews.sql). A course's card,
     and the whole section, stay hidden until it has enough reviews (data-min) to mean something. Visitors write the messages, so they go in as text, never as HTML. */
  var SVG = "http://www.w3.org/2000/svg";
  function row() {
    var svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", "0 0 120 24"); svg.setAttribute("aria-hidden", "true");
    for (var i = 0; i < 5; i++) {
      var p = document.createElementNS(SVG, "path");
      p.setAttribute("transform", "translate(" + 24 * i + " 0)");
      p.setAttribute("d", "M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z");
      svg.append(p);
    }
    return svg;
  }
  function stars(n) {
    var el = document.createElement("span"), on = document.createElement("span");
    el.className = "stars"; on.style.width = (n / 5 * 100) + "%";
    el.setAttribute("role", "img"); el.setAttribute("aria-label", Number(n).toFixed(1).replace(".0", "") + " out of 5 stars");
    on.append(row()); el.append(row(), on);
    return el;
  }
  function text(tag, t) { var el = document.createElement(tag); el.textContent = t; return el; }
  function rate(card) {
    var score = card.querySelector(".score"), said = card.querySelector(".said");
    fetch(card.dataset.api + "/rest/v1/rpc/public_reviews", { method: "POST", body: "{}",
      headers: { apikey: card.dataset.key, "Content-Type": "application/json" } })
      .then(function (r) { if (!r.ok) throw new Error("public_reviews answered " + r.status); return r.json(); })
      .then(function (d) {
        if (d.count < Number(card.dataset.min)) return;
        score.replaceChildren(text("b", Number(d.average).toFixed(1)), stars(d.average),
          text("span", d.count + " reviews"));
        d.reviews.forEach(function (r) {
          var q = document.createElement("blockquote");
          q.append(stars(r.stars), text("p", r.message));
          said.append(q);
        });
        card.hidden = document.getElementById("reviews").hidden = false;
      })
      .catch(function (e) { console.error("The rating didn't load:", e); });
  }
  document.querySelectorAll(".rating").forEach(rate);
})();
