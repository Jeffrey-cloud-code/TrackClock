/**
 * Message / Alert Center, TCRC 48-hour mileage rest, share, and help-link tests.
 * Run: node tests/alerts.test.js
 */
"use strict";

var assert = require("assert");
var A = require("../alerts.js");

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

eq(A.APP_VERSION, "2.4.0");
eq(A.SHARE_URL, "https://jeffrey-cloud-code.github.io/TrackClock/");
eq(A.HELP_EMAIL, "contact.ironwellworks@gmail.com");
eq(A.HELP_SUBJECT, "[TrackClock] Technical Difficulty / Help");
eq(A.MILES_OFF_LIMIT, 1075);
eq(A.MILES_OFF_THRESHOLDS.join(","), "1075,2150,3225");
eq(A.MILES_OFF_APPROACH, 150);
eq(A.FOOTER_LINE, "Created by Ironwell Works · © 2026 Ironwell Works. All rights reserved.");
check(A.FOOTER_LINE.indexOf("Jeffrey") < 0);

eq(A.milesOffStatus("").level, "ok");
eq(A.milesOffStatus(0).remaining, 1075);
eq(A.milesOffStatus(924).level, "ok");
eq(A.milesOffStatus(925).level, "warn");
eq(A.milesOffStatus(925).remaining, 150);
eq(A.milesOffStatus(1075).level, "over");
eq(A.milesOffStatus(1075).reached, 1075);
eq(A.milesOffStatus(1075).next, 2150);
eq(A.milesOffStatus(1999).approaching, false);
eq(A.milesOffStatus(2000).approaching, true);
eq(A.milesOffStatus(2000).next, 2150);
eq(A.milesOffStatus(2150).reached, 2150);
eq(A.milesOffStatus(3075).approaching, true);
eq(A.milesOffStatus(3225).reached, 3225);
eq(A.milesOffStatus(3225).remaining, 0);
check(A.milesOffStatus(930).text.indexOf("48-hour rest is approaching") >= 0);
check(A.milesOffStatus(1075).text.indexOf("48 hours personal rest") >= 0);

eq(A.tripMilesTotal([{ miles: 140 }, { miles: "135.5" }, { miles: "" }, {}]), 275.5);
eq(A.applyMilesChange(900, 140, "add"), 1040);
eq(A.applyMilesChange(1040, 50, "subtract"), 990);
eq(A.applyMilesChange(20, 50, "subtract"), 0);
eq(A.milesProgress(0).remaining, 1075);
eq(A.milesProgress(537.5).pct > 49 && A.milesProgress(537.5).pct < 51, true);
eq(A.milesProgress(1075).to, 2150);
eq(A.milesProgress(3225).pct, 100);

eq(A.milesOffAlerts(200).length, 0);
eq(A.milesOffAlerts(930)[0].id, "miles-warn-1075");
check(A.milesOffAlerts(930)[0].title.indexOf("48-hour rest is approaching") >= 0);
eq(A.milesOffAlerts(1075)[0].id, "miles-over-1075");
check(A.milesOffAlerts(1075)[0].body.indexOf("Home Terminal") >= 0);
eq(A.milesOffAlerts(2000).map(function (a) { return a.id; }).join(","), "miles-over-1075,miles-warn-2150");
eq(A.milesOffAlerts(2150)[0].id, "miles-over-2150");
eq(A.milesOffAlerts(3100).map(function (a) { return a.id; }).join(","), "miles-over-2150,miles-warn-3225");
eq(A.milesOffAlerts(3225)[0].id, "miles-over-3225");

var dutyWarn = A.regulatoryAlerts({
  state: "onDuty",
  level: "warn",
  rules: { maxDuty: 12 },
  level7: "ok",
  level28: "ok"
});
eq(dutyWarn.length, 1);
eq(dutyWarn[0].id, "duty-warn");
check(dutyWarn[0].title.indexOf("12-hour") >= 0);

var restMin = A.regulatoryAlerts({
  state: "resting",
  restPhase: "mandatory",
  level7: "ok",
  level28: "ok"
});
eq(restMin[0].id, "rest-min");

