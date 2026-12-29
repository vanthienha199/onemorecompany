/* Holy Nation Prophetic Embassy: events and photos the church posts itself (from the Manage page).
   If this file or the feed fails, the pages simply stay as they are. Everything is written as plain text, never as HTML. */
(function () {
  "use strict";

  var API = "/_cms/holy-nation";
  var WHATSAPP = "260774428826";
  var CHURCH = "Holy Nation Prophetic Embassy";
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function parts(day) {
    var p = day.split("-").map(Number);
    var t = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    return { y: p[0], m: p[1], d: p[2], utc: t.getTime(), weekday: DAYS[t.getUTCDay()], month: MONTHS[p[1] - 1] };
  }
  function longDate(day) {
    var p = parts(day);
    return p.weekday + ", " + p.d + " " + p.month + " " + p.y;
  }
  function daysFrom(today, day) {
    return Math.round((parts(day).utc - parts(today).utc) / 86400000);
  }
  function fact(dl, label, value) {
    if (!value) return;
    var row = el("div");
    row.appendChild(el("dt", "", label));
    row.appendChild(el("dd", "", value));
    dl.appendChild(row);
  }

  function poster(e, today) {
    var p = parts(e.day), left = daysFrom(today, e.day), past = left < 0;
    var art = el("article", "poster" + (e.img ? " has-flyer" : " no-photo") + (past ? " is-past" : ""));
    art.setAttribute("aria-labelledby", "ev-" + e.id);

    var date = el("div", "poster-date");
    var state = el("span", "p-state");
    state.appendChild(el("span", "", past ? "Past event" : "Upcoming event"));
    if (!past) state.appendChild(el("span", "p-left", left === 0 ? "Today" : left === 1 ? "Tomorrow" : "In " + left + " days"));
    date.appendChild(state);
    var time = el("time", "p-day", String(p.d));
    time.setAttribute("datetime", e.day);
    date.appendChild(time);
    var month = el("span", "p-month", p.month + " " + p.y + " ");
    month.appendChild(el("small", "", p.weekday));
    date.appendChild(month);
    art.appendChild(date);

    if (e.img) {
      var ph = el("div", "poster-photo");
      var a = el("a");
      a.href = e.img;
      a.target = "_blank";
      a.rel = "noopener";
      a.setAttribute("aria-label", "Open the picture for " + e.title);
      var pic = el("picture");
      var img = el("img");
      img.src = e.img;
      img.alt = "Picture for the event " + e.title;
      img.loading = "lazy";
      img.decoding = "async";
      pic.appendChild(img);
      a.appendChild(pic);
      ph.appendChild(a);
      art.appendChild(ph);
    }

    var body = el("div", "poster-body");
    body.appendChild(el("p", "p-k", "Event"));
    var h = el("h2", "", e.title);
    h.id = "ev-" + e.id;
    body.appendChild(h);
    var dl = el("dl", "p-facts");
    fact(dl, "Date", longDate(e.day));
    fact(dl, "Time", e.time);
    fact(dl, "Venue", e.venue);
    body.appendChild(dl);
    if (e.details) body.appendChild(el("p", "p-details", e.details));
    if (!past) {
      var ask = el("a", "btn btn-gold", "Ask About This Event");
      ask.href = "https://wa.me/" + WHATSAPP + "?text=" + encodeURIComponent("Hello, I would like to know more about the event on " + p.d + " " + p.month + " " + p.y + ", " + e.title + ".");
      ask.target = "_blank";
      ask.rel = "noopener";
      body.appendChild(ask);
    }
    art.appendChild(body);
    return art;
  }

  function showEvents(d) {
    var box = document.getElementById("cmsEvents");
    if (!box || !d.events.length) return;                 // nothing posted yet: the page keeps what it has
    var coming = d.events.filter(function (e) { return daysFrom(d.today, e.day) >= 0; });
    var past = d.events.filter(function (e) { return daysFrom(d.today, e.day) < 0; }).reverse().slice(0, 6);
    var frag = document.createDocumentFragment();
    coming.forEach(function (e) { frag.appendChild(poster(e, d.today)); });
    if (!coming.length) frag.appendChild(el("p", "cms-none", "No coming events are announced right now."));
    if (past.length) {
      frag.appendChild(el("h2", "cms-h", "Past events"));
      past.forEach(function (e) { frag.appendChild(poster(e, d.today)); });
    }
    box.textContent = "";
    box.appendChild(frag);
  }

  function showPhotos(d) {
    var box = document.getElementById("cmsPhotos");
    if (!box || !d.photos.length) return;
    var frag = document.createDocumentFragment();
    d.photos.forEach(function (p) {
      var fig = el("figure", "shot");
      var a = el("a");
      a.href = p.src;
      a.setAttribute("data-shot", p.caption || "");
      var img = el("img");
      img.src = p.thumb;
      img.alt = p.caption || "Photo from " + CHURCH;
      img.loading = "lazy";
      img.decoding = "async";
      if (p.w && p.h) { img.width = p.w; img.height = p.h; }
      a.appendChild(img);
      fig.appendChild(a);
      if (p.caption) fig.appendChild(el("figcaption", "", p.caption));
      frag.appendChild(fig);
    });
    box.textContent = "";
    box.appendChild(frag);
    box.hidden = false;
  }

  /* Home page: the gold strip announces the next coming event */
  function showNext(d) {
    var strip = document.querySelector("a.theme");
    if (!strip) return;
    var next = d.events.filter(function (e) { return daysFrom(d.today, e.day) >= 0; })[0];
    var t = strip.querySelector(".theme-t"), when = strip.querySelector(".theme-d");
    if (!next || !t || !when) return;
    var p = parts(next.day);
    var k = strip.querySelector(".theme-k");
    if (k) k.textContent = "Coming event";
    t.textContent = next.title;
    when.textContent = p.d + " " + p.month + " " + p.y + (next.venue ? ", " + next.venue : "");
    strip.hidden = false;
  }

  if (!window.fetch) return;
  fetch(API + "/feed").then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    if (!d || !d.ok) return;
    showEvents(d);
    showPhotos(d);
    showNext(d);
  }).catch(function () { /* offline or blocked: the pages stay as they are */ });
})();
