/*
 * NUV® — project data layer.
 * Single source of truth for the "Success stories" list, shared by the public
 * site (index.html) and the admin panel (admin.html).
 *
 * Resolution order on the site:
 *   1. localStorage override (edits made in admin.html on this browser)
 *   2. data/projects.json (committed from the admin panel's export)
 *   3. DEFAULTS below (always works, even offline / file://)
 *
 * No dependencies. Safe to include on any page — it only renders when a
 * #workList container exists.
 */
(function () {
  "use strict";

  var STORAGE_KEY = "nuv.projects.v1";
  var DATA_URL = "data/projects.json";

  // Projects now come from the admin panel (Firebase / data/projects.json).
  var DEFAULTS = [];

  var FIELDS = ["id", "title", "meta", "image", "alt", "desc", "longDesc", "result", "resultNote"];

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function escapeHtml(value) {
    // Numeric character references keep this file free of raw markup chars.
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return "&#" + ch.charCodeAt(0) + ";";
    });
  }

  function pad(n) {
    return String(n).padStart(2, "0");
  }

  /* Normalises anything that comes back from storage / JSON into a clean list. */
  function normalize(list) {
    if (!Array.isArray(list)) return null;
    var clean = [];
    list.forEach(function (item) {
      if (!item || typeof item !== "object") return;
      var project = {};
      FIELDS.forEach(function (field) {
        project[field] = typeof item[field] === "string" ? item[field].trim() : "";
      });
      if (!project.title) return;
      if (!project.id) {
        project.id = project.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "project";
      }
      if (!project.image) project.image = "assets/works/meridian.svg";
      if (!project.alt) project.alt = project.title + " project design by NUV";
      clean.push(project);
    });
    return clean.length ? clean : null;
  }

  function readLocal() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return normalize(JSON.parse(raw));
    } catch (error) {
      return null;
    }
  }

  function writeLocal(list) {
    var clean = normalize(list);
    try {
      if (!clean) window.localStorage.removeItem(STORAGE_KEY);
      else window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
    } catch (error) {
      /* Private mode / storage full — the caller surfaces the message. */
    }
    return clean;
  }

  function clearLocal() {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch (error) { /* ignore */ }
  }

  /* Published data committed to data/projects.json.
     Skipped on file:// where the browser blocks fetches anyway. */
  function fetchSiteData() {
    if (typeof window.fetch !== "function") return Promise.resolve(null);
    if (window.location && window.location.protocol === "file:") return Promise.resolve(null);
    return window.fetch(DATA_URL, { cache: "no-cache" })
      .then(function (response) {
        return response && response.ok ? response.json() : null;
      })
      .then(function (data) {
        return normalize(data);
      })
      .catch(function () {
        return null;
      });
  }

  /* ---------- Firebase Firestore (optional live layer) ---------- */

  var SDK_BASE = "https://www.gstatic.com/firebasejs/12.4.0";
  var COLLECTION = "projects";
  var firebaseConnect = null;

  function isFirebaseConfigured() {
    var config = window.NUVFirebaseConfig;
    return !!(config && typeof config === "object" && config.apiKey && config.projectId);
  }

  /* A hanging network call must never strand the UI: every Firebase promise
     resolves within `ms` so callers can fall back to local data. */
  function withTimeout(promise, ms) {
    return new Promise(function (resolve, reject) {
      var timer = window.setTimeout(function () {
        reject(new Error("firebase-timeout"));
      }, ms);
      promise.then(function (value) {
        window.clearTimeout(timer);
        resolve(value);
      }, function (error) {
        window.clearTimeout(timer);
        reject(error);
      });
    });
  }

  /* Loads the CDN SDK only when a config exists. Any failure (offline, file://,
     blocked CDN, bad config) resolves to null so callers fall back cleanly,
     and the failure is cached so one page session never stalls twice. */
  function connectFirebase() {
    if (!isFirebaseConfigured()) return Promise.resolve(null);
    if (firebaseConnect) return firebaseConnect;

    firebaseConnect = withTimeout(Promise.all([
      import(SDK_BASE + "/firebase-app.js"),
      import(SDK_BASE + "/firebase-firestore.js")
    ]), 10000).then(function (modules) {
      var appModule = modules[0];
      var fs = modules[1];
      var app;
      try {
        app = appModule.getApp("nuv");
      } catch (error) {
        app = appModule.initializeApp(firebaseConfig(), "nuv");
      }
      return { fs: fs, db: fs.getFirestore(app) };
    }).catch(function () {
      return null;
    }).then(function (ctx) {
      firebaseConnect = Promise.resolve(ctx);
      return ctx;
    });

    return firebaseConnect;
  }

  function firebaseConfig() {
    return window.NUVFirebaseConfig || {};
  }

  /* Snapshot -> ordered project list (null when the collection is empty, so
     the caller keeps whatever it is already showing instead of blanking). */
  function listFromSnapshot(snapshot) {
    var list = [];
    snapshot.forEach(function (entry) {
      var data = entry.data() || {};
      var project = {};
      FIELDS.forEach(function (field) {
        project[field] = typeof data[field] === "string" ? data[field].trim() : "";
      });
      project.id = data.id || entry.id;
      project.order = typeof data.order === "number" ? data.order : 9999;
      if (project.title) list.push(project);
    });

    list.sort(function (a, b) {
      if (a.order !== b.order) return a.order - b.order;
      return a.title.localeCompare(b.title);
    });

    return normalize(list);
  }

  /* Real-time feed of the published list. Resolves to an unsubscribe function
     when the listener is live, or to null when Firestore is not in play. The
     status callback reports "live" on the first snapshot, "offline" on an
     explicit error, and "unavailable" if neither arrives within 10s — the
     listener itself stays attached, so a late connection still resumes. */
  function subscribeProjects(onData, onStatus) {
    if (!isFirebaseConfigured()) return Promise.resolve(null);

    return connectFirebase().then(function (ctx) {
      if (!ctx) {
        if (onStatus) onStatus("unavailable");
        return null;
      }

      var settled = false;
      var watchdog = window.setTimeout(function () {
        if (settled) return;
        settled = true;
        if (onStatus) onStatus("unavailable");
      }, 10000);

      try {
        var unsubscribe = ctx.fs.onSnapshot(
          ctx.fs.collection(ctx.db, COLLECTION),
          function (snapshot) {
            window.clearTimeout(watchdog);
            settled = true;
            var projects = listFromSnapshot(snapshot);
            if (onStatus) onStatus("live");
            if (projects && onData) onData(projects);
          },
          function () {
            window.clearTimeout(watchdog);
            settled = true;
            if (onStatus) onStatus("offline");
          }
        );
        return unsubscribe;
      } catch (error) {
        window.clearTimeout(watchdog);
        if (onStatus) onStatus("unavailable");
        return null;
      }
    });
  }

  /* Whole-list publish: sets every doc with its `order` and deletes docs that
     are no longer in the list, in one atomic batch. */
  function remoteSync(list) {
    var clean = normalize(list) || [];

    return connectFirebase().then(function (ctx) {
      if (!ctx) throw new Error("firebase-unavailable");
      var fs = ctx.fs;
      var collectionRef = fs.collection(ctx.db, COLLECTION);

      return withTimeout(fs.getDocs(collectionRef), 12000).then(function (snapshot) {
        var batch = fs.writeBatch(ctx.db);
        var keep = {};

        clean.forEach(function (project, index) {
          var ref = fs.doc(collectionRef, project.id);
          var data = {};
          FIELDS.forEach(function (field) {
            data[field] = project[field];
          });
          data.order = index;
          data.updatedAt = Date.now();
          keep[ref.id] = true;
          batch.set(ref, data);
        });

        snapshot.docs.forEach(function (entry) {
          if (!keep[entry.id]) batch.delete(entry.ref);
        });

        return withTimeout(batch.commit(), 12000);
      });
    });
  }

  /* ---------- Site rendering ---------- */

  function projectMarkup(project, total, index) {
    var title = escapeHtml(project.title);
    var meta = escapeHtml(project.meta);
    var count = pad(total);
    return [
      '<article class="work-item" data-reveal>',
      '  <button class="work-media" type="button" data-open-project data-cursor="View"',
      '    data-project-title="' + title + '"',
      '    data-project-meta="' + meta + '"',
      '    data-project-desc="' + escapeHtml(project.longDesc) + '"',
      '    data-project-image="' + escapeHtml(project.image) + '"',
      '    data-project-result="' + escapeHtml(project.result) + '"',
      '    data-project-result-note="' + escapeHtml(project.resultNote) + '"',
      '    aria-label="Open the ' + title + ' case study">',
      '    <img src="' + escapeHtml(project.image) + '" alt="' + escapeHtml(project.alt) + '" loading="lazy">',
      '    <span class="work-media-tag mono">' + meta + "</span>",
      "  </button>",
      '  <div class="work-body">',
      '    <p class="work-index mono"><span>' + pad((index || 0) + 1) + '</span><span>/ ' + count + "</span></p>",
      "    <h3>" + title + "</h3>",
      '    <p class="work-desc">' + escapeHtml(project.desc) + "</p>",
      '    <p class="work-result"><b>' + escapeHtml(project.result) + "</b><span>" + escapeHtml(project.resultNote) + "</span></p>",
      '    <button class="link-arrow" type="button" data-open-project>View story <span aria-hidden="true">→</span></button>',
      "  </div>",
      "</article>"
    ].join("\n");
  }

  function renderCounters(total) {
    var count = pad(total);
    var headCount = document.getElementById("workCount");
    if (headCount) headCount.textContent = count;
    var foot = document.querySelector(".work-foot .mono");
    if (foot) foot.textContent = "(" + count + " selected stories)";
  }

  function render(list) {
    var container = document.getElementById("workList");
    var projects = normalize(list) || clone(DEFAULTS);
    if (!container) return projects;

    container.innerHTML = projects
      .map(function (project, i) { return projectMarkup(project, projects.length, i); })
      .join("\n");
    renderCounters(projects.length);

    // Fresh nodes need to be picked up by the scroll-reveal observer.
    if (window.NUVReveals && typeof window.NUVReveals.scan === "function") {
      window.NUVReveals.scan();
    }
    return projects;
  }

  function initSite() {
    var local = readLocal();
    var rendered = render(local || clone(DEFAULTS));
    var renderedKey = JSON.stringify(rendered);
    var gotLive = false;
    var staticTried = false;

    function applyList(projects) {
      if (!projects) return;
      var key = JSON.stringify(projects);
      if (key === renderedKey) return;
      renderedKey = key;
      render(projects);
    }

    /* Firebase not in play (or unreachable): the committed JSON stays the
       publish path, with local edits and defaults behind it. */
    function staticFallback() {
      if (staticTried) return;
      staticTried = true;
      fetchSiteData().then(function (published) {
        if (!published || readLocal()) return;
        applyList(published);
      });
    }

    subscribeProjects(
      function (projects) {
        gotLive = true;
        applyList(projects);
      },
      function (status) {
        document.documentElement.setAttribute("data-nuv-feed", status);
        if (status !== "live" && !gotLive) staticFallback();
      }
    ).then(function (unsubscribe) {
      if (unsubscribe) return;
      document.documentElement.setAttribute("data-nuv-feed", "off");
      staticFallback();
    });
  }

  window.NUVProjects = {
    STORAGE_KEY: STORAGE_KEY,
    DATA_URL: DATA_URL,
    COLLECTION: COLLECTION,
    FIELDS: FIELDS,
    DEFAULTS: clone(DEFAULTS),
    clone: clone,
    normalize: normalize,
    escapeHtml: escapeHtml,
    pad: pad,
    readLocal: readLocal,
    writeLocal: writeLocal,
    clearLocal: clearLocal,
    fetchSiteData: fetchSiteData,
    isFirebaseConfigured: isFirebaseConfigured,
    connectFirebase: connectFirebase,
    subscribeProjects: subscribeProjects,
    remoteSync: remoteSync,
    render: render
  };

  if (document.getElementById("workList")) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initSite);
    } else {
      initSite();
    }
  }
})();
