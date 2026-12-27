/**
 * Updates page, Teamsters banner, service worker, and visual-refresh checks.
 * Run: node tests/updates.test.js
 */
"use strict";

var assert = require("assert");
var fs = require("fs");
var path = require("path");
var U = require("../updates.js");

var passed = 0;
function check(cond, msg) {
  assert.ok(cond, msg);
  passed++;
}
function eq(actual, expected, msg) {
  assert.strictEqual(actual, expected, msg || (actual + " !== " + expected));
  passed++;
}

function memStore(seed) {
  var data = Object.assign({}, seed || {});
  return {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem: function (k, v) { data[k] = String(v); },
    _data: data
  };
}

function read(rel) {
  return fs.readFileSync(path.join(__dirname, "..", rel), "utf8");
}

function walk(dir, acc) {
  fs.readdirSync(dir).forEach(function (name) {
    if (name === ".git" || name === "node_modules") return;
    var full = path.join(dir, name);
    var st = fs.statSync(full);
    if (st.isDirectory()) walk(full, acc);
    else acc.push(full);
  });
  return acc;
}

eq(U.APP_VERSION, "2.2.0");
eq(U.CHANGELOG.length, 2);
eq(U.CHANGELOG[0].version, "2.2.0");
eq(U.CHANGELOG[1].version, "2.1.0");
check(U.CHANGELOG[0].items.join(" ").indexOf("Automatic background updates") >= 0);
check(U.CHANGELOG[0].items.join(" ").indexOf("Updates page") >= 0);
check(U.CHANGELOG[0].items.join(" ").indexOf("Teamsters / TCRC") >= 0);
check(U.CHANGELOG[0].items.join(" ").indexOf("crimson and charcoal") >= 0);
check(U.CHANGELOG[1].items.join(" ").indexOf("RailRestCrew") >= 0);
check(U.CHANGELOG[1].items.join(" ").indexOf("Ironwell Works") >= 0);
check(U.CHANGELOG[1].items.join(" ").indexOf("pocket-watch") >= 0);
check(U.CHANGELOG[1].items.join(" ").indexOf("carry-over") >= 0);
check(U.CHANGELOG[1].items.join(" ").indexOf("Over-10") >= 0);

var copy = U.bannerCopy();
eq(copy.badge, "TEAMSTERS / TCRC");
eq(copy.text, "Union rep or rail crew? Try ClearTrack for grievances & Over-10 tracking →");
eq(copy.href, "https://cleartrack.apps.grok.bot");
check(/not an official union endorsement/i.test(copy.note), copy.note);
check(!/health|diagnos|employer name|employee number/i.test(copy.text + copy.note + copy.badge));

var session = memStore();
eq(U.isBannerDismissed(session), false);
U.dismissBanner(session);
eq(U.isBannerDismissed(session), true);
eq(session.getItem(U.BANNER_DISMISS_KEY), "1");

var fresh = memStore();
eq(U.hasExistingBook(fresh), false);
eq(U.shouldShowUpgradeBanner(fresh), false, "new users do not get the upgrade banner");

var legacy = memStore({ "railrestcrew.v1": "{\"trips\":[]}" });
eq(U.hasExistingBook(legacy), true);
eq(U.shouldShowUpgradeBanner(legacy), true, "RailRestCrew books count as an upgrade");
U.markVersionSeen(legacy);
eq(U.seenVersion(legacy), "2.2.0");
eq(U.shouldShowUpgradeBanner(legacy), false);

var current = memStore({ "trackclock.v1": "{}", "trackclock.seenVersion": "2.2.0" });
eq(U.shouldShowUpgradeBanner(current), false);

var older = memStore({ "trackclock.v1": "{}", "trackclock.seenVersion": "2.1.0" });
eq(U.shouldShowUpgradeBanner(older), true);

var html = U.changelogHtml();
check(html.indexOf("v2.2.0") >= 0);
check(html.indexOf("v2.1.0") >= 0);
check(html.indexOf("Dec 2026") >= 0);
check(html.indexOf("<script") < 0);

var sw = read("sw.js");
check(sw.indexOf('CACHE = "trackclock-v2.2.0"') >= 0, "service worker cache is v2.2.0");
check(sw.indexOf("self.skipWaiting()") >= 0);
check(sw.indexOf("self.clients.claim()") >= 0);
check(sw.indexOf('cache: "no-cache"') >= 0, "HTML/CSS/JS fetch uses no-cache");
check(sw.indexOf("isNetworkFirst") >= 0);
check(sw.indexOf("updates.js") >= 0);

var app = read("app.js");
check(app.indexOf('LEGACY_KEY = "railrestcrew.v1"') >= 0, "RailRestCrew localStorage migration stays in place");
check(app.indexOf("controllerchange") >= 0);
check(app.indexOf("reg.update()") >= 0);
check(app.indexOf('view === "updates"') >= 0);
check(app.indexOf("teamsters-dismiss") >= 0);

var index = read("index.html");
check(index.indexOf("TEAMSTERS / TCRC") >= 0);
check(index.indexOf("Union rep or rail crew? Try ClearTrack for grievances &amp; Over-10 tracking") >= 0);
check(index.indexOf('href="https://cleartrack.apps.grok.bot"') >= 0);
check(index.indexOf('target="_blank"') >= 0);
check(index.indexOf('rel="noopener"') >= 0);
check(index.indexOf("What's New — v2.2") >= 0);
check(index.indexOf("updates.js") >= 0);
check(index.indexOf('content="#111111"') >= 0);

var css = read("styles.css");
check(css.indexOf("--ink:#111111") >= 0);
check(css.indexOf("--amber:#c8102e") >= 0);
check(css.indexOf("--brass:") >= 0);
check(css.indexOf(".teamsters-banner") >= 0);
check(css.indexOf(".whats-new-pill") >= 0);

var feedback = read("feedback.js");
check(feedback.indexOf('APP_VERSION = "2.2.0"') >= 0);

var root = path.join(__dirname, "..");
walk(root, []).forEach(function (file) {
  if (!/\.(js|html|css|md|webmanifest|svg|json|txt)$/i.test(file)) return;
  if (path.basename(file) === "updates.test.js") return;
  var text = fs.readFileSync(file, "utf8");
  check(text.indexOf("MoneyMakerAI") < 0, "MoneyMakerAI must not appear in " + path.relative(root, file));
});

console.log("updates.test.js: " + passed + " checks passed");
