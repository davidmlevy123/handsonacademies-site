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

  /* "who is it for", present once there are enough courses */
  var filter = document.querySelector(".filter");
  if (filter) {
    filter.hidden = false;
    filter.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      filter.querySelectorAll("button").forEach(function (o) { o.setAttribute("aria-pressed", String(o === b)); });
      document.querySelectorAll(".card").forEach(function (c) {
        c.hidden = b.dataset.show !== "" && c.dataset.group !== b.dataset.show;
      });
    });
  }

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

  /* the star ratings: read from each course's database (public_reviews() in its supabase/reviews.sql) when they come
     near the screen. Visitors write the messages, so they go in as text, never as HTML. */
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
        if (!d.count) { score.textContent = "No reviews yet. Yours could be the first."; return; }
        score.replaceChildren(text("b", Number(d.average).toFixed(1)), stars(d.average),
          text("span", d.count === 1 ? "1 review" : d.count + " reviews"));
        d.reviews.forEach(function (r) {
          var q = document.createElement("blockquote");
          q.append(stars(r.stars), text("p", r.message));
          said.append(q);
        });
      })
      .catch(function (e) { console.error(e); score.textContent = "The rating couldn't load just now."; });
  }
  var rated = document.querySelectorAll(".rating");
  if (!("IntersectionObserver" in window)) { rated.forEach(rate); return; }
  var near = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { near.unobserve(e.target); rate(e.target); } });
  }, { rootMargin: "400px" });
  rated.forEach(function (c) { near.observe(c); });
})();