var hours = A.regulatoryAlerts({
  state: "available",
  level7: "warn",
  level28: "over",
  reset: { level: "warn", short: "Reset break coming due." }
});
eq(hours.map(function (a) { return a.id; }).join(","), "cap7-warn,cap28-over,reset-warn");
check(hours[0].title.indexOf("60 hours") >= 0);
check(hours[1].title.indexOf("192 hours") >= 0);

var all = A.buildAlerts({
  state: "onDuty",
  level: "over",
  rules: { maxDuty: 12 },
  level7: "ok",
  level28: "ok"
}, 950);
eq(all.length, 2);
eq(all[0].id, "duty-over");
eq(all[1].id, "miles-warn-1075");

var store = memStore();
eq(A.unreadAlerts(all, store).length, 2);
A.markSeen(all, store);
eq(A.unreadAlerts(all, store).length, 0);
eq(A.unreadAlerts(all.concat([{ id: "cap7-warn" }]), store).length, 1);

var mail = A.helpMailto("The Status clock froze.");
check(mail.indexOf("mailto:contact.ironwellworks@gmail.com?") === 0, mail);
check(decodeURIComponent(mail).indexOf("[TrackClock] Technical Difficulty / Help") >= 0);
check(decodeURIComponent(mail).indexOf("TrackClock 2.4.0") >= 0);
check(decodeURIComponent(mail).indexOf("Status clock froze") >= 0);
check(mail.indexOf("railrestcrew.v1") < 0);

eq(A.AGREEMENT_LIBRARY.length, 4);
eq(A.AGREEMENT_LIBRARY[0].title, "Collective Agreements");
eq(A.AGREEMENT_LIBRARY[1].title, "2025 Kaplan Award & Bulletins");
eq(A.AGREEMENT_LIBRARY[2].title, "Rest & Mileage Awards");
eq(A.AGREEMENT_LIBRARY[3].title, "DRPR Pilot");
eq(A.AGREEMENT_LIBRARY[0].links[0].href, "https://img1.wsimg.com/blobby/go/03e196c7-d689-42bf-b6cb-a6de0c89877a/downloads/2022%20-%202023%20TCRC%20Consolidated%20Collective%20Agree.pdf?ver=1770351916305");
eq(A.AGREEMENT_LIBRARY[0].links[1].href, "https://tcrceast.com/Agreements/2018_2021_TCRC_Consolidated_Collective_Agreement_English.pdf");
eq(A.AGREEMENT_LIBRARY[1].links[0].href, "https://img1.wsimg.com/blobby/go/03e196c7-d689-42bf-b6cb-a6de0c89877a/downloads/7751cc2b-fecd-4fb1-8d6f-812ee6c0f162/2025%2012%2001%20CPKC%20%26%20TCRC%20Award.pdf?ver=1764619270940");
eq(A.AGREEMENT_LIBRARY[1].links[1].href, "https://tcrceast.com/Bulletin__21.html");
eq(A.AGREEMENT_LIBRARY[2].links[0].href, "https://img1.wsimg.com/blobby/go/03e196c7-d689-42bf-b6cb-a6de0c89877a/downloads/S-Lackey-48-hours-Rest.pdf?ver=1751492897891");
eq(A.AGREEMENT_LIBRARY[2].links[1].href, "https://tcrceast.com/Agreements/2018MOS.pdf");
eq(A.AGREEMENT_LIBRARY[2].links[2].href, "https://tcrceast.com/CROA/ad_hoc/AH657_Final_Award_Over_Hours_TCRC_CP_Mar_23_2018.pdf");
eq(A.AGREEMENT_LIBRARY[3].links[0].href, "https://www.tcrccalgary.ca/Agreements/AFHT_Pilot_Agree.pdf");
eq(A.CALL_PRESETS.length, 5);
eq(A.CALL_PRESETS[0].minutes, 90);
eq(A.CALL_PRESETS[1].minutes, 120);
eq(A.CALL_PRESETS[2].minutes, 150);
eq(A.CALL_PRESETS[3].minutes, 210);
eq(A.CALL_PRESETS[4].minutes, 240);
eq(A.suggestedCallMinutes("away"), 90);
eq(A.suggestedCallMinutes("home"), 120);
eq(A.callLeadTotal(120, false), 120);
eq(A.callLeadTotal(90, true), 120);
eq(A.COURTESY_MINUTES, 30);
var avail = Date.parse("2026-12-27T12:00:00Z");
eq(A.earliestCallMs(avail, 120, false), avail - 120 * 60000);
eq(A.earliestCallMs(avail, 90, true), avail - 120 * 60000);

