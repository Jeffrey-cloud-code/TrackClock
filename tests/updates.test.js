/**
 * Updates page, ad-free UI, service worker, and visual-refresh checks.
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

eq(U.APP_VERSION, "2.2.2");
eq(U.CHANGELOG.length, 4);
eq(U.CHANGELOG[0].version, "2.2.2");
eq(U.CHANGELOG[1].version, "2.2.1");
eq(U.CHANGELOG[2].version, "2.2.0");
eq(U.CHANGELOG[3].version, "2.1.0");
check(U.CHANGELOG[0].items.join(" ").indexOf("We'd love to hear your ideas") >= 0);
check(U.CHANGELOG[0].items.join(" ").indexOf("Send Feedback") >= 0);
check(U.CHANGELOG[0].items.join(" ").indexOf("Copy Email") >= 0);
check(U.CHANGELOG[1].items.join(" ").indexOf("ad-free") >= 0);
check(U.CHANGELOG[2].items.join(" ").indexOf("Automatic background updates") >= 0);
check(U.CHANGELOG[2].items.join(" ").indexOf("Updates page") >= 0);
check(U.CHANGELOG[2].items.join(" ").indexOf("crimson and charcoal") >= 0);
check(U.CHANGELOG[3].items.join(" ").indexOf("RailRestCrew") >= 0);
check(U.CHANGELOG[3].items.join(" ").indexOf("Ironwell Works") >= 0);
check(U.CHANGELOG[3].items.join(" ").indexOf("pocket-watch") >= 0);
check(U.CHANGELOG[3].items.join(" ").indexOf("carry-over") >= 0);
check(U.CHANGELOG[3].items.join(" ").indexOf("Over-10") >= 0);
eq(U.bannerCopy, undefined, "promo banner copy is gone");
eq(U.shouldShowUpgradeBanner, undefined, "What's New upgrade banner helper is gone");

var store = memStore();
U.markVersionSeen(store);
eq(U.seenVersion(store), "2.2.2");

var html = U.changelogHtml();
check(html.indexOf("v2.2.2") >= 0);
check(html.indexOf("v2.2.1") >= 0);
check(html.indexOf("v2.2.0") >= 0);
check(html.indexOf("v2.1.0") >= 0);
check(html.indexOf("Dec 2026") >= 0);
check(html.indexOf("<script") < 0);
check(html.indexOf("Updates / What's New") < 0);

var sw = read("sw.js");
check(sw.indexOf('CACHE = "trackclock-v2.2.2"') >= 0, "service worker cache is v2.2.2");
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
check(app.indexOf("Updates / What\\'s New") >= 0, "Updates page heading stays");
check(app.indexOf("We\\'d love to hear your ideas") >= 0, "Updates page has the Feedback heading");
check(app.indexOf("Send Feedback") >= 0);
check(app.indexOf("Copy Email") >= 0);
check(app.indexOf("updates-feedback-topic") >= 0);
check(app.indexOf("Rulebook Suggestion") >= 0);
check(app.indexOf("updatesFeedbackCard()") >= 0);
check(app.indexOf("teamsters-dismiss") < 0);
check(app.indexOf("whats-new-dismiss") < 0);
check(app.indexOf("paintTeamstersBanner") < 0);
check(app.indexOf("paintWhatsNew") < 0);

var index = read("index.html");
check(index.indexOf("TEAMSTERS / TCRC") < 0, "Teamsters banner is gone from the shell");
check(index.indexOf("teamsters-banner") < 0);
check(index.indexOf("whats-new-pill") < 0);
check(index.indexOf("whats-new-banner") < 0);
check(index.indexOf("What's New — v2.2") < 0);
check(index.indexOf("cleartrack.apps.grok.bot") < 0, "no ClearTrack promo link in the shell");
check(index.indexOf("updates.js") >= 0);
check(index.indexOf('content="#111111"') >= 0);

var css = read("styles.css");
check(css.indexOf("--ink:#111111") >= 0);
check(css.indexOf("--amber:#c8102e") >= 0);
check(css.indexOf("--brass:") >= 0);
check(css.indexOf(".teamsters-banner") < 0);
check(css.indexOf(".whats-new-pill") < 0);
check(css.indexOf(".whats-new-banner") < 0);
check(css.indexOf(".updates-list") >= 0);
check(css.indexOf(".updates-feedback") >= 0);
check(css.indexOf("--ink:#111111") >= 0);
check(css.indexOf("--amber:#c8102e") >= 0);

var feedback = read("feedback.js");
check(feedback.indexOf('APP_VERSION = "2.2.2"') >= 0);
check(feedback.indexOf("Rulebook Suggestion") >= 0);
check(feedback.indexOf("[TrackClock Feedback]") >= 0);

var root = path.join(__dirname, "..");
walk(root, []).forEach(function (file) {
  if (!/\.(js|html|css|md|webmanifest|svg|json|txt)$/i.test(file)) return;
  if (path.basename(file) === "updates.test.js") return;
  var text = fs.readFileSync(file, "utf8");
  var rel = path.relative(root, file);
  check(text.indexOf("MoneyMakerAI") < 0, "MoneyMakerAI must not appear in " + rel);
  if (rel === "updates.js" || rel === "README.md") return;
  check(text.indexOf("TEAMSTERS / TCRC") < 0, "no Teamsters ad copy in " + rel);
  check(text.indexOf("teamsters-banner") < 0, "no Teamsters banner markup in " + rel);
  check(text.indexOf("whats-new-pill") < 0, "no What's New pill in " + rel);
  check(text.indexOf("whats-new-banner") < 0, "no What's New banner in " + rel);
});

console.log("updates.test.js: " + passed + " checks passed");
