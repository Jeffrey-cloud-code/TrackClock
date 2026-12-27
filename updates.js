/**
 * TrackClock Updates helper.
 * Changelog text lives here so the page and the Node tests share the same notes.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TCUpdates = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var APP_VERSION = "2.4.0";
  var SEEN_VERSION_KEY = "trackclock.seenVersion";

  var CHANGELOG = [
    {
      version: "2.4.0",
      date: "Dec 2026",
      title: "Statement Calendar & Evidence Tracker",
      items: [
        "Statement Calendar in Utility: tap a day to log a Formal Investigation / Statement, Notice Received, Witness / Follow-up, or Grievance Deadline.",
        "The 60-day grievance filing deadline is calculated from the decision or event date, with color-coded calendar badges and an Upcoming & Active Statements list.",
        "Each statement has an Evidence & Easily Obtained Info Packet: notice details, train and shift facts, people and records, and a quick evidence checklist.",
        "Pull from Logged Trip fills train, subdivision, on-duty, tie-up, hours, rest booked, and Home / AFHT terminal from a saved Time Book trip.",
        "Photos and files stay on this device, with a size guard. Copy or print a Statement & Evidence Packet for your union rep or ClearTrack.",
        "Welcome quick-launch cards open Status, Utility, and the Statement Calendar. TrackClock stays 100% ad-free.",
        "Time & Call Figure Calculator in Utility always works, even with no trip logged: tie-up, rest pills, Kaplan call windows, courtesy call, and a live legal-call check with countdowns.",
        "Message Centre is its own screen, opened from the top-right Message Centre button with an unread/active badge. Utility stays focused on crew tools and calculators.",
        "Library is its own screen for the Collective Agreement & Awards Library, with the same collapsible tabs and source links.",
        "Message Centre now also shows upcoming Statement Calendar dates and 60-day grievance deadline alerts.",
        "Settings stays for railroad, ruleset, time zone, home terminal, call-window defaults, alert toggles, display, ClearTrack, and backup. Share, updates, tip, help, and CRA meals live in Utility."
      ]
    },
    {
      version: "2.3.0",
      date: "Dec 2026",
      title: "Message Center, share, install, and help",
      items: [
        "Message / Alert Center with an unread badge for approaching DRPR duty/rest limits and 48-hour mileage rest.",
        "48-Hour Miles Calculator tracks chargeable miles toward 1,075, 2,150, and 3,225, with add/subtract, a progress bar, and miles left.",
        "After book-off, Status shows Call Figure, Rest Up Time, and the rest you booked, plus the 60-minute revise-rest note.",
        "Call time presets: 90 min AFHT, 2 hr Home Terminal, 2.5 hr Local / Toronto, 3.5 hr, 4 hr Spence, custom minutes, and a 30-min courtesy call.",
        "Article 18.20 and Articles 57.01 / 80.01 citations, plus a collapsible Collective Agreement & Awards Library with source links.",
        "Check for Updates at the top of the Updates page, with Force Refresh App if a Home Screen copy looks stuck.",
        "Welcome landing tab and a Utility tab that groups call figure, miles calculator, alerts, agreements, updates, and help.",
        "Warm night-shift look with lantern-amber accents, a Welcome rail banner, and simple tool icons.",
        "Share TrackClock with Copy Link and Share, plus a plain-English Add to Home Screen guide.",
        "Older home-screen copies: remove the old icon and re-add TrackClock from the live link.",
        "Help / Report a Technical Difficulty emails Ironwell Works. TrackClock stays 100% ad-free."
      ]
    },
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

  function parseVersion(v) {
    return String(v == null ? "" : v).replace(/^v/i, "").split(".").map(function (part) {
      var n = parseInt(part, 10);
      return isFinite(n) ? n : 0;
    });
  }

  function compareVersions(a, b) {
    var left = parseVersion(a);
    var right = parseVersion(b);
    var len = Math.max(left.length, right.length);
    for (var i = 0; i < len; i++) {
      var d = (left[i] || 0) - (right[i] || 0);
      if (d) return d > 0 ? 1 : -1;
    }
    return 0;
  }

  function isNewerVersion(remote, local) {
    return compareVersions(remote, local) > 0;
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
    parseVersion: parseVersion,
    compareVersions: compareVersions,
    isNewerVersion: isNewerVersion,
    changelogHtml: changelogHtml
  };
});
