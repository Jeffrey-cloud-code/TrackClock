/**
 * Statement Calendar, 60-day grievance dates, trip pull, and evidence packets.
 * Run: node tests/statements.test.js
 */
"use strict";

var assert = require("assert");
var S = require("../statements.js");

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

eq(S.APP_VERSION, "2.4.0");
eq(S.GRIEVANCE_DAYS, 60);
eq(S.TYPES.length, 4);
eq(S.TYPES[0].label, "Formal Investigation / Statement");
eq(S.TYPES[1].label, "Notice Received");
eq(S.TYPES[2].label, "Witness / Follow-up");
eq(S.TYPES[3].label, "Grievance Deadline");
eq(S.STATUSES.map(function (s) { return s.label; }).join("|"), "Scheduled|Completed|Pending Decision|Grievance Filed");
eq(S.CHECKLIST.length, 8);
check(S.CHECKLIST[0].label.indexOf("GBO") >= 0);
check(S.CHECKLIST[1].label.indexOf("Track Warrant") >= 0);
check(S.CHECKLIST[2].label.indexOf("Train List") >= 0);
check(S.CHECKLIST[3].label.indexOf("Tie-Up Slip") >= 0);
check(S.CHECKLIST[4].label.indexOf("Call Sheet") >= 0);
check(S.CHECKLIST[5].label.indexOf("Photos") >= 0);
check(S.CHECKLIST[6].label.indexOf("Medical") >= 0);
check(S.CHECKLIST[7].label.indexOf("Prior Statements") >= 0);

eq(S.parseYmd("2026-12-27").d, 27);
eq(S.parseYmd("2026-02-30"), null);
eq(S.addDays("2026-12-27", 60), "2027-02-25");
eq(S.grievanceDeadline("2026-01-01"), "2026-03-02");
eq(S.grievanceDeadline("2026-12-15"), "2027-02-13");
eq(S.daysBetween("2026-12-27", "2027-02-25"), 60);
eq(S.monthLabel(2026, 11), "December 2026");

var grid = S.monthGrid(2026, 11);
eq(grid.length % 7, 0);
eq(grid[0], null, "December 2026 starts on Tuesday, so Sunday and Monday are blank");
eq(grid[1], null);
eq(grid[2], "2026-12-01");
eq(grid.filter(Boolean).length, 31);
eq(S.shiftMonth(2026, 11, 1).year, 2027);
eq(S.shiftMonth(2026, 11, 1).month, 0);
eq(S.shiftMonth(2026, 0, -1).year, 2025);
eq(S.shiftMonth(2026, 0, -1).month, 11);

var blank = S.blankStatement("2026-12-10", "statement");
eq(blank.type, "statement");
eq(blank.status, "scheduled");
eq(blank.eventDate, "2026-12-10");
eq(blank.statementDate, "2026-12-10");
eq(blank.grievanceDate, "2027-02-08");

var notice = S.blankStatement("2026-12-10", "notice");
eq(notice.noticeDate, "2026-12-10");
eq(notice.grievanceDate, "2027-02-08");

var deadline = S.blankStatement("2027-02-08", "grievance");
eq(deadline.type, "grievance");
eq(deadline.grievanceDate, "2027-02-08");
eq(deadline.decisionDate, "2026-12-10");

var saved = S.normalizeStatement({
  id: "s1",
  type: "statement",
  status: "pending",
  eventDate: "2026-12-10",
  decisionDate: "2026-12-20",
  train: "401",
  checklist: { gbo: true, photos: true },
  attachments: [{ id: "a1", name: "gbo.jpg", size: 1200 }]
});
eq(saved.grievanceDate, "2027-02-18", "decision date drives the 60-day deadline");
eq(saved.checklist.gbo, true);
eq(saved.checklist.warrant, false);
eq(saved.attachments[0].name, "gbo.jpg");

var marks = S.calendarDates(saved);
check(marks.some(function (m) { return m.date === "2026-12-10" && m.kind === "event"; }));
check(marks.some(function (m) { return m.date === "2027-02-18" && m.kind === "grievance"; }));
eq(S.badgesForDate([saved], "2026-12-10").join(","), "statement");
eq(S.badgesForDate([saved], "2027-02-18").join(","), "grievance");
eq(S.eventsOnDate([saved], "2026-12-11").length, 0);

var upcoming = S.upcomingStatements([
  saved,
  S.normalizeStatement({ id: "old", type: "witness", status: "completed", eventDate: "2026-01-01", grievanceDate: "2026-03-02" })
], "2026-12-27");
eq(upcoming.length, 1);
eq(upcoming[0].id, "s1");
eq(S.nextDate(saved, "2026-12-27"), "2027-02-18");

