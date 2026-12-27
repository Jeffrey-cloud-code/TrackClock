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

eq(U.APP_VERSION, "2.4.0");
eq(U.CHANGELOG.length, 6);
eq(U.CHANGELOG[0].version, "2.4.0");
eq(U.CHANGELOG[1].version, "2.3.0");
eq(U.CHANGELOG[2].version, "2.2.2");
eq(U.CHANGELOG[3].version, "2.2.1");
eq(U.CHANGELOG[4].version, "2.2.0");
eq(U.CHANGELOG[5].version, "2.1.0");
check(U.CHANGELOG[0].items.join(" ").indexOf("Statement Calendar") >= 0);
check(U.CHANGELOG[0].items.join(" ").indexOf("60-day grievance") >= 0);
check(U.CHANGELOG[0].items.join(" ").indexOf("Pull from Logged Trip") >= 0);
check(U.CHANGELOG[0].items.join(" ").indexOf("Evidence") >= 0);
check(U.CHANGELOG[0].items.join(" ").indexOf("Time & Call Figure Calculator") >= 0);
check(U.CHANGELOG[0].items.join(" ").indexOf("Message Centre") >= 0);
check(U.CHANGELOG[0].items.join(" ").indexOf("Library is its own screen") >= 0);
check(U.CHANGELOG[0].items.join(" ").indexOf("grievance deadline alerts") >= 0);
check(U.CHANGELOG[1].items.join(" ").indexOf("Message / Alert Center") >= 0);
check(U.CHANGELOG[1].items.join(" ").indexOf("1,075") >= 0);
check(U.CHANGELOG[1].items.join(" ").indexOf("48-Hour Miles Calculator") >= 0);
check(U.CHANGELOG[1].items.join(" ").indexOf("Call Figure") >= 0);
check(U.CHANGELOG[1].items.join(" ").indexOf("Share TrackClock") >= 0);
check(U.CHANGELOG[1].items.join(" ").indexOf("Help / Report a Technical Difficulty") >= 0);
check(U.CHANGELOG[2].items.join(" ").indexOf("We'd love to hear your ideas") >= 0);
check(U.CHANGELOG[2].items.join(" ").indexOf("Send Feedback") >= 0);
check(U.CHANGELOG[2].items.join(" ").indexOf("Copy Email") >= 0);
check(U.CHANGELOG[3].items.join(" ").indexOf("ad-free") >= 0);
check(U.CHANGELOG[4].items.join(" ").indexOf("Automatic background updates") >= 0);
check(U.CHANGELOG[4].items.join(" ").indexOf("Updates page") >= 0);
check(U.CHANGELOG[4].items.join(" ").indexOf("crimson and charcoal") >= 0);
check(U.CHANGELOG[5].items.join(" ").indexOf("RailRestCrew") >= 0);
check(U.CHANGELOG[5].items.join(" ").indexOf("Ironwell Works") >= 0);
check(U.CHANGELOG[5].items.join(" ").indexOf("pocket-watch") >= 0);
check(U.CHANGELOG[5].items.join(" ").indexOf("carry-over") >= 0);
check(U.CHANGELOG[5].items.join(" ").indexOf("Over-10") >= 0);
eq(U.compareVersions("2.4.0", "2.3.0"), 1);
eq(U.compareVersions("2.4.0", "2.4.0"), 0);
eq(U.isNewerVersion("2.4.1", "2.4.0"), true);
eq(U.isNewerVersion("2.4.0", "2.4.0"), false);
eq(U.bannerCopy, undefined, "promo banner copy is gone");
eq(U.shouldShowUpgradeBanner, undefined, "What's New upgrade banner helper is gone");

var store = memStore();
U.markVersionSeen(store);
eq(U.seenVersion(store), "2.4.0");

var html = U.changelogHtml();
check(html.indexOf("v2.4.0") >= 0);
check(html.indexOf("v2.3.0") >= 0);
check(html.indexOf("v2.2.2") >= 0);
check(html.indexOf("v2.2.1") >= 0);
check(html.indexOf("v2.2.0") >= 0);
check(html.indexOf("v2.1.0") >= 0);
check(html.indexOf("Dec 2026") >= 0);
check(html.indexOf("<script") < 0);
check(html.indexOf("Updates / What's New") < 0);

