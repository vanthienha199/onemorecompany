/* Holy Nation Prophetic Embassy: the private Manage page. Add, change and delete the church's own events and photos.
   Photos are made smaller on the phone before they are sent, to save data. All text is shown as plain text. */
(function () {
  "use strict";

  var API = "/_cms/holy-nation";
  var KEY = "cms-holy-nation";
  var FULL = { side: 1600, quality: 0.82, max: 850 * 1024 };
  var SMALL = { side: 520, quality: 0.72 };
  var one = function (s, r) { return (r || document).querySelector(s); };
  var token = "";
  try { token = localStorage.getItem(KEY) || ""; } catch (e) { /* private mode: sign in each time */ }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function say(box, text, bad) {
    box.textContent = text || "";
    box.classList.toggle("is-bad", !!bad);
    box.hidden = !text;
  }
  function call(path, opt) {
    opt = opt || {};
    var headers = { authorization: "Bearer " + token };
    if (opt.json) headers["content-type"] = "application/json";
    if (opt.blob) headers["content-type"] = "image/jpeg";
    return fetch(API + path, { method: opt.json || opt.blob ? "POST" : "GET", headers: headers, body: opt.json ? JSON.stringify(opt.json) : opt.blob })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (r.status === 401 && path !== "/login") { signOut("Please sign in again."); throw new Error("signed out"); }
          if (!r.ok || !j.ok) throw new Error(j.error || "That did not work. Please try again.");
          return j;
        });
      }, function () { throw new Error("No internet connection. Please try again."); });
  }

  /* ---------- sign in ---------- */
  var gate = one("#gate"), desk = one("#desk"), gateMsg = one("#gateMsg");
  function signOut(msg) {
    token = "";
    try { localStorage.removeItem(KEY); } catch (e) { /* nothing stored */ }
    desk.hidden = true;
    gate.hidden = false;
    say(gateMsg, msg || "", !!msg);
  }
  one("#gateForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var input = one("#pass"), btn = one("#gateBtn");
    if (!input.value.trim()) { say(gateMsg, "Please type the passcode.", true); input.focus(); return; }
    btn.disabled = true;
    say(gateMsg, "Checking...");
    fetch(API + "/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ passcode: input.value }) })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok && j.ok, j: j }; }); })
      .then(function (x) {
        btn.disabled = false;
        if (!x.ok) { say(gateMsg, x.j.error || "That passcode is not right.", true); return; }
        token = x.j.token;
        try { localStorage.setItem(KEY, token); } catch (e) { /* private mode */ }
        input.value = "";
        open();
      })
      .catch(function () { btn.disabled = false; say(gateMsg, "No internet connection. Please try again.", true); });
  });
  one("#signOut").addEventListener("click", function () { signOut(""); });

  /* ---------- photos made smaller on the phone ---------- */
  function load(file) {
    if (window.createImageBitmap) {
      return createImageBitmap(file, { imageOrientation: "from-image" }).catch(function () { return viaImg(file); });
    }
    return viaImg(file);
  }
  function viaImg(file) {
    return new Promise(function (ok, no) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); ok(img); };
      img.onerror = function () { URL.revokeObjectURL(url); no(new Error("This file is not a photo the phone can open.")); };
      img.src = url;
    });
  }
  function draw(src, side, quality) {
    var w = src.width || src.naturalWidth, h = src.height || src.naturalHeight;
    var k = Math.min(1, side / Math.max(w, h));
    var c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w * k));
    c.height = Math.max(1, Math.round(h * k));
    var g = c.getContext("2d");
    g.fillStyle = "#fff";                                   // a see-through picture gets a white ground, not black
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(src, 0, 0, c.width, c.height);
    return new Promise(function (ok, no) {
      c.toBlob(function (b) { b ? ok({ blob: b, w: c.width, h: c.height }) : no(new Error("The phone could not prepare this photo.")); }, "image/jpeg", quality);
    });
  }
  function shrink(file) {
    if (!/^image\//.test(file.type || "image/")) return Promise.reject(new Error("This file is not a photo."));
    return load(file).then(function (src) {
      var tries = [[FULL.side, FULL.quality], [FULL.side, 0.7], [1280, 0.7], [1024, 0.62]];
      var next = function (i) {
        return draw(src, tries[i][0], tries[i][1]).then(function (full) {
          if (full.blob.size > FULL.max && i + 1 < tries.length) return next(i + 1);
          if (full.blob.size > FULL.max) throw new Error("This photo is too large even after making it smaller.");
          return draw(src, SMALL.side, SMALL.quality).then(function (small) { return { full: full, small: small }; });
        });
      };
      return next(0);
    });
  }
  function upload(file, kind, caption) {
    return shrink(file).then(function (p) {
      var q = "?kind=" + kind + "&w=" + p.full.w + "&h=" + p.full.h + (caption ? "&caption=" + encodeURIComponent(caption) : "");
      return call("/admin/photo" + q, { blob: p.full.blob }).then(function (j) {
        return call("/admin/thumb?id=" + j.photo.id, { blob: p.small.blob }).then(function () { return j.photo; }, function () { return j.photo; });
      });
    });
  }

  /* ---------- events ---------- */
  var evForm = one("#evForm"), evMsg = one("#evMsg"), evList = one("#evList"), editing = null, keepImg = "";
  function evOpen(e) {
    editing = e || null;
    keepImg = e ? e.imgId || "" : "";
    evForm.elements.title.value = e ? e.title : "";
    evForm.elements.day.value = e ? e.day : "";
    evForm.elements.time.value = e ? e.time : "";
    evForm.elements.venue.value = e ? e.venue : "";
    evForm.elements.details.value = e ? e.details : "";
    evForm.elements.picture.value = "";
    one("#evHead").textContent = e ? "Change this event" : "Add an event";
    one("#evSave").textContent = e ? "Save the changes" : "Put it on the website";
    var has = one("#evHas");
    has.hidden = !keepImg;
    if (keepImg) one("#evHasImg").src = e.img;
    say(evMsg, "");
    evForm.hidden = false;
    one("#evAdd").hidden = true;
    evForm.elements.title.focus();
  }
  function evClose() {
    evForm.hidden = true;
    one("#evAdd").hidden = false;
    editing = null;
  }
  one("#evAdd").addEventListener("click", function () { evOpen(null); });
  one("#evCancel").addEventListener("click", evClose);
  one("#evDrop").addEventListener("click", function () { keepImg = ""; one("#evHas").hidden = true; });
  evForm.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var f = evForm.elements, btn = one("#evSave");
    if (!f.title.value.trim()) { say(evMsg, "Please write the name of the event.", true); f.title.focus(); return; }
    if (!f.day.value) { say(evMsg, "Please choose the date of the event.", true); f.day.focus(); return; }
    btn.disabled = true;
    var file = f.picture.files && f.picture.files[0];
    say(evMsg, file ? "Sending the picture..." : "Saving...");
    (file ? upload(file, "event", "") : Promise.resolve(null)).then(function (photo) {
      say(evMsg, "Saving...");
      return call("/admin/event", { json: { id: editing ? editing.id : "", title: f.title.value, day: f.day.value, time: f.time.value, venue: f.venue.value, details: f.details.value, imgId: photo ? photo.id : keepImg } });
    }).then(function () {
      btn.disabled = false;
      evClose();
      say(one("#evDone"), "Saved. It is on the website now.");
      refresh();
    }).catch(function (e) { btn.disabled = false; if (e.message !== "signed out") say(evMsg, e.message, true); });
  });
  function evRow(e, today) {
    var li = el("li", "m-row" + (e.day < today ? " is-old" : ""));
    var text = el("div", "m-row-text");
    text.appendChild(el("b", "", e.title));
    text.appendChild(el("span", "", e.day + (e.time ? ", " + e.time : "") + (e.venue ? ", " + e.venue : "") + (e.day < today ? " (past)" : "")));
    if (e.hidden) text.appendChild(el("span", "m-flag", "Not shown on the website. Please contact One More Company."));
    li.appendChild(text);
    var acts = el("div", "m-row-acts");
    var edit = el("button", "m-btn", "Change");
    edit.type = "button";
    edit.addEventListener("click", function () { evOpen(e); window.scrollTo(0, evForm.getBoundingClientRect().top + window.pageYOffset - 90); });
    var del = el("button", "m-btn m-btn-del", "Delete");
    del.type = "button";
    del.addEventListener("click", function () {
      if (!window.confirm("Delete the event \"" + e.title + "\" from the website?")) return;
      del.disabled = true;
      call("/admin/event-delete", { json: { id: e.id } }).then(function () { say(one("#evDone"), "Deleted."); refresh(); }, function (x) { del.disabled = false; if (x.message !== "signed out") say(one("#evDone"), x.message, true); });
    });
    acts.appendChild(edit);
    acts.appendChild(del);
    li.appendChild(acts);
    return li;
  }

  /* ---------- photos ---------- */
  var phList = one("#phList"), phQueue = one("#phQueue"), phInput = one("#phFiles");
  phInput.addEventListener("change", function () {
    var files = Array.prototype.slice.call(phInput.files || []);
    phInput.value = "";
    if (!files.length) return;
    say(one("#phDone"), "");
    var done = 0, bad = 0;
    var step = function (i) {
      if (i >= files.length) {
        say(one("#phDone"), done + (done === 1 ? " photo is" : " photos are") + " on the website now." + (bad ? " " + bad + " could not be added." : ""), !done && !!bad);
        refresh();
        return;
      }
      var row = el("li", "m-q");
      row.appendChild(el("span", "m-q-name", files[i].name || "Photo " + (i + 1)));
      var st = el("span", "m-q-st", "Sending...");
      row.appendChild(st);
      phQueue.appendChild(row);
      upload(files[i], "gallery", "").then(function () { done++; st.textContent = "Done"; row.classList.add("is-ok"); }, function (e) {
        if (e.message === "signed out") return;
        bad++; st.textContent = e.message; row.classList.add("is-bad");
      }).then(function () { if (token) step(i + 1); });
    };
    phQueue.textContent = "";
    step(0);
  });
  function phCard(p) {
    var li = el("li", "m-ph");
    var img = el("img");
    img.src = p.thumb;
    img.alt = p.caption || "Photo";
    img.loading = "lazy";
    li.appendChild(img);
    if (p.hidden) li.appendChild(el("span", "m-flag", "Not shown on the website."));
    var cap = el("input", "m-cap");
    cap.type = "text";
    cap.value = p.caption;
    cap.maxLength = 200;
    cap.placeholder = "Words under the photo (not required)";
    cap.setAttribute("aria-label", "Words under the photo");
    li.appendChild(cap);
    var acts = el("div", "m-row-acts");
    var save = el("button", "m-btn", "Save words");
    save.type = "button";
    save.addEventListener("click", function () {
      save.disabled = true;
      call("/admin/photo-caption", { json: { id: p.id, caption: cap.value } }).then(function () { save.disabled = false; save.textContent = "Saved"; setTimeout(function () { save.textContent = "Save words"; }, 1600); }, function (e) { save.disabled = false; if (e.message !== "signed out") say(one("#phDone"), e.message, true); });
    });
    var del = el("button", "m-btn m-btn-del", "Delete");
    del.type = "button";
    del.addEventListener("click", function () {
      if (!window.confirm("Delete this photo from the website?")) return;
      del.disabled = true;
      call("/admin/photo-delete", { json: { id: p.id } }).then(function () { li.remove(); say(one("#phDone"), "Deleted."); }, function (e) { del.disabled = false; if (e.message !== "signed out") say(one("#phDone"), e.message, true); });
    });
    acts.appendChild(save);
    acts.appendChild(del);
    li.appendChild(acts);
    return li;
  }

  /* ---------- the lists ---------- */
  function refresh() {
    return call("/admin/list").then(function (d) {
      evList.textContent = "";
      var evs = d.events.slice().sort(function (a, b) { return a.day < b.day ? 1 : a.day > b.day ? -1 : 0; });
      evs.forEach(function (e) { evList.appendChild(evRow(e, d.today)); });
      one("#evNone").hidden = !!evs.length;
      phList.textContent = "";
      d.photos.forEach(function (p) { phList.appendChild(phCard(p)); });
      one("#phNone").hidden = !!d.photos.length;
      one("#phCount").textContent = d.photos.length ? d.photos.length + (d.photos.length === 1 ? " photo" : " photos") : "";
    }).catch(function (e) { if (e.message !== "signed out") say(one("#deskMsg"), e.message, true); });
  }
  function open() {
    gate.hidden = true;
    desk.hidden = false;
    say(one("#deskMsg"), "");
    refresh();
  }
  if (token) open(); else signOut("");
})();
