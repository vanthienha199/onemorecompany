/* Holy Nation Prophetic Embassy */

/* ------------------------------------------------------------------
   SETTINGS THE CHURCH CAN CHANGE

   WHATSAPP_NUMBER
   The WhatsApp number of the church. Digits only, starting with the
   country code (Zambia is 260). No plus sign, no spaces, no leading 0.
   While it is empty ("") the WhatsApp buttons stay hidden and prayer
   requests go to the Facebook page. Fill it in and the WhatsApp
   buttons appear in "Prayer Request" and in "Contact".
------------------------------------------------------------------- */
const WHATSAPP_NUMBER = "260774428826";
const WHATSAPP_PRAYER_TEXT = "Prayer request: ";

(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;

  /* WhatsApp buttons: on only when a number is set above */
  const wa = String(WHATSAPP_NUMBER).replace(/\D/g, "");
  if (wa) {
    $$("[data-whatsapp]").forEach(a => {
      const prayer = a.dataset.whatsappText === "prayer";
      a.href = "https://wa.me/" + wa + (prayer ? "?text=" + encodeURIComponent(WHATSAPP_PRAYER_TEXT) : "");
      a.hidden = false;
    });
    $$("[data-wa-on]").forEach(el => { el.hidden = false; });
    $$("[data-wa-off]").forEach(el => { el.hidden = true; });
    root.classList.add("has-wa");
  }

  /* Event label: "Upcoming event" until the day is over, then "Recent event" */
  const ev = $("[data-event-day]");
  if (ev) {
    const [y, m, d] = ev.dataset.eventDay.split("-").map(Number);
    if (Date.now() > new Date(y, m - 1, d, 23, 59, 59).getTime()) {
      $$("[data-event-label]").forEach(el => { el.textContent = "Recent event"; });
    }
  }

  /* Phone menu */
  const menu = $("#menu");
  if (menu && menu.showModal) {
    const closeMenu = () => { if (menu.open) menu.close(); };
    $("#menuBtn").addEventListener("click", () => { menu.showModal(); root.classList.add("lock"); });
    $("#menuClose").addEventListener("click", closeMenu);
    menu.addEventListener("close", () => root.classList.remove("lock"));
    menu.addEventListener("click", e => { if (e.target.closest("a")) closeMenu(); });
  }

  /* Gallery: open a photo large */
  const lb = $("#lb");
  if (lb && lb.showModal) {
    const lbImg = $("#lbImg");
    $$("[data-lightbox]").forEach(a => a.addEventListener("click", e => {
      e.preventDefault();
      lbImg.src = a.getAttribute("href");
      lbImg.alt = $("img", a).alt;
      lb.showModal();
    }));
    $("#lbClose").addEventListener("click", () => lb.close());
    lb.addEventListener("click", e => { if (e.target === lb) lb.close(); });
  }

  /* The active link in the menu */
  if (!("IntersectionObserver" in window)) return;
  const links = $$(".links a");
  const navIO = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) links.forEach(a => a.setAttribute("aria-current", String(a.getAttribute("href") === "#" + e.target.id)));
  }), { rootMargin: "-45% 0px -50% 0px" });
  $$("main > section[id]").forEach(s => navIO.observe(s));
})();
