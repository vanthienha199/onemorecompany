/* Kingdom Life Tabernacle */
(function () {
  "use strict";
  var one = function (s, r) { return (r || document).querySelector(s); };
  var all = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* Phone menu: Escape and a tap outside close it */
  var mnav = one(".mnav");
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && mnav.open) { mnav.open = false; one("summary", mnav).focus(); }
  });
  document.addEventListener("click", function (e) {
    if (mnav.open && !mnav.contains(e.target)) mnav.open = false;
  });

  /* Mark today's service. Liberia keeps UTC all year. */
  var today = new Date().getUTCDay();
  all("[data-day]").forEach(function (el) {
    if (Number(el.getAttribute("data-day")) !== today) return;
    el.classList.add("is-today");
    var tag = document.createElement("span");
    tag.className = "today";
    tag.textContent = "Today";
    one("h2, .day", el).appendChild(document.createTextNode(" "));
    one("h2, .day", el).appendChild(tag);
  });

  /* Gallery: tap a photo to see it large */
  var shots = all("[data-shot]"), lb = one("#lb");
  if (shots.length && lb && typeof lb.showModal === "function") {
    var img = one("#lbImg"), at = 0;
    var show = function (i) {
      at = (i + shots.length) % shots.length;
      img.src = shots[at].getAttribute("href");
      img.alt = one("img", shots[at]).alt;
      one("#lbCap").textContent = shots[at].getAttribute("data-shot");
      one("#lbCount").textContent = (at + 1) + " of " + shots.length;
    };
    shots.forEach(function (a, i) {
      a.addEventListener("click", function (e) { e.preventDefault(); show(i); lb.showModal(); });
    });
    one("#lbPrev").addEventListener("click", function () { show(at - 1); });
    one("#lbNext").addEventListener("click", function () { show(at + 1); });
    one("#lbClose").addEventListener("click", function () { lb.close(); });
    one("#lbStage").addEventListener("click", function (e) { if (e.target !== img) lb.close(); });
    lb.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") show(at - 1);
      if (e.key === "ArrowRight") show(at + 1);
    });
    lb.addEventListener("close", function () { img.removeAttribute("src"); shots[at].focus(); });
  }
})();
