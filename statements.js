/**
 * TrackClock Statement Calendar & Evidence Tracker.
 * Date math, statement records, trip pull, evidence packets, and local storage
 * helpers. Statement notes stay on the device.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TCStatements = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var APP_VERSION = "2.4.0";
  var STORAGE_KEY = "trackclock.statements.v1";
  var IDB_NAME = "trackclock-statements";
  var IDB_STORE = "attachments";
  var GRIEVANCE_DAYS = 60;
  var MAX_FILE_BYTES = 1572864;
  var MAX_FILES_PER_STATEMENT = 6;
  var MAX_TOTAL_BYTES = 8388608;
  var ALERT_APPROACH_DAYS = 7;
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  var TYPES = [
    { id: "statement", label: "Formal Investigation / Statement", short: "Statement", badge: "stmt" },
    { id: "notice", label: "Notice Received", short: "Notice", badge: "notice" },
    { id: "witness", label: "Witness / Follow-up", short: "Witness", badge: "witness" },
    { id: "grievance", label: "Grievance Deadline", short: "Grievance", badge: "grievance" }
  ];

  var STATUSES = [
    { id: "scheduled", label: "Scheduled" },
    { id: "completed", label: "Completed" },
    { id: "pending", label: "Pending Decision" },
    { id: "filed", label: "Grievance Filed" }
  ];

  var CHECKLIST = [
    { id: "gbo", label: "GBO / DOB / Bulletins" },
    { id: "warrant", label: "Track Warrant / Clearance" },
    { id: "trainList", label: "Train List / Journal" },
    { id: "timeClaim", label: "Time Claim / Tie-Up Slip" },
    { id: "callSheet", label: "Call Sheet / Crew Calling Log" },
    { id: "photos", label: "Photos / Screenshots" },
    { id: "medical", label: "Medical / Rest Records" },
    { id: "prior", label: "Prior Statements" }
  ];

  function pad(n) { return String(n).padStart(2, "0"); }

  function parseYmd(value) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || "").trim());
    if (!m) return null;
    var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    var dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
    return { y: y, m: mo, d: d, date: dt };
  }

  function ymd(year, monthIndex, day) {
    return year + "-" + pad(monthIndex + 1) + "-" + pad(day);
  }

  function ymdFromDate(d) {
    if (!d || isNaN(d.getTime())) return "";
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  function todayYmd(now) {
    return ymdFromDate(now || new Date());
  }

  function addDays(dateStr, days) {
    var p = parseYmd(dateStr);
    if (!p) return "";
    var d = new Date(p.y, p.m - 1, p.d + Number(days || 0));
    return ymdFromDate(d);
  }

  function grievanceDeadline(eventDate) {
    return addDays(eventDate, GRIEVANCE_DAYS);
  }

  function daysBetween(fromYmd, toYmd) {
    var a = parseYmd(fromYmd), b = parseYmd(toYmd);
    if (!a || !b) return null;
    return Math.round((b.date.getTime() - a.date.getTime()) / 86400000);
  }

  function monthLabel(year, monthIndex) {
    return (MONTHS[monthIndex] || "") + " " + year;
  }

  function monthGrid(year, monthIndex) {
    var first = new Date(year, monthIndex, 1);
    var startDow = first.getDay();
    var daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    var cells = [];
    var i;
    for (i = 0; i < startDow; i++) cells.push(null);
    for (i = 1; i <= daysInMonth; i++) cells.push(ymd(year, monthIndex, i));
    while (cells.length % 7) cells.push(null);
    return cells;
  }

  function shiftMonth(year, monthIndex, delta) {
    var d = new Date(year, monthIndex + Number(delta || 0), 1);
    return { year: d.getFullYear(), month: d.getMonth() };
  }

  function typeById(id) {
    for (var i = 0; i < TYPES.length; i++) if (TYPES[i].id === id) return TYPES[i];
    return TYPES[0];
  }

  function statusById(id) {
    for (var i = 0; i < STATUSES.length; i++) if (STATUSES[i].id === id) return STATUSES[i];
    return STATUSES[0];
  }

  function uid() {
    return "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function emptyChecklist() {
    var out = {};
    CHECKLIST.forEach(function (item) { out[item.id] = false; });
    return out;
  }

  function normalizeChecklist(raw) {
    var out = emptyChecklist();
    raw = raw && typeof raw === "object" ? raw : {};
    CHECKLIST.forEach(function (item) { out[item.id] = !!raw[item.id]; });
    return out;
  }

  function normalizeAttachments(list) {
    if (!Array.isArray(list)) return [];
    return list.map(function (a) {
      a = a || {};
      return {
        id: String(a.id || uid()),
        name: String(a.name || "Attachment").trim() || "Attachment",
        type: String(a.type || "").trim(),
        size: Number(a.size) > 0 ? Number(a.size) : 0,
        savedAt: a.savedAt || ""
      };
    }).filter(function (a) { return a.id; });
  }

  function eventDateOf(raw) {
    raw = raw || {};
    return String(raw.eventDate || raw.statementDate || raw.noticeDate || raw.date || "").trim();
  }

  function normalizeStatement(raw) {
    raw = raw || {};
    var type = typeById(raw.type).id;
    var eventDate = eventDateOf(raw);
    var decisionDate = String(raw.decisionDate || "").trim();
    var deadlineBase = decisionDate || eventDate;
    var autoDeadline = deadlineBase ? grievanceDeadline(deadlineBase) : "";
    var grievanceDate = String(raw.grievanceDate || "").trim() || autoDeadline;
    return {
      id: String(raw.id || uid()),
      type: type,
      status: statusById(raw.status).id,
      eventDate: eventDate,
      statementDate: String(raw.statementDate || eventDate || "").trim(),
      statementTime: String(raw.statementTime || "").trim(),
      noticeDate: String(raw.noticeDate || "").trim(),
      decisionDate: decisionDate,
      grievanceDate: grievanceDate,
      investigatingOfficer: String(raw.investigatingOfficer || "").trim(),
      location: String(raw.location || "").trim(),
      unionRep: String(raw.unionRep || "").trim(),
      unionContact: String(raw.unionContact || "").trim(),
      train: String(raw.train || "").trim(),
      leadUnit: String(raw.leadUnit || "").trim(),
      subdivision: String(raw.subdivision || "").trim(),
      milepost: String(raw.milepost || "").trim(),
      onDuty: String(raw.onDuty || "").trim(),
      tieUp: String(raw.tieUp || "").trim(),
      hoursOnDuty: String(raw.hoursOnDuty || "").trim(),
      restBooked: String(raw.restBooked || "").trim(),
      terminal: String(raw.terminal || "").trim(),
      tripId: String(raw.tripId || "").trim(),
      crewWitnesses: String(raw.crewWitnesses || "").trim(),
      rtcNotes: String(raw.rtcNotes || "").trim(),
      conditions: String(raw.conditions || "").trim(),
      articles: String(raw.articles || "").trim(),
      checklist: normalizeChecklist(raw.checklist),
      notes: String(raw.notes || "").trim(),
      attachments: normalizeAttachments(raw.attachments),
      createdAt: raw.createdAt || new Date().toISOString(),
      updatedAt: raw.updatedAt || null
    };
  }

  function blankStatement(dateStr, type) {
    var date = parseYmd(dateStr) ? dateStr : todayYmd();
    var kind = typeById(type).id;
    var rec = normalizeStatement({
      type: kind,
      status: kind === "grievance" ? "pending" : "scheduled",
      eventDate: date,
      statementDate: kind === "statement" || kind === "witness" ? date : "",
      noticeDate: kind === "notice" ? date : "",
      grievanceDate: kind === "grievance" ? date : grievanceDeadline(date)
    });
    if (kind === "grievance" && !rec.decisionDate) rec.decisionDate = addDays(date, -GRIEVANCE_DAYS);
    rec.grievanceDate = rec.grievanceDate || grievanceDeadline(rec.decisionDate || rec.eventDate);
    return rec;
  }

  function calendarDates(statement) {
    var s = normalizeStatement(statement);
    var dates = [];
    function add(d, kind) {
      if (!parseYmd(d)) return;
      dates.push({ date: d, kind: kind, type: s.type, id: s.id });
    }
    add(s.eventDate, "event");
    if (s.statementDate && s.statementDate !== s.eventDate) add(s.statementDate, "statement");
    if (s.noticeDate && s.noticeDate !== s.eventDate && s.noticeDate !== s.statementDate) add(s.noticeDate, "notice");
    if (s.grievanceDate && s.grievanceDate !== s.eventDate) add(s.grievanceDate, "grievance");
    return dates;
  }

  function eventsOnDate(statements, dateStr) {
    var hits = [];
    (statements || []).forEach(function (raw) {
      var s = normalizeStatement(raw);
      calendarDates(s).forEach(function (mark) {
        if (mark.date === dateStr) hits.push({ statement: s, mark: mark });
      });
    });
    return hits;
  }

  function badgesForDate(statements, dateStr) {
    var seen = {};
    var badges = [];
    eventsOnDate(statements, dateStr).forEach(function (hit) {
      var key = hit.mark.kind === "grievance" ? "grievance" : hit.statement.type;
      if (seen[key]) return;
      seen[key] = true;
      badges.push(key);
    });
    return badges;
  }

  function nextDate(statement, today) {
    var s = normalizeStatement(statement);
    today = today || todayYmd();
    var dates = calendarDates(s).map(function (m) { return m.date; }).sort();
    for (var i = 0; i < dates.length; i++) {
      if (dates[i] >= today) return dates[i];
    }
    return dates.length ? dates[dates.length - 1] : s.eventDate;
  }

  function isActive(statement, today) {
    var s = normalizeStatement(statement);
    today = today || todayYmd();
    if (s.status === "filed" && s.grievanceDate && s.grievanceDate < today) return false;
    if (s.status === "completed" && s.grievanceDate && s.grievanceDate < today) return false;
    var upcoming = calendarDates(s).some(function (m) { return m.date >= today; });
    return upcoming || s.status === "scheduled" || s.status === "pending";
  }

  function statementAlerts(statements, today) {
    today = today || todayYmd();
    var out = [];
    upcomingStatements(statements, today).forEach(function (s) {
      var type = typeById(s.type);
      var next = nextDate(s, today);
      var until = daysBetween(today, next);
      var grievanceUntil = s.grievanceDate ? daysBetween(today, s.grievanceDate) : null;
      if (s.grievanceDate && grievanceUntil != null && grievanceUntil < 0 && s.status !== "filed") {
        out.push({
          id: "stmt-overdue-" + s.id,
          kind: "statement",
          level: "block",
          title: "Grievance deadline passed",
          body: type.label + (s.train ? " · " + s.train : "") + " had a 60-day grievance filing deadline on " + s.grievanceDate + ". Open the Statement Calendar packet and check with your union rep."
        });
        return;
      }
      if (s.grievanceDate && grievanceUntil != null && grievanceUntil >= 0 && grievanceUntil <= ALERT_APPROACH_DAYS && s.status !== "filed") {
        out.push({
          id: "stmt-grievance-" + s.id,
          kind: "statement",
          level: grievanceUntil <= 2 ? "block" : "warn",
          title: grievanceUntil === 0 ? "Grievance deadline today" : "Grievance deadline in " + grievanceUntil + " day" + (grievanceUntil === 1 ? "" : "s"),
          body: type.label + (s.train ? " · " + s.train : "") + " · 60-day filing deadline " + s.grievanceDate + ". Finish the evidence packet before you file."
        });
      }
      if (until != null && until >= 0 && until <= ALERT_APPROACH_DAYS && next !== s.grievanceDate) {
        out.push({
          id: "stmt-upcoming-" + s.id,
          kind: "statement",
          level: until <= 1 ? "warn" : "info",
          title: until === 0 ? type.label + " today" : type.label + " in " + until + " day" + (until === 1 ? "" : "s"),
          body: (s.eventDate ? "Event " + s.eventDate : "Upcoming statement") + (s.location ? " · " + s.location : "") + (s.train ? " · " + s.train : "") + ". Open Statement Calendar to review the evidence packet."
        });
      }
    });
    return out;
  }

  function upcomingStatements(statements, today) {
    today = today || todayYmd();
    return (statements || []).map(normalizeStatement).filter(function (s) {
      return isActive(s, today);
    }).sort(function (a, b) {
      return String(nextDate(a, today)).localeCompare(String(nextDate(b, today))) || String(a.eventDate).localeCompare(String(b.eventDate));
    });
  }

  function formatHours(h) {
    if (h == null || h === "") return "";
    var n = Number(h);
    if (!isFinite(n)) return String(h);
    var hrs = Math.floor(n);
    var mins = Math.round((n - hrs) * 60);
    if (mins === 60) { hrs += 1; mins = 0; }
    return hrs + "h " + pad(mins) + "m";
  }

  function terminalLabel(trip) {
    if (!trip) return "";
    if (trip.terminalType === "away") return "AFHT";
    if (trip.terminalType === "home-remote") return "Remote home";
    return "Home";
  }

  function factsFromTrip(trip, dutyHours) {
    trip = trip || {};
    var hours = dutyHours;
    if (hours == null && trip.onDuty && trip.offDuty) {
      var a = Date.parse(trip.onDuty), b = Date.parse(trip.offDuty);
      if (isFinite(a) && isFinite(b) && b >= a) hours = (b - a) / 3600000;
    }
    var crew = Array.isArray(trip.crew) ? trip.crew.map(function (c) {
      var name = String((c && c.name) || "").trim();
      var role = String((c && c.role) || "").trim();
      if (!name && !role) return "";
      return role && name ? name + " (" + role + ")" : (name || role);
    }).filter(Boolean).join(", ") : "";
    return {
      tripId: String(trip.id || ""),
      train: String(trip.train || "").trim(),
      subdivision: String(trip.subdivision || "").trim(),
      onDuty: [trip.date || "", trip.onTime || ""].filter(Boolean).join(" "),
      tieUp: [trip.offDate || trip.date || "", trip.offTime || ""].filter(Boolean).join(" "),
      hoursOnDuty: formatHours(hours),
      restBooked: trip.bookedRest != null && trip.bookedRest !== "" ? formatHours(trip.bookedRest) : "",
      terminal: terminalLabel(trip),
      location: String(trip.tieUpStation || trip.destination || trip.origin || "").trim(),
      crewWitnesses: crew,
      eventDate: String(trip.date || (trip.onDuty || "").slice(0, 10) || "").trim()
    };
  }

  function applyTripFacts(statement, trip, dutyHours) {
    var s = normalizeStatement(statement);
    var facts = factsFromTrip(trip, dutyHours);
    s.tripId = facts.tripId;
    if (facts.train) s.train = facts.train;
    if (facts.subdivision) s.subdivision = facts.subdivision;
    if (facts.onDuty) s.onDuty = facts.onDuty;
    if (facts.tieUp) s.tieUp = facts.tieUp;
    if (facts.hoursOnDuty) s.hoursOnDuty = facts.hoursOnDuty;
    if (facts.restBooked) s.restBooked = facts.restBooked;
    if (facts.terminal) s.terminal = facts.terminal;
    if (facts.location && !s.location) s.location = facts.location;
    if (facts.crewWitnesses && !s.crewWitnesses) s.crewWitnesses = facts.crewWitnesses;
    if (facts.eventDate && !s.eventDate) s.eventDate = facts.eventDate;
    s.updatedAt = new Date().toISOString();
    return s;
  }

  function checklistSummary(statement) {
    var s = normalizeStatement(statement);
    return CHECKLIST.map(function (item) {
      return (s.checklist[item.id] ? "[x] " : "[ ] ") + item.label;
    });
  }

  function line(label, value) {
    value = String(value == null ? "" : value).trim();
    return label + ": " + (value || "—");
  }

  function evidenceSummary(statement) {
    var s = normalizeStatement(statement);
    var type = typeById(s.type);
    var status = statusById(s.status);
    var files = (s.attachments || []).map(function (a) { return a.name; }).join(", ");
    var lines = [
      "TrackClock Statement & Evidence Packet",
      "Created by Ironwell Works · saved locally on this device",
      "",
      line("Type", type.label),
      line("Status", status.label),
      line("Event / statement date", s.eventDate),
      line("Statement time", s.statementTime),
      line("Notice received", s.noticeDate),
      line("Decision date", s.decisionDate),
      line("60-day grievance filing deadline", s.grievanceDate),
      line("Investigating officer", s.investigatingOfficer),
      line("Location / terminal", s.location),
      line("Union rep", s.unionRep),
      line("Union rep contact", s.unionContact),
      "",
      "Train & shift facts",
      line("Train ID / job symbol", s.train),
      line("Lead unit / locomotive", s.leadUnit),
      line("Subdivision", s.subdivision),
      line("Milepost", s.milepost),
      line("On-duty time", s.onDuty),
      line("Tie-up time", s.tieUp),
      line("Total hours on duty", s.hoursOnDuty),
      line("Rest booked", s.restBooked),
      line("Terminal", s.terminal),
      "",
      "People & records",
      line("Crew members & witnesses", s.crewWitnesses),
      line("RTC / dispatcher & radio", s.rtcNotes),
      line("Weather / track conditions", s.conditions),
      line("Rule or agreement articles", s.articles),
      "",
      "Evidence checklist"
    ].concat(checklistSummary(s)).concat([
      "",
      line("Attachments saved on this device", files),
      line("Notes", s.notes),
      "",
      "Unofficial crew notes. Always verify dates and articles against the notice, collective agreement, and local union guidance."
    ]);
    return lines.join("\n");
  }

  function guardAttachment(file, existing) {
    existing = existing || [];
    if (!file) return { ok: false, reason: "No file selected." };
    var size = Number(file.size) || 0;
    if (size <= 0) return { ok: false, reason: "That file looks empty." };
    if (size > MAX_FILE_BYTES) {
      return { ok: false, reason: "That file is larger than 1.5 MB. Choose a smaller photo or screenshot." };
    }
    if (existing.length >= MAX_FILES_PER_STATEMENT) {
      return { ok: false, reason: "This statement already has 6 attachments. Remove one before adding another." };
    }
    var total = existing.reduce(function (sum, a) { return sum + (Number(a.size) || 0); }, 0) + size;
    if (total > MAX_TOTAL_BYTES) {
      return { ok: false, reason: "Attachments for this statement would go over 8 MB. Remove a file or use a smaller photo." };
    }
    return { ok: true, reason: "" };
  }

  function normalizeList(list) {
    if (!Array.isArray(list)) return [];
    return list.map(normalizeStatement);
  }

  function loadStatements(store) {
    try {
      var raw = store && store.getItem ? store.getItem(STORAGE_KEY) : null;
      if (!raw) return [];
      return normalizeList(JSON.parse(raw));
    } catch (e) {
      return [];
    }
  }

  function saveStatements(store, list) {
    if (!store || !store.setItem) return false;
    try {
      store.setItem(STORAGE_KEY, JSON.stringify(normalizeList(list)));
      return true;
    } catch (e) {
      return false;
    }
  }

  function upsertStatement(list, statement) {
    var next = normalizeStatement(statement);
    next.updatedAt = new Date().toISOString();
    var out = [];
    var found = false;
    (list || []).forEach(function (row) {
      if (row && row.id === next.id) {
        out.push(next);
        found = true;
      } else out.push(normalizeStatement(row));
    });
    if (!found) out.push(next);
    return out;
  }

  function removeStatement(list, id) {
    return (list || []).filter(function (row) { return row && row.id !== id; }).map(normalizeStatement);
  }

  function findStatement(list, id) {
    var found = null;
    (list || []).forEach(function (row) {
      if (row && row.id === id) found = normalizeStatement(row);
    });
    return found;
  }

  return {
    APP_VERSION: APP_VERSION,
    STORAGE_KEY: STORAGE_KEY,
    IDB_NAME: IDB_NAME,
    IDB_STORE: IDB_STORE,
    GRIEVANCE_DAYS: GRIEVANCE_DAYS,
    MAX_FILE_BYTES: MAX_FILE_BYTES,
    MAX_FILES_PER_STATEMENT: MAX_FILES_PER_STATEMENT,
    MAX_TOTAL_BYTES: MAX_TOTAL_BYTES,
    ALERT_APPROACH_DAYS: ALERT_APPROACH_DAYS,
    MONTHS: MONTHS,
    WEEKDAYS: WEEKDAYS,
    TYPES: TYPES,
    STATUSES: STATUSES,
    CHECKLIST: CHECKLIST,
    parseYmd: parseYmd,
    ymd: ymd,
    ymdFromDate: ymdFromDate,
    todayYmd: todayYmd,
    addDays: addDays,
    grievanceDeadline: grievanceDeadline,
    daysBetween: daysBetween,
    monthLabel: monthLabel,
    monthGrid: monthGrid,
    shiftMonth: shiftMonth,
    typeById: typeById,
    statusById: statusById,
    uid: uid,
    emptyChecklist: emptyChecklist,
    normalizeStatement: normalizeStatement,
    blankStatement: blankStatement,
    calendarDates: calendarDates,
    eventsOnDate: eventsOnDate,
    badgesForDate: badgesForDate,
    nextDate: nextDate,
    isActive: isActive,
    upcomingStatements: upcomingStatements,
    statementAlerts: statementAlerts,
    factsFromTrip: factsFromTrip,
    applyTripFacts: applyTripFacts,
    evidenceSummary: evidenceSummary,
    guardAttachment: guardAttachment,
    normalizeList: normalizeList,
    loadStatements: loadStatements,
    saveStatements: saveStatements,
    upsertStatement: upsertStatement,
    removeStatement: removeStatement,
    findStatement: findStatement
  };
});