var trip = {
  id: "t9",
  date: "2026-12-09",
  train: "301-09",
  subdivision: "Maple Creek",
  origin: "Swift Current",
  destination: "Medicine Hat",
  tieUpStation: "Medicine Hat",
  terminalType: "away",
  onTime: "06:30",
  offDate: "2026-12-09",
  offTime: "16:45",
  bookedRest: 10,
  crew: [{ role: "Conductor", name: "Alex Rivera" }, { role: "Engineer", name: "Sam Patel" }]
};
var facts = S.factsFromTrip(trip, 10.25);
eq(facts.train, "301-09");
eq(facts.subdivision, "Maple Creek");
eq(facts.onDuty, "2026-12-09 06:30");
eq(facts.tieUp, "2026-12-09 16:45");
eq(facts.hoursOnDuty, "10h 15m");
eq(facts.restBooked, "10h 00m");
eq(facts.terminal, "AFHT");
eq(facts.location, "Medicine Hat");
check(facts.crewWitnesses.indexOf("Alex Rivera (Conductor)") >= 0);
check(facts.crewWitnesses.indexOf("Sam Patel (Engineer)") >= 0);

var pulled = S.applyTripFacts(blank, trip, 10.25);
eq(pulled.tripId, "t9");
eq(pulled.train, "301-09");
eq(pulled.terminal, "AFHT");
eq(pulled.hoursOnDuty, "10h 15m");
eq(pulled.location, "Medicine Hat");

var packet = S.evidenceSummary(pulled);
check(packet.indexOf("TrackClock Statement & Evidence Packet") >= 0);
check(packet.indexOf("Formal Investigation / Statement") >= 0);
check(packet.indexOf("60-day grievance filing deadline: 2027-02-08") >= 0);
check(packet.indexOf("Train ID / job symbol: 301-09") >= 0);
check(packet.indexOf("Terminal: AFHT") >= 0);
check(packet.indexOf("[ ] GBO / DOB / Bulletins") >= 0);
check(packet.indexOf("saved locally on this device") >= 0);
check(packet.indexOf("ClearTrack") < 0);

eq(S.guardAttachment({ size: 1000 }, []).ok, true);
eq(S.guardAttachment({ size: S.MAX_FILE_BYTES + 1 }, []).ok, false);
check(S.guardAttachment({ size: S.MAX_FILE_BYTES + 1 }, []).reason.indexOf("1.5 MB") >= 0);
eq(S.guardAttachment({ size: 100 }, [{ size: 1 }, { size: 1 }, { size: 1 }, { size: 1 }, { size: 1 }, { size: 1 }]).ok, false);
eq(S.guardAttachment({ size: 2000 }, [{ size: S.MAX_TOTAL_BYTES }]).ok, false);
eq(S.MAX_FILE_BYTES, 1572864);

var store = memStore();
eq(S.loadStatements(store).length, 0);
check(S.saveStatements(store, [saved, pulled]));
eq(S.loadStatements(store).length, 2);
var listed = S.upsertStatement(S.loadStatements(store), Object.assign({}, saved, { notes: "Need the DOB" }));
eq(S.findStatement(listed, "s1").notes, "Need the DOB");
eq(S.removeStatement(listed, "s1").length, 1);
eq(S.STORAGE_KEY, "trackclock.statements.v1");
eq(S.IDB_NAME, "trackclock-statements");
eq(S.ALERT_APPROACH_DAYS, 7);

var deadlineSoon = S.normalizeStatement({
  id: "soon",
  type: "statement",
  status: "pending",
  eventDate: "2026-12-20",
  grievanceDate: "2026-12-30"
});
var stmtAlerts = S.statementAlerts([deadlineSoon], "2026-12-27");
check(stmtAlerts.some(function (a) { return a.id === "stmt-grievance-soon" && a.title.indexOf("3 day") >= 0; }), stmtAlerts.map(function (a) { return a.title; }).join(" | "));

var overdue = S.statementAlerts([
  S.normalizeStatement({ id: "late", type: "grievance", status: "pending", eventDate: "2026-12-01", grievanceDate: "2026-12-20" })
], "2026-12-27");
eq(overdue[0].id, "stmt-overdue-late");
eq(overdue[0].level, "block");

var todayStmt = S.statementAlerts([
  S.normalizeStatement({ id: "today", type: "witness", status: "scheduled", eventDate: "2026-12-27", grievanceDate: "2027-02-25" })
], "2026-12-27");
check(todayStmt.some(function (a) { return a.id === "stmt-upcoming-today" && a.title.indexOf("today") >= 0; }));

console.log("statements.test.js: " + passed + " checks passed");