var share = A.sharePayload();
eq(share.url, A.SHARE_URL);
check(share.title.indexOf("TrackClock") >= 0);

eq(A.CALL_CALC_PRESETS.map(function (p) { return p.label; }).join("|"), "90m AFHT|2h Home|2.5h|3.5h|4h");
eq(A.REST_PRESETS.join(","), "8,10,12,14,24,48");
eq(A.restHoursUsed(8, 12), 12, "booked rest cannot shorten mandatory rest");
eq(A.restHoursUsed(24, 12), 24, "booked rest can delay availability");
eq(A.formatCountdown(90 * 60000), "1h 30m");
eq(A.formatCountdown(-5 * 60000), "5m 00s ago");

var tie = Date.parse("2026-12-27T06:00:00Z");
var fig = A.computeCallFigure({
  tieUpMs: tie,
  bookedRestHours: 10,
  mandatoryRestHours: 12,
  callMinutes: 120,
  courtesy: true,
  nowMs: Date.parse("2026-12-27T16:00:00Z")
});
eq(fig.ok, true);
eq(fig.restHours, 12);
eq(fig.restUpMs, Date.parse("2026-12-27T18:00:00Z"));
eq(fig.earliestLegalCallMs, Date.parse("2026-12-27T16:00:00Z"));
eq(fig.courtesyCallMs, Date.parse("2026-12-27T15:30:00Z"));
eq(fig.legal, null);
eq(A.computeCallFigure({
  tieUpMs: tie,
  bookedRestHours: 12,
  mandatoryRestHours: 12,
  callMinutes: 120,
  manualMs: null
}).legal, null);
check(A.computeCallFigure({
  tieUpMs: tie,
  bookedRestHours: 12,
  mandatoryRestHours: 12,
  callMinutes: 120,
  manualMs: null
}).legalText.indexOf("Enter a call-in") >= 0);

var legalCall = A.computeCallFigure({
  tieUpMs: tie,
  bookedRestHours: 12,
  mandatoryRestHours: 12,
  callMinutes: 120,
  courtesy: false,
  manualMs: Date.parse("2026-12-27T16:00:00Z"),
  manualKind: "call",
  nowMs: Date.parse("2026-12-27T15:00:00Z")
});
eq(legalCall.legal, true);
eq(legalCall.onDutyMs, Date.parse("2026-12-27T18:00:00Z"));
check(legalCall.legalText.indexOf("Legal call") >= 0);

var shortCall = A.computeCallFigure({
  tieUpMs: tie,
  bookedRestHours: 12,
  mandatoryRestHours: 12,
  callMinutes: 120,
  manualMs: Date.parse("2026-12-27T15:00:00Z"),
  manualKind: "call"
});
eq(shortCall.legal, false);
eq(shortCall.shortCall, true);
check(shortCall.legalText.indexOf("Short call") >= 0);

var restBreak = A.computeCallFigure({
  tieUpMs: tie,
  bookedRestHours: 12,
  mandatoryRestHours: 12,
  callMinutes: 120,
  manualMs: Date.parse("2026-12-27T17:00:00Z"),
  manualKind: "onduty"
});
eq(restBreak.legal, false);
eq(restBreak.restViolation, true);
check(restBreak.legalText.indexOf("Violates rest") >= 0);
eq(A.computeCallFigure({}).ok, false);

console.log("alerts.test.js: " + passed + " checks passed");
