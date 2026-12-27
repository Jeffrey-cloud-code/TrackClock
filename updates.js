/**
 * TrackClock Updates / What's New helper and Teamsters / TCRC banner copy.
 * Changelog text, upgrade detection, and banner dismissal live here so the
 * page and the Node tests share the same rules.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TCUpdates = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var APP_VERSION = "2.2.0";
  var SEEN_VERSION_KEY = "trackclock.seenVersion";
  var BANNER_DISMISS_KEY = "trackclock.teamstersBannerDismissed";
  var CLEARTRACK_URL = "https://cleartrack.apps.grok.bot";
  var BOOK_KEYS = ["trackclock.v1", "railrestcrew.v1", "trackclock.over10.v1"];

  var CHANGELOG = [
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

  function bannerCopy() {
    return {
      badge: "TEAMSTERS / TCRC",
      text: "Union rep or rail crew? Try ClearTrack for grievances & Over-10 tracking →",
      href: CLEARTRACK_URL,
      note: "Independent app from Ironwell Works. Not an official union endorsement."
    };
  }

  function storeGet(store, key) {
    try { return store && store.getItem ? store.getItem(key) : null; } catch (e) { return null; }
  }
  function storeSet(store, key, value) {
    try { if (store && store.setItem) store.setItem(key, value); } catch (e) {}
  }

  function isBannerDismissed(sessionStore) {
    return storeGet(sessionStore, BANNER_DISMISS_KEY) === "1";
  }
  function dismissBanner(sessionStore) {
    storeSet(sessionStore, BANNER_DISMISS_KEY, "1");
  }

  function hasExistingBook(localStore) {
    for (var i = 0; i < BOOK_KEYS.length; i++) {
      if (storeGet(localStore, BOOK_KEYS[i])) return true;
    }
    return false;
  }

  function seenVersion(localStore) {
    return storeGet(localStore, SEEN_VERSION_KEY) || "";
  }

  function shouldShowUpgradeBanner(localStore) {
    if (!hasExistingBook(localStore)) return false;
    return seenVersion(localStore) !== APP_VERSION;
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
    BANNER_DISMISS_KEY: BANNER_DISMISS_KEY,
    CLEARTRACK_URL: CLEARTRACK_URL,
    CHANGELOG: CHANGELOG,
    bannerCopy: bannerCopy,
    isBannerDismissed: isBannerDismissed,
    dismissBanner: dismissBanner,
    hasExistingBook: hasExistingBook,
    seenVersion: seenVersion,
    shouldShowUpgradeBanner: shouldShowUpgradeBanner,
    markVersionSeen: markVersionSeen,
    changelogHtml: changelogHtml
  };
});
