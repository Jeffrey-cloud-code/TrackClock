/**
 * TrackClock Updates helper.
 * Changelog text lives here so the page and the Node tests share the same notes.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TCUpdates = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var APP_VERSION = "2.2.2";
  var SEEN_VERSION_KEY = "trackclock.seenVersion";

  var CHANGELOG = [
    {
      version: "2.2.2",
      date: "Dec 2026",
      title: "Feedback on the Updates page",
      items: [
        "We'd love to hear your ideas: share a feature idea, rulebook tweak, or bug report from Updates.",
        "Send Feedback opens a pre-filled email to Ironwell Works. Copy Email is there if your phone has no mail app.",
        "TrackClock stays 100% ad-free."
      ]
    },
    {
      version: "2.2.1",
      date: "Dec 2026",
      title: "Ad-free",
      items: [
        "Promo banners and What's New strips are gone. TrackClock stays 100% ad-free.",
        "The Updates page stays available from Rules and Settings."
      ]
    },
    {
      version: "2.2.0",
      date: "Dec 2026",
      title: "Automatic updates, Updates page, and ClearTrack refresh",
      items: [
        "Automatic background updates: when you are online, TrackClock always pulls the latest look and fixes.",
        "New Updates page so you can read what changed.",
        "Teamsters / TCRC ClearTrack banner for union reps and rail crews.",
        "Full ClearTrack crimson and charcoal visual refresh."
      ]
    },
    {
      version: "2.1.0",
      date: "Dec 2026",
      title: "TrackClock by Ironwell Works",
      items: [
        "Renamed from RailRestCrew to TrackClock by Ironwell Works.",
        "New pocket-watch-on-a-track app icon.",
        "Automatic carry-over of all saved RailRestCrew trips, CRA meal logs, crew roster, and settings.",
        "1-tap Over-10 reporting to ClearTrack."
      ]
    }
  ];

  function storeGet(store, key) {
    try { return store && store.getItem ? store.getItem(key) : null; } catch (e) { return null; }
  }
  function storeSet(store, key, value) {
    try { if (store && store.setItem) store.setItem(key, value); } catch (e) {}
  }

  function seenVersion(localStore) {
    return storeGet(localStore, SEEN_VERSION_KEY) || "";
  }

  function markVersionSeen(localStore) {
    storeSet(localStore, SEEN_VERSION_KEY, APP_VERSION);
  }

  function changelogHtml(esc) {
    esc = esc || function (s) { return String(s == null ? "" : s); };
    return CHANGELOG.map(function (rel) {
      return '<section class="card updates-release">' +
        '<h2>v' + esc(rel.version) + ' <span class="muted small">(' + esc(rel.date) + ')</span></h2>' +
        '<p class="small" style="margin-top:0"><b>' + esc(rel.title) + '</b></p>' +
        '<ul class="updates-list">' + rel.items.map(function (item) {
          return "<li>" + esc(item) + "</li>";
        }).join("") + "</ul></section>";
    }).join("");
  }

  return {
    APP_VERSION: APP_VERSION,
    SEEN_VERSION_KEY: SEEN_VERSION_KEY,
    CHANGELOG: CHANGELOG,
    seenVersion: seenVersion,
    markVersionSeen: markVersionSeen,
    changelogHtml: changelogHtml
  };
});
