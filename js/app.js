/*
 * NUV® — site behaviour.
 * Loader, navigation, scroll reveals, marquees, service previews, dialogs,
 * sound toggle, custom cursor and the live Gaza clock. No dependencies.
 */
(function () {
  "use strict";

  var WHATSAPP = "https://wa.me/970599608181";
  var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  var isMobile = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.innerWidth <= 700;

  function $(selector, scope) {
    return (scope || document).querySelector(selector);
  }

  function $$(selector, scope) {
    return Array.prototype.slice.call((scope || document).querySelectorAll(selector));
  }

  function waLink(message) {
    return WHATSAPP + (message ? "?text=" + encodeURIComponent(message) : "");
  }

  /* ---------- Intro loader ---------- */

  // Timeline in ms. Same calm pace on every visit and every device.
  var INTRO = {
    badgeIn: 0,      // badge lands big and snaps to size
    letters: 450,    // N · U · V bounce up, one after another
    dive: 1950,      // camera dives through the ring of the mark
    through: 2620,   // ...and is all the way through: the screen is solid navy
    shards: 2750,    // navy chevron pattern cuts in
    pan: 2750,       // the pattern slides sideways across the screen
    lift: 3950,      // then the panels lift away, one after another
    end: 4950        // the last panel is gone; the page is fully revealed
  };

  var LIFT = { duration: 650, stagger: 75 };

  function initLoader() {
    var loader = $("#loader");
    var stage = $("#loaderStage");
    var badge = $("#loaderBadge");
    var word = $("#loaderWord");
    var shards = $("#loaderShards");
    var done = false;

    function ready() {
      document.body.classList.add("is-ready");
    }

    function finish() {
      if (done) return;
      done = true;
      ready();
      if (loader) loader.hidden = true;
    }

    if (!loader || !badge || !word || !shards || reducedMotion || typeof badge.animate !== "function") {
      finish();
      return;
    }

    function t(ms) { return Math.round(ms); }

    var started = false;
    function begin() {
      if (started) return;
      started = true;
      play();
    }
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(begin, begin);
      window.setTimeout(begin, 400);
    } else {
      begin();
    }
    // Never let a stalled tab keep the page behind the intro.
    window.setTimeout(finish, 8000);

    function play() {
      var letters = $$("span, sup", word);
      var columns = $$("i", shards);
      var vw = window.innerWidth;
      var vh = window.innerHeight;

      // Where things sit once the word has arrived (the stage is centred).
      var b = badge.getBoundingClientRect();
      var originX = b.left + b.width * 0.544;
      var originY = b.top + b.height * 0.633;
      // While the word is still empty the badge sits alone in the middle.
      var startShift = vw / 2 - (b.left + b.width / 2);

      // Scale that lets the ring's inner hole (about 23% of the badge) cover
      // the whole viewport, aimed at the screen centre.
      var dive = Math.hypot(vw, vh) / (b.width * 0.46) * 1.15;
      var diveX = vw / 2 - originX;
      var diveY = vh / 2 - originY;

      var snap = "cubic-bezier(0.34, 1.56, 0.64, 1)";   // overshoot, like a bounce
      var easeIn = "cubic-bezier(0.7, 0, 0.84, 0)";
      var easeOut = "cubic-bezier(0.22, 1, 0.36, 1)";
      var easeIO = "cubic-bezier(0.83, 0, 0.17, 1)";

      // 1. Badge: lands at 2.6×, snaps down while sliding left to make room.
      badge.animate([
        { opacity: 0, transform: "translate(" + startShift + "px, 0) scale(2.6)", easing: "linear" },
        { opacity: 1, transform: "translate(" + startShift + "px, 0) scale(2.6)", offset: 0.14, easing: snap },
        { opacity: 1, transform: "translate(" + startShift + "px, 0) scale(1)", offset: 0.5, easing: easeOut },
        { opacity: 1, transform: "translate(0, 0) scale(1)" }
      ], { duration: t(1100), delay: t(INTRO.badgeIn), fill: "both" });

      // The word travels with the badge, so each letter lands right beside it
      // and the whole lockup settles into the centre together.
      word.animate([
        { transform: "translateX(" + startShift + "px)", easing: "linear" },
        { transform: "translateX(" + startShift + "px)", offset: 0.5, easing: easeOut },
        { transform: "translateX(0)" }
      ], { duration: t(1100), delay: t(INTRO.badgeIn), fill: "both" });

      // 2. Letters pop up from below with a little overshoot and a wave.
      letters.forEach(function (el, i) {
        el.animate([
          { opacity: 0, transform: "translateY(60%) scale(0.5)" },
          { opacity: 1, transform: "translateY(-14%) scale(1.06)", offset: 0.55 },
          { opacity: 1, transform: "translateY(4%) scale(0.98)", offset: 0.8 },
          { opacity: 1, transform: "none" }
        ], { duration: t(800), delay: t(INTRO.letters + i * 140), easing: "ease-out", fill: "both" });
      });

      // 3. The dive: the word is pushed aside, the badge rushes at the camera.
      word.animate([
        { opacity: 1, transform: "none" },
        { opacity: 0, transform: "translateX(18vw) scale(1.4)" }
      ], { duration: t(520), delay: t(INTRO.dive + 40), easing: easeIn, fill: "forwards" });

      // A camera zoom reads as smooth when the scale grows geometrically
      // (every frame enlarges by the same ratio), so the dive is built from
      // exponential keyframes instead of one linear stretch from 1× to ~60×,
      // which would look still for most of the move and then jump.
      var diveFrames = [{ transform: "translate(0, 0) scale(1)", offset: 0 },
        { transform: "translate(0, 0) scale(1.12)", offset: 0.16 }];
      var steps = 14;
      for (var k = 1; k <= steps; k += 1) {
        var p = k / steps;
        var eased = Math.pow(p, 1.35);              // gentle acceleration
        var scale = 1.12 * Math.pow(dive / 1.12, eased);
        var follow = (scale - 1.12) / (dive - 1.12); // aim drifts to centre as we close in
        diveFrames.push({
          transform: "translate(" + (diveX * follow).toFixed(2) + "px, " + (diveY * follow).toFixed(2) + "px) scale(" + scale.toFixed(4) + ")",
          offset: 0.16 + 0.84 * p
        });
      }
      badge.animate(diveFrames, {
        duration: t(INTRO.through - INTRO.dive),
        delay: t(INTRO.dive),
        easing: "linear",
        fill: "forwards"
      });

      // Through the ring: the last of the artwork melts into the badge's own
      // navy, so the screen holds on solid colour before the pattern cuts in
      // (no half-finished ring flashing past at the cut).
      var mark = badge.querySelector("img");
      if (mark) {
        mark.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: t(200),
          delay: t(INTRO.through - 140),
          easing: "ease-out",
          fill: "forwards"
        });
      }

      // 4. Hard cut to the chevron pattern (the screen is solid navy by now).
      stage.animate([{ visibility: "visible" }, { visibility: "hidden" }],
        { duration: 1, delay: t(INTRO.shards), fill: "forwards" });
      shards.animate([{ visibility: "hidden" }, { visibility: "visible" }],
        { duration: 1, delay: t(INTRO.shards), fill: "forwards" });
      loader.animate([{ backgroundColor: "#e9ebf0" }, { backgroundColor: "rgba(233, 235, 240, 0)" }],
        { duration: 1, delay: t(INTRO.shards), fill: "forwards" });

      // The chevrons snap into their panels one after another...
      columns.forEach(function (col, i) {
        var chevron = col.firstElementChild;
        if (chevron) {
          chevron.animate([
            { transform: "translateX(-105%)" },
            { transform: "translateX(0)" }
          ], { duration: t(520), delay: t(INTRO.shards + (i % 5) * 60), easing: easeOut, fill: "both" });
        }
      });

      // ...while the whole pattern slides sideways across the screen, the way
      // the reference film pans across its mark before cutting to the next shot.
      // It settles a beat before the panels lift: finishing the pan while the
      // lift starts made Chrome drop a third of a second of frames right on the
      // reveal, which read as a cut at the end of the intro.
      shards.animate([
        { transform: "translateX(0)" },
        { transform: "translateX(-50%)" }
      ], { duration: t(INTRO.lift - INTRO.pan - 400), delay: t(INTRO.pan), easing: easeIO, fill: "forwards" });

      // 5. Hand-off: the panels on screen (the second half of the pattern
      // after the pan) lift away left to right, uncovering the page beneath.
      var lift = "cubic-bezier(0.76, 0, 0.24, 1)";
      var half = columns.length / 2;
      columns.forEach(function (col, i) {
        var order = i >= half ? i - half : i;
        col.animate([
          { transform: "translateY(0)" },
          { transform: "translateY(-101%)" }
        ], {
          duration: t(LIFT.duration),
          delay: t(INTRO.lift + order * LIFT.stagger),
          easing: lift,
          fill: "forwards"
        });
      });

      // The hero starts its own entrance as the first panel clears.
      window.setTimeout(ready, t(INTRO.lift + 120));
      window.setTimeout(finish, t(INTRO.end));
    }
  }

  /* ---------- Scroll bar + nav state ---------- */

  function initScrollChrome() {
    var bar = $("#scrollBar");
    var nav = $("#nav");
    var ticking = false;

    function update() {
      var max = document.documentElement.scrollHeight - window.innerHeight;
      var progress = max > 0 ? window.scrollY / max : 0;
      if (bar) bar.style.transform = "scaleX(" + Math.min(Math.max(progress, 0), 1) + ")";
      if (nav) nav.classList.toggle("is-scrolled", window.scrollY > 12);
      ticking = false;
    }

    function onScroll() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", update);
    update();
  }

  /* ---------- Nav section highlighting ---------- */

  function initSectionNav() {
    if (!("IntersectionObserver" in window)) return;

    var links = $$(".nav-links a[href^='#']");
    if (!links.length) return;

    var map = {};
    links.forEach(function (link) {
      map[link.getAttribute("href").slice(1)] = link;
    });

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        links.forEach(function (link) { link.classList.remove("is-current"); });
        var link = map[entry.target.id];
        if (link) link.classList.add("is-current");
      });
    }, { rootMargin: "-45% 0px -50% 0px", threshold: 0 });

    ["work", "services", "process", "faqs"].forEach(function (id) {
      var section = document.getElementById(id);
      if (section) observer.observe(section);
    });
  }

  /* ---------- Mobile menu ---------- */

  function initMobileMenu() {
    var menu = $("#mobileMenu");
    var toggle = $("#menuToggle");
    var close = $("#menuClose");
    if (!menu || !toggle) return;

    var hideTimer = null;

    function open() {
      window.clearTimeout(hideTimer);
      menu.hidden = false;
      window.requestAnimationFrame(function () {
        menu.classList.add("is-open");
      });
      toggle.setAttribute("aria-expanded", "true");
      toggle.setAttribute("aria-label", "Close menu");
      document.body.classList.add("is-locked");
      if (close) window.setTimeout(function () { close.focus(); }, 120);
    }

    function closeMenu() {
      if (menu.hidden) return;
      menu.classList.remove("is-open");
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-label", "Open menu");
      document.body.classList.remove("is-locked");
      hideTimer = window.setTimeout(function () {
        menu.hidden = true;
      }, 750);
    }

    toggle.addEventListener("click", function () {
      if (menu.hidden) open();
      else closeMenu();
    });

    if (close) close.addEventListener("click", closeMenu);

    $$("a, button", menu).forEach(function (item) {
      if (item === close) return;
      item.addEventListener("click", function () {
        if (!item.hasAttribute("data-open-about")) closeMenu();
      });
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") closeMenu();
    });

    window.addEventListener("resize", function () {
      if (window.innerWidth > 1080) closeMenu();
    });
  }

  /* ---------- Marquees ---------- */

  function initMarquees() {
    $$("[data-marquee]").forEach(function (track) {
      var original = track.innerHTML;
      track.innerHTML = original + original;
      // Keep the loop seamless even when the content is narrower than the screen.
      if (track.scrollWidth < window.innerWidth) {
        track.innerHTML = original + original + original + original;
      }
    });
  }

  /* ---------- Scroll reveals ---------- */

  function initReveals() {
    var observer = null;

    // Observes any [data-reveal] node that has not been handled yet, so
    // content rendered after init (e.g. the admin-driven work list) still
    // gets its scroll reveal instead of staying invisible.
    function scan() {
      var items = $$("[data-reveal]").filter(function (item) {
        return !item.hasAttribute("data-reveal-seen");
      });
      if (!items.length) return;

      items.forEach(function (item) {
        item.setAttribute("data-reveal-seen", "");
        if (observer) observer.observe(item);
        else item.classList.add("is-in");
      });
    }

    if ("IntersectionObserver" in window && !reducedMotion) {
      observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-in");
          observer.unobserve(entry.target);
        });
      }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    }

    window.NUVReveals = { scan: scan };
    scan();
  }

  /* ---------- Services ---------- */

  var SERVICES = [
    {
      name: "Brand Strategy",
      image: "assets/works/meridian.svg",
      quote: "“A passionate team who listens deeply, collaborates openly, and always delivers with care. They treated our practice like it was their own.”",
      person: "Hana Radwan",
      role: "Director, Meridian Arquitectos",
      initials: "HR"
    },
    {
      name: "Visual Identity",
      image: "assets/works/forma.svg",
      quote: "“They found the sharpest version of our story and built a system that finally matches it. Everything feels considered now, down to the business card.”",
      person: "Layla Farouk",
      role: "Creative Director, Forme Studio",
      initials: "LF"
    },
    {
      name: "Website Strategy",
      image: "assets/works/northwind.svg",
      quote: "“They found the sharpest version of our story and built a site that finally matches it. The quality of enquiries changed within weeks, not months.”",
      person: "Tomas Meyer",
      role: "Founder, Northwind Supply",
      initials: "TM"
    },
    {
      name: "Website Design",
      image: "assets/works/vera.svg",
      quote: "“Genuinely the calmest project we have run. Decisions were quick because the thinking had already been done properly.”",
      person: "Layla Farouk",
      role: "Creative Director, Forme Studio",
      initials: "LF"
    },
    {
      name: "Website Development",
      image: "assets/works/atlas.svg",
      quote: "“The build is fast, quiet and easy for our team to update. Six months in, we still have not found anything to complain about.”",
      person: "Tomas Meyer",
      role: "Founder, Northwind Supply",
      initials: "TM"
    },
    {
      name: "3D Development",
      image: "assets/works/helios.svg",
      quote: "“The motion and 3D work gave the brand a dimension we could not explain in a deck. It simply feels alive.”",
      person: "Hana Radwan",
      role: "Director, Meridian Arquitectos",
      initials: "HR"
    }
  ];

  function initServices() {
    var list = $("#serviceList");
    if (!list) return;

    var rows = $$(".service-row", list);
    var quoteCard = $(".quote-card-service");
    var quote = $("#serviceQuote");
    var person = $("#serviceQuoteName");
    var role = $("#serviceQuoteRole");
    var initials = $(".quote-card-service .avatar");
    var image = $("#serviceImage");
    var tag = $("#servicePreviewTag");
    var indexEl = $("#serviceIndex");
    var preview = $(".services-preview");
    var cta = $("#serviceCta");
    var active = 0;
    var swapTimer = null;

    function render(index) {
      var service = SERVICES[index];
      if (!service || index === active) return;
      active = index;

      rows.forEach(function (row, i) {
        var isActive = i === index;
        row.classList.toggle("is-active", isActive);
        row.setAttribute("aria-pressed", String(isActive));
      });

      if (quoteCard) quoteCard.classList.add("is-swapping");
      if (preview) preview.classList.add("is-swapping");

      window.clearTimeout(swapTimer);
      swapTimer = window.setTimeout(function () {
        if (quote) quote.textContent = service.quote;
        if (person) person.textContent = service.person;
        if (role) role.textContent = service.role;
        if (initials) initials.textContent = service.initials;
        if (image) {
          image.src = service.image;
          image.alt = service.name + " work by NUV";
        }
        if (tag) tag.textContent = String(index + 1).padStart(2, "0") + " — " + service.name;
        if (indexEl) indexEl.textContent = String(index + 1).padStart(2, "0");

        if (quoteCard) quoteCard.classList.remove("is-swapping");
        if (preview) preview.classList.remove("is-swapping");
      }, reducedMotion ? 0 : 220);

      if (cta) {
        cta.href = waLink("Hi Abood, I would like to talk about " + service.name + " for my project.");
        cta.innerHTML = "Start with " + service.name + ' <span aria-hidden="true">↗</span>';
      }
    }

    rows.forEach(function (row, index) {
      var name = row.getAttribute("data-service-name") || "";
      row.setAttribute("aria-label", name + " — show what this includes");

      row.addEventListener("pointerenter", function (event) {
        if (event.pointerType === "touch") return;
        render(index);
      });
      row.addEventListener("focus", function () { render(index); });
      row.addEventListener("click", function () { render(index); });
    });

    if (cta) {
      cta.href = waLink("Hi Abood, I would like to talk about Brand Strategy for my project.");
    }
  }

  /* ---------- FAQ accordion ---------- */

  function initFaqs() {
    var list = $("#faqList");
    if (!list) return;

    var buttons = $$(".faq-q", list);

    buttons.forEach(function (button) {
      button.addEventListener("click", function () {
        var item = button.closest(".faq");
        var isOpen = item.classList.contains("is-open");

        buttons.forEach(function (other) {
          var otherItem = other.closest(".faq");
          otherItem.classList.remove("is-open");
          other.setAttribute("aria-expanded", "false");
        });

        if (!isOpen) {
          item.classList.add("is-open");
          button.setAttribute("aria-expanded", "true");
        }
      });
    });
  }

  /* ---------- Dialogs ---------- */

  function openDialog(dialog) {
    if (!dialog || typeof dialog.showModal !== "function") return;
    if (dialog.open) return;
    dialog.showModal();
    document.body.classList.add("is-locked");
  }

  function closeDialog(dialog) {
    if (!dialog || !dialog.open) return;
    dialog.close();
  }

  function initDialogs() {
    var booking = $("#bookingDialog");
    var about = $("#aboutDialog");
    var project = $("#projectDialog");

    $$("[data-open-booking]").forEach(function (trigger) {
      trigger.addEventListener("click", function () {
        var menu = $("#mobileMenu");
        if (menu && !menu.hidden) $("#menuClose").click();
        openDialog(booking);
      });
    });

    $$("[data-close-booking]").forEach(function (closer) {
      closer.addEventListener("click", function () { closeDialog(booking); });
    });

    $$("[data-open-about]").forEach(function (trigger) {
      trigger.addEventListener("click", function () {
        var menu = $("#mobileMenu");
        if (menu && !menu.hidden) $("#menuClose").click();
        openDialog(about);
      });
    });

    $$("[data-close-about]").forEach(function (closer) {
      closer.addEventListener("click", function () { closeDialog(about); });
    });

    $$("[data-close-project]").forEach(function (closer) {
      closer.addEventListener("click", function () { closeDialog(project); });
    });

    [booking, about, project].forEach(function (dialog) {
      if (!dialog) return;

      dialog.addEventListener("click", function (event) {
        if (event.target === dialog) closeDialog(dialog);
      });

      dialog.addEventListener("close", function () {
        if (!document.querySelector("dialog[open]")) {
          document.body.classList.remove("is-locked");
        }
      });
    });

    // Process steps open the matching case study, so "see step in action"
    // always lands on real work rather than a dead link.
    document.addEventListener("click", function (event) {
      var stepButton = event.target.closest("[data-open-step]");
      if (!stepButton) return;
      var items = $$(".work-item");
      var item = items[Number(stepButton.getAttribute("data-open-step"))];
      var media = item ? $(".work-media", item) : null;
      if (media) media.click();
    });

    if (project) {
      var title = $("#projectTitle");
      var meta = $("#projectMeta");
      var desc = $("#projectDesc");
      var media = $("#projectImage");
      var result = $("#projectResult");
      var resultNote = $("#projectResultNote");
      var cta = $("#projectCta");

      document.addEventListener("click", function (event) {
        var trigger = event.target.closest("[data-open-project]");
        if (!trigger) return;

        var item = trigger.closest(".work-item");
        var source = item ? $(".work-media[data-project-title]", item) : null;
        if (!source) return;

        var projectTitle = source.getAttribute("data-project-title") || "Project";
        if (title) title.textContent = projectTitle;
        if (meta) meta.textContent = source.getAttribute("data-project-meta") || "";
        if (desc) desc.textContent = source.getAttribute("data-project-desc") || "";
        if (result) result.textContent = source.getAttribute("data-project-result") || "";
        if (resultNote) resultNote.textContent = source.getAttribute("data-project-result-note") || "";
        if (media) {
          media.src = source.getAttribute("data-project-image") || "";
          media.alt = projectTitle + " — project design by NUV";
        }
        if (cta) {
          cta.href = waLink("Hi Abood, I saw the " + projectTitle + " project and would like something similar.");
        }

        openDialog(project);
      });
    }
  }

  /* ---------- Process previews ---------- */

  // The step previews are looping clips, so they only decode while they are
  // actually on screen — three simultaneous 720p decodes would cost phones
  // real battery for nothing. Posters carry the frame until playback starts.
  function initStepVideos() {
    var videos = $$(".step-media-video");
    if (!videos.length) return;

    if (reducedMotion) return;

    function play(video) {
      var promise = video.play();
      if (promise && promise.catch) promise.catch(function () {});
    }

    if (!("IntersectionObserver" in window)) {
      videos.forEach(play);
      return;
    }

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting && !document.hidden) play(entry.target);
        else entry.target.pause();
      });
    }, { threshold: 0.25 });

    videos.forEach(function (video) {
      observer.observe(video);
    });

    document.addEventListener("visibilitychange", function () {
      videos.forEach(function (video) {
        if (document.hidden) video.pause();
      });
    });
  }

  /* ---------- Sound ---------- */

  function initSound() {
    var button = $("#soundToggle");
    if (!button) return;

    var ambient = window.NUVAmbient;
    var ambientReady = Boolean(ambient && ambient.supported());
    var ui = window.NUVSound;
    var uiReady = Boolean(ui && ui.supported());

    if (!ambientReady && !uiReady) {
      button.hidden = true;
      return;
    }

    // Interface clicks are on from the start — the first real gesture is enough
    // for the browser to allow audio. The ambient bed stays opt-in, so the
    // button starts unpressed and reads as "enable sound".

    button.addEventListener("click", function () {
      var on = ambientReady
        ? ambient.toggle()
        : button.getAttribute("aria-pressed") !== "true";

      if (uiReady) ui.setEnabled(on, true);

      button.setAttribute("aria-pressed", String(on));
      button.setAttribute("aria-label", on ? "Mute sound" : "Enable sound");
      button.title = on ? "Sound — on, tap to mute" : "Sound — muted, tap to enable";
      button.classList.toggle("is-playing", on);
    });
  }

  /* ---------- Clock ---------- */

  function initClocks() {
    var footer = $("#footerClock");
    var hero = $("#heroClock");
    var year = $("#year");
    var formatter = null;
    var heroFormatter = null;

    try {
      formatter = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Hebron",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false
      });
      heroFormatter = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Hebron",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
      });
    } catch (error) {
      formatter = null;
    }

    function tick() {
      var now = new Date();
      if (formatter) {
        if (footer) footer.textContent = formatter.format(now);
        if (hero) hero.textContent = heroFormatter.format(now);
      }
    }

    if (year) year.textContent = String(new Date().getFullYear());
    tick();
    window.setInterval(tick, 1000);
  }

  /* ---------- Cursor ---------- */

  function initCursor() {
    if (!finePointer || reducedMotion) return;

    var cursor = $("#cursor");
    if (!cursor) return;
    var label = $(".cursor-label", cursor);
    var target = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    var current = { x: target.x, y: target.y };
    var visible = false;

    function loop() {
      current.x += (target.x - current.x) * 0.22;
      current.y += (target.y - current.y) * 0.22;
      cursor.style.transform = "translate3d(" + (current.x - cursor.offsetWidth / 2) + "px," +
        (current.y - cursor.offsetHeight / 2) + "px,0)";
      window.requestAnimationFrame(loop);
    }

    window.addEventListener("mousemove", function (event) {
      target.x = event.clientX;
      target.y = event.clientY;
      if (!visible) {
        visible = true;
        cursor.classList.add("is-visible");
        current.x = target.x;
        current.y = target.y;
      }
    }, { passive: true });

    document.addEventListener("mouseover", function (event) {
      var trigger = event.target.closest("[data-cursor]");
      if (!trigger) return;
      if (label) label.textContent = trigger.getAttribute("data-cursor") || "View";
      cursor.classList.add("is-active");
    });

    document.addEventListener("mouseout", function (event) {
      var trigger = event.target.closest("[data-cursor]");
      if (!trigger) return;
      if (trigger.contains(event.relatedTarget)) return;
      cursor.classList.remove("is-active");
    });

    document.addEventListener("mouseleave", function () {
      cursor.classList.remove("is-visible");
      visible = false;
    });

    window.requestAnimationFrame(loop);
  }

  /* ---------- Voices (testimonial stage) ---------- */

  function initVoices() {
    var stack = $("#voicesStack");
    if (!stack) return;

    var voices = $$(".voice", stack);
    var section = $("#voices");
    var indexEl = $("#voiceIndex");
    var prev = $("#voicePrev");
    var next = $("#voiceNext");
    if (voices.length < 2) return;

    var index = 0;
    var timer = null;

    function show(nextIndex) {
      index = (nextIndex + voices.length) % voices.length;
      voices.forEach(function (voice, i) {
        var active = i === index;
        voice.classList.toggle("is-active", active);
        voice.setAttribute("aria-hidden", active ? "false" : "true");
      });
      if (indexEl) indexEl.textContent = String(index + 1).padStart(2, "0");
    }

    function stop() {
      if (timer) {
        window.clearInterval(timer);
        timer = null;
      }
    }

    function start() {
      stop();
      if (reducedMotion) return;
      timer = window.setInterval(function () { show(index + 1); }, 7000);
    }

    if (prev) {
      prev.addEventListener("click", function () { show(index - 1); start(); });
    }
    if (next) {
      next.addEventListener("click", function () { show(index + 1); start(); });
    }
    if (section) {
      section.addEventListener("pointerenter", stop);
      section.addEventListener("pointerleave", start);
      section.addEventListener("focusin", stop);
      section.addEventListener("focusout", start);
    }

    show(0);
    start();
  }

  /* ---------- Init ---------- */

  function init() {
    initLoader();
    initScrollChrome();
    initSectionNav();
    initMobileMenu();
    initMarquees();
    initReveals();
    initVoices();
    initServices();
    initFaqs();
    initDialogs();
    initStepVideos();
    initSound();
    initClocks();
    initCursor();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
