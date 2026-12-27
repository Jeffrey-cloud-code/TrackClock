/**
 * Over-10 logbook, ticket IDs, ClearTrack payload, and status merge.
 * Run: node tests/over10.test.js
 */
"use strict";

var assert = require("assert");
var O = require("../over10.js");

var passed = 0;
function check(cond, msg) {
  assert.ok(cond, msg);
  passed++;
}
function eq(actual, expected, msg) {
  assert.strictEqual(actual, expected, msg || (actual + " !== " + expected));
  passed++;
}

eq(O.THRESHOLD_HOURS, 10);
eq(O.isOver10(10), false, "exactly 10 h is not Over-10");
eq(O.isOver10(10.01), true);
eq(O.isOver10(12.5), true);
eq(O.isOver10(9.99), false);
eq(O.isOver10(null), false);

var id = O.makeTicketId("2026-12-27", function () { return 0; });
eq(id, "TC-20261227-AAAA");
check(O.isTicketId(id), id);
check(O.isTicketId("TC-20261227-AB12"));
eq(O.isTicketId("RR-20261227-AB12"), false);

var log = [];
for (var i = 0; i < 12; i++) {
  log = O.upsert(log, {
    tripId: "t" + i,
    ticketId: "TC-20261227-" + String(1000 + i).slice(-4),
    suppliedAt: "2026-12-27T12:00:00.000Z",
    date: "2026-12-27",
    totalHours: 11 + i / 10,
    status: "pending"
  });
}
eq(log.length, 12, "Over-10 log has no 10-item cap");
check(log.length > 10);

var trip = {
  id: "trip-1",
  date: "2026-12-20",
  onTime: "06:00",
  offTime: "18:30",
  onDuty: "2026-12-20T06:00",
  offDuty: "2026-12-20T18:30",
  train: "401",
  origin: "Home",
  destination: "Away",
  notes: "Held at the station",
  wageClaim: "OT after 10"
};
var draft = O.draftFromTrip(trip, 12.5);
eq(draft.date, "2026-12-20");
eq(draft.onTime, "06:00");
eq(draft.offTime, "18:30");
eq(draft.totalHours, 12.5);
eq(draft.claims, "OT after 10");
eq(draft.comments, "Held at the station");

var payload = O.payloadFromDraft(draft, "TC-20261220-ZZ99", "2026-12-20T19:00:00.000Z");
eq(payload.ticketId, "TC-20261220-ZZ99");
eq(payload.suppliedAt, "2026-12-20T19:00:00.000Z");
eq(payload.violationCategory, "Over 10");
eq(payload.onDutyTime, "06:00");
eq(payload.offDutyTime, "18:30");
eq(payload.totalHours, "12.50");
eq(payload.claimTicket, "TC-20261220-ZZ99");
check(payload.facts.indexOf("Over-10") >= 0);
eq(O.statusUrl(["TC-20261220-ZZ99", "TC-20261221-AA11"]), "https://cleartrack.apps.grok.bot/api/over10?ticketIds=TC-20261220-ZZ99%2CTC-20261221-AA11");
eq(O.OVER10_URL, "https://cleartrack.apps.grok.bot/api/over10");
check(O.inboxUrl("abc").indexOf("key=abc") >= 0);
eq(O.parseDeskKeyFromSearch("?key=desk-42"), "desk-42");
eq(O.parseDeskKeyFromSearch("deskKey=union%2Fwest"), "union/west");
eq(O.parseDeskKeyFromSearch("?deskKey=alpha&key=beta"), "alpha");
eq(O.parseDeskKeyFromSearch(""), "");
eq(O.deskKeyHeaders("desk-42")["X-ClearTrack-Desk-Key"], "desk-42");
eq(O.deskKeyHeaders("")["X-ClearTrack-Desk-Key"], undefined);
eq(O.shareInstallUrl("https://jeffrey-cloud-code.github.io/TrackClock/", "desk-42"), "https://jeffrey-cloud-code.github.io/TrackClock/?key=desk-42");
var keyed = O.payloadFromDraft(draft, "TC-20261220-ZZ99", "2026-12-20T19:00:00.000Z", "desk-42");
eq(keyed.deskKey, "desk-42");
eq(payload.deskKey, undefined);

var submitted = O.upsert([], {
  tripId: "trip-1",
  ticketId: "TC-20261220-ZZ99",
  suppliedAt: "2026-12-20T19:00:00.000Z",
  status: "pending"
});
eq(O.visualState(submitted[0]), "pending");

var viewed = O.mergeStatus(submitted, {
  tickets: [{
    ticketId: "TC-20261220-ZZ99",
    viewed: true,
    viewedAt: "2026-12-21T08:00:00.000Z",
    repComments: "Received. Filing today."
  }]
});
eq(viewed[0].status, "viewed");
eq(viewed[0].viewed, true);
eq(viewed[0].viewedAt, "2026-12-21T08:00:00.000Z");
eq(viewed[0].repComments, "Received. Filing today.");
eq(O.visualState(viewed[0]), "pending");

var won = O.mergeStatus(viewed, [{ ticketId: "TC-20261220-ZZ99", status: "won" }]);
eq(won[0].status, "won");
eq(O.visualState(won[0]), "won");

var lost = O.mergeStatus(submitted, {
  "TC-20261220-ZZ99": { status: "lost", lossStatement: "Company paid the tour. No remaining claim." }
});
eq(lost[0].status, "lost");
eq(lost[0].lossStatement, "Company paid the tour. No remaining claim.");
eq(O.visualState(lost[0]), "lost");

console.log("over10.test.js: " + passed + " checks passed");