var sw = read("sw.js");
check(sw.indexOf('CACHE = "trackclock-v2.4.0"') >= 0, "service worker cache is v2.4.0");
check(sw.indexOf("statements.js") >= 0);
check(sw.indexOf("alerts.js") >= 0);
check(sw.indexOf("self.skipWaiting()") >= 0);
check(sw.indexOf("self.clients.claim()") >= 0);
check(sw.indexOf('cache: "no-cache"') >= 0, "HTML/CSS/JS fetch uses no-cache");
check(sw.indexOf("isNetworkFirst") >= 0);
check(sw.indexOf("updates.js") >= 0);
check(sw.indexOf("version.json") >= 0);
check(sw.indexOf("CACHE_NAME") >= 0);
check(sw.indexOf('CACHE_NAME = "trackclock-v2.4.0"') >= 0);
check(sw.indexOf("SKIP_WAITING") >= 0);
var versionFile = read("version.json");
check(versionFile.indexOf('"version": "2.4.0"') >= 0);
check(versionFile.indexOf("trackclock-v2.4.0") >= 0);

var app = read("app.js");
check(app.indexOf('LEGACY_KEY = "railrestcrew.v1"') >= 0, "RailRestCrew localStorage migration stays in place");
check(app.indexOf("controllerchange") >= 0);
check(app.indexOf("reg.update()") >= 0);
check(app.indexOf('view === "updates"') >= 0);
check(app.indexOf("Check for Updates") >= 0);
check(app.indexOf("Force Refresh App") >= 0);
check(app.indexOf("You're on the latest version") >= 0);
check(app.indexOf("Updating to latest version...") >= 0);
check(app.indexOf("version.json?t=") >= 0);
check(app.indexOf("scrollTop = 0") >= 0);
check(app.indexOf("Updates / What\\'s New") >= 0, "Updates page heading stays");
check(app.indexOf("We\\'d love to hear your ideas") >= 0, "Updates page has the Feedback heading");
check(app.indexOf("Send Feedback") >= 0);
check(app.indexOf("Copy Email") >= 0);
check(app.indexOf("updates-feedback-topic") >= 0);
check(app.indexOf("Rulebook Suggestion") >= 0);
check(app.indexOf("updatesFeedbackCard()") >= 0);
check(app.indexOf("Message Centre") >= 0);
check(app.indexOf("function renderAlerts()") >= 0);
check(app.indexOf("48-Hour Miles Calculator") >= 0);
check(app.indexOf("48-Hour Miles &amp; Rest Explained") >= 0);
check(app.indexOf("Call Figure after book-off") >= 0);
check(app.indexOf("Time &amp; Call Figure Calculator") >= 0);
check(app.indexOf("Use Last Logged Trip") >= 0);
check(app.indexOf("Earliest Legal Call Time") >= 0);
check(app.indexOf("Courtesy Call Time") >= 0);
check(app.indexOf("Manual Call-In / On-Duty Time") >= 0);
check(app.indexOf("30-min courtesy call") >= 0);
check(app.indexOf("Earliest Call Figure") >= 0);
check(app.indexOf("Kaplan Award") >= 0);
check(app.indexOf("Article 18.20 (Extended Home Terminal Mileage Rest)") >= 0);
check(app.indexOf("Articles 57.01 (LE) &amp; 80.01 (CTY)") >= 0);
check(app.indexOf("Collective Agreement &amp; Awards Library") >= 0);
check(app.indexOf('target="_blank"') >= 0);
var alertsJs = read("alerts.js");
check(alertsJs.indexOf("1.5 hr (90 min — AFHT)") >= 0);
check(alertsJs.indexOf("2 hr (Standard Home Terminal)") >= 0);
check(alertsJs.indexOf("2.5 hr (Local / Toronto)") >= 0);
check(alertsJs.indexOf("4 hr (Spence)") >= 0);
check(app.indexOf("60 minutes to revise") >= 0);
check(app.indexOf("2,150") >= 0);
check(app.indexOf("3,225") >= 0);
check(app.indexOf("Share TrackClock") >= 0);
check(app.indexOf("Install on Your Phone (Add to Home Screen)") >= 0);
check(app.indexOf("Help / Report a Technical Difficulty") >= 0);
check(app.indexOf("Created by Ironwell Works") >= 0);
check(app.indexOf("function disclaimer()") >= 0);
check(app.indexOf("FOOTER_LINE") >= 0);
check(app.indexOf("https://donate.stripe.com/bJefZi4IG90W1w39c08AE00") >= 0, "Stripe tip link stays untouched");
check(app.indexOf("https://jeffrey-cloud-code.github.io/TrackClock/") >= 0);
check(app.indexOf("navigator.share") >= 0);
check(app.indexOf("[TrackClock] Technical Difficulty / Help") >= 0);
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
check(index.indexOf("alerts.js") >= 0);
check(index.indexOf("statements.js") >= 0);
check(index.indexOf('id="alerts-menu"') >= 0);
check(index.indexOf("Message Centre") >= 0);
check(index.indexOf('data-view="alerts"') >= 0);
check(index.indexOf(">Alerts<") < 0);
check(index.indexOf('id="updates-menu"') >= 0);
check(index.indexOf('id="library-menu"') >= 0);
check(index.indexOf('data-view="library"') >= 0);
check(index.indexOf('class="lib-ico"') >= 0);
check(app.indexOf("libraryBookIcon") >= 0);
check(index.indexOf('data-view="welcome"') >= 0);
check(index.indexOf('data-view="utility"') >= 0);
check(index.indexOf("☰") < 0, "Utility nav no longer uses hamburger lines");
check(index.indexOf('class="nav-ico"') >= 0);
var utilityFn = app.slice(app.indexOf("function renderUtility()"), app.indexOf("function currentMilesOff()"));
check(utilityFn.indexOf("utilityCallFigure()") >= 0);
check(utilityFn.indexOf("utilityCallFigure()") < utilityFn.indexOf("milesCalcCard()"));
check(utilityFn.indexOf("milesCalcCard()") < utilityFn.indexOf("statementCalendarCard()"));
check(app.indexOf("function renderWelcome()") >= 0);
check(app.indexOf("function renderUtility()") >= 0);
check(app.indexOf("function renderLibrary()") >= 0);
check(app.indexOf("Open Library") >= 0);
check(app.indexOf("Open Utility") >= 0);
check(app.indexOf("Crew Alert Center") < 0);
check(app.indexOf("Open Message Centre") >= 0);
check(app.indexOf('id="utility-alerts"') < 0);
check(app.indexOf("Statement Calendar") >= 0);
check(app.indexOf("Upcoming &amp; Active Statements") >= 0);
check(app.indexOf("Evidence &amp; Easily Obtained Info Packet") >= 0);
check(app.indexOf("Pull from Logged Trip") >= 0);
check(app.indexOf("Copy Evidence Summary") >= 0);
check(app.indexOf("Quick launch") >= 0);
check(app.indexOf("saved locally on this device") >= 0);
check(app.indexOf('data-view="statements"') >= 0);
check(index.indexOf('content="#1b1714"') >= 0);

