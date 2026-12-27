/**
 * Feedback note builder tests.
 * Run: node tests/feedback.test.js
 *
 * Trip logs must never appear in the GitHub Issue, copy text, or form payload.
 */
"use strict";

var assert = require("assert");
var F = require("../feedback.js");

var passed = 0;
function check(cond, msg) {
  assert.ok(cond, msg);
  passed++;
}
function eq(actual, expected, msg) {
  assert.strictEqual(actual, expected, msg || (actual + " !== " + expected));
  passed++;
}

eq(F.APP_VERSION, "2.4.0");
eq(F.CATEGORIES.length, 4);
eq(F.CATEGORIES[0].label, "Feature Idea");
eq(F.CATEGORIES[1].label, "Rulebook Request");
eq(F.CATEGORIES[2].label, "Bug Report");
eq(F.CATEGORIES[3].label, "General Feedback");
eq(F.UPDATES_TOPICS.length, 4);
eq(F.UPDATES_TOPICS[0].label, "Feature Idea");
eq(F.UPDATES_TOPICS[1].label, "Bug Report");
eq(F.UPDATES_TOPICS[2].label, "Rulebook Suggestion");
eq(F.UPDATES_TOPICS[3].label, "General Feedback");
eq(F.hasEndpoint(), false, "no form endpoint is hardcoded");
eq(F.contactEmail(), "contact.ironwellworks@gmail.com");
check(F.mailtoHref("Hi", "Body").indexOf("mailto:contact.ironwellworks@gmail.com?") === 0);
eq(F.FEEDBACK_ENDPOINT, "");
eq(F.updatesMailSubject("bug"), "[TrackClock Feedback] Bug Report");
eq(F.updatesMailSubject("rulebook"), "[TrackClock Feedback] Rulebook Suggestion");
eq(F.updatesMailSubject("nope"), "[TrackClock Feedback] Feature Idea");
check(F.updatesMailBody("Please add a dark cab mode.").indexOf("Please add a dark cab mode.") === 0);
check(F.updatesMailBody("Please add a dark cab mode.").indexOf("App version: v2.4.0") >= 0);
check(F.updatesMailtoHref("feature", "Need a rest timer.").indexOf("mailto:contact.ironwellworks@gmail.com?") === 0);
check(decodeURIComponent(F.updatesMailtoHref("feature", "Need a rest timer.")).indexOf("[TrackClock Feedback] Feature Idea") >= 0);
check(decodeURIComponent(F.updatesMailtoHref("feature", "Need a rest timer.")).indexOf("Need a rest timer.") >= 0);
check(decodeURIComponent(F.updatesMailtoHref("feature", "Need a rest timer.")).indexOf("v2.4.0") >= 0);
eq(F.containsPrivateTripData(F.updatesMailBody("Need a rest timer.")), false);

var empty = F.validate({ category: "feature", message: "   " });
eq(empty.ok, false);
check(/short note/i.test(empty.error), empty.error);

var tooLong = F.validate({ message: new Array(F.MAX_MESSAGE + 2).join("x") });
eq(tooLong.ok, false);

var parsed = F.validate({
  category: "rulebook",
  message: "Please add the prairie short-turn rest rule.\nCrews keep asking.",
  contact: "  Alex  "
});
eq(parsed.ok, true);
eq(parsed.category, "rulebook");
eq(parsed.categoryLabel, "Rulebook Request");
eq(parsed.contact, "Alex");

var unknown = F.validate({ category: "nope", message: "Hello there" });
eq(unknown.category, "feature", "unknown category falls back to Feature Idea");

var ctx = F.contextFrom({ rulebook: "United States — FRA Hours of Service (49 CFR Part 228)" });
eq(ctx.appVersion, "2.4.0");
eq(ctx.appDate, "2026-12-27");
eq(ctx.rulebook, "United States — FRA Hours of Service (49 CFR Part 228)");
eq(F.contextFrom({}).rulebook, "Canada DRPR");

var title = F.issueTitle(parsed);
check(title.indexOf("[Rulebook Request]") === 0, title);
check(title.indexOf("prairie short-turn") >= 0, title);

var body = F.formatBody(parsed, ctx);
check(body.indexOf("**Category:** Rulebook Request") >= 0);
check(body.indexOf("Please add the prairie short-turn rest rule.") >= 0);
check(body.indexOf("**Contact (optional):** Alex") >= 0);
check(body.indexOf("Rulebook: United States — FRA Hours of Service (49 CFR Part 228)") >= 0);
check(body.indexOf("App: TrackClock 2.4.0 (2026-12-27)") >= 0);
check(body.indexOf("Trip logs and personal Time Book data are not included.") >= 0);
eq(F.containsPrivateTripData(body), false);

var anon = F.validate({ category: "bug", message: "Status clock jumped after midnight." });
eq(anon.contact, "");
check(F.formatBody(anon, ctx).indexOf("**Contact (optional):** not provided") >= 0);

var url = F.issueUrl(parsed, ctx);
check(url.indexOf(F.REPO_ISSUES_NEW + "?title=") === 0, url);
check(url.indexOf(encodeURIComponent("[Rulebook Request]")) >= 0);
check(decodeURIComponent(url).indexOf("prairie short-turn") >= 0);
check(decodeURIComponent(url).indexOf("railrestcrew.v1") < 0);
check(url.indexOf("github.com/Jeffrey-cloud-code/TrackClock/issues/new") >= 0);
check(url.indexOf("Railrestcrew") < 0);

var copy = F.copyText(parsed, ctx);
check(copy.indexOf(title) === 0);
check(copy.indexOf("Rulebook:") >= 0);

var data = F.payload(parsed, ctx);
eq(data.category, "Rulebook Request");
eq(data.message, parsed.message);
eq(data.contact, "Alex");
eq(data.rulebook, ctx.rulebook);
eq(data.appVersion, "2.4.0");
check(data._subject.indexOf("TrackClock:") === 0);
eq(data.access_key, undefined, "Web3Forms key stays unset by default");
eq(Object.keys(data).sort().join(","), "_subject,appDate,appVersion,category,contact,message,rulebook");

var longTitle = F.issueTitle(F.validate({
  category: "feature",
  message: "Please add a very long first line that keeps going past the title limit so GitHub still gets a short readable issue title for the owner"
}));
check(longTitle.length < 120, longTitle);

console.log("feedback.test.js: " + passed + " checks passed");
