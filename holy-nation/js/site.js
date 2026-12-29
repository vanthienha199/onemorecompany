/* Holy Nation Prophetic Embassy */
(function () {
  "use strict";

  var WHATSAPP = "260774428826";
  var one = function (s, r) { return (r || document).querySelector(s); };
  var all = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* The date and weekday in Zambia, whatever the visitor's own clock zone is */
  function zambiaNow() {
    var t = new Date(Date.now() + 2 * 3600 * 1000);
    return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate(), weekday: t.getUTCDay() };
  }

  /* Phone menu: Escape and a tap outside close it */
  var mnav = one(".mnav");
  if (mnav) {
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && mnav.open) { mnav.open = false; one("summary", mnav).focus(); }
    });
    document.addEventListener("click", function (e) {
      if (mnav.open && !mnav.contains(e.target)) mnav.open = false;
    });
  }

  /* Service times: mark the service that is on today */
  var today = zambiaNow();
  all("[data-day]").forEach(function (el) {
    if (Number(el.getAttribute("data-day")) === today.weekday) el.classList.add("is-today");
  });

  /* Events: "Upcoming event" turns into "Past event" once the day is over in Zambia */
  all("[data-event-day]").forEach(function (el) {
    var p = el.getAttribute("data-event-day").split("-").map(Number);
    var days = Math.round((Date.UTC(p[0], p[1] - 1, p[2]) - Date.UTC(today.y, today.m, today.d)) / 86400000);
    var label = one("[data-event-label]", el);
    var left = one("[data-event-left]", el);
    if (days < 0) {
      el.classList.add("is-past");
      if (label) label.textContent = "Past event";
      if (left) left.hidden = true;
      all("[data-event-ask]", el).forEach(function (a) { a.hidden = true; });
    } else if (left) {
      left.textContent = days === 0 ? "Today" : days === 1 ? "Tomorrow" : "In " + days + " days";
      left.hidden = false;
    }
  });
  all("[data-until]").forEach(function (el) {
    var p = el.getAttribute("data-until").split("-").map(Number);
    if (Date.UTC(today.y, today.m, today.d) > Date.UTC(p[0], p[1] - 1, p[2])) el.hidden = true;
  });

  /* Prayer request: the three fields are written into one WhatsApp message */
  var form = one("#prayerForm");
  if (form) {
    form.setAttribute("novalidate", "");
    var fields = [
      { el: form.elements.name, err: one("#pfNameErr"), test: function (v) { return v.length > 0; }, msg: "Please write your name." },
      { el: form.elements.phone, err: one("#pfPhoneErr"), test: function (v) { return v.replace(/\D/g, "").length >= 7 && /^[0-9+()\s.-]+$/.test(v); }, msg: "Please write your phone number, using digits." },
      { el: form.elements.text, err: one("#pfTextErr"), test: function (v) { return v.length > 0; }, msg: "Please write your prayer request." }
    ];
    var check = function (f) {
      var ok = f.test(f.el.value.trim());
      f.el.setAttribute("aria-invalid", ok ? "false" : "true");
      f.err.textContent = ok ? "" : f.msg;
      return ok;
    };
    fields.forEach(function (f) {
      f.el.addEventListener("input", function () { if (f.el.getAttribute("aria-invalid") === "true") check(f); });
      f.el.addEventListener("blur", function () { if (f.el.value.trim()) check(f); });
    });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var bad = fields.filter(function (f) { return !check(f); });
      var sent = one("#pfSent");
      if (bad.length) { sent.hidden = true; bad[0].el.focus(); return; }
      var message = "Prayer request\n" +
        "Name: " + fields[0].el.value.trim() + "\n" +
        "Phone: " + fields[1].el.value.trim() + "\n\n" +
        fields[2].el.value.trim();
      var url = "https://wa.me/" + WHATSAPP + "?text=" + encodeURIComponent(message);
      one("#pfAgain").href = url;
      sent.hidden = false;
      sent.focus();
      window.location.href = url;
    });
  }

  /* Gallery: tap a photo to see it large (photos the church adds later are included) */
  var lb = one("#lb");
  if (lb && typeof lb.showModal === "function") {
    var img = one("#lbImg"), cap = one("#lbCap"), count = one("#lbCount"), at = 0, opener = null, shots = [];
    var show = function (i) {
      at = (i + shots.length) % shots.length;
      var a = shots[at];
      img.src = a.getAttribute("href");
      img.alt = one("img", a).alt;
      cap.textContent = a.getAttribute("data-shot");
      count.textContent = (at + 1) + " of " + shots.length;
    };
    document.addEventListener("click", function (e) {
      var a = e.target && e.target.closest ? e.target.closest("[data-shot]") : null;
      if (!a) return;
      e.preventDefault();
      shots = all("[data-shot]");
      opener = a;
      show(shots.indexOf(a));
      lb.showModal();
    });
    one("#lbPrev").addEventListener("click", function () { show(at - 1); });
    one("#lbNext").addEventListener("click", function () { show(at + 1); });
    one("#lbClose").addEventListener("click", function () { lb.close(); });
    one("#lbStage").addEventListener("click", function (e) { if (e.target !== img) lb.close(); });
    lb.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") show(at - 1);
      if (e.key === "ArrowRight") show(at + 1);
    });
    lb.addEventListener("close", function () { img.removeAttribute("src"); if (opener) opener.focus(); });
  }
})();