var css = read("styles.css");
check(css.indexOf("--ink:#1b1714") >= 0);
check(css.indexOf("--amber:#e0a14a") >= 0);
check(css.indexOf("--brass:") >= 0);
check(css.indexOf(".teamsters-banner") < 0);
check(css.indexOf(".whats-new-pill") < 0);
check(css.indexOf(".whats-new-banner") < 0);
check(css.indexOf(".updates-list") >= 0);
check(css.indexOf(".updates-feedback") >= 0);
check(css.indexOf(".welcome-art") >= 0);
check(css.indexOf(".tool-ico") >= 0);
check(css.indexOf(".stmt-grid") >= 0);
check(css.indexOf(".launch-grid") >= 0);
check(css.indexOf(".stmt-dot.grievance") >= 0);
check(css.indexOf(".stmt-dot.notice-mark") >= 0);
check(css.indexOf(".lib-ico") >= 0);
check(app.indexOf("notice-mark") >= 0);
check(app.indexOf("function supportCard()") >= 0);
check(app.indexOf("Alert toggles") >= 0);
check(app.indexOf("Default 30-min courtesy call") >= 0);
check(css.indexOf(".call-figure-results") >= 0);
check(app.indexOf("welcomeHeroArt") >= 0);
check(app.indexOf("toolIcon(") >= 0);

var feedback = read("feedback.js");
check(feedback.indexOf('APP_VERSION = "2.4.0"') >= 0);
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
