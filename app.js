/* TrackClock UI. All data stays in this browser (localStorage). */
(function () {
  "use strict";
  var E = window.RRC, R = window.CrewRules, TZ = window.RRCTZ, I = window.RRCInstall, F = window.RRCFeedback, O = window.TCOver10, U = window.TCUpdates, A = window.TCAlerts, S = window.TCStatements;
  var KEY = "trackclock.v1";
  var LEGACY_KEY = "railrestcrew.v1";
  var OVER10_KEY = "trackclock.over10.v1";
  var STATEMENTS_KEY = (S && S.STORAGE_KEY) || "trackclock.statements.v1";
  var DEFAULT_SETTINGS = {
    homeTerminal: "", payMode: "hourly", hourlyRate: "", mileRate: "", tripRate: "", basicDayRate: "",
    otAfter8: false, shiftDiff: false, shiftDiffAfternoon: "", shiftDiffNight: "",
    resetHours: 32, callLeadMinutes: "", groupMode: "month", clock24: true, accepted: false,
    ruleset: "ca", timeZone: "", railroad: "", customCountry: "",
    customMaxDuty: "", customRestHome: "", customRestAway: "", customCap7: "", customCap28: "", customCapMode: "rolling", customResetHours: "",
    auMaxDuty: "", auRestHome: "", auRestAway: "", nzMaxDuty: "", nzRestHome: "", nzRestAway: "",
    distanceUnit: "auto",
    craMealsVisible: "auto", craMealRate: 23, craDeductionPct: 50, craReimbursement: "",
    clearTrackInboxKey: "", clearTrackDeskKey: "", milesOffCurrent: "", courtesyCall: false,
    alertDrpr: true, alertMiles: true, alertStatements: true
  };
  var DESK_KEY_STORE = (O && O.DESK_KEY_STORAGE) || "trackclock.deskKey";
  var RAILROAD_OPTIONS = ["CPKC", "CN", "VIA Rail", "BNSF", "Union Pacific (UP)", "CSX", "Norfolk Southern (NS)", "Amtrak", "Network Rail", "Aurizon", "Pacific National", "KiwiRail"];
  var RULESET_OPTIONS = [
    ["ca", "Canada — Transport Canada Duty & Rest Period Rules"],
    ["us", "United States — FRA Hours of Service (49 CFR Part 228)"],
    ["uk", "United Kingdom — ORR / Hidden Fatigue Limits"],
    ["au", "Australia — Rail Safety National Law / ONRSR baseline"],
    ["nz", "New Zealand — Railways Act 2005 / NZTA baseline"],
    ["custom", "Custom / Worldwide — set your own limits"]
  ];

  var state = { trips: [], settings: Object.assign({}, DEFAULT_SETTINGS), crewRoster: [], craManualTrips: [], craOverrides: {}, over10Log: [], statements: [] };
  var over10Ui = { tripId: "", draft: null, editing: false, status: "", openUrl: "" };
  var deferredInstall = null;
  var view = "welcome";
  var editingId = null;
  var filters = { q: "", shortOnly: false };
  var draft = null;
  var craUi = { year: "", expanded: {}, editId: null, adding: false, draft: null };
  var feedbackDraft = { category: "feature", message: "", contact: "" };
  var feedbackStatus = { kind: "", text: "", issueUrl: "" };
  var updatesFeedbackDraft = { topic: "feature", message: "" };
  var updatesFeedbackError = "";
  var updatesEmailCopied = false;
  var updatesEmailCopyTimer = null;
  var shareCopied = false;
  var shareCopyTimer = null;
  var milesOffDraft = "";
  var milesCalcAmount = "";
  var updateCheck = { kind: "", text: "", latest: false };
  var statementUi = { year: 0, month: 0, selected: "", editingId: "", draft: null, packet: "", copied: false };
  var callCalcUi = {
    seeded: false, tieDate: "", tieTime: "", restHours: "12", restMins: "0",
    callMinutes: "120", courtesy: false, terminal: "home",
    manualDate: "", manualTime: "", manualKind: "call"
  };

  // ---------- storage ----------
  function load() {
    try {
      var raw = localStorage.getItem(KEY) || localStorage.getItem(LEGACY_KEY);
      if (raw) {
        var obj = E.unpackBook(raw);
        state.trips = obj.trips;
        state.settings = Object.assign({}, DEFAULT_SETTINGS, E.migrateSettings(obj.settings || {}, { legacyBook: !(obj.settings && obj.settings.distanceUnit) }));
        state.settings.clock24 = true;
        if (!E.RULESETS[state.settings.ruleset]) state.settings.ruleset = "ca";
        state.crewRoster = obj.crewRoster || [];
        state.craManualTrips = obj.craManualTrips || [];
        state.craOverrides = obj.craOverrides || {};
        state.over10Log = O ? O.normalizeLog(obj.over10Log || []) : [];
        if (S) state.statements = S.normalizeList(obj.statements || []);
      }
      if (S && !state.statements.length) state.statements = S.loadStatements(localStorage);
      if (!state.over10Log.length) {
        try {
          var extra = localStorage.getItem(OVER10_KEY);
          if (extra && O) state.over10Log = O.normalizeLog(JSON.parse(extra));
        } catch (e2) {}
      }
      restoreDeskKey();
    } catch (e) { console.warn("Could not read saved Time Book", e); }
  }
  function currentDeskKey() {
    return String(state.settings.clearTrackDeskKey || "").trim();
  }
  function persistDeskKey(key) {
    key = String(key || "").trim();
    state.settings.clearTrackDeskKey = key;
    try {
      if (key) localStorage.setItem(DESK_KEY_STORE, key);
      else localStorage.removeItem(DESK_KEY_STORE);
    } catch (e) {}
  }
  function restoreDeskKey() {
    var stored = "";
    try { stored = localStorage.getItem(DESK_KEY_STORE) || ""; } catch (e) {}
    var key = String(state.settings.clearTrackDeskKey || stored || "").trim();
    if (key) persistDeskKey(key);
  }
  function applyDeskKeyFromUrl() {
    if (!O) return;
    var fromUrl = O.parseDeskKeyFromSearch(location.search);
    if (fromUrl) {
      persistDeskKey(fromUrl);
      save();
    } else restoreDeskKey();
    if (!fromUrl) return;
    try {
      var url = new URL(location.href);
      url.searchParams.delete("key");
      url.searchParams.delete("deskKey");
      history.replaceState(null, "", url.pathname + url.search + url.hash);
    } catch (e2) {}
  }
  function deskShareLink() {
    var key = currentDeskKey();
    if (!key || !O) return "";
    var base = "./";
    try {
      if (/^https?:$/.test(location.protocol)) {
        base = location.origin + location.pathname.replace(/index\.html$/i, "");
      }
    } catch (e) {}
    return O.shareInstallUrl(base, key);
  }
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(E.packBook({
        trips: state.trips, settings: state.settings, crewRoster: state.crewRoster,
        craManualTrips: state.craManualTrips, craOverrides: state.craOverrides,
        over10Log: state.over10Log,
        statements: state.statements
      })));
      localStorage.setItem(OVER10_KEY, JSON.stringify(state.over10Log || []));
      if (S) S.saveStatements(localStorage, state.statements || []);
      persistDeskKey(state.settings.clearTrackDeskKey);
      return true;
    } catch (e) { toast("Could not save — storage may be full or blocked."); return false; }
  }

  // ---------- helpers ----------
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function autoColon(el, ev) {
    var v = el.value;
    if (ev && ev.inputType && ev.inputType.indexOf("delete") === 0) return;
    var digits = v.replace(/\D/g, "");
    if (/^\d{3,4}$/.test(v) && digits.length >= 3) {
      var d = digits.length === 3 ? "0" + digits : digits;
      el.value = d.slice(0, 2) + ":" + d.slice(2);
    } else if (/^\d{2}$/.test(v) && Number(v) <= 23) {
      el.value = v + ":";
    }
  }

  function dur(h) { return R.formatDuration(h); }

  // ---------- 24-hour military time text inputs ----------
  /** "1430" -> "14:30", "930" -> "09:30", "14.30" -> "14:30", "9" -> "09:00"; "" stays "". */
  function normalizeTime(v) {
    v = String(v == null ? "" : v).trim();
    if (!v) return "";
    var m;
    if ((m = v.match(/^(\d{1,2})[:.\s]?(\d{2})$/))) {
      var h = Number(m[1]), mi = Number(m[2]);
      if (h > 23 || mi > 59) return v;
      return String(h).padStart(2, "0") + ":" + m[2];
    }
    if ((m = v.match(/^(\d{3,4})$/))) {
      var d = m[1].padStart(4, "0");
      if (Number(d.slice(0, 2)) > 23 || Number(d.slice(2)) > 59) return v;
      return d.slice(0, 2) + ":" + d.slice(2);
    }
    if ((m = v.match(/^(\d{1,2})$/)) && Number(m[1]) <= 23) return m[1].padStart(2, "0") + ":00";
    return v;
  }
  function validTime(v) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(v || ""); }
  function timeInput(id, val, ph) {
    return '<input type="text" class="time24" id="' + id + '" name="' + id + '" value="' + val + '" placeholder="' + ph +
      '" inputmode="numeric" pattern="[0-9:. ]*" maxlength="5" autocomplete="off" enterkeyhint="next" aria-label="24-hour time HH:MM">';
  }
  function tripHoursText(h) {
    if (h == null || isNaN(h)) return "—";
    return E.formatHours(h, { withDecimal: true });
  }
  function hoursWorkedCard(compact) {
    var w = E.hoursWorked(state.trips, nowZ());
    function cell(label, h, n) {
      return '<div class="hw-cell"><div class="k">' + label + '</div><div class="v mono">' + dur(h) + '</div><div class="s">' + h.toFixed(2) + ' hrs · ' + n + ' trip' + (n === 1 ? "" : "s") + '</div></div>';
    }
    return '<div class="card hours-worked' + (compact ? " compact" : "") + '" id="hours-worked"><h2>Total hours worked</h2><div class="hw-grid">' +
      cell("All-time", w.allTime, w.trips) + cell("Last 7 days", w.last7, w.trips7) + cell("Last 30 days", w.last30, w.trips30) +
      '</div><p class="small muted" style="margin:8px 0 0">' + w.trips + ' trip' + (w.trips === 1 ? "" : "s") + ' logged in total' +
      (w.open ? " · includes the trip you're on now, so far" : "") + '.</p></div>';
  }
  function zoneAbbr(d) { return TZ ? TZ.abbr(d || undefined) : ""; }
  // Always 24-hour military time (HH:MM), never AM/PM.
  function clock(d) { return d ? R.formatClock(d, false) + (TZ ? " " + zoneAbbr(d) : "") : "—"; }
  function rules() { return E.resolveRules(state.settings); }
  function distUnit() { return E.resolveDistanceUnit(state.settings); }
  function distWord(short) { return E.distanceLabel(distUnit(), { short: !!short }); }
  function rulesetOptionsHtml(selected) {
    return RULESET_OPTIONS.map(function (o) {
      return '<option value="' + o[0] + '"' + (selected === o[0] ? " selected" : "") + '>' + o[1] + '</option>';
    }).join("");
  }
  function applyZone() {
    if (!TZ) return;
    var tz = state.settings.timeZone;
    TZ.setZone(tz && TZ.isValidZone(tz) ? tz : TZ.deviceZone());
  }
  function nowZ() { return TZ ? TZ.now() : new Date(); }
  function rulesetBadge() {
    var rs = rules();
    var name = rs.short || "Canada DRPR";
    if (rs.id === "custom" && state.settings.customCountry) name += " · " + state.settings.customCountry;
    var rr = (state.settings.railroad || "").trim();
    return (rr ? esc(rr) + " · " : "") + esc(name) + " · " + esc(zoneAbbr());
  }
  function pad(n) { return String(n).padStart(2, "0"); }
  function todayStr(d) { d = d ? (TZ ? TZ.toZone(d) : d) : nowZ(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function timeStr(d) { d = TZ ? TZ.toZone(d) : d; return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function basicDayValue(s) {
    if (s.basicDayRate !== "" && s.basicDayRate != null) return s.basicDayRate;
    var m = Number(s.mileRate);
    if (s.mileRate !== "" && s.mileRate != null && isFinite(m)) return (m * 100).toFixed(2);
    var h = Number(s.hourlyRate);
    if (s.hourlyRate !== "" && s.hourlyRate != null && isFinite(h)) return (h * 8).toFixed(2);
    return "";
  }
  function setRateFields(r) {
    var set = function (id, val) { var el = document.getElementById(id); if (el) el.value = val; };
    if (!r) { return; }
    set("hourlyRate", r.hourly.toFixed(2));
    set("basicDayRate", r.day.toFixed(2));
    set("mileRate", r.mile.toFixed(4));
  }
  function syncRatesFrom(el) {
    var kind = el.dataset.rate;
    if (!kind) return;
    if (String(el.value).trim() === "") return; // clearing one field leaves the others alone
    var r = E.ratesFrom(kind, el.value);
    if (!r) return;
    ["hourlyRate", "basicDayRate", "mileRate"].forEach(function (id) {
      var o = document.getElementById(id);
      if (!o || o === el) return;
      o.value = id === "mileRate" ? r.mile.toFixed(4) : (id === "hourlyRate" ? r.hourly.toFixed(2) : r.day.toFixed(2));
    });
  }
  function money(n) { return "$" + Number(n).toFixed(2); }
  function termLabel(t) {
    if (t === "away") return rules().id === "ca" ? "AFHT" : "Away terminal";
    if (t === "home-remote") return "Remote home";
    return "Home terminal";
  }
  function toast(msg) {
    var el = $("#toast"); el.textContent = msg; el.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(function () { el.hidden = true; }, 2600);
  }
  function download(name, text, type) {
    var blob = new Blob([text], { type: type || "text/plain" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 500);
  }
  function openTrip() {
    var now = new Date();
    return E.sortTrips(state.trips).filter(function (t) { return !t.offDuty && R.parseLocal(t.onDuty) <= now; }).pop() || null;
  }

  // ---------- Status ----------
  function bar(label, used, cap, level, note) {
    var pct = Math.max(0, Math.min(100, used / cap * 100));
    return '<div><div class="bar-head"><span>' + label + '</span><b>' + used.toFixed(1) + ' / ' + cap + ' h</b></div>' +
      '<div class="bar ' + level + '"><i style="width:' + pct.toFixed(1) + '%"></i></div>' +
      '<div class="bar-note">' + note + '</div></div>';
  }

  function leftNote(used, cap) { var l = cap - used; return l >= 0 ? dur(l) + " left" : dur(-l) + " over"; }

  function rulebookPicker() {
    var rs = rules();
    return '<div class="card rulebook-card"><label class="lbl" for="ruleset-quick">Country / rest rulebook</label>' +
      '<select id="ruleset-quick" aria-label="Country or rest rulebook">' + rulesetOptionsHtml(rs.id) + '</select>' +
      '<p class="hint" style="margin:6px 0 0">Active: <b>' + esc(rs.label || rs.short) + '</b>. Rest, alerts and totals follow this rulebook. Canada stays the default. Logged trips stay the same. Always check your local agreement and regulator.</p></div>';
  }

  function limitsCards(st, rs) {
    var h = "";
    if (rs.id === "us") {
      var mn = ["January","February","March","April","May","June","July","August","September","October","November","December"][st.monthStart.getMonth()];
      h += '<div class="card"><h2>Hours of service limits</h2><div class="bars">' +
        bar(mn + " (calendar month, limit 276 h)", st.monthHours, 276, st.levelMonth, leftNote(st.monthHours, 276) + " · on-duty + limbo time") +
        bar("Last 7 days (reference)", st.h7, 60, "ok", "Reference only under FRA") +
        '</div></div>';
      var c = st.consecutive;
      h += '<div class="card"><h2>Consecutive days <span class="pill ' + (c.level || "none") + '">' + c.streak + ' day' + (c.streak === 1 ? "" : "s") + '</span></h2>' +
        '<p style="margin:0">' + esc(c.text) + '</p>' +
        '<p class="small muted" style="margin-bottom:0">As per FRA rest rules: starting work 6 days in a row means 48 h off at your home terminal; 7 days in a row means 72 h off. The count starts over after 48 h or more off.</p></div>';
      return h;
    }
    if (rs.id === "ca") {
      h += '<div class="card"><h2>Rolling duty limits</h2><div class="bars">' +
        bar("Last 7 days (limit 60 h)", st.h7, 60, st.level7, leftNote(st.h7, 60) + " · the last 7 days, counting back from now") +
        bar("Last 28 days (limit 192 h)", st.h28, 192, st.level28, leftNote(st.h28, 192) + " · the last 28 days, counting back from now") +
        bar("14 days (reference 112 h)", st.h14, 112, "ok", "For reference only — not a hard limit.") +
        bar(st.year + " year to date (2,500 h reference)", st.yearHours, 2500, st.levelYear === "ok" ? "ok" : st.levelYear, dur(Math.max(0, st.yearLeft)) + " to 2,500 h") +
        '</div>';
      if (st.state === "onDuty") {
        h += '<p class="small muted" style="margin:10px 0 0">This duty so far counts toward: ' + dur(st.duty7) + ' in the DRPR 7-day window, ' + dur(st.duty28) + ' in the 28-day window (the days before + this trip).</p>';
      }
      h += '</div>';
    } else if (rs.id === "custom" && rs.monthly) {
      h += '<div class="card"><h2>Duty limits</h2><div class="bars">' +
        bar("Last 7 days (limit " + rs.cap7 + " h)", st.h7, rs.cap7, st.level7, leftNote(st.h7, rs.cap7) + " · the last 7 days, counting back from now") +
        bar("This calendar month (limit " + rs.cap28 + " h)", st.monthHours, rs.cap28, st.levelMonth, leftNote(st.monthHours, rs.cap28)) +
        '</div></div>';
    } else if (rs.id === "uk") {
      h += '<div class="card"><h2>Hidden-limit duty totals</h2><div class="bars">' +
        bar("Last 7 days (limit 72 h)", st.h7, 72, st.level7, leftNote(st.h7, 72) + " · Hidden limits weekly cap") +
        bar("Turns in 14 days (limit 13)", st.turns14 || 0, 13, (st.turns14 || 0) > 13 ? "over" : (st.turns14 || 0) >= 12 ? "warn" : "ok", ((st.turns14 || 0) + " / 13 turns")) +
        '</div></div>';
    } else if (rs.id === "au" || rs.id === "nz") {
      h += '<div class="card"><h2>Duty totals <span class="muted small">· reference</span></h2><div class="bars">' +
        bar("Last 7 days", st.h7, Math.max(st.h7, 72), "ok", "Shown for awareness. This baseline has no single national weekly hour cap.") +
        (rs.turnsIn14 ? bar("Shifts in 14 days (NSW/QLD outer limit 12)", st.turns14 || 0, 12, (st.turns14 || 0) > 12 ? "over" : "ok", (st.turns14 || 0) + " / 12") : "") +
        '</div><p class="small muted" style="margin:10px 0 0">Operators and enterprise agreements often set tighter limits. Adjust the baseline in Settings if your agreement differs.</p></div>';
    } else {
      h += '<div class="card"><h2>Duty limits</h2><div class="bars">' +
        bar("Last 7 days (limit " + rs.cap7 + " h)", st.h7, rs.cap7, st.level7, leftNote(st.h7, rs.cap7) + " · the last 7 days, counting back from now") +
        bar("Last 28 days (limit " + rs.cap28 + " h)", st.h28, rs.cap28, st.level28, leftNote(st.h28, rs.cap28) + " · the last 28 days, counting back from now") +
        '</div></div>';
    }
    if (rs.maxConsecutiveTurns && st.consecutive) {
      var ct = st.consecutive;
      h += '<div class="card"><h2>Consecutive turns <span class="pill ' + (ct.level || "none") + '">' + ct.streak + '</span></h2>' +
        '<p style="margin:0">' + esc(ct.text) + '</p></div>';
    }
    var rb = st.reset;
    if (!rb) return h;
    if (rs.id === "custom" && !rb.minHours) return h;
    if (rs.id !== "ca" && rs.id !== "custom") return h;
    h += '<div class="card"><h2>Reset break <span class="pill ' + (rb.level || "none") + '">' + (rb.level === "ok" ? "On track" : rb.level === "warn" ? "Check" : rb.level === "block" ? "Overdue" : "—") + '</span></h2>' +
      '<p style="margin:0">' + esc(rb.text) + '</p>' +
      (rb.current && !rb.current.qualified ? '<p class="small muted">Off since ' + clock(rb.current.start) + ' (' + dur(rb.current.offHours) + '). A reset break would be complete at ' + clock(rb.current.qualifiesAt) + ' if you stay off.</p>' : '') +
      (rs.id === "ca" ? '<p class="small muted" style="margin-bottom:0">A reset break is at least ' + rb.minHours + ' hours off in a row, including two full nights of sleep (10 p.m. to 8 a.m.), as per DRPR. You need one within any 7 days. Change 32 / 36 h in Settings.</p>' :
        '<p class="small muted" style="margin-bottom:0">Your reset break is any break of ' + rb.minHours + ' h or more.</p>') + '</div>';
    return h;
  }

  var FLAG_LABELS = { "time-error": "Check times", "admin-ext": "Paperwork time past 12 h", "admin-over": "Too long past 12 h",
    "deadhead-over": "Over 12 h (deadhead)", "emergency": "Over 12 h (emergency)", "emergency-over": "Too long past 12 h",
    "over-12": "Over 12 h", "over-max": "Over max duty time", "limbo-ext": "Extra rest for limbo", "long-night": "Long night trip" };
  function flagLabel(f) { return FLAG_LABELS[f.code] || "Check"; }

  function renderNow() {
    var now = nowZ();
    var st = E.status(state.trips, now, state.settings);
    var rs = st.rules || rules();
    var h = "";
    var heroCls = "hero";
    if (st.state === "onDuty") {
      heroCls += st.level === "over" ? " over" : st.level === "warn" ? " warn" : "";
      h += '<section class="' + heroCls + '"><div class="label">On duty now' + (st.openTrip.train ? " · " + esc(st.openTrip.train) : "") + '</div>' +
        '<div class="big">' + dur(st.elapsed) + '</div>' +
        '<div class="sub">' + (st.dutyLeft >= 0 ? dur(st.dutyLeft) + " left before the " + rs.maxDuty + "-hour maximum" : dur(-st.dutyLeft) + " past the " + rs.maxDuty + "-hour maximum") + '</div>' +
        '<div class="hero-grid"><div><div class="k">On duty</div><div class="v">' + clock(st.onDutyAt) + '</div></div>' +
        '<div><div class="k">' + rs.maxDuty + '-hour limit</div><div class="v">' + clock(st.dutyLimitAt) + '</div></div></div>' +
        '<div class="actions"><button class="btn amber" data-action="tieup">Tie up now</button></div></section>';
    } else if (st.state === "limbo") {
      h += '<section class="hero resting"><div class="label">Limbo time · waiting for final release</div>' +
        '<div class="big">Final release ' + clock(st.finalReleaseAt) + '</div>' +
        '<div class="sub">Rest starts at final release. Rested up at ' + clock(st.restUp) + '.</div>' +
        '<div class="hero-grid"><div><div class="k">Rest up at</div><div class="v">' + clock(st.restUp) + '</div></div>' +
        '<div><div class="k">Available</div><div class="v">' + clock(st.available) + '</div></div></div></section>';
    } else if (st.state === "resting") {
      heroCls += " resting";
      var phase = st.restPhase === "mandatory" ? "Mandatory rest" : "Booked rest";
      h += '<section class="' + heroCls + '"><div class="label">' + phase + ' · ' + termLabel(st.lastTrip.terminalType) + ' terminal</div>' +
        '<div class="big">' + dur(st.restLeft) + ' left</div>' +
        '<div class="sub">' + (st.restPhase === "mandatory" ? "Rested up at " : "Booked rest ends ") + clock(st.restPhase === "mandatory" ? st.restUp : st.available) + '</div>' +
        '<div class="hero-grid"><div><div class="k">Rest up at</div><div class="v">' + clock(st.restUp) + '</div></div>' +
        '<div><div class="k">Available</div><div class="v">' + clock(st.available) + '</div></div>' +
        (st.callLeadMinutes ? '<div><div class="k">Earliest call</div><div class="v">' + clock(st.earliestCall) + '</div></div>' : '') +
        '<div><div class="k">Tied up</div><div class="v">' + clock(st.offDutyAt) + '</div></div></div></section>';
    } else if (st.state === "available") {
      h += '<section class="hero"><div class="label">Status</div><div class="big">Available</div>' +
        '<div class="sub">' + (st.rest ? "Rest complete since " + clock(st.available) + ". " : "") + 'Ready for your next call.</div>' +
        '<div class="actions"><button class="btn amber" data-action="onduty">On duty now</button></div></section>';
    } else {
      h += '<section class="hero"><div class="label">Welcome to TrackClock</div><div class="big">Your Time Book is empty</div>' +
        '<div class="sub">For rail crews worldwide. Log your first trip and rest, call time and duty totals follow the rulebook you pick. Canada is the default.</div>' +
        '<div class="actions"><button class="btn amber" data-action="onduty">On duty now</button><button class="btn secondary" style="color:#ffffff;border-color:#ffffff" data-view="log">Log a past trip</button>' +
        '<button class="btn secondary" style="color:#ffffff;border-color:#ffffff" data-action="demo">Try example trips</button></div></section>';
    }

    st.warnings.forEach(function (w) {
      var lvl = /Over|past|More than/.test(w) ? "block" : "";
      h += '<div class="notice ' + lvl + '">' + esc(w) + '</div>';
    });

    if (state.trips.length) h += hoursWorkedCard(true);

    h += rulebookPicker();
    h += limitsCards(st, rs);

    // Last few trips
    var recent = E.sortTrips(state.trips).slice(-3).reverse();
    if (recent.length) {
      h += '<div class="card recent"><h2>Recent trips</h2>' + recent.map(function (t) { return tripCard(t, true); }).join("") +
        '<div class="actions"><button class="btn secondary small" data-view="book">Open Time Book</button></div>' + removeExamplesBtn() + '</div>';
    }
    if (E.craMealsVisible(state.settings) && state.trips.length) {
      var craRows = craBookRows();
      var craYear = String(now.getFullYear());
      var craSum = E.craSummary(craRows, craYear, state.settings);
      h += '<div class="card"><h2>CRA meals (TL2)</h2>' +
        '<p class="small" style="margin-top:0">' + craYear + ': <b>' + craSum.trips + '</b> eligible trip' + (craSum.trips === 1 ? "" : "s") +
        ' · <b>' + craSum.meals + '</b> meal' + (craSum.meals === 1 ? "" : "s") +
        ' · gross ' + money(craSum.gross) + ' · est. deductible ' + money(craSum.deductible) + '.</p>' +
        '<div class="actions" style="margin-top:8px"><button class="btn secondary small" data-view="cra">Open CRA Meals</button></div></div>';
    }

    h += privacyNote();
    return h;
  }

  function welcomeHeroArt() {
    return '<div class="welcome-art" aria-hidden="true"><svg viewBox="0 0 360 150" role="img">' +
      '<defs><linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2a22"/><stop offset="1" stop-color="#1b1714"/></linearGradient>' +
      '<radialGradient id="lamp" cx="50%" cy="40%" r="50%"><stop offset="0" stop-color="#f3c77a" stop-opacity=".95"/><stop offset="1" stop-color="#e0a14a" stop-opacity="0"/></radialGradient></defs>' +
      '<rect width="360" height="150" rx="16" fill="url(#dusk)"/>' +
      '<circle cx="292" cy="38" r="34" fill="url(#lamp)"/>' +
      '<circle cx="292" cy="38" r="10" fill="#f6efe4"/>' +
      '<path d="M0 108 C70 96, 120 118, 180 108 C240 98, 290 118, 360 104 L360 150 L0 150 Z" fill="#2a211b"/>' +
      '<path d="M18 128 H342" stroke="#e0a14a" stroke-width="3" stroke-linecap="round"/>' +
      '<path d="M18 140 H342" stroke="#c4843a" stroke-width="3" stroke-linecap="round"/>' +
      '<g stroke="#8a7058" stroke-width="3">' +
      '<path d="M40 122 V146"/><path d="M78 122 V146"/><path d="M116 122 V146"/><path d="M154 122 V146"/><path d="M192 122 V146"/><path d="M230 122 V146"/><path d="M268 122 V146"/><path d="M306 122 V146"/>' +
      '</g>' +
      '<g transform="translate(58 34)">' +
      '<circle cx="28" cy="28" r="24" fill="#2a241f" stroke="#e0a14a" stroke-width="3"/>' +
      '<circle cx="28" cy="28" r="3" fill="#e0a14a"/>' +
      '<path d="M28 28 L28 14" stroke="#f6efe4" stroke-width="2.5" stroke-linecap="round"/>' +
      '<path d="M28 28 L40 34" stroke="#f6efe4" stroke-width="2.5" stroke-linecap="round"/>' +
      '<rect x="24" y="2" width="8" height="6" rx="2" fill="#e0a14a"/>' +
      '</g></svg></div>';
  }
  function toolIcon(kind) {
    var paths = {
      call: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 8 v4 l3 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
      miles: '<path d="M4 16 H20 M6 16 V10 M12 16 V7 M18 16 V12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
      alert: '<path d="M12 4 L20 18 H4 Z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 10 v4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
      book: '<path d="M6 5 h9 a3 3 0 0 1 3 3 v11 H9 a3 3 0 0 0-3 3 Z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M6 5 v14" stroke="currentColor" stroke-width="1.8"/>',
      update: '<path d="M12 5 v8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M8.5 10.5 L12 14 l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M6 18 h12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
      help: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M9.5 9.5 a2.5 2.5 0 1 1 3.4 2.3 c-.8.4-1.4 1-1.4 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="16.5" r="1" fill="currentColor"/>',
      calendar: '<rect x="4" y="6" width="16" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 4 v4 M16 4 v4 M4 10 h16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'
    };
    return '<svg class="tool-ico" viewBox="0 0 24 24" aria-hidden="true">' + (paths[kind] || paths.help) + "</svg>";
  }
  function statementToday() {
    return S ? S.todayYmd(nowZ()) : todayStr();
  }
  function ensureStatementMonth() {
    if (statementUi.year) return;
    var today = S ? S.parseYmd(statementToday()) : null;
    var d = today ? today.date : nowZ();
    statementUi.year = d.getFullYear();
    statementUi.month = d.getMonth();
    if (!statementUi.selected) statementUi.selected = statementToday();
  }
  function statementTypeLabel(id) {
    return S ? S.typeById(id).label : id;
  }
  function statementStatusLabel(id) {
    return S ? S.statusById(id).label : id;
  }
  function statementField(id, label, value, extra) {
    extra = extra || "";
    return '<div class="field' + (extra.indexOf("full") >= 0 ? " full" : "") + '"><label for="' + id + '">' + label + "</label>" +
      '<input id="' + id + '" name="' + id + '" value="' + esc(value || "") + '"' + extra.replace("full", "") + "></div>";
  }
  function statementArea(id, label, value) {
    return '<div class="field full"><label for="' + id + '">' + label + "</label>" +
      '<textarea id="' + id + '" name="' + id + '">' + esc(value || "") + "</textarea></div>";
  }
  function statementSelect(id, label, value, options) {
    return '<div class="field"><label for="' + id + '">' + label + '</label><select id="' + id + '" name="' + id + '">' +
      options.map(function (opt) {
        return '<option value="' + esc(opt.id) + '"' + (opt.id === value ? " selected" : "") + ">" + esc(opt.label) + "</option>";
      }).join("") + "</select></div>";
  }
  function readStatementForm(form) {
    if (!form || !S) return statementUi.draft;
    var draft = S.normalizeStatement(statementUi.draft || {});
    function val(id) {
      var el = form.querySelector("#" + id);
      return el ? String(el.value || "").trim() : "";
    }
    draft.type = val("stmtType") || draft.type;
    draft.status = val("stmtStatus") || draft.status;
    draft.eventDate = val("stmtEventDate") || draft.eventDate;
    draft.statementDate = val("stmtStatementDate");
    draft.statementTime = val("stmtStatementTime");
    draft.noticeDate = val("stmtNoticeDate");
    draft.decisionDate = val("stmtDecisionDate");
    draft.grievanceDate = val("stmtGrievanceDate");
    draft.investigatingOfficer = val("stmtOfficer");
    draft.location = val("stmtLocation");
    draft.unionRep = val("stmtUnionRep");
    draft.unionContact = val("stmtUnionContact");
    draft.train = val("stmtTrain");
    draft.leadUnit = val("stmtLeadUnit");
    draft.subdivision = val("stmtSubdivision");
    draft.milepost = val("stmtMilepost");
    draft.onDuty = val("stmtOnDuty");
    draft.tieUp = val("stmtTieUp");
    draft.hoursOnDuty = val("stmtHours");
    draft.restBooked = val("stmtRest");
    draft.terminal = val("stmtTerminal");
    draft.crewWitnesses = val("stmtCrew");
    draft.rtcNotes = val("stmtRtc");
    draft.conditions = val("stmtConditions");
    draft.articles = val("stmtArticles");
    draft.notes = val("stmtNotes");
    S.CHECKLIST.forEach(function (item) {
      var box = form.querySelector("#stmtCheck-" + item.id);
      draft.checklist[item.id] = !!(box && box.checked);
    });
    if (!draft.grievanceDate) draft.grievanceDate = S.grievanceDeadline(draft.decisionDate || draft.eventDate);
    return S.normalizeStatement(draft);
  }
  function persistStatementDraft() {
    var form = document.getElementById("statement-form");
    if (form) statementUi.draft = readStatementForm(form);
  }
  function openStatementDb() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB || !S) { reject(new Error("Local file storage is not available.")); return; }
      var req = indexedDB.open(S.IDB_NAME, 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(S.IDB_STORE)) db.createObjectStore(S.IDB_STORE, { keyPath: "id" });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error("Could not open local file storage.")); };
    });
  }
  function idbPut(record) {
    return openStatementDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(S.IDB_STORE, "readwrite");
        tx.objectStore(S.IDB_STORE).put(record);
        tx.oncomplete = function () { resolve(record); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }
  function idbGet(id) {
    return openStatementDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(S.IDB_STORE, "readonly");
        var req = tx.objectStore(S.IDB_STORE).get(id);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }
  function idbDelete(id) {
    return openStatementDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(S.IDB_STORE, "readwrite");
        tx.objectStore(S.IDB_STORE).delete(id);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }
  function fileToDataUrl(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || "")); };
      reader.onerror = function () { reject(reader.error || new Error("Could not read that file.")); };
      reader.readAsDataURL(file);
    });
  }
  function statementCalendarHtml() {
    if (!S) return "";
    ensureStatementMonth();
    var today = statementToday();
    var cells = S.monthGrid(statementUi.year, statementUi.month);
    var days = cells.map(function (dateStr) {
      if (!dateStr) return '<div class="stmt-day empty" aria-hidden="true"></div>';
      var badges = S.badgesForDate(state.statements, dateStr);
      var cls = "stmt-day" + (dateStr === today ? " today" : "") + (dateStr === statementUi.selected ? " selected" : "");
      var dots = badges.map(function (kind) { return '<i class="stmt-dot ' + esc(stmtTone(kind)) + '"></i>'; }).join("");
      return '<button type="button" class="' + cls + '" data-action="statement-day" data-date="' + esc(dateStr) + '" aria-label="' + esc(dateStr) + '">' +
        '<span class="n">' + Number(dateStr.slice(8, 10)) + '</span><span class="stmt-dots">' + dots + "</span></button>";
    }).join("");
    return '<div class="stmt-cal-head">' +
      '<button type="button" class="btn secondary small" data-action="statement-month" data-delta="-1" aria-label="Previous month">‹</button>' +
      "<h3>" + esc(S.monthLabel(statementUi.year, statementUi.month)) + "</h3>" +
      '<button type="button" class="btn secondary small" data-action="statement-month" data-delta="1" aria-label="Next month">›</button></div>' +
      '<div class="stmt-week">' + S.WEEKDAYS.map(function (d) { return "<span>" + d + "</span>"; }).join("") + "</div>" +
      '<div class="stmt-grid">' + days + "</div>" +
      '<div class="stmt-legend">' +
      '<span><i class="stmt-dot statement"></i>Statement</span>' +
      '<span><i class="stmt-dot notice-mark"></i>Notice</span>' +
      '<span><i class="stmt-dot witness"></i>Witness</span>' +
      '<span><i class="stmt-dot grievance"></i>Grievance deadline</span></div>';
  }
  function statementRow(s) {
    s = S.normalizeStatement(s);
    var next = S.nextDate(s, statementToday());
    return '<article class="stmt-row ' + esc(stmtTone(s.type)) + '"><h3>' + esc(statementTypeLabel(s.type)) +
      ' <span class="stmt-badge ' + esc(stmtTone(s.type)) + '">' + esc(statementStatusLabel(s.status)) + "</span></h3>" +
      "<p>" + esc(s.eventDate || "No date") + (s.train ? " · " + esc(s.train) : "") +
      (s.location ? " · " + esc(s.location) : "") +
      "<br>Next date: " + esc(next || "—") +
      (s.grievanceDate ? " · 60-day grievance deadline " + esc(s.grievanceDate) : "") + "</p>" +
      '<div class="actions" style="margin-top:8px"><button type="button" class="btn amber small" data-action="statement-open" data-id="' + esc(s.id) + '">Open packet</button></div></article>';
  }
  function statementDayPanel() {
    if (!S) return "";
    ensureStatementMonth();
    var dateStr = statementUi.selected || statementToday();
    var hits = S.eventsOnDate(state.statements, dateStr);
    var seen = {};
    var rows = hits.filter(function (hit) {
      if (seen[hit.statement.id]) return false;
      seen[hit.statement.id] = true;
      return true;
    }).map(function (hit) { return statementRow(hit.statement); }).join("");
    var typeBtns = S.TYPES.map(function (t) {
      return '<button type="button" class="btn secondary small" data-action="statement-new" data-type="' + esc(t.id) + '" data-date="' + esc(dateStr) + '">' + esc(t.label) + "</button>";
    }).join("");
    return '<div class="card" id="statement-day-panel"><h2>' + esc(dateStr) + "</h2>" +
      '<p class="small" style="margin-top:0">Tap a type to log it on this day. TrackClock fills the 60-day grievance filing deadline from the event or decision date.</p>' +
      '<div class="actions" style="margin-top:0">' + typeBtns + "</div>" +
      (rows || '<p class="empty" style="padding:12px 0">No statements or deadlines on this day yet.</p>') + "</div>";
  }
  function statementUpcomingHtml() {
    if (!S) return "";
    var rows = S.upcomingStatements(state.statements, statementToday());
    return '<div class="card" id="statement-upcoming"><h2>Upcoming &amp; Active Statements</h2>' +
      (rows.length ? rows.map(statementRow).join("") : '<p class="empty" style="padding:12px 0">No upcoming statements yet. Tap a calendar day to log a notice, investigation, witness follow-up, or grievance deadline.</p>') +
      "</div>";
  }
  function stmtTone(kind) {
    return kind === "notice" ? "notice-mark" : kind;
  }
  function statementCalendarCard() {
    var openBtn = view === "statements"
      ? ""
      : '<div class="actions"><button type="button" class="btn amber" data-view="statements">Open Statement Calendar</button></div>';
    return '<section class="card tool-card" id="statement-calendar-card"><h2>' + toolIcon("calendar") + 'Statement Calendar <span class="pill info">v' + esc(currentAppVersion()) + "</span></h2>" +
      '<p class="small" style="margin-top:0">Track Formal Investigations, notices, witness follow-ups, and 60-day grievance deadlines. Everything stays on this device.</p>' +
      statementCalendarHtml() +
      openBtn + "</section>" +
      statementDayPanel() +
      statementUpcomingHtml();
  }
  function statementTripButtons() {
    var recent = E.sortTrips(state.trips).slice(-8).reverse();
    if (!recent.length) return '<p class="small muted">No saved trips yet. Log a trip first, then pull the train and shift facts here.</p>';
    return '<div class="actions" style="margin-top:0">' + recent.map(function (t) {
      return '<button type="button" class="btn secondary small" data-action="statement-pull-trip" data-id="' + esc(t.id) + '">Pull from Logged Trip · ' +
        esc(t.train || "Trip") + " · " + esc(t.date || "") + "</button>";
    }).join("") + "</div>";
  }
  function statementLibraryLinks() {
    var groups = (A && A.AGREEMENT_LIBRARY) || [];
    var items = [];
    groups.forEach(function (g) {
      (g.links || []).forEach(function (link) {
        items.push('<li><a href="' + esc(link.href) + '" target="_blank" rel="noopener noreferrer">' + esc(link.label) + "</a></li>");
      });
    });
    return '<p class="small">Link the rule or article to the Collective Agreement &amp; Awards Library.</p>' +
      '<div class="actions" style="margin-top:0"><button type="button" class="btn secondary small" data-action="statement-open-library">Open Agreement &amp; Awards Library</button></div>' +
      (items.length ? '<ul class="agree-links">' + items.join("") + "</ul>" : "");
  }
  function statementFormHtml(draft) {
    draft = S.normalizeStatement(draft);
    var checks = S.CHECKLIST.map(function (item) {
      return '<label class="check"><input type="checkbox" id="stmtCheck-' + item.id + '"' + (draft.checklist[item.id] ? " checked" : "") + "> " + esc(item.label) + "</label>";
    }).join("");
    var files = (draft.attachments || []).map(function (a) {
      return '<div class="stmt-file"><span>' + esc(a.name) + " · " + Math.max(1, Math.round((a.size || 0) / 1024)) + " KB</span>" +
        '<span><button type="button" class="btn secondary small" data-action="statement-file-open" data-id="' + esc(a.id) + '">Open</button> ' +
        '<button type="button" class="btn secondary small" data-action="statement-file-remove" data-id="' + esc(a.id) + '">Remove</button></span></div>';
    }).join("");
    return '<form id="statement-form" class="card" autocomplete="off"><h2>Evidence &amp; Easily Obtained Info Packet</h2>' +
      '<p class="small" style="margin-top:0">Fill what you can before the statement. Saved locally on this device.</p>' +
      "<h3>Incident &amp; Notice Details</h3><div class=\"grid\">" +
      statementSelect("stmtType", "Type", draft.type, S.TYPES) +
      statementSelect("stmtStatus", "Status", draft.status, S.STATUSES) +
      statementField("stmtEventDate", "Event date", draft.eventDate, ' type="date"') +
      statementField("stmtStatementDate", "Statement date", draft.statementDate, ' type="date"') +
      statementField("stmtStatementTime", "Statement time", draft.statementTime, ' placeholder="14:30"') +
      statementField("stmtNoticeDate", "Notice received date", draft.noticeDate, ' type="date"') +
      statementField("stmtDecisionDate", "Decision date", draft.decisionDate, ' type="date"') +
      statementField("stmtGrievanceDate", "60-day grievance filing deadline", draft.grievanceDate, ' type="date"') +
      statementField("stmtOfficer", "Investigating officer", draft.investigatingOfficer) +
      statementField("stmtLocation", "Location / terminal", draft.location) +
      statementField("stmtUnionRep", "Union rep name", draft.unionRep) +
      statementField("stmtUnionContact", "Union rep contact", draft.unionContact) +
      "</div>" +
      "<h3>Train &amp; Shift Facts</h3>" +
      statementTripButtons() +
      '<div class="grid" style="margin-top:10px">' +
      statementField("stmtTrain", "Train ID / job symbol", draft.train) +
      statementField("stmtLeadUnit", "Lead unit / locomotive", draft.leadUnit) +
      statementField("stmtSubdivision", "Subdivision", draft.subdivision) +
      statementField("stmtMilepost", "Milepost", draft.milepost) +
      statementField("stmtOnDuty", "On-duty time", draft.onDuty) +
      statementField("stmtTieUp", "Tie-up time", draft.tieUp) +
      statementField("stmtHours", "Total hours on duty", draft.hoursOnDuty) +
      statementField("stmtRest", "Rest booked", draft.restBooked) +
      statementField("stmtTerminal", "Terminal (Home/AFHT)", draft.terminal) +
      "</div>" +
      "<h3>People &amp; Records</h3><div class=\"grid\">" +
      statementArea("stmtCrew", "Crew members &amp; witnesses (names/roles)", draft.crewWitnesses) +
      statementArea("stmtRtc", "RTC / dispatcher &amp; radio channel notes", draft.rtcNotes) +
      statementArea("stmtConditions", "Weather / track conditions", draft.conditions) +
      statementArea("stmtArticles", "Rule or collective agreement articles referenced", draft.articles) +
      "</div>" +
      statementLibraryLinks() +
      "<h3>Evidence Checklist &amp; Attachments / Notes</h3>" +
      '<div class="stmt-check">' + checks + "</div>" +
      statementArea("stmtNotes", "Freeform notes", draft.notes) +
      '<div class="stmt-local">Photos and files are saved locally on this device only. Each file must be 1.5 MB or smaller, up to 6 files and 8 MB per statement.</div>' +
      '<div class="field full"><label for="stmtFile">Add photo or file</label><input type="file" id="stmtFile" accept="image/*,.pdf,.txt,.csv"></div>' +
      (files ? '<div class="stmt-files">' + files + "</div>" : "") +
      '<div class="actions"><button type="submit" class="btn amber">Save statement</button>' +
      '<button type="button" class="btn secondary" data-action="statement-copy">Copy Evidence Summary</button>' +
      '<button type="button" class="btn secondary" data-action="statement-print">Print packet</button>' +
      '<button type="button" class="btn secondary" data-action="statement-cancel">Back to calendar</button>' +
      (statementUi.editingId ? '<button type="button" class="btn danger" data-action="statement-delete">Delete statement</button>' : "") +
      "</div></form>" +
      (statementUi.packet ? '<div class="card" id="statement-packet-card"><h2>Statement &amp; Evidence Packet</h2><pre class="stmt-packet" id="statement-packet">' + esc(statementUi.packet) + "</pre></div>" : "");
  }
  function renderStatements() {
    if (!S) return renderUtility();
    ensureStatementMonth();
    var body = statementUi.draft
      ? statementFormHtml(statementUi.draft)
      : statementCalendarCard();
    return '<div class="card"><h2>Statement Calendar &amp; Evidence Tracker</h2>' +
      '<p class="small" style="margin-top:0">A pocket calendar for investigations, notices, witness follow-ups, and grievance deadlines. Packets stay on this phone so you can copy them to your union rep or ClearTrack.</p>' +
      '<div class="actions" style="margin-top:0"><button type="button" class="btn secondary" data-view="utility">Back to Utility</button></div></div>' +
      body + disclaimer();
  }
  function startStatement(dateStr, type) {
    if (!S) return;
    statementUi.selected = dateStr || statementToday();
    statementUi.editingId = "";
    statementUi.draft = S.blankStatement(statementUi.selected, type || "statement");
    statementUi.packet = "";
    go("statements");
  }
  function openStatement(id) {
    if (!S) return;
    var found = S.findStatement(state.statements, id);
    if (!found) return;
    statementUi.editingId = found.id;
    statementUi.draft = found;
    statementUi.selected = found.eventDate || statementUi.selected;
    statementUi.packet = S.evidenceSummary(found);
    go("statements");
  }
  function saveStatementDraft() {
    if (!S) return;
    persistStatementDraft();
    if (!statementUi.draft || !statementUi.draft.eventDate) { toast("Add the event date before saving."); return; }
    state.statements = S.upsertStatement(state.statements, statementUi.draft);
    statementUi.editingId = statementUi.draft.id;
    statementUi.draft = S.findStatement(state.statements, statementUi.editingId);
    statementUi.packet = S.evidenceSummary(statementUi.draft);
    save();
    toast("Statement saved on this device");
    render();
  }
  function welcomeLaunchCards() {
    return '<div class="card" id="welcome-launch"><h2>Quick launch</h2>' +
      '<p class="small" style="margin-top:0">Jump straight to the pocket tools crews use on a night shift.</p>' +
      '<div class="launch-grid">' +
      '<button type="button" class="launch-card" data-view="now">' + toolIcon("call") + "<b>Status</b><span>Live duty, rest, and availability.</span></button>" +
      '<button type="button" class="launch-card" data-view="log">' + toolIcon("miles") + "<b>Log trip</b><span>Fast on-duty and tie-up entry.</span></button>" +
      '<button type="button" class="launch-card" data-view="book">' + toolIcon("book") + "<b>Time Book</b><span>Saved trips, claims, and Over-10 log.</span></button>" +
      '<button type="button" class="launch-card" data-view="utility">' + toolIcon("call") + "<b>Utility</b><span>Call figure, miles, and Statement Calendar.</span></button>" +
      '<button type="button" class="launch-card" data-view="alerts">' + toolIcon("alert") + "<b>Message Centre</b><span>DRPR, mileage, and statement deadline alerts.</span></button>" +
      '<button type="button" class="launch-card" data-view="library">' + libraryBookIcon() + "<b>Library</b><span>Collective agreements and awards.</span></button>" +
      '<button type="button" class="launch-card" data-view="statements">' + toolIcon("calendar") + "<b>Statement Calendar</b><span>Investigations, notices, and 60-day grievance dates.</span></button>" +
      '<button type="button" class="launch-card" data-view="updates">' + toolIcon("update") + "<b>Updates</b><span>Check for Updates and read what changed.</span></button>" +
      "</div></div>";
  }
  function renderWelcome() {
    var unread = A ? A.unreadAlerts(currentAlerts(), localStorage).length : 0;
    return welcomeHeroArt() +
      '<section class="hero welcome-hero"><div class="label">Welcome to TrackClock</div>' +
      '<div class="big">Duty, rest, and miles in one pocket logbook</div>' +
      '<div class="sub">TrackClock helps rail crews log trips, watch rest and duty limits, see a post-book-off call figure, count 48-hour miles, track statements, and get DRPR and TCRC heads-ups. Trip logs stay on this phone.</div>' +
      '<div class="actions"><button type="button" class="btn amber" data-view="now">Open Status</button>' +
      '<button type="button" class="btn secondary" style="color:#ffffff;border-color:#ffffff" data-view="utility">Open Utility</button></div></section>' +
      welcomeLaunchCards() +
      '<div class="card"><h2>What TrackClock does</h2>' +
      '<ul class="updates-list">' +
      "<li>Rest and duty tracking against the rulebook you pick. Canada DRPR is the default.</li>" +
      "<li>Post-book-off Call Figure with Rest Up Time, call-time presets, and an optional 30-min courtesy call.</li>" +
      "<li>48-Hour Miles Calculator for 1,075 / 2,150 / 3,225 chargeable miles.</li>" +
      "<li>Statement Calendar and Evidence Tracker for investigations, notices, and 60-day grievance deadlines.</li>" +
      "<li>DRPR and TCRC alerts when duty, rest, or mileage rest is approaching.</li>" +
      "<li>Collective agreement and award references in the Library.</li>" +
      "</ul>" +
      (unread ? '<p class="small"><b>' + unread + " unread message" + (unread === 1 ? "" : "s") + '</b> in Message Centre.</p>' : "") +
      '<div class="actions"><button type="button" class="btn" data-view="now">Open the main tracker</button>' +
      '<button type="button" class="btn secondary" data-view="utility">Open Utility tools</button>' +
      '<button type="button" class="btn secondary" data-view="alerts">Open Message Centre</button>' +
      '<button type="button" class="btn secondary" data-view="library">Open Library</button>' +
      '<button type="button" class="btn secondary" data-view="statements">Open Statement Calendar</button></div></div>' +
      shareCard() +
      '<div class="card" id="welcome-install-card"><h2>Add to Home Screen</h2>' +
      '<p class="small" style="margin-top:0">Install TrackClock so it opens like an app and works offline.</p>' +
      '<div class="actions" style="margin-top:0"><button type="button" class="btn amber" data-action="install-open">Add to Home Screen</button></div></div>' +
      disclaimer();
  }
  function lastClosedTrip() {
    var sorted = E.sortTrips(state.trips).filter(function (t) { return t.offDuty; });
    return sorted.length ? sorted[sorted.length - 1] : null;
  }
  function seedCallCalc(forceTrip) {
    var trip = lastClosedTrip();
    if (callCalcUi.seeded && !forceTrip) return;
    var now = nowZ();
    if (trip && (forceTrip || !callCalcUi.tieDate)) {
      callCalcUi.tieDate = trip.offDate || (trip.offDuty || "").slice(0, 10) || todayStr(now);
      callCalcUi.tieTime = trip.offTime || (trip.offDuty || "").slice(11, 16) || timeStr(now);
      if (trip.bookedRest != null && trip.bookedRest !== "") {
        var parts = E.splitHours ? E.splitHours(trip.bookedRest) : { hours: Math.floor(Number(trip.bookedRest) || 0), minutes: 0 };
        callCalcUi.restHours = String(parts.hours || 0);
        callCalcUi.restMins = String(parts.minutes || 0);
      }
      callCalcUi.terminal = trip.terminalType === "away" ? "away" : "home";
    } else if (!callCalcUi.tieDate) {
      callCalcUi.tieDate = todayStr(now);
      callCalcUi.tieTime = timeStr(now);
    }
    if (state.settings.callLeadMinutes !== "" && state.settings.callLeadMinutes != null) {
      callCalcUi.callMinutes = String(state.settings.callLeadMinutes);
    } else {
      callCalcUi.callMinutes = String(A ? A.suggestedCallMinutes(callCalcUi.terminal) : 120);
    }
    callCalcUi.courtesy = !!state.settings.courtesyCall;
    callCalcUi.seeded = true;
  }
  function readCallCalcForm() {
    var form = document.getElementById("call-figure-form");
    if (!form) return callCalcUi;
    function val(id) {
      var el = form.querySelector("#" + id);
      return el ? String(el.value || "").trim() : "";
    }
    callCalcUi.tieDate = val("callTieDate") || callCalcUi.tieDate;
    callCalcUi.tieTime = val("callTieTime") || callCalcUi.tieTime;
    callCalcUi.restHours = val("callRestHours");
    callCalcUi.restMins = val("callRestMins");
    callCalcUi.callMinutes = val("callLeadMinutesLive");
    var courtesy = form.querySelector("#courtesyCall");
    callCalcUi.courtesy = !!(courtesy && courtesy.checked);
    callCalcUi.manualDate = val("callManualDate");
    callCalcUi.manualTime = val("callManualTime");
    var kind = form.querySelector("#callManualKind");
    callCalcUi.manualKind = kind && kind.value === "onduty" ? "onduty" : "call";
    return callCalcUi;
  }
  function callCalcDate(dateStr, timeStrValue) {
    var time = normalizeTime(timeStrValue) || timeStrValue;
    if (!dateStr || !time || !validTime(time)) return null;
    return R.parseLocal(dateStr + "T" + time);
  }
  function currentCallFigure() {
    seedCallCalc(false);
    var tie = callCalcDate(callCalcUi.tieDate, callCalcUi.tieTime);
    var booked = E.joinHours ? E.joinHours(callCalcUi.restHours, callCalcUi.restMins) : Number(callCalcUi.restHours);
    var rs = rules();
    var mandatory = callCalcUi.terminal === "away" ? rs.restAway : rs.restHome;
    var manual = callCalcDate(callCalcUi.manualDate || callCalcUi.tieDate, callCalcUi.manualTime);
    if (!A || !tie) return { ok: false, reason: "Enter a tie-up date and time." };
    return A.computeCallFigure({
      tieUpMs: tie.getTime(),
      bookedRestHours: booked == null ? 0 : booked,
      mandatoryRestHours: mandatory,
      callMinutes: callCalcUi.callMinutes,
      courtesy: callCalcUi.courtesy,
      manualMs: manual ? manual.getTime() : null,
      manualKind: callCalcUi.manualKind,
      nowMs: nowZ().getTime()
    });
  }
  function callFigureWhen(ms) {
    return ms == null || !isFinite(ms) ? "—" : clock(new Date(ms));
  }
  function paintCallFigureLive() {
    readCallCalcForm();
    var fig = currentCallFigure();
    var restUp = document.getElementById("call-rest-up");
    var legalAt = document.getElementById("call-legal-at");
    var courtesyAt = document.getElementById("call-courtesy-at");
    var callLeft = document.getElementById("call-count-call");
    var dutyLeft = document.getElementById("call-count-duty");
    var restLeft = document.getElementById("call-count-rest");
    var status = document.getElementById("call-legal-status");
    if (!fig.ok) {
      if (status) { status.textContent = fig.reason || "Enter a tie-up date and time."; status.className = "notice"; }
      return;
    }
    if (restUp) restUp.textContent = callFigureWhen(fig.restUpMs);
    if (legalAt) legalAt.textContent = callFigureWhen(fig.earliestLegalCallMs);
    if (courtesyAt) courtesyAt.textContent = fig.courtesyCallMs ? callFigureWhen(fig.courtesyCallMs) : "Off";
    if (callLeft) callLeft.textContent = A.formatCountdown(fig.countdownCallMs);
    if (dutyLeft) dutyLeft.textContent = A.formatCountdown(fig.countdownOnDutyMs);
    if (restLeft) restLeft.textContent = A.formatCountdown(fig.countdownRestMs);
    $all("#call-figure-card [data-action='call-rest-preset']").forEach(function (btn) {
      btn.classList.toggle("on", Number(callCalcUi.restHours) === Number(btn.dataset.hours) && Number(callCalcUi.restMins || 0) === 0);
    });
    $all("#call-figure-card [data-action='call-preset']").forEach(function (btn) {
      btn.classList.toggle("on", Number(callCalcUi.callMinutes) === Number(btn.dataset.minutes));
    });
    if (status) {
      status.textContent = fig.legalText;
      status.className = fig.legal === false ? "notice over" : fig.legal === true ? "notice info" : "notice";
    }
  }
  function utilityCallFigure() {
    return callFigureCard();
  }
  function renderUtility() {
    var meals = E.craMealsVisible(state.settings)
      ? '<div class="card"><h2>CRA Meals</h2><p class="small" style="margin-top:0">Canadian TL2 meal estimates stay available here so the main tracker stays uncluttered.</p>' +
        '<div class="actions" style="margin-top:0"><button type="button" class="btn" data-view="cra">Open CRA Meals</button></div></div>'
      : "";
    return '<div class="card"><h2>Utility</h2>' +
      '<p class="small" style="margin-top:0">Crew tools and utilities in one place: Call Figure, miles, Statement Calendar, CRA meals, share, updates, tip, and help. Heads-ups live in Message Centre. Agreements live in Library.</p></div>' +
      utilityCallFigure() +
      milesCalcCard() +
      milesExplainCard() +
      statementCalendarCard() +
      meals +
      updateCheckCard() +
      shareCard() +
      installGuideCard() +
      olderVersionNotice() +
      helpCard() +
      supportCard() +
      feedbackCard() +
      disclaimer();
  }

  function currentMilesOff() {
    if (milesOffDraft !== "") return milesOffDraft;
    return state.settings.milesOffCurrent;
  }
  function currentAlerts() {
    var st = E.status(state.trips, nowZ(), state.settings);
    var list = A ? A.buildAlerts(st, currentMilesOff()) : [];
    if (S && state.settings.alertStatements !== false) list = list.concat(S.statementAlerts(state.statements, statementToday()));
    return list.filter(function (a) {
      if (!a) return false;
      if (a.kind === "miles") return state.settings.alertMiles !== false;
      if (a.kind === "statement") return state.settings.alertStatements !== false;
      return state.settings.alertDrpr !== false;
    });
  }
  function paintAlertsBadge() {
    var badge = $("#alerts-badge");
    var btn = $("#alerts-menu");
    if (!badge || !A) return;
    var alerts = currentAlerts();
    var unread = A.unreadAlerts(alerts, localStorage).length;
    var active = alerts.length;
    var count = unread || active;
    badge.hidden = count < 1;
    badge.textContent = count > 9 ? "9+" : String(count);
    if (btn) {
      btn.classList.toggle("has-unread", count > 0);
      btn.classList.toggle("active", view === "alerts");
    }
    var libBtn = $("#library-menu");
    if (libBtn) libBtn.classList.toggle("active", view === "library");
  }
  function alertsStatusCard() {
    var alerts = currentAlerts();
    var unread = A ? A.unreadAlerts(alerts, localStorage).length : 0;
    var miles = A ? A.milesOffStatus(currentMilesOff()) : null;
    return '<div class="card" id="alerts-status-card"><h2>Message Centre' +
      (unread ? ' <span class="pill warn">' + unread + " new</span>" : "") + "</h2>" +
      '<p class="small" style="margin-top:0">' +
      (alerts.length
        ? alerts.length + " heads-up" + (alerts.length === 1 ? "" : "s") + " for duty, rest, or miles off."
        : "No duty, rest, or miles-off heads-ups right now.") +
      (miles ? " " + esc(miles.text) : "") + "</p>" +
      '<div class="actions" style="margin-top:0"><button type="button" class="btn" data-view="alerts">Open Message Centre</button></div></div>';
  }
  function restBookedLabel(st) {
    var trip = st && st.lastTrip;
    if (!trip) return "No rest booked yet";
    var booked = trip.bookedRest;
    var term = termLabel(trip.terminalType);
    if (booked != null && Number(booked) >= 48) return "48-hour mileage rest · " + term;
    if (booked != null && Number(booked) > 0) return dur(booked) + " booked · " + term;
    if (trip.terminalType === "away") return "Mandatory rest at AFHT (about 10 h)";
    if (trip.terminalType === "home-remote") return "Mandatory rest at remote home";
    return "Mandatory rest at Home Terminal (about 12 h)";
  }
  function selectedCallMinutes(st) {
    var saved = state.settings.callLeadMinutes;
    if (saved !== "" && saved != null && isFinite(Number(saved)) && Number(saved) >= 0) return Number(saved);
    var term = st && st.lastTrip ? st.lastTrip.terminalType : "";
    return A ? A.suggestedCallMinutes(term) : (term === "away" ? 90 : 120);
  }
  function callFigureCard() {
    seedCallCalc(false);
    var fig = currentCallFigure();
    var restPills = ((A && A.REST_PRESETS) || [8, 10, 12, 14, 24, 48]).map(function (h) {
      var on = Number(callCalcUi.restHours) === h && Number(callCalcUi.restMins || 0) === 0;
      return '<button type="button" class="crew-chip' + (on ? " on" : "") + '" data-action="call-rest-preset" data-hours="' + h + '">' + h + "h</button>";
    }).join("");
    var callPills = ((A && A.CALL_CALC_PRESETS) || []).map(function (p) {
      return '<button type="button" class="crew-chip' + (Number(callCalcUi.callMinutes) === p.minutes ? " on" : "") + '" data-action="call-preset" data-minutes="' + p.minutes + '">' + esc(p.label) + "</button>";
    }).join("");
    var last = lastClosedTrip();
    var statusCls = fig.ok && fig.legal === false ? "notice over" : fig.ok && fig.legal === true ? "notice info" : "notice";
    return '<section class="card tool-card" id="call-figure-card"><h2>' + toolIcon("call") + 'Time &amp; Call Figure Calculator</h2>' +
      '<p class="small" style="margin-top:0">Call Figure after book-off. Enter tie-up, rest, and call window — even with no trip logged. Results update as you type.</p>' +
      '<div class="miles-off-grid call-figure-results">' +
      '<div class="hw-cell"><div class="k">Rest Up Time</div><div class="v" id="call-rest-up">' + (fig.ok ? callFigureWhen(fig.restUpMs) : "—") + "</div></div>" +
      '<div class="hw-cell"><div class="k">Earliest Legal Call Time</div><div class="v" id="call-legal-at">' + (fig.ok ? callFigureWhen(fig.earliestLegalCallMs) : "—") + "</div></div>" +
      '<div class="hw-cell"><div class="k">Courtesy Call Time</div><div class="v" id="call-courtesy-at">' + (fig.ok && fig.courtesyCallMs ? callFigureWhen(fig.courtesyCallMs) : "Off") + "</div></div>" +
      '<div class="hw-cell"><div class="k">Until Rest Up</div><div class="v" id="call-count-rest">' + (fig.ok && A ? A.formatCountdown(fig.countdownRestMs) : "—") + "</div></div>" +
      '<div class="hw-cell"><div class="k">Until call</div><div class="v" id="call-count-call">' + (fig.ok && A ? A.formatCountdown(fig.countdownCallMs) : "—") + "</div></div>" +
      '<div class="hw-cell"><div class="k">Until on-duty</div><div class="v" id="call-count-duty">' + (fig.ok && A ? A.formatCountdown(fig.countdownOnDutyMs) : "—") + "</div></div></div>" +
      '<div class="' + statusCls + '" id="call-legal-status" role="status" style="margin-top:10px">' + esc(fig.ok ? fig.legalText : (fig.reason || "Enter a tie-up date and time.")) + "</div>" +
      '<form id="call-figure-form" autocomplete="off">' +
      "<h3>Tie-Up Date &amp; Time</h3>" +
      '<div class="grid"><div class="field"><label for="callTieDate">Tie-up date</label><input type="date" id="callTieDate" value="' + esc(callCalcUi.tieDate) + '"></div>' +
      '<div class="field"><label for="callTieTime">Tie-up time</label><input class="time24" id="callTieTime" inputmode="numeric" placeholder="14:30" value="' + esc(callCalcUi.tieTime) + '"></div></div>' +
      '<div class="actions"><button type="button" class="btn secondary small" data-action="call-use-last"' + (last ? "" : " disabled") + ">Use Last Logged Trip</button>" +
      '<button type="button" class="btn secondary small" data-action="call-use-now">Now</button></div>' +
      '<div class="crew-suggest" style="margin-top:8px">' +
      '<button type="button" class="crew-chip' + (callCalcUi.terminal !== "away" ? " on" : "") + '" data-action="call-terminal" data-term="home">Home</button>' +
      '<button type="button" class="crew-chip' + (callCalcUi.terminal === "away" ? " on" : "") + '" data-action="call-terminal" data-term="away">AFHT</button></div>' +
      "<h3>Rest Booked</h3>" +
      '<div class="crew-suggest">' + restPills + "</div>" +
      '<div class="grid" style="margin-top:8px"><div class="field"><label for="callRestHours">Hours</label><input type="number" id="callRestHours" min="0" max="72" inputmode="numeric" value="' + esc(callCalcUi.restHours) + '"></div>' +
      '<div class="field"><label for="callRestMins">Minutes</label><input type="number" id="callRestMins" min="0" max="59" inputmode="numeric" value="' + esc(callCalcUi.restMins) + '"></div></div>' +
      "<h3>Call Window</h3>" +
      '<p class="small" style="margin-top:0"><b>Articles 57.01 (LE) &amp; 80.01 (CTY) / 2025 Kaplan Award</b>: 90m AFHT, 2h Home, plus 2.5h, 3.5h, and 4h local windows.</p>' +
      '<div class="crew-suggest">' + callPills + "</div>" +
      '<div class="field" style="margin-top:10px"><label for="callLeadMinutesLive">Custom call time (minutes)</label>' +
      '<input type="number" id="callLeadMinutesLive" name="callLeadMinutes" min="0" max="720" step="5" inputmode="numeric" value="' + esc(String(callCalcUi.callMinutes)) + '"></div>' +
      '<label class="check" style="margin-top:8px"><input type="checkbox" id="courtesyCall" name="courtesyCall"' + (callCalcUi.courtesy ? " checked" : "") + "> 30-min courtesy call</label>" +
      "<h3>Manual Call-In / On-Duty Time</h3>" +
      '<p class="small" style="margin-top:0">When crew calling phones, type the call or on-duty time to check rest and see the countdown.</p>' +
      '<div class="field"><label for="callManualKind">This time is</label><select id="callManualKind">' +
      '<option value="call"' + (callCalcUi.manualKind !== "onduty" ? " selected" : "") + ">Call-in time</option>" +
      '<option value="onduty"' + (callCalcUi.manualKind === "onduty" ? " selected" : "") + ">On-duty time</option></select></div>" +
      '<div class="grid" style="margin-top:8px"><div class="field"><label for="callManualDate">Date</label><input type="date" id="callManualDate" value="' + esc(callCalcUi.manualDate || callCalcUi.tieDate) + '"></div>' +
      '<div class="field"><label for="callManualTime">Call-in / on-duty time</label><input class="time24" id="callManualTime" inputmode="numeric" placeholder="16:00" value="' + esc(callCalcUi.manualTime) + '"></div></div>' +
      '<div class="actions"><button type="submit" class="btn amber">Save call time</button></div></form>' +
      '<p class="small muted" style="margin-bottom:0">Earliest Call Figure / Earliest Legal Call Time = Rest Up minus the call window. Courtesy Call Time is 30 minutes before that when the courtesy toggle is on. Booked rest can delay Rest Up and never shorten mandatory rest. After tie-up you usually have 60 minutes to revise the rest you booked. Always check local terminal rules.</p></section>';
  }
  function milesExplainCard() {
    return '<section class="card" id="miles-explain-card"><h2>48-Hour Miles &amp; Rest Explained</h2>' +
      '<p class="small" style="margin-top:0">Chargeable miles are the miles that count toward your 48-hour personal rest. On unassigned road service and spareboards, you earn that 48 when you tie up at the Home Terminal after <b>1,075</b>, <b>2,150</b>, or <b>3,225 chargeable miles</b> in the mileage period. The 48 hours is meant to cover two consecutive nights.</p>' +
      '<p class="small">Road trips usually add the actual trip miles. Some yard or road-switcher starts add a set mile amount. After you book off, you normally have 60 minutes to revise the rest you took.</p>' +
      '<p class="small muted" style="margin-bottom:0"><b>Article 18.20 (Extended Home Terminal Mileage Rest)</b>: 1,075 / 2,150 / 3,225 chargeable miles, with a 60-minute window after tie-up to revise rest. Always check your local terminal rules and collective agreement.</p></section>';
  }
  function milesCalcCard() {
    var miles = A ? A.milesOffStatus(currentMilesOff()) : { miles: 0, remaining: 1075, next: 1075, level: "ok", text: "" };
    var progress = A ? A.milesProgress(currentMilesOff()) : { pct: 0 };
    var bookMiles = A ? A.tripMilesTotal(state.trips) : 0;
    var recent = E.sortTrips(state.trips).filter(function (t) { return t.miles; }).slice(-4).reverse();
    var pill = miles.level === "over" ? "over" : miles.level === "warn" ? "warn" : "ok";
    var label = miles.level === "over" ? "48-hour rest earned" : miles.level === "warn" ? "Approaching" : "On track";
    var tripBtns = recent.map(function (t) {
      return '<button type="button" class="btn secondary small" data-action="miles-calc-add-trip" data-miles="' + esc(String(t.miles)) + '">Add ' + esc(String(t.miles)) + " mi" + (t.train ? " · " + esc(t.train) : "") + "</button>";
    }).join("");
    return '<section class="card tool-card" id="miles-calc-card"><h2>' + toolIcon("miles") + '48-Hour Miles Calculator <span class="pill ' + pill + '">' + label + "</span></h2>" +
      '<p class="small" style="margin-top:0">Use this as a regular miles calculator. Enter current period miles, then add or subtract a trip or any custom mile amount. The total and the miles left to your next 48-hour rest update right away. Cited from <b>Article 18.20 (Extended Home Terminal Mileage Rest)</b>: 1,075 / 2,150 / 3,225 chargeable miles, and 60 minutes after tie-up to revise rest.</p>' +
      '<div class="miles-off-grid">' +
      '<div class="hw-cell"><div class="k">Quick total</div><div class="v" id="miles-calc-total">' + esc(String(miles.miles || 0)) + "</div></div>" +
      '<div class="hw-cell"><div class="k">Miles left</div><div class="v" id="miles-calc-left">' + esc(String(miles.remaining)) + "</div></div>" +
      '<div class="hw-cell"><div class="k">Next 48-hour rest</div><div class="v" id="miles-calc-next">' + esc(String(miles.next || 1075)) + "</div></div></div>" +
      '<div class="bar ' + (miles.level === "ok" ? "" : miles.level) + '" style="margin-top:10px"><i id="miles-calc-bar" style="width:' + progress.pct + '%"></i></div>' +
      '<p class="small" id="miles-calc-status" style="margin:8px 0 0">' + esc(miles.text) + "</p>" +
      '<form id="miles-calc-form" autocomplete="off">' +
      '<div class="field" style="margin-top:10px"><label for="milesOffCurrent">Current period miles</label>' +
      '<input type="number" id="milesOffCurrent" name="milesOffCurrent" min="0" step="0.1" inputmode="decimal" value="' + esc(currentMilesOff() === "" || currentMilesOff() == null ? "" : currentMilesOff()) + '" placeholder="e.g. 920"></div>' +
      '<div class="field" style="margin-top:10px"><label for="milesCalcAmount">Trip or custom miles</label>' +
      '<input type="number" id="milesCalcAmount" name="milesCalcAmount" min="0" step="0.1" inputmode="decimal" value="' + esc(milesCalcAmount) + '" placeholder="e.g. 140"></div>' +
      '<div class="actions">' +
      '<button type="button" class="btn amber" data-action="miles-calc-add">Add miles</button>' +
      '<button type="button" class="btn secondary" data-action="miles-calc-subtract">Subtract miles</button>' +
      '<button type="submit" class="btn secondary">Save total</button>' +
      (bookMiles ? '<button type="button" class="btn secondary" data-action="miles-off-from-book">Use Time Book miles (' + esc(String(bookMiles)) + ")</button>" : "") +
      '<button type="button" class="btn secondary" data-action="miles-off-reset">Reset period miles</button>' +
      "</div>" +
      (tripBtns ? '<div class="actions" style="margin-top:8px">' + tripBtns + "</div>" : "") +
      "</form></section>";
  }
  function agreementLibraryCard() {
    var groups = (A && A.AGREEMENT_LIBRARY) || [];
    var tabs = groups.map(function (g) {
      var items = (g.links || []).map(function (link) {
        return '<li><a href="' + esc(link.href) + '" target="_blank" rel="noopener noreferrer">' + esc(link.label) + "</a></li>";
      }).join("");
      return '<details class="agree-tab"><summary>' + esc(g.title) + '</summary><ul class="agree-links">' + items + "</ul></details>";
    }).join("");
    return '<section class="card tool-card" id="agreement-library"><h2>' + libraryBookIcon() + 'Collective Agreement &amp; Awards Library</h2>' +
      '<p class="small" style="margin-top:0">Open a tab for the source documents. Links open in a new tab. TrackClock is unofficial — always check the current agreement and local terminal rules.</p>' +
      tabs + "</section>";
  }
  function milesRestArea() {
    return milesCalcCard() + milesExplainCard() + agreementLibraryCard();
  }
  function renderAlerts() {
    var alerts = currentAlerts();
    var unread = A ? A.unreadAlerts(alerts, localStorage).length : 0;
    if (A) A.markSeen(alerts, localStorage);
    var list = alerts.length
      ? alerts.map(function (a) {
          return '<article class="alert-row ' + esc(a.level || "") + '"><h3>' + esc(a.title) + "</h3><p>" + esc(a.body) + "</p></article>";
        }).join("")
      : '<p class="empty" style="padding:12px 0">No duty, rest, mileage, or statement heads-ups right now. Log trips, keep miles current, and add Statement Calendar dates so TrackClock can warn you early.</p>';
    return '<div class="card tool-card" id="message-centre"><h2>' + toolIcon("alert") + "Message Centre" +
      (alerts.length ? ' <span class="pill warn">' + alerts.length + " active</span>" : "") + "</h2>" +
      '<p class="small" style="margin-top:0">Clear heads-ups when you are approaching DRPR duty or rest limits, approaching a 48-hour mileage rest at 1,075, 2,150, or 3,225 chargeable miles, or when a Statement Calendar date or 60-day grievance deadline is coming up. These notes stay on this device.</p>' +
      (unread ? '<p class="small"><b>' + unread + " unread</b> before this visit.</p>" : "") +
      list +
      '<div class="actions"><button type="button" class="btn secondary" data-view="utility">Open Utility tools</button>' +
      '<button type="button" class="btn secondary" data-view="statements">Open Statement Calendar</button>' +
      '<button type="button" class="btn secondary" data-view="now">Open Status</button></div></div>' +
      disclaimer();
  }
  function libraryBookIcon() {
    return '<svg class="lib-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.2C10.1 4.9 7.6 4.3 4.5 4.3v13.2c3.1 0 5.6.6 7.5 1.9 1.9-1.3 4.4-1.9 7.5-1.9V4.3c-3.1 0-5.6.6-7.5 1.9z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 6.2v13.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  }
  function renderLibrary() {
    return '<div class="card tool-card"><h2>' + libraryBookIcon() + 'Library</h2>' +
      '<p class="small" style="margin-top:0">Collective agreements and awards in one place. Open a tab for the source documents.</p></div>' +
      agreementLibraryCard() +
      '<div class="card"><h2>Rules</h2><p class="small" style="margin-top:0">Plain summary of the active rulebook.</p>' +
      '<div class="actions" style="margin-top:0"><button type="button" class="btn" data-view="rules">Open Rules</button></div></div>' +
      disclaimer();
  }
  function shareCard() {
    var url = A ? A.SHARE_URL : "https://jeffrey-cloud-code.github.io/TrackClock/";
    var copyLabel = shareCopied ? "Copied!" : "Copy Link";
    return '<div class="card" id="share-card"><h2>Share TrackClock</h2>' +
      '<p class="small" style="margin-top:0">Share this free logbook with fellow crew members. One tap copies the live link, or use Share if your phone offers it.</p>' +
      '<p class="share-url"><a href="' + esc(url) + '">' + esc(url) + "</a></p>" +
      '<div class="actions" style="margin-top:0">' +
      '<button type="button" class="btn amber" id="share-copy-link" data-action="share-copy">' + copyLabel + "</button>" +
      '<button type="button" class="btn secondary" data-action="share-native">Share</button>' +
      "</div></div>";
  }
  function installGuideCard() {
    return '<div class="card" id="install-guide-card"><h2>Install on Your Phone (Add to Home Screen)</h2>' +
      '<p class="small" style="margin-top:0">There is no app-store download. Add TrackClock to your home screen and it opens like an app.</p>' +
      "<h3>iPhone · Safari</h3><ol class=\"install-steps\"><li>Open <b>https://jeffrey-cloud-code.github.io/TrackClock/</b> in Safari.</li><li>Tap the Share icon at the bottom of the screen.</li><li>Tap <b>Add to Home Screen</b>, then Add.</li></ol>" +
      "<h3>Android · Chrome</h3><ol class=\"install-steps\"><li>Open <b>https://jeffrey-cloud-code.github.io/TrackClock/</b> in Chrome.</li><li>Tap the Chrome menu (three dots) at the top right.</li><li>Tap <b>Install app</b> or <b>Add to Home screen</b>.</li></ol></div>";
  }
  function olderVersionNotice() {
    return '<div class="card older-version-notice" id="older-version-notice"><h2>Using an older TrackClock?</h2>' +
      '<p class="small" style="margin-top:0">If your home-screen icon still opens an older version, remove that old icon, open <a href="https://jeffrey-cloud-code.github.io/TrackClock/">https://jeffrey-cloud-code.github.io/TrackClock/</a> in your browser, and add TrackClock to your home screen again. That is the clean way to pick up the latest updates.</p></div>';
  }
  function helpCard() {
    var mail = A ? A.helpMailto("") : "mailto:contact.ironwellworks@gmail.com?subject=" + encodeURIComponent("[TrackClock] Technical Difficulty / Help");
    return '<div class="card tool-card" id="help-card"><h2>' + toolIcon("help") + 'Help / Report a Technical Difficulty</h2>' +
      '<p class="small" style="margin-top:0">If something in TrackClock is broken or confusing, email Ironwell Works. Trip logs are never attached.</p>' +
      '<div class="actions" style="margin-top:0"><a class="btn amber" id="help-mail" href="' + esc(mail) + '">Help / Report a Technical Difficulty</a></div>' +
      '<p class="small muted" style="margin-bottom:0">Opens your mail app to contact.ironwellworks@gmail.com.</p></div>';
  }
  function renderHelp() {
    return shareCard() + installGuideCard() + olderVersionNotice() + helpCard() +
      '<div class="card"><h2>Library</h2><p class="small" style="margin-top:0">Collective agreements and awards live on the Library screen.</p>' +
      '<div class="actions" style="margin-top:0"><button type="button" class="btn" data-view="library">Open Library</button></div></div>' +
      disclaimer();
  }
  function copyTextValue(text, onDone, onFail) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(onDone).catch(function () {
        try {
          var ta = document.createElement("textarea");
          ta.value = text;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
          onDone();
        } catch (e) { onFail(); }
      });
    } else {
      try {
        var ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
        onDone();
      } catch (e) { onFail(); }
    }
  }
  function copyShareLink() {
    var url = A ? A.SHARE_URL : "https://jeffrey-cloud-code.github.io/TrackClock/";
    copyTextValue(url, function () {
      shareCopied = true;
      var btn = $("#share-copy-link");
      if (btn) btn.textContent = "Copied!";
      toast("Link copied");
      if (shareCopyTimer) clearTimeout(shareCopyTimer);
      shareCopyTimer = setTimeout(function () {
        shareCopied = false;
        var live = $("#share-copy-link");
        if (live) live.textContent = "Copy Link";
      }, 1800);
    }, function () { toast("Could not copy automatically. The link is " + url); });
  }
  function shareTrackClock() {
    var payload = A ? A.sharePayload() : { title: "TrackClock", text: "TrackClock by Ironwell Works", url: "https://jeffrey-cloud-code.github.io/TrackClock/" };
    if (navigator.share) {
      navigator.share(payload).catch(function () { copyShareLink(); });
    } else {
      copyShareLink();
    }
  }
  function saveMilesOff(value) {
    var n = value === "" || value == null ? "" : Number(value);
    if (n !== "" && (!isFinite(n) || n < 0)) { toast("Enter miles as a number, 0 or more."); return; }
    state.settings.milesOffCurrent = n === "" ? "" : n;
    milesOffDraft = "";
    save();
    toast("Miles saved");
    render();
  }
  function paintMilesCalcLive() {
    if (!A) return;
    var miles = A.milesOffStatus(currentMilesOff());
    var progress = A.milesProgress(currentMilesOff());
    var total = $("#miles-calc-total");
    var left = $("#miles-calc-left");
    var next = $("#miles-calc-next");
    var bar = $("#miles-calc-bar");
    var status = $("#miles-calc-status");
    if (total) total.textContent = String(miles.miles || 0);
    if (left) left.textContent = String(miles.remaining);
    if (next) next.textContent = String(miles.next || 1075);
    if (bar) bar.style.width = progress.pct + "%";
    if (status) status.textContent = miles.text;
  }
  function saveCallTime(minutes, courtesy) {
    var n = minutes === "" || minutes == null ? "" : Number(minutes);
    if (n !== "" && (!isFinite(n) || n < 0)) { toast("Enter call time in minutes, 0 or more."); return; }
    state.settings.callLeadMinutes = n === "" ? "" : String(n);
    state.settings.courtesyCall = !!courtesy;
    save();
    toast("Call time saved");
    render();
  }
  function applyMilesCalc(direction, amount) {
    var field = $("#milesCalcAmount");
    var raw = amount != null ? amount : (field ? field.value : milesCalcAmount);
    if (raw === "" || raw == null) { toast("Enter trip or custom miles first."); return; }
    var next = A ? A.applyMilesChange(currentMilesOff(), raw, direction) : currentMilesOff();
    milesCalcAmount = "";
    saveMilesOff(next);
  }

  // ---------- Claims (v1.7.2) ----------
  function claimsLine(t) {
    return t.claims && t.claims.length ? '<div class="r2 claims-line"><span>Claims: ' + esc(E.claimsText(t.claims)) + '</span></div>' : "";
  }
  function claimRowsFor(d) {
    var rows = Array.isArray(d.claims) ? d.claims.map(function (c) {
      c = c || {};
      return { type: c.type == null ? "" : String(c.type), hours: c.hours == null ? "" : String(c.hours), amount: c.amount == null ? "" : String(c.amount) };
    }) : [];
    if (!rows.length) rows.push({ type: "", hours: "", amount: "" });
    return rows;
  }
  function readClaims(form) {
    return $all(".claim-row", form).map(function (row) {
      var g = function (k) { var el = row.querySelector('[data-claim="' + k + '"]'); return el ? el.value : ""; };
      return { type: g("type"), hours: g("hours"), amount: g("amount") };
    });
  }
  function claimsSubtotalText(rows) {
    var tot = E.claimsTotals(E.normalizeClaims(rows));
    if (!tot.anyHours && !tot.anyAmount) return "";
    var bits = [];
    if (tot.anyHours) bits.push(E.formatHours(tot.hours, { withDecimal: true }));
    if (tot.anyAmount) bits.push("$" + tot.amount.toFixed(2));
    return "Claims total: " + bits.join(" · ");
  }
  function claimRowHtml(c, i) {
    return '<div class="claim-row" data-claim-index="' + i + '">' +
      '<div class="claim-no">Claim ' + (i + 1) + '</div>' +
      '<div class="claim-fields">' +
        '<div class="field"><label>Claim type</label><input type="text" data-claim="type" value="' + esc(c.type) + '" placeholder="e.g. TT" autocomplete="off"></div>' +
        '<div class="field"><label>Hours</label>' + hmInput("claim" + i, c.hours, { claim: true, compact: true, label: "Claim " + (i + 1) + " hours" }) + '</div>' +
        '<div class="field"><label>Amount ($)</label><input type="number" data-claim="amount" step="0.01" min="0" inputmode="decimal" value="' + esc(c.amount) + '" placeholder="e.g. 50.00"></div>' +
      '</div>' +
      '<button type="button" class="claim-remove" data-action="claim-remove" data-claim-remove="' + i + '" aria-label="Remove claim ' + (i + 1) + '" title="Remove claim">×</button>' +
      '</div>';
  }
  function claimsSection(d) {
    var rows = claimRowsFor(d);
    var sub = claimsSubtotalText(rows);
    return '<div class="claims-section" id="claims-section"><h3>Claims</h3>' +
      '<div id="claim-rows">' + rows.map(claimRowHtml).join("") + '</div>' +
      '<div class="claims-sub" id="claims-sub"' + (sub ? "" : " hidden") + '>' + esc(sub) + '</div>' +
      '<div class="actions" style="margin-top:8px"><button type="button" class="btn secondary small" data-action="claim-add">+ Add claim</button></div>' +
      '</div>';
  }
  function refreshClaimsSubtotal() {
    var form = $("#trip-form"); var box = $("#claims-sub");
    if (!form || !box) return;
    var sub = claimsSubtotalText(readClaims(form));
    box.textContent = sub; box.hidden = !sub;
  }

  function crewLine(t) {
    var text = E.crewText(t && t.crew);
    return text ? '<div class="r2 crew-line"><span>Crew: ' + esc(text) + '</span></div>' : "";
  }

  function tripCard(t, compact) {
    E.setRules(rules());
    var c = E.computeTrip(t, state.trips);
    var route = [t.origin, t.destination].filter(Boolean).join(" → ");
    var pay = E.tripPay(t, state.settings);
    var over = over10ForTrip(t);
    var vis = over ? over10VisualClass(over) : "";
    return '<div class="tcard ' + (t.shortClaim ? "short" : "") + (t.offDuty ? "" : " open") + (vis ? " " + vis : "") + '" data-edit="' + esc(t.id) + '">' +
      '<div class="r1"><span>' + esc(t.date) + (t.train ? " · " + esc(t.train) : "") + (t.shortClaim ? ' <span class="tag">SHORT</span>' : "") + demoTag(t) + over10Badges(over) + '</span>' +
      '<span class="mono">' + (c.dutyHours != null ? dur(c.dutyHours) : "on duty") + '</span></div>' +
      '<div class="r2"><span class="mono">' + esc(t.onTime) + ' → ' + (t.offTime ? esc(t.offTime) + (t.overnight ? " (+1)" : "") : "…") + '</span>' +
      (route ? '<span>' + esc(route) + '</span>' : '') + '<span class="muted">Tied up: ' + termLabel(t.terminalType) + '</span>' +
      (t.tieUpStation ? '<span>Tie-up station: <b>' + esc(t.tieUpStation) + '</b></span>' : '') + '</div>' +
      claimsLine(t) + crewLine(t) +
      (c.rest ? '<div class="r3"><span>Rest up <span class="mono">' + clock(c.rest.restUp) + '</span></span>' +
        (c.rest.bookedApplied ? '<span>Available <span class="mono">' + clock(c.rest.available) + '</span></span>' : '') +
        (c.h7 != null && !compact ? '<span>7d ' + c.h7.toFixed(1) + 'h · 28d ' + c.h28.toFixed(1) + 'h</span>' : '') +
        (pay ? '<span>Est. ' + money(pay.amount) + '</span>' : '') + '</div>' : '') +
      over10Meta(over) +
      (!over && O && O.isOver10(c.dutyHours) && !t.demo ? '<div class="card-actions"><button type="button" class="btn small amber" data-action="over10-review" data-trip="' + esc(t.id) + '">Review Over-10 report</button></div>' : "") +
      cardActions(t) +
      '</div>';
  }

  var pendingDelete = null; // { id, where: "card" | "form" }
  var crewFocus = null;
  function cardActions(t) {
    var id = esc(t.id);
    if (pendingDelete && pendingDelete.where === "card" && pendingDelete.id === t.id) {
      return '<div class="card-actions confirm-row" role="group" aria-label="Confirm delete">' +
        '<span class="confirm-q">Delete this trip?</span>' +
        '<button type="button" class="btn small danger solid" data-del-confirm="' + id + '">Confirm delete</button>' +
        '<button type="button" class="btn small secondary" data-del-cancel="1">Cancel</button></div>';
    }
    return '<div class="card-actions">' +
      '<button type="button" class="btn small secondary" data-edit-btn="' + id + '">✎ Edit</button>' +
      '<button type="button" class="btn small danger" data-del-btn="' + id + '">🗑 Delete</button></div>';
  }
  function rowActions(t) {
    var id = esc(t.id);
    if (pendingDelete && pendingDelete.where === "card" && pendingDelete.id === t.id) {
      return '<div class="card-actions confirm-row"><span class="confirm-q">Delete?</span>' +
        '<button type="button" class="btn small danger solid" data-del-confirm="' + id + '">Confirm delete</button>' +
        '<button type="button" class="btn small secondary" data-del-cancel="1">Cancel</button></div>';
    }
    return '<div class="card-actions"><button type="button" class="btn small secondary" data-edit-btn="' + id + '">✎ Edit</button>' +
      '<button type="button" class="btn small danger" data-del-btn="' + id + '">🗑 Delete</button></div>';
  }
  function demoTag(t) { return t.demo ? ' <span class="tag example">EXAMPLE</span>' : ""; }
  function hasDemo() { return state.trips.some(function (t) { return t.demo; }); }
  function removeExamplesBtn() {
    return hasDemo() ? '<div class="example-bar no-print"><span>Example trips are loaded for demo.</span>' +
      '<button type="button" class="btn small secondary" data-action="demo-clear">Remove example trips</button></div>' : "";
  }

  // ---------- Log form ----------
  function blankDraft() {
    var now = new Date();
    return { date: todayStr(now), train: "", subdivision: "", origin: state.settings.homeTerminal || "", destination: "", terminalType: "home",
      onTime: "", offTime: "", nextDay: false, endReason: "released", roomReadyTime: "", bookedRest: "", deadhead: false,
      heldAway: "", miles: "", wageClaim: "", payAmount: "", shortClaim: false, notes: "", claims: [], crew: [] };
  }

  function hmInput(name, decimal, opts) {
    opts = opts || {};
    var p = E.splitHours(decimal);
    var hVal = p.hours === "" ? "" : String(p.hours);
    var mVal = p.minutes === "" ? "" : String(p.minutes);
    var stored = (p.hours === "" && p.minutes === "") ? "" : String(Number(decimal));
    if (stored === "NaN") stored = "";
    var equiv = stored === "" ? "" : E.formatHours(Number(stored), { withDecimal: true });
    var label = opts.label || "Duration";
    var hidden = opts.claim
      ? '<input type="hidden" data-claim="hours" value="' + esc(stored) + '">'
      : '<input type="hidden" name="' + name + '" id="' + name + '" value="' + esc(stored) + '">';
    return '<div class="hm' + (opts.compact ? " hm-compact" : "") + '" data-hm="' + esc(name) + '" role="group" aria-label="' + esc(label) + '">' +
      '<div class="hm-row">' +
        '<label class="hm-part"><span class="hm-tag">Hrs</span>' +
          '<input type="text" inputmode="decimal" autocomplete="off" enterkeyhint="next" data-hm-part="h" id="' + name + 'H" aria-label="' + esc(label) + ' hours" value="' + esc(hVal) + '" placeholder="0">' +
        '</label>' +
        '<label class="hm-part"><span class="hm-tag">Min</span>' +
          '<input type="text" inputmode="numeric" autocomplete="off" enterkeyhint="next" data-hm-part="m" id="' + name + 'M" aria-label="' + esc(label) + ' minutes" value="' + esc(mVal) + '" placeholder="0">' +
        '</label>' +
      '</div>' + hidden +
      '<span class="hm-equiv" data-hm-equiv>' + esc(equiv) + '</span></div>';
  }
  function hmField(name, label, decimal, hint, opts) {
    opts = opts || {};
    return '<div class="field' + (opts.full ? " full" : "") + '"><label for="' + name + 'H">' + label + '</label>' +
      hmInput(name, decimal, { label: label }) + (hint ? '<span class="hint">' + hint + '</span>' : '') + '</div>';
  }
  function syncHm(box) {
    if (!box) return null;
    var h = box.querySelector('[data-hm-part="h"]');
    var m = box.querySelector('[data-hm-part="m"]');
    var hid = box.querySelector('input[type="hidden"]');
    var eq = box.querySelector("[data-hm-equiv]");
    if (!h || !m || !hid) return null;
    var val = E.joinHours(h.value, m.value);
    var typed = !!(String(h.value).trim() || String(m.value).trim());
    hid.value = val == null ? "" : String(val);
    if (eq) eq.textContent = val == null ? (typed ? "Use numbers, like 8 hrs and 45 min" : "") : E.formatHours(val, { withDecimal: true });
    return val;
  }
  function commitHm(box) {
    var val = syncHm(box);
    if (val == null || !box) return;
    var h = box.querySelector('[data-hm-part="h"]');
    var m = box.querySelector('[data-hm-part="m"]');
    if (!h || !m) return;
    var hs = String(h.value).trim().replace(",", ".");
    var ms = String(m.value).trim().replace(",", ".");
    var hNum = hs === "" ? 0 : Number(hs);
    var mNum = ms === "" ? 0 : Number(ms);
    var decimalHours = hs !== "" && isFinite(hNum) && Math.abs(hNum - Math.floor(hNum + 1e-9)) > 1e-6;
    var overflowMin = ms !== "" && isFinite(mNum) && mNum >= 60;
    if (!decimalHours && !overflowMin) return;
    var p = E.splitHours(val);
    h.value = String(p.hours);
    m.value = String(p.minutes);
  }
  function syncAllHm(root) { $all("[data-hm]", root || document).forEach(syncHm); }

  function crewRowsFor(d) {
    var rows = Array.isArray(d.crew) ? d.crew.map(function (c) {
      c = c || {};
      return { role: c.role == null ? "" : String(c.role), name: c.name == null ? "" : String(c.name) };
    }) : [];
    if (!rows.length) {
      return [
        { role: "Engineer", name: "" },
        { role: "Conductor", name: "" },
        { role: "Trainee/Brakeman", name: "" }
      ];
    }
    return rows;
  }
  function crewRoleOptions(role) {
    var known = E.CREW_ROLES;
    var other = !!(role && known.indexOf(role) < 0);
    return '<option value="">Role</option>' + known.map(function (r) {
      return '<option value="' + esc(r) + '"' + (!other && role === r ? " selected" : "") + '>' + esc(r) + '</option>';
    }).join("") + '<option value="__other"' + (other ? " selected" : "") + '>Other…</option>';
  }
  function crewRowHtml(c, i) {
    var other = !!(c.role && E.CREW_ROLES.indexOf(c.role) < 0);
    return '<div class="crew-row">' +
      '<div class="field"><label for="crew-role-' + i + '">Role</label><select id="crew-role-' + i + '" data-crew="role">' + crewRoleOptions(c.role) + '</select>' +
      '<input type="text" data-crew="roleCustom" value="' + esc(other ? c.role : "") + '" placeholder="Custom role" aria-label="Custom role"' + (other ? "" : " hidden") + '></div>' +
      '<div class="field"><label for="crew-name-' + i + '">Name</label><input type="text" id="crew-name-' + i + '" data-crew="name" value="' + esc(c.name) + '" placeholder="Name" autocomplete="off" list="crew-names" enterkeyhint="next"></div>' +
      '<button type="button" class="crew-remove" data-action="crew-remove" data-crew-remove="' + i + '" aria-label="Remove crew member ' + (i + 1) + '" title="Remove">×</button></div>';
  }
  function crewSection(d) {
    var rows = crewRowsFor(d);
    var list = (state.crewRoster || []).map(function (n) { return '<option value="' + esc(n) + '"></option>'; }).join("");
    return '<div class="crew-section"><h3>Crew members <span class="muted">· optional</span></h3>' +
      '<p class="hint" style="margin:0">Who you were called with. Names stay on this phone and show up as quick picks next time.</p>' +
      '<div id="crew-rows">' + rows.map(crewRowHtml).join("") + '</div>' +
      '<div class="crew-suggest" id="crew-suggest" hidden></div>' +
      '<div class="actions" style="margin-top:8px"><button type="button" class="btn secondary small" data-action="crew-add">+ Add crew member</button></div>' +
      '<datalist id="crew-names">' + list + '</datalist></div>';
  }
  function readCrew(form) {
    return $all(".crew-row", form).map(function (row) {
      var sel = row.querySelector('[data-crew="role"]');
      var custom = row.querySelector('[data-crew="roleCustom"]');
      var name = row.querySelector('[data-crew="name"]');
      var role = sel ? sel.value : "";
      if (role === "__other") role = custom ? custom.value.trim() : "";
      return { role: role, name: name ? name.value : "" };
    });
  }
  function paintCrewSuggest() {
    var box = document.getElementById("crew-suggest");
    if (!box) return;
    var ae = document.activeElement;
    var q = ae && ae.getAttribute && ae.getAttribute("data-crew") === "name" ? ae.value : "";
    var used = {};
    $all('#crew-rows [data-crew="name"]').forEach(function (el) {
      if (el === ae) return;
      var v = el.value.trim().toLowerCase();
      if (v) used[v] = true;
    });
    var names = E.suggestCrew(state.crewRoster, q).filter(function (n) { return !used[String(n).toLowerCase()]; });
    if (!names.length) { box.hidden = true; box.innerHTML = ""; return; }
    box.hidden = false;
    box.innerHTML = '<span class="hint">Tap a name:</span>' + names.map(function (n) {
      return '<button type="button" class="crew-chip" data-action="crew-fill" data-name="' + esc(n) + '">' + esc(n) + '</button>';
    }).join("");
  }

  function renderLog() {
    var d = draft || blankDraft();
    var editing = !!editingId;
    var rset = rules();
    function v(k) { return esc(d[k] == null ? "" : d[k]); }
    var h = '<form id="trip-form" class="card" novalidate autocomplete="off"><h2>' + (editing ? "Edit trip" : "Log a trip") + '</h2>' +
      '<p class="small muted" style="margin:-4px 0 10px">Enter times in ' + esc(TZ ? TZ.getZone().replace(/_/g, " ") : "local time") + ' (' + esc(zoneAbbr()) + '). Durations are hours and minutes — the decimal is worked out for you.</p>' +
      '<div class="grid">' +
      field("date", "Date (on duty)", '<input type="date" id="date" name="date" value="' + v("date") + '" required>') +
      field("train", "Train ID / symbol", '<input type="text" id="train" name="train" value="' + v("train") + '" placeholder="e.g. 101-18">') +
      field("subdivision", "Subdivision", '<input type="text" id="subdivision" name="subdivision" value="' + v("subdivision") + '" placeholder="e.g. Subdivision name">') +
      field("tieUpStation", "Tie-up station", '<input type="text" id="tieUpStation" name="tieUpStation" value="' + v("tieUpStation") + '" placeholder="e.g. home terminal or crew hotel">') +
      field("origin", "Origin", '<input type="text" id="origin" name="origin" value="' + v("origin") + '">') +
      field("destination", "Destination", '<input type="text" id="destination" name="destination" value="' + v("destination") + '">') +
      crewSection(d) +
      '<div class="field full"><span class="lbl">Rest location</span><div class="seg" id="term-seg">' +
        [["home", "Home terminal"], ["away", rset.id === "ca" ? "AFHT (Away-from-home terminal)" : "Away terminal"], ["home-remote", "Remote home"]].map(function (o) {
          return '<button type="button" data-term="' + o[0] + '" class="' + (d.terminalType === o[0] ? "on" : "") + '">' + o[1] + '</button>';
        }).join("") + '</div><input type="hidden" name="terminalType" id="terminalType" value="' + v("terminalType") + '"></div>' +
      field("onTime", "On-duty time", timeInput("onTime", v("onTime"), "14:30")) +
      field("offTime", "Off-duty time (tie-up)", timeInput("offTime", v("offTime"), "02:15"), "Leave blank if still on duty. Earlier than on-duty = next day.") +
      '<div class="checks"><label class="check"><input type="checkbox" name="nextDay" ' + (d.nextDay ? "checked" : "") + '> Tied up the next day</label>' +
      '<label class="check"><input type="checkbox" name="deadhead" ' + (d.deadhead ? "checked" : "") + '> Deadhead</label>' +
      '<label class="check"><input type="checkbox" name="shortClaim" ' + (d.shortClaim ? "checked" : "") + '> Short claim / grievance</label></div>' +
      (rset.id === "ca" ? '<div class="field full"><label for="endReason">How the duty ended (for trips over 12 h)</label><select id="endReason" name="endReason">' +
        [["released", "Released normally"], ["admin", "Paperwork / briefing next crew (up to +45 min)"], ["deadhead", "Deadhead / re-crew / wait for a ride"], ["emergency", "Emergency (up to +4 h)"]].map(function (o) {
          return '<option value="' + o[0] + '"' + (d.endReason === o[0] ? " selected" : "") + '>' + o[1] + '</option>';
        }).join("") + '</select></div>' : '') +
      (rset.id === "us" ? hmField("limboHours", "Limbo time", d.limboHours, "Waiting for / in deadhead to final release after off duty. Rest starts at final release.") : '') +
      '<div class="field away-only" ' + (d.terminalType === "away" ? "" : "hidden") + '><label for="roomReadyTime">Room ready at away rest (optional)</label>' + timeInput("roomReadyTime", v("roomReadyTime"), "02:15") + '<span class="hint">' + (rset.id === "uk" ? "UK Hidden limits count rest from booking off." : "Away rest starts when the room is available.") + '</span></div>' +
      hmField("bookedRest", "Rest booked", d.bookedRest, "Optional. For example 10 h at AFHT, 12–24 h at the Home Terminal, or 48 h mileage rest. Booked rest can make you available later, never earlier.") +
      hmField("heldAway", "Held away", d.heldAway, "Time held away from home, in hours and minutes.") +
      field("miles", distWord(), '<input type="number" id="miles" name="miles" step="0.1" min="0" inputmode="decimal" value="' + v("miles") + '">') +
      field("payAmount", "Wage claim amount ($)", '<input type="number" id="payAmount" name="payAmount" step="0.01" min="0" inputmode="decimal" value="' + v("payAmount") + '" placeholder="optional">') +
      field("wageClaim", "Wage claim / timeslip note", '<input type="text" id="wageClaim" name="wageClaim" value="' + v("wageClaim") + '" placeholder="claim #, arbitrary, etc.">', null, true) +
      '<div class="field full"><label for="notes">Notes</label><textarea id="notes" name="notes" placeholder="Delays, crew, anything to remember">' + v("notes") + '</textarea></div>' +
      '</div>' +
      claimsSection(d) +
      '<div class="preview" id="preview"></div><div class="error" id="form-error" hidden></div>' +
      '<div class="actions"><button type="submit" class="btn">' + (editing ? "Save changes" : "Save trip") + '</button>' +
      '<button type="button" class="btn secondary" data-action="cancel-form">Cancel</button>' +
      (editing ? (pendingDelete && pendingDelete.where === "form" && pendingDelete.id === editingId
          ? '<span class="confirm-q">Delete this trip?</span><button type="button" class="btn danger solid" data-action="delete-trip-confirm">Confirm delete</button><button type="button" class="btn secondary" data-action="delete-trip-cancel">Cancel</button>'
          : '<button type="button" class="btn danger" data-action="delete-trip">Delete</button>') : '') + '</div></form>';
    return h + disclaimer();
  }
  function field(id, label, input, hint, full) {
    return '<div class="field' + (full ? " full" : "") + '"><label for="' + id + '">' + label + '</label>' + input + (hint ? '<span class="hint">' + hint + '</span>' : '') + '</div>';
  }

  function readForm(form) {
    syncAllHm(form);
    var f = new FormData(form);
    var o = {};
    ["date", "train", "subdivision", "origin", "destination", "tieUpStation", "terminalType", "onTime", "offTime", "endReason", "roomReadyTime", "bookedRest", "heldAway", "limboHours", "miles", "wageClaim", "payAmount", "notes"].forEach(function (k) { o[k] = f.get(k) || ""; });
    ["nextDay", "deadhead", "shortClaim"].forEach(function (k) { o[k] = f.get(k) === "on"; });
    ["onTime", "offTime", "roomReadyTime"].forEach(function (k) { if (o[k]) o[k] = normalizeTime(o[k]) || o[k]; });
    o.claims = readClaims(form);
    o.crew = readCrew(form);
    return o;
  }

  function updatePreview() {
    var form = $("#trip-form"); if (!form) return;
    E.setRules(rules());
    var o = readForm(form);
    var box = $("#preview");
    var badT = ["onTime", "offTime", "roomReadyTime"].filter(function (k) { return o[k] && !/^([01]\d|2[0-3]):[0-5]\d$/.test(o[k]); });
    if (badT.length) { box.innerHTML = '<span class="error">Enter times in 24-hour military time, like 14:30 or 02:15.</span>'; return; }
    if (!o.date || !o.onTime) { box.innerHTML = '<span class="muted">Enter the date and on-duty time to see duty and rest.</span>'; return; }
    var t = E.normalizeTrip(o);
    if (!t.offDuty) { box.innerHTML = '<b>On duty</b> from ' + clock(R.parseLocal(t.onDuty)) + '. ' + rules().maxDuty + '-hour limit at ' + clock(new Date(R.parseLocal(t.onDuty).getTime() + rules().maxDuty * 3600000)) + '.'; return; }
    var list = state.trips.filter(function (x) { return x.id !== editingId; }).concat([t]);
    var c = E.computeTrip(t, list);
    if (c.error) { box.innerHTML = '<span class="error">' + esc(c.error) + '</span>'; return; }
    var pay = E.tripPay(t, state.settings);
    var rows = [
      ["Trip hours", tripHoursText(c.dutyHours) + (t.overnight ? " (overnight, tied up " + t.offDate + ")" : "")],
      ["Rest start", clock(c.rest.start) + " · " + termLabel(t.terminalType) + " " + dur(c.rest.baseHours) + (c.rest.extension.applied ? " + " + dur(c.rest.extension.hours) + " extension" : "") + (t.limboHours && rules().id === "us" ? " (after " + dur(t.limboHours) + " limbo)" : "")],
      ["Rest up at", clock(c.rest.restUp)],
      ["Available", clock(c.rest.available) + (c.rest.bookedApplied ? " (booked " + dur(t.bookedRest) + ")" : "")],
      ["Undisturbed 8 h", clock(c.rest.undisturbed.start) + " – " + clock(c.rest.undisturbed.end)],
    ];
    var rr = rules();
    rows.unshift(["Rulebook", rr.short || rr.label]);
    if (rr.id === "us") {
      var stu = E.status(list, c.rest.start, state.settings);
      rows.push(["Month total at release", stu.monthHours.toFixed(1) + " / 276 h"]);
      rows.push(["Consecutive start days", String(stu.consecutive.streak)]);
    } else if (rr.id === "uk") {
      rows.push(["7-day total at tie-up", c.h7.toFixed(1) + " / 72 h"]);
    } else if (rr.cap7 || rr.id === "ca" || rr.id === "custom") {
      rows.push(["7-day total at tie-up", c.h7.toFixed(1) + " / " + (rr.id === "ca" ? 60 : rr.cap7) + " h"]);
      if (rr.id === "ca" || rr.cap28) rows.push(["28-day total at tie-up", c.h28.toFixed(1) + " / " + (rr.id === "ca" ? 192 : rr.cap28) + " h"]);
    } else {
      rows.push(["7-day total at tie-up", c.h7.toFixed(1) + " h"]);
    }
    if (pay) rows.push(["Est. pay", money(pay.amount)]);
    var crewPretty = E.crewText(t.crew);
    if (crewPretty) rows.push(["Crew", crewPretty]);
    var cap7 = rr.id === "ca" ? 60 : rr.cap7;
    box.innerHTML = '<dl>' + rows.map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join("") + '</dl>' +
      c.flags.map(function (f) { return '<div class="notice ' + (f.level === "block" ? "block" : f.level === "info" ? "info" : "") + '" style="margin:8px 0 0">' + esc(f.text) + '</div>'; }).join("") +
      (cap7 && rr.id !== "us" && c.h7 > cap7 ? '<div class="notice block" style="margin:8px 0 0">7-day total is over ' + cap7 + ' h.</div>' : '') +
      (rr.id === "ca" && c.h28 > 192 ? '<div class="notice block" style="margin:8px 0 0">28-day total is over 192 h.</div>' : '');
  }

  function saveForm(form) {
    var o = readForm(form);
    var err = $("#form-error");
    function fail(m) { err.textContent = m; err.hidden = false; }
    if (!o.date) return fail("Enter the date.");
    if (!o.onTime) return fail("Enter the on-duty time.");
    var badSave = ["onTime", "offTime", "roomReadyTime"].filter(function (k) { return o[k] && !/^([01]\d|2[0-3]):[0-5]\d$/.test(o[k]); });
    if (badSave.length) return fail("Enter times in 24-hour military time, like 14:30 or 02:15.");
    var t = E.normalizeTrip(o);
    if (editingId) {
      var old = state.trips.filter(function (x) { return x.id === editingId; })[0];
      t.id = editingId; t.createdAt = old ? old.createdAt : t.createdAt; t.demo = !!(old && old.demo); t.updatedAt = new Date().toISOString();
      if (old && old.offDate && old.offTime === t.offTime && o.nextDay === !!old.nextDay && !o.offDate) { /* keep */ }
    }
    var d = R.dutyInterval(t);
    if (d && d.error) return fail(d.error);
    if (d && d.hours != null && d.hours > 30 && !confirm("This trip is " + dur(d.hours) + " long. Save it anyway?")) return;
    // overlap warning
    var overlap = state.trips.some(function (x) {
      if (x.id === t.id || !x.offDuty) return false;
      var a = R.parseLocal(x.onDuty), b = R.parseLocal(x.offDuty);
      var c = R.parseLocal(t.onDuty), e = t.offDuty ? R.parseLocal(t.offDuty) : new Date();
      return c < b && a < e;
    });
    if (overlap && !confirm("This trip overlaps another trip in your Time Book. Save it anyway?")) return;
    if (editingId) state.trips = state.trips.map(function (x) { return x.id === editingId ? t : x; });
    else state.trips.push(t);
    if (!t.demo && t.crew && t.crew.length) {
      state.crewRoster = E.mergeRoster(state.crewRoster, t.crew.map(function (c) { return c.name; }));
    }
    save();
    toast(editingId ? "Trip updated" : "Trip saved to your Time Book");
    var savedId = t.id;
    var duty = d && d.hours != null ? d.hours : E.dutyHours(t);
    editingId = null; draft = null;
    go("book");
    if (O && O.isOver10(duty) && !t.demo) openOver10Modal(savedId);
  }

  // ---------- Time Book ----------
  function matches(t) {
    if (filters.shortOnly && !t.shortClaim) return false;
    var q = filters.q.trim().toLowerCase();
    if (!q) return true;
    return [t.date, t.train, t.subdivision, t.origin, t.destination, t.tieUpStation, t.notes, t.wageClaim, termLabel(t.terminalType), E.crewText(t.crew)].concat((t.claims || []).map(function (c) { return c.type; })).concat((t.crew || []).map(function (c) { return (c.role || "") + " " + (c.name || ""); })).join(" ").toLowerCase().indexOf(q) >= 0;
  }

  function renderBook() {
    var all = E.sortTrips(state.trips);
    var list = all.filter(matches);
    var mode = state.settings.groupMode || "month";
    var rrName = (state.settings.railroad || "").trim();
    var h = '<div class="print-head">TrackClock Time Book' + (rrName ? " · " + esc(rrName) : "") + " · " + (rrName ? rulesetBadge().replace(/^.*? · /, "") : rulesetBadge()) + '</div>' +
      '<div class="card"><h2>Time Book' + (rrName ? ' <span class="muted small">· ' + esc(rrName) + '</span>' : "") + '</h2>' +
      '<div class="toolbar"><input type="search" id="search" placeholder="Search train, place, crew, notes…" value="' + esc(filters.q) + '" aria-label="Search trips">' +
      '<select id="groupMode" aria-label="Group by"><option value="month"' + (mode === "month" ? " selected" : "") + '>By month</option><option value="half"' + (mode === "half" ? " selected" : "") + '>Semi-monthly (1–15 / 16–end)</option></select>' +
      '<label class="check"><input type="checkbox" id="shortOnly"' + (filters.shortOnly ? " checked" : "") + '> Short claims</label></div>' +
      '<div class="actions no-print" style="margin-top:0"><button class="btn small" data-view="log">＋ Log trip</button>' +
      '<button class="btn secondary small" data-action="csv"' + (all.length ? "" : " disabled") + '>Export CSV</button>' +
      '<button class="btn secondary small" data-action="print">Print</button>' +
      (E.craMealsVisible(state.settings) ? '<button class="btn secondary small" data-view="cra">CRA Meals</button>' : '') +
      '</div>' + removeExamplesBtn() + '</div>';
    h += hoursWorkedCard(false);
    h += over10LogCard();
    if (!all.length) return h + '<div class="card empty">No trips yet. Tap <b>Log trip</b> to start your Time Book.</div>' + disclaimer();
    if (!list.length) return h + '<div class="card empty">No trips match.</div>';

    var groups = {};
    list.forEach(function (t) { var k = E.groupKey(t, mode); (groups[k] = groups[k] || []).push(t); });
    var showPay = all.some(function (t) { return E.tripPay(t, state.settings); });
    Object.keys(groups).sort().reverse().forEach(function (k) {
      var g = groups[k];
      var totH = 0, miles = 0, pay = 0, shorts = 0;
      g.forEach(function (t) { var dh = E.dutyHours(t); if (dh != null) totH += dh; if (t.miles) miles += t.miles; var p = E.tripPay(t, state.settings); if (p) pay += p.amount; if (t.shortClaim) shorts++; });
      h += '<section class="ledger-group"><div class="ledger-head"><h3>' + esc(E.groupLabel(k)) + '</h3><div class="tot">' + g.length + ' trip' + (g.length === 1 ? "" : "s") + ' · ' + dur(totH) +
        (miles ? " · " + miles.toFixed(1) + " " + distWord(true) : "") + (showPay ? " · est. " + money(pay) : "") + (shorts ? " · " + shorts + " short" : "") + '</div></div>';
      h += '<div class="table-wrap"><table class="ledger"><thead><tr><th>Date</th><th>Train</th><th>From → To</th><th>Tied up</th><th class="n">On</th><th class="n">Off</th><th class="n">Duty</th><th>Rest up</th><th>Available</th><th class="n">Booked</th><th class="n">7d</th><th class="n">28d</th><th class="n">' + distWord(true) + '</th>' + (showPay ? '<th class="n">Est. pay</th>' : '') + '<th>Notes</th><th class="no-print">Actions</th></tr></thead><tbody>';
      g.forEach(function (t) {
        var c = E.computeTrip(t, all);
        var p = E.tripPay(t, state.settings);
        var notes = [t.deadhead ? "DH" : "", t.heldAway != null ? "HA " + dur(t.heldAway) : "", t.wageClaim, t.notes].filter(Boolean).join(" · ");
        var over = over10ForTrip(t);
        var vis = over ? over10VisualClass(over) : "";
        h += '<tr class="' + (t.shortClaim ? "short" : "") + (t.offDuty ? "" : " open") + (vis ? " " + vis : "") + '" data-edit="' + esc(t.id) + '">' +
          '<td class="mono">' + esc(t.date.slice(5)) + (t.shortClaim ? ' <span class="tag">SHORT</span>' : '') + demoTag(t) + over10Badges(over) + (over && over.ticketId ? '<div class="flags">' + esc(over.ticketId) + '</div>' : '') + '</td>' +
          '<td>' + esc(t.train) + (t.subdivision ? '<div class="flags">' + esc(t.subdivision) + '</div>' : '') + '</td>' +
          '<td>' + esc([t.origin, t.destination].filter(Boolean).join(" → ")) + '</td>' +
          '<td>' + termLabel(t.terminalType) + (t.tieUpStation ? '<div class="flags">Tie-up station: ' + esc(t.tieUpStation) + '</div>' : '') + '</td>' +
          '<td class="n">' + esc(t.onTime) + '</td>' +
          '<td class="n">' + (t.offTime ? esc(t.offTime) + (t.overnight ? "<sup>+1</sup>" : "") : "…") + '</td>' +
          '<td class="n">' + (c.dutyHours != null ? dur(c.dutyHours) : "open") + '</td>' +
          '<td class="mono">' + (c.rest ? clock(c.rest.restUp) : "—") + (c.rest && c.rest.extension.applied ? ' <span class="flags">ext.</span>' : '') + '</td>' +
          '<td class="mono">' + (c.rest ? clock(c.rest.available) : "—") + '</td>' +
          '<td class="n"' + (t.bookedRest != null ? ' title="' + esc(E.formatHours(t.bookedRest, { withDecimal: true })) + '"' : "") + '>' + (t.bookedRest != null ? dur(t.bookedRest) : "") + '</td>' +
          '<td class="n"' + ((rules().cap7 || rules().id === "ca") && c.h7 > (rules().id === "ca" ? 60 : rules().cap7) ? ' style="color:#b23a2e;font-weight:700"' : '') + '>' + (c.h7 != null ? c.h7.toFixed(1) : "") + '</td>' +
          '<td class="n"' + (rules().id === "ca" && c.h28 > 192 ? ' style="color:#b23a2e;font-weight:700"' : '') + '>' + (c.h28 != null ? c.h28.toFixed(1) : "") + '</td>' +
          '<td class="n">' + (t.miles != null ? t.miles : "") + '</td>' +
          (showPay ? '<td class="n">' + (p ? money(p.amount) : "") + '</td>' : '') +
          '<td>' + esc(notes) + (t.crew && t.crew.length ? '<div class="flags">Crew: ' + esc(E.crewText(t.crew)) + '</div>' : '') + (t.claims && t.claims.length ? '<div class="flags claims-cell">Claims: ' + esc(E.claimsText(t.claims)) + '</div>' : '') + (c.flags.length ? '<div class="flags">' + esc(c.flags.map(flagLabel).join(", ")) + '</div>' : '') + '</td>' + '<td class="row-actions no-print">' + rowActions(t) + '</td></tr>';
      });
      h += '</tbody></table></div>';
      h += '<div class="ledger-cards">' + g.slice().reverse().map(function (t) { return tripCard(t); }).join("") + '</div></section>';
    });
    h += '<p class="small muted">Tap a trip to edit it. <span class="swipe-hint">Swipe the table sideways to see all columns. </span><sup>+1</sup> = tied up the next day. Short claims are highlighted.</p>' + disclaimer();
    return h;
  }

  // ---------- Rules ----------
  function updatesLinkCard() {
    return '<div class="card"><h2>Updates</h2><p class="small" style="margin-top:0">See what changed in TrackClock, including automatic updates and the ClearTrack visual refresh.</p>' +
      '<div class="actions" style="margin-top:0"><button type="button" class="btn" data-view="updates">Open Updates</button></div></div>';
  }
  function renderRules() {
    var rid = rules().id;
    var pick = rulebookPicker();
    var body = rid === "us" ? renderRulesUS() : rid === "uk" ? renderRulesUK() : rid === "au" ? renderRulesAU() : rid === "nz" ? renderRulesNZ() : rid === "custom" ? renderRulesCustom() : renderRulesCA();
    return pick + body + updatesLinkCard();
  }
  function renderRulesUK() {
    return '<div class="card rules"><h2>Duty &amp; rest rules used — UK Hidden limits</h2>' +
      '<p class="small muted">Reference preset based on the post-Clapham “Hidden limits” still widely cited in UK rail: 12 h max turn, 12 h rest between turns, 72 h working week, and no more than 13 turns in 14 days. ORR now expects a risk-based fatigue plan; company standards and agreements can be tighter. Always verify locally.</p><dl>' +
      '<dt>Maximum shift — 12 hours</dt><dd>No more than 12 hours per turn of duty.</dd>' +
      '<dt>Rest between turns — 12 hours</dt><dd>Minimum rest from booking off to the next booking on, at home or away.</dd>' +
      '<dt>Weekly cap — 72 hours</dt><dd>Shown as a rolling 7-day total against 72 h.</dd>' +
      '<dt>Consecutive turns — 13</dt><dd>No more than 13 turns in any 14-day period, and no more than 13 consecutive turns.</dd>' +
      '</dl>' + privacyNote() + '</div>';
  }
  function renderRulesAU() {
    var c = rules();
    return '<div class="card rules"><h2>Duty &amp; rest rules used — Australia ONRSR baseline</h2>' +
      '<p class="small muted">Rail Safety National Law requires a fatigue risk management program. NSW and Queensland also have Schedule 2 outer limits for some train drivers. This preset is a practical 12 h shift / 11–12 h rest baseline you can customise for your operator or enterprise agreement. Always verify locally.</p><dl>' +
      '<dt>Maximum shift</dt><dd>' + c.maxDuty + ' h</dd>' +
      '<dt>Rest at home depot</dt><dd>' + c.restHome + ' h</dd>' +
      '<dt>Rest away</dt><dd>' + c.restAway + ' h</dd>' +
      '<dt>NSW / QLD reference</dt><dd>Some prescribed driver work is limited to 12 shifts in 14 days. Shown as a reference count.</dd>' +
      '</dl>' + privacyNote() + '</div>';
  }
  function renderRulesNZ() {
    var c = rules();
    return '<div class="card rules"><h2>Duty &amp; rest rules used — New Zealand baseline</h2>' +
      '<p class="small muted">The Railways Act 2005 requires each operator’s safety case to keep rail personnel fit for duty and not impaired by fatigue. It does not set a single national hour cap. This preset uses a 12 h shift and 10–12 h rest baseline, matching common collective-agreement figures, and is customisable. Always verify against your operator and agreement.</p><dl>' +
      '<dt>Maximum shift</dt><dd>' + c.maxDuty + ' h</dd>' +
      '<dt>Rest at home</dt><dd>' + c.restHome + ' h</dd>' +
      '<dt>Rest away</dt><dd>' + c.restAway + ' h</dd>' +
      '<dt>Consecutive work periods</dt><dd>Reference limit of 12 consecutive turns, matching a common absolute figure in NZ rail agreements.</dd>' +
      '</dl>' + privacyNote() + '</div>';
  }
  function renderRulesUS() {
    return '<div class="card rules"><h2>Duty &amp; rest rules used — US FRA</h2>' +
      '<p class="small muted">Paraphrased from 49 USC 21103 (freight train employees; hours of service recordkeeping in 49 CFR Part 228). Passenger/commuter crews have different rules (49 CFR 228 Subpart F). Agreements can add requirements.</p><dl>' +
      '<dt>Maximum on duty — 12 consecutive hours (21103(a)(2))</dt><dd>Time waiting for deadhead, or in deadhead from a duty assignment to the place of final release, after 12 h on duty is limbo time: neither on duty nor off duty.</dd>' +
      '<dt>Off-duty rest — 10 consecutive hours (21103(a)(3))</dt><dd>Applies at home and away terminals. Rest starts at final release.</dd>' +
      '<dt>Limbo / additional rest (21103(c)(4))</dt><dd>If on-duty time plus limbo time exceeds 12 h, required rest is 10 h plus the excess. Enter limbo hours on the trip.</dd>' +
      '<dt>Monthly limit — 276 hours (21103(a)(1))</dt><dd>On duty + waiting for / in deadhead to final release + other mandatory service, per calendar month.</dd>' +
      '<dt>Consecutive days (21103(a)(4))</dt><dd>Starts on 6 consecutive days → at least 48 consecutive hours off at the home terminal. A 7th consecutive day is allowed only to return home from an away terminal; after 7 consecutive days → 72 consecutive hours off at the home terminal.</dd>' +
      '<dt>Communication during rest (21103(e))</dt><dd>The railroad may not contact you during the minimum 10 h rest or additional rest in a way that could disrupt rest.</dd>' +
      '</dl>' + privacyNote() + '</div>';
  }
  function renderRulesCustom() {
    var c = rules();
    return '<div class="card rules"><h2>Duty &amp; rest rules used — Custom</h2><dl>' +
      '<dt>Maximum duty</dt><dd>' + c.maxDuty + ' h</dd>' +
      '<dt>Rest at home terminal</dt><dd>' + c.restHome + ' h</dd>' +
      '<dt>Rest away from home / remote home</dt><dd>' + c.restAway + ' h</dd>' +
      '<dt>Rolling 7-day cap</dt><dd>' + c.cap7 + ' h</dd>' +
      '<dt>' + (c.monthly ? "Calendar month cap" : "Rolling 28-day cap") + '</dt><dd>' + c.cap28 + ' h</dd>' +
      '<dt>Reset break</dt><dd>' + (c.resetHours ? c.resetHours + " h continuous off" : "not set") + '</dd>' +
      '</dl><p class="small">These are the values entered in Settings. Custom rules do not apply Canada or US extensions. Always check your own railway\'s rules, collective agreement and regulator.</p>' + privacyNote() + '</div>';
  }
  function renderRulesCA() {
    return '<div class="card rules"><h2>Duty &amp; rest rules used — Canada DRPR</h2>' +
      '<p class="small muted">Paraphrased from the public Transport Canada <a href="https://tc.canada.ca/en/rail-transportation/operating-federal-railway/railway-employee-work-rest-rules-medical-rules/duty-rest-period-rules-railway-operating-employees" target="_blank" rel="noopener">Duty and Rest Period Rules for Railway Operating Employees</a> (freight rules in force 25 May 2023) and its application document. Your agreement or company fatigue plan may be stricter.</p><dl>' +
      '<dt>Maximum duty — 12 h (s. 7.1)</dt><dd>Up to +45 min for admin duties and briefing the next crew only (s. 7.6). Deadhead, re-crew or waiting at the end may go past 12 h (s. 7.7); emergency up to +4 h (s. 7.8).</dd>' +
      '<dt>Rest extension after long duty (ss. 7.7, 7.8)</dt><dd>Rest is extended by the time over 12 h, or until 08:00, whichever extension is shorter. For deadhead/re-crew this applies only when duty is more than 4 h over 12 (over 16 h).</dd>' +
      '<dt>Rest at home terminal — 12 h (s. 8.1)</dt><dd>From release from duty.</dd>' +
      '<dt>Rest away from home or remote home — 10 h (ss. 8.2, 8.3)</dt><dd>Away rest starts when you reach the rest facility or when the room is available.</dd>' +
      '<dt>Undisturbed rest — 8 h in each rest period (s. 8.4)</dt><dd>Shown as the middle 8 h of the rest, as in the application-document example.</dd>' +
      '<dt>Booked rest</dt><dd>If you book extra rest (for example up to 24 h at the home terminal under agreement practice), enter the total hours booked. Booked rest can make you available later, never earlier.</dd>' +
      '<dt>Cumulative limits (ss. 9.1, 9.2)</dt><dd>60 h in 7 consecutive days and 192 h in 28 consecutive days, rolling. A reset break does not zero these totals. 112 h / 14 days is shown as a reference only.</dd>' +
      '<dt>2,500 h per year</dt><dd>Shown as a reference total for the calendar year.</dd>' +
      '<dt>Reset break (s. 10.1)</dt><dd>Freight: at least 32 continuous hours off, including two 8-hour undisturbed periods between 22:00 and 08:00, beginning within any consecutive 7 days. A 36 h option is available in Settings.</dd>' +
      '<dt>Long night trips (ss. 7.2, 7.3)</dt><dd>Flagged when duty is over 10 h and ends between 00:01 and 06:00.</dd>' +
      '<dt>Call time</dt><dd>Rest ends when you report for duty, not when the phone rings. An optional call-lead time in Settings shows an "earliest call" before your available time.</dd>' +
      '</dl>' +
      '<h3>Please confirm</h3><p class="small">The "until 08:00" extension reading, the reset-break start-to-start count, and reset detection (the app cannot tell where a long break off was spent) are interpretations to check against how your terminal applies them.</p>' +
      privacyNote() + '</div>';
  }

  function readUpdatesFeedbackForm() {
    var topicEl = $("#updates-feedback-topic");
    var msgEl = $("#updates-feedback-message");
    if (topicEl) updatesFeedbackDraft.topic = topicEl.value || "feature";
    if (msgEl) updatesFeedbackDraft.message = msgEl.value || "";
    return updatesFeedbackDraft;
  }
  function clearUpdatesFeedbackError() {
    updatesFeedbackError = "";
    var err = $("#updates-feedback-error");
    if (err && err.parentNode) err.parentNode.removeChild(err);
  }
  function syncUpdatesFeedbackMailto() {
    var send = $("#updates-feedback-send");
    if (!send || !F) return;
    readUpdatesFeedbackForm();
    send.setAttribute("href", F.updatesMailtoHref(updatesFeedbackDraft.topic, updatesFeedbackDraft.message));
  }
  function updatesFeedbackCard() {
    var topics = (F && F.UPDATES_TOPICS) || [
      { id: "feature", label: "Feature Idea" },
      { id: "bug", label: "Bug Report" },
      { id: "rulebook", label: "Rulebook Suggestion" },
      { id: "general", label: "General Feedback" }
    ];
    var opts = topics.map(function (t) {
      return '<option value="' + esc(t.id) + '"' + (updatesFeedbackDraft.topic === t.id ? " selected" : "") + ">" + esc(t.label) + "</option>";
    }).join("");
    var href = F ? F.updatesMailtoHref(updatesFeedbackDraft.topic, updatesFeedbackDraft.message) : "mailto:contact.ironwellworks@gmail.com";
    var email = F ? F.contactEmail() : "contact.ironwellworks@gmail.com";
    var copyLabel = updatesEmailCopied ? "Copied!" : "Copy Email";
    return '<section class="card updates-feedback" id="updates-feedback">' +
      '<h2>We\'d love to hear your ideas</h2>' +
      '<p class="small" style="margin-top:0">Railroaders and crews: share a feature idea, a rulebook tweak, or a bug report. Your trip logs stay on this device — only the note you send is shared.</p>' +
      '<form id="updates-feedback-form" autocomplete="off" novalidate>' +
      '<div class="field"><label for="updates-feedback-topic">Topic</label>' +
      '<select id="updates-feedback-topic" name="topic">' + opts + "</select></div>" +
      '<div class="field" style="margin-top:10px"><label for="updates-feedback-message">Your message</label>' +
      '<textarea id="updates-feedback-message" name="message" maxlength="' + (F ? F.MAX_MESSAGE : 4000) + '" placeholder="Tell us what would help on the road...">' + esc(updatesFeedbackDraft.message) + "</textarea></div>" +
      (updatesFeedbackError ? '<p class="error" id="updates-feedback-error" role="alert">' + esc(updatesFeedbackError) + "</p>" : "") +
      '<div class="actions updates-feedback-actions">' +
      '<a class="btn amber" id="updates-feedback-send" data-action="updates-feedback-send" href="' + esc(href) + '">Send Feedback</a>' +
      '<button type="button" class="btn secondary" id="updates-copy-email" data-action="copy-feedback-email">' + copyLabel + "</button>" +
      "</div>" +
      '<p class="hint" style="margin:10px 0 0">Send Feedback opens your mail app with this note ready for ' + esc(email) + ". No mail app? Tap Copy Email.</p>" +
      "</form></section>";
  }
  function sendUpdatesFeedback(ev) {
    readUpdatesFeedbackForm();
    var message = String(updatesFeedbackDraft.message || "").trim();
    if (!message) {
      if (ev) ev.preventDefault();
      updatesFeedbackError = "Please share a short note so we know how to help.";
      render();
      var msg = $("#updates-feedback-message");
      if (msg) { try { msg.focus(); } catch (e) {} }
      return false;
    }
    updatesFeedbackError = "";
    syncUpdatesFeedbackMailto();
    return true;
  }
  function copyFeedbackEmail() {
    var email = F ? F.contactEmail() : "contact.ironwellworks@gmail.com";
    function done() {
      updatesEmailCopied = true;
      var btn = $("#updates-copy-email");
      if (btn) btn.textContent = "Copied!";
      toast("Email copied");
      if (updatesEmailCopyTimer) clearTimeout(updatesEmailCopyTimer);
      updatesEmailCopyTimer = setTimeout(function () {
        updatesEmailCopied = false;
        var live = $("#updates-copy-email");
        if (live) live.textContent = "Copy Email";
      }, 1800);
    }
    function fail() {
      toast("Could not copy automatically. The address is " + email);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(email).then(done).catch(function () {
        try {
          var ta = document.createElement("textarea");
          ta.value = email;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
          done();
        } catch (e) { fail(); }
      });
    } else {
      try {
        var ta = document.createElement("textarea");
        ta.value = email;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
        done();
      } catch (e) { fail(); }
    }
  }

  function currentAppVersion() {
    return (U && U.APP_VERSION) || "2.4.0";
  }
  function updateCheckCard() {
    var version = currentAppVersion();
    var status = "";
    if (updateCheck.text) {
      var cls = updateCheck.kind === "error" ? "error" : "notice" + (updateCheck.kind === "ok" ? " info" : "");
      status = '<div class="' + cls + '" id="update-check-status" role="status">' + esc(updateCheck.text) + "</div>";
    }
    var force = updateCheck.latest
      ? '<div class="actions"><button type="button" class="btn secondary" data-action="force-refresh-app">Force Refresh App</button></div>' +
        '<p class="small muted" style="margin-bottom:0">If this Home Screen copy still looks old after Force Refresh, remove the old icon and re-add TrackClock from https://jeffrey-cloud-code.github.io/TrackClock/ once.</p>'
      : "";
    return '<div class="card tool-card" id="check-updates-card"><h2>' + toolIcon("update") + 'Check for Updates</h2>' +
      '<p class="small" style="margin-top:0">Tap Check for Updates to look for a newer TrackClock. Installed Home Screen apps should refresh automatically, and this button is the manual check.</p>' +
      '<div class="actions" style="margin-top:0"><button type="button" class="btn amber" data-action="check-for-updates">Check for Updates</button></div>' +
      status + force + "</div>";
  }
  function clearAppCaches() {
    if (!window.caches || !caches.keys) return Promise.resolve();
    return caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) { return caches.delete(k); }));
    }).catch(function () {});
  }
  function activateWaitingWorker(reg) {
    var worker = reg && (reg.waiting || reg.installing);
    if (worker && worker.postMessage) {
      try { worker.postMessage({ type: "SKIP_WAITING" }); } catch (e) {}
    }
    if (navigator.serviceWorker && navigator.serviceWorker.controller) {
      try { navigator.serviceWorker.controller.postMessage({ type: "SKIP_WAITING" }); } catch (e2) {}
    }
  }
  function reloadForUpdate() {
    updateCheck = { kind: "", text: "Updating to latest version...", latest: false };
    if (view === "updates") render();
    refreshingForUpdate = true;
    window.location.reload();
  }
  function finishLatestCheck() {
    updateCheck = {
      kind: "ok",
      text: "You're on the latest version (v" + currentAppVersion() + ")",
      latest: true
    };
    if (view === "updates") render();
  }
  function runUpdateCheck(force) {
    updateCheck = { kind: "", text: force ? "Updating to latest version..." : "Checking for updates...", latest: false };
    if (view === "updates") render();
    var versionUrl = "./version.json?t=" + Date.now();
    var versionReq = fetch(versionUrl, { cache: "no-store" }).then(function (res) {
      if (!res.ok) throw new Error("version check failed");
      return res.json();
    }).catch(function () { return null; });
    var swReq = ("serviceWorker" in navigator)
      ? navigator.serviceWorker.getRegistration().then(function (reg) {
          if (reg && reg.update) return reg.update().then(function () { return reg; });
          return reg;
        }).catch(function () { return null; })
      : Promise.resolve(null);
    Promise.all([versionReq, swReq]).then(function (pair) {
      var remote = pair[0];
      var reg = pair[1];
      var remoteVersion = remote && remote.version ? remote.version : "";
      var newer = !!(remoteVersion && U && U.isNewerVersion(remoteVersion, currentAppVersion()));
      var waiting = !!(reg && (reg.waiting || (reg.installing && navigator.serviceWorker.controller)));
      if (force || newer || waiting) {
        updateCheck = { kind: "", text: "Updating to latest version...", latest: false };
        if (view === "updates") render();
        return clearAppCaches().then(function () {
          activateWaitingWorker(reg);
          setTimeout(reloadForUpdate, 400);
        });
      }
      finishLatestCheck();
    }).catch(function () {
      if (force) {
        clearAppCaches().then(reloadForUpdate);
        return;
      }
      updateCheck = { kind: "error", text: "Could not check for updates just now. Try Force Refresh App if this copy looks stuck.", latest: true };
      if (view === "updates") render();
    });
  }

  function renderUpdates() {
    if (U) U.markVersionSeen(localStorage);
    return updateCheckCard() +
      '<div class="card"><h2>Updates / What\'s New</h2>' +
      '<p class="small" style="margin-top:0">TrackClock ' + esc(currentAppVersion()) + ' by Ironwell Works. When you are online, the app pulls the latest look and fixes automatically.</p></div>' +
      olderVersionNotice() +
      updatesFeedbackCard() +
      (U ? U.changelogHtml(esc) : "") +
      '<p class="small muted">Saved trips, CRA meal logs, crew roster, Over-10 logs, statement packets, and settings stay on this device across updates.</p>' +
      disclaimer();
  }

  // ---------- Settings ----------
  function renderSettings() {
    var s = state.settings;
    function v(k) { return esc(s[k] == null ? "" : s[k]); }
    var dev = TZ ? TZ.deviceZone() : "";
    var tzSel = state.settings.timeZone || "";
    var zoneOpts = '<option value=""' + (tzSel ? "" : " selected") + '>Device time zone (' + esc(dev.replace(/_/g, " ")) + ')</option>' +
      TZ.ZONES.map(function (z) { return '<option value="' + z[0] + '"' + (tzSel === z[0] ? " selected" : "") + '>' + esc(z[1]) + ' (' + esc(TZ.abbr(null, z[0])) + ')</option>'; }).join("") +
      (tzSel && !TZ.ZONES.some(function (z) { return z[0] === tzSel; }) ? '<option value="' + esc(tzSel) + '" selected>' + esc(tzSel) + '</option>' : '');
    var rsid = rules().id;
    var rrSaved = (state.settings.railroad || "").trim();
    var rrChoice = !rrSaved ? "" : (RAILROAD_OPTIONS.indexOf(rrSaved) >= 0 ? rrSaved : "__other");
    var distSel = state.settings.distanceUnit || "auto";
    var countryBlock = '<div class="card"><h2>Country, rest rulebook &amp; time zone</h2><form id="rules-form" autocomplete="off"><div class="grid">' +
      '<div class="field full"><label for="ruleset">Country / rest rulebook</label><select id="ruleset" name="ruleset">' +
        rulesetOptionsHtml(rsid) + '</select><span class="hint">Changes how rest, limits and alerts are calculated. Your logged trips stay the same. Presets are references — always check your local agreement and regulator.</span></div>' +
      '<div class="field full"><label for="distanceUnit">Distance unit</label><select id="distanceUnit" name="distanceUnit">' +
        '<option value="auto"' + (distSel === "auto" ? " selected" : "") + '>Auto (miles for US/UK, km otherwise)</option>' +
        '<option value="mi"' + (distSel === "mi" ? " selected" : "") + '>Miles</option>' +
        '<option value="km"' + (distSel === "km" ? " selected" : "") + '>Kilometres</option>' +
        '</select><span class="hint">Labels only. Saved trip numbers are not converted, so older logs stay intact. Active unit: ' + distWord() + '.</span></div>' +
      '<div class="field full"><label for="railroadSel">Railroad / employer (optional)</label><select id="railroadSel" name="railroadSel">' +
        [["", "None / Not set"]].concat(RAILROAD_OPTIONS.map(function (x) { return [x, x]; })).concat([["__other", "Other / Custom…"]]).map(function (o) {
          return '<option value="' + esc(o[0]) + '"' + (rrChoice === o[0] ? " selected" : "") + '>' + esc(o[1]) + '</option>';
        }).join("") + '</select></div>' +
      '<div class="field full" id="railroad-custom-wrap"' + (rrChoice === "__other" ? "" : " hidden") + '><label for="railroadCustom">Custom railroad name</label><input type="text" id="railroadCustom" name="railroadCustom" value="' + esc(rrChoice === "__other" ? rrSaved : "") + '" placeholder="Type your railroad name" autocomplete="off" autocapitalize="characters"></div>' +
      '<div class="field full"><span class="hint">Saved automatically. Shown in the header and on printed / exported Time Book pages. <span class="saved-ind" id="saved-rules" role="status" aria-live="polite"></span></span></div>' +
      '<div class="field full"><label for="timeZone">Time zone</label><select id="timeZone" name="timeZone">' + zoneOpts + '</select></div>' +
      '<div class="field full"><label for="timeZoneCustom">Or type any IANA time zone</label><input type="text" id="timeZoneCustom" name="timeZoneCustom" placeholder="e.g. Europe/London, Australia/Perth"><span class="hint" id="tz-hint">Active: ' + esc(TZ.getZone()) + ' (' + esc(zoneAbbr()) + '). All times you enter and see are in this zone.</span></div>' +
      '<div class="custom-only field full" id="custom-fields"' + (rsid === "custom" ? "" : " hidden") + '><div class="grid">' +
        field("customCountry", "Country / railroad label", '<input type="text" id="customCountry" name="customCountry" value="' + v("customCountry") + '" placeholder="e.g. South Africa">') +
        hmField("customMaxDuty", "Max duty", s.customMaxDuty, "Blank uses 12 hours.") +
        hmField("customRestHome", "Minimum home rest", s.customRestHome, "Blank uses 12 hours.") +
        hmField("customRestAway", "Minimum away rest", s.customRestAway, "Blank uses 10 hours.") +
        hmField("customCap7", "Optional weekly / 7-day cap", s.customCap7, "Blank uses 60 hours.") +
        '<div class="field"><label for="customCapMode">Second cap type</label><select id="customCapMode" name="customCapMode"><option value="rolling"' + (s.customCapMode !== "month" ? " selected" : "") + '>Rolling 28 days</option><option value="month"' + (s.customCapMode === "month" ? " selected" : "") + '>Calendar month</option></select></div>' +
        hmField("customCap28", "Optional 28-day / monthly cap", s.customCap28, "Blank uses 192 hours.") +
        hmField("customResetHours", "Reset break (optional)", s.customResetHours, "Blank means no custom reset break. For example 32 hrs.") +
      '</div><p class="hint">Blank fields use the placeholder values. Any rail crew can set these to match a local agreement.</p></div>' +
      '<div class="preset-only field full" id="au-fields"' + (rsid === "au" ? "" : " hidden") + '><div class="grid">' +
        hmField("auMaxDuty", "Max shift (optional)", s.auMaxDuty, "Blank uses the 12-hour baseline.") +
        hmField("auRestHome", "Home rest (optional)", s.auRestHome, "Blank uses 12 hours.") +
        hmField("auRestAway", "Away rest (optional)", s.auRestAway, "Blank uses 11 hours.") +
      '</div><p class="hint">Customise the Australia baseline to match your operator or enterprise agreement.</p></div>' +
      '<div class="preset-only field full" id="nz-fields"' + (rsid === "nz" ? "" : " hidden") + '><div class="grid">' +
        hmField("nzMaxDuty", "Max shift (optional)", s.nzMaxDuty, "Blank uses the 12-hour baseline.") +
        hmField("nzRestHome", "Home rest (optional)", s.nzRestHome, "Blank uses 12 hours.") +
        hmField("nzRestAway", "Away rest (optional)", s.nzRestAway, "Blank uses 12 hours. Common absolute minimum is 10 hours.") +
      '</div><p class="hint">Customise the New Zealand baseline to match your operator or collective agreement.</p></div>' +
      '</div><div class="actions"><button class="btn" type="submit">Save country &amp; time zone</button></div></form></div>';
    return countryBlock + '<form id="settings-form" class="card" autocomplete="off"><h2>Settings</h2><div class="grid">' +
      field("homeTerminal", "Home terminal (optional)", '<input type="text" id="homeTerminal" name="homeTerminal" value="' + v("homeTerminal") + '">', "Used as the default origin.", true) +
      field("clearTrackDeskKey", "ClearTrack desk key (optional)", '<input type="text" id="clearTrackDeskKey" name="clearTrackDeskKey" value="' + v("clearTrackDeskKey") + '" autocomplete="off" spellcheck="false">', "Paste the union desk key, or open a shared TrackClock link that includes ?key=. The key stays on this device and is sent with Over-10 reports.", true) +
      (deskShareLink() ? '<div class="field full"><label for="deskShareLink">Division install link</label><input type="text" id="deskShareLink" readonly value="' + esc(deskShareLink()) + '"><span class="hint">Share this one-click link so other crew members pick up the same ClearTrack desk key.</span></div>' : "") +
      field("clearTrackInboxKey", "ClearTrack inbox key (optional)", '<input type="text" id="clearTrackInboxKey" name="clearTrackInboxKey" value="' + v("clearTrackInboxKey") + '" autocomplete="off" spellcheck="false">', "Paste the union desk inbox key from ClearTrack Settings if you have one. Over-10 reports still try the live ClearTrack Over-10 API first.", true) +
      '<div class="field full"><label for="payMode">Pay estimate method</label><select id="payMode" name="payMode">' +
        '<option value="hourly"' + (s.payMode === "hourly" ? " selected" : "") + '>Yard / Hourly</option>' +
        '<option value="mileage"' + (s.payMode === "mileage" ? " selected" : "") + '>Road / Mileage (per 100 miles)</option>' +
        '<option value="trip"' + ((s.payMode === "trip" || s.payMode === "flat") ? " selected" : "") + '>Flat rate per trip</option>' +
        '<option value="none"' + (s.payMode === "none" ? " selected" : "") + '>Claims / manual only</option></select><span class="hint">Leave rates blank to hide pay estimates. A wage-claim amount entered on a trip always wins.</span></div>' +
      field("hourlyRate", "Hourly rate ($/hr)", '<input type="number" step="0.01" min="0" inputmode="decimal" id="hourlyRate" name="hourlyRate" data-rate="hourly" value="' + v("hourlyRate") + '" placeholder="blank">') +
      field("basicDayRate", "8-hr basic day / per 100 mi ($)", '<input type="number" step="0.01" min="0" inputmode="decimal" id="basicDayRate" name="basicDayRate" data-rate="day" value="' + esc(basicDayValue(s)) + '" placeholder="blank">') +
      field("mileRate", "Rate per mile ($/mi)", '<input type="number" step="0.0001" min="0" inputmode="decimal" id="mileRate" name="mileRate" data-rate="mile" value="' + v("mileRate") + '" placeholder="blank">') +
      field("tripRate", "Flat rate per trip ($)", '<input type="number" step="0.01" min="0" inputmode="decimal" id="tripRate" name="tripRate" value="' + v("tripRate") + '" placeholder="blank">') +
      '<div class="field full"><span class="hint">12.5 mph basis: 100 miles = 8 hours. Type any one rate and the other two fill in. All rates start blank.</span></div>' +
      '<div class="field full pay-extras"><label class="check"><input type="checkbox" name="otAfter8" ' + (s.otAfter8 ? "checked" : "") + '> 1.5× overtime after 8 hours (Hourly)</label>' +
      '<label class="check"><input type="checkbox" name="shiftDiff" ' + (s.shiftDiff ? "checked" : "") + '> Shift differential (Hourly)</label>' +
      '<div class="grid" style="margin-top:6px">' +
      field("shiftDiffAfternoon", "Afternoon start 14:00–21:59 (+$/hr)", '<input type="number" step="0.01" min="0" inputmode="decimal" id="shiftDiffAfternoon" name="shiftDiffAfternoon" value="' + v("shiftDiffAfternoon") + '" placeholder="1.50">') +
      field("shiftDiffNight", "Night start 22:00–05:59 (+$/hr)", '<input type="number" step="0.01" min="0" inputmode="decimal" id="shiftDiffNight" name="shiftDiffNight" value="' + v("shiftDiffNight") + '" placeholder="2.00">') +
      '</div></div>' +
      '<div class="field full"><details class="stub-helper"><summary>Calculate from a pay stub</summary>' +
      '<div class="grid" style="margin-top:8px">' +
      field("stubGross", "Regular gross pay ($)", '<input type="number" step="0.01" min="0" inputmode="decimal" id="stubGross" placeholder="e.g. 1500.00">') +
      hmField("stubHours", "Hours worked", "", "Hours and minutes from the stub. For example 40 hrs.") +
      field("stubMiles", "Miles paid", '<input type="number" step="1" min="0" inputmode="decimal" id="stubMiles" placeholder="e.g. 1500">') +
      '</div><div class="actions" style="margin-top:8px"><button type="button" class="btn secondary small" data-action="stub-fill">Fill my rates</button></div>' +
      '<p class="small muted" id="stub-msg" style="margin:6px 0 0">Enter gross pay and either hours or miles. Uses the 12.5 mph basis.</p></details></div>' +
      (rsid === "ca" ? '<div class="field"><label for="resetHours">Reset break minimum</label><select id="resetHours" name="resetHours"><option value="32"' + (Number(s.resetHours) !== 36 ? " selected" : "") + '>32 h (DRPR freight)</option><option value="36"' + (Number(s.resetHours) === 36 ? " selected" : "") + '>36 h</option></select></div>' : '') +
      field("callLeadMinutes", "Default call window (minutes, optional)", '<input type="number" step="5" min="0" max="720" inputmode="numeric" id="callLeadMinutes" name="callLeadMinutes" value="' + v("callLeadMinutes") + '" placeholder="e.g. 120">', "Default Kaplan call window. 90 min AFHT, 120 min Home Terminal.") +
      '<div class="field full"><label class="check"><input type="checkbox" id="courtesyCallSetting" name="courtesyCall"' + (s.courtesyCall ? " checked" : "") + "> Default 30-min courtesy call</label></div>" +
      '<div class="field full"><h3>Alert toggles</h3>' +
      '<label class="check"><input type="checkbox" name="alertDrpr"' + (s.alertDrpr !== false ? " checked" : "") + "> DRPR duty, rest, and hours alerts</label>" +
      '<label class="check"><input type="checkbox" name="alertMiles"' + (s.alertMiles !== false ? " checked" : "") + "> 48-hour mileage alerts (1,075 / 2,150 / 3,225)</label>" +
      '<label class="check"><input type="checkbox" name="alertStatements"' + (s.alertStatements !== false ? " checked" : "") + "> Statement Calendar and grievance deadline alerts</label></div>" +
      '</div>' + craSettingsFields(s) +
      '<div class="actions"><button class="btn" type="submit">Save settings</button></div></form>' +

      '<div class="card"><h2>Backup &amp; restore</h2><p class="small muted">Your Time Book is saved automatically in this browser on this device. Nothing is uploaded. Clearing browser data removes it, so download a backup now and then.</p>' +
      '<div class="actions"><button class="btn secondary" data-action="backup">Download JSON backup</button>' +
      '<label class="btn secondary">Restore backup<input type="file" id="restore" accept="application/json,.json" hidden></label>' +
      '<button class="btn secondary" data-action="csv">Export CSV</button></div>' +
      '<p class="small muted">' + state.trips.length + ' trip' + (state.trips.length === 1 ? "" : "s") + ' saved.</p></div>' +

      '<div class="card"><h2>Example trips &amp; data</h2><div class="actions">' +
      '<button class="btn secondary" data-action="demo">Load example trips</button>' +
      (state.trips.some(function (t) { return t.demo; }) ? '<button class="btn secondary" data-action="demo-clear">Remove example trips</button>' : '') +
      '<button class="btn danger" data-action="wipe">Delete all trips</button></div>' +
      '<p class="small muted">Example trips are fictional and labelled; remove them any time.</p></div>' +
      '<div class="card" id="disclaimer-privacy"><h2>Disclaimer &amp; Privacy</h2>' +
      '<p class="small" style="margin-top:0">Published by Ironwell Works. Reference tool only — always verify with your railroad\'s official rules, bulletins, and collective agreement. Privacy: trip logs stay on your device. Over-10 reports and feedback are sent only if you choose to submit them.</p>' +
      '<p class="small" style="margin-bottom:0"><a href="privacy.html" target="_blank" rel="noopener">Read the full Privacy Policy</a></p></div>' +
      disclaimer();
  }

  function supportCard() {
    return '<div class="card" id="support-card"><h2>Support TrackClock</h2>' +
      '<p class="small" style="margin-top:0">TrackClock is <b>100% free</b>, with no paywalls and no locked features. If it helps you, an optional tip helps Ironwell Works build more free tools for crews.</p>' +
      '<div class="actions"><a class="btn amber" id="tip-link" href="https://donate.stripe.com/bJefZi4IG90W1w39c08AE00" target="_blank" rel="noopener noreferrer">Leave an optional tip ♥</a></div>' +
      '<p class="small muted" style="margin-bottom:0">Opens Stripe in a new tab. Tips are pay-what-you-want in CAD. Tipping is never required.</p></div>';
  }

  function privacyNote() {
    var line = A && A.FOOTER_LINE ? A.FOOTER_LINE : "Created by Ironwell Works · © 2026 Ironwell Works. All rights reserved.";
    return '<p class="disclaimer privacy-note">' + esc(line) + '<br>Reference tool only — always verify with your railroad\'s official rules, bulletins, and collective agreement. Privacy: trip logs stay on your device. Over-10 reports and feedback are sent only if you choose to submit them.</p>';
  }

  function feedbackRulebookName() {
    var id = E.RULESETS[state.settings.ruleset] ? state.settings.ruleset : "ca";
    var name = (E.RULESETS[id] && E.RULESETS[id].label) || "Canada — Transport Canada Duty & Rest Period Rules";
    if (id === "custom" && state.settings.customCountry) name += " · " + state.settings.customCountry;
    return name;
  }
  function feedbackContext() {
    return F ? F.contextFrom({ rulebook: feedbackRulebookName() }) : { rulebook: feedbackRulebookName(), appVersion: "", appDate: "" };
  }
  function feedbackFooter() {
    var mail = A ? A.helpMailto("") : "mailto:contact.ironwellworks@gmail.com?subject=" + encodeURIComponent("[TrackClock] Technical Difficulty / Help");
    return '<p class="feedback-cta no-print"><button type="button" class="feedback-link" data-action="feedback-open">We\'d love to hear your feedback</button>' +
      '<a class="feedback-link" id="footer-help" href="' + esc(mail) + '">Help / Report a Technical Difficulty</a>' +
      '<button type="button" class="feedback-link" data-view="help">Share &amp; Install</button></p>';
  }
  function feedbackCard() {
    return '<div class="card" id="feedback-card"><h2>We\'d love to hear your feedback</h2>' +
      '<p class="small" style="margin-top:0">Share a feature idea, a missing rule, or a bug. Your trip logs stay on this device — only the note you send is shared.</p>' +
      '<div class="actions" style="margin-top:0"><button type="button" class="btn amber" data-action="feedback-open">We\'d love to hear your feedback</button></div></div>';
  }

  function disclaimer() {
    var line = A && A.FOOTER_LINE ? A.FOOTER_LINE : "Created by Ironwell Works · © 2026 Ironwell Works. All rights reserved.";
    return '<p class="disclaimer">' + esc(line) + '<br>TrackClock is an unofficial personal notebook and estimator for rail crews worldwide. It is not affiliated with or endorsed by any railway, regulator or union, and it is not an official timeslip, crew system or clearance to work. Rulebooks are reference presets — always check the official rules, your collective agreement and company system.</p>';
  }

  // ---------- demo ----------
  function demoTrips() {
    var base = nowZ();
    function day(off) {
      if (TZ) return TZ.wallString(TZ.fromParts(base.getFullYear(), base.getMonth(), base.getDate() + off, 12, 0)).slice(0, 10);
      var d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + off); return todayStr(d);
    }
    var rows = [
      { o: -9, train: "EX-101", origin: "Home", destination: "Away", on: "06:30", off: "15:10", term: "away", miles: 140 },
      { o: -8, train: "EX-102", origin: "Away", destination: "Home", on: "04:00", off: "13:20", term: "home", miles: 140, booked: 24 },
      { o: -6, train: "EX-205", origin: "Home", destination: "Away", on: "21:00", off: "06:40", term: "away", miles: 150 },
      { o: -5, train: "EX-206", origin: "Away", destination: "Home", on: "19:30", off: "05:15", term: "home", miles: 150, short: true, claim: "Short 1 h claimed" },
      { o: -3, train: "EX-310", origin: "Home", destination: "Away", on: "14:00", off: "23:45", term: "away", miles: 135 },
      { o: -2, train: "EX-311", origin: "Away", destination: "Home", on: "12:30", off: "22:10", term: "home", miles: 135, booked: 18 },
      { o: -1, train: "EX-420", origin: "Home", destination: "Away", on: "17:00", off: "02:30", term: "away", miles: 120, dh: false }
    ];
    // Only include the last trip if it has tied up by now
    return rows.map(function (r) {
      var t = E.normalizeTrip({ date: day(r.o), train: r.train, origin: r.origin, destination: r.destination, onTime: r.on, offTime: r.off, terminalType: r.term, miles: r.miles, bookedRest: r.booked, shortClaim: r.short, wageClaim: r.claim, notes: "Example trip" });
      t.demo = true; return t;
    }).filter(function (t) { return R.parseLocal(t.offDuty) <= new Date(); });
  }

  // ---------- CRA Meals (TL2) ----------
  function craBookRows() {
    return E.craAbsencesFromBook(state.trips, state.settings, {
      craManualTrips: state.craManualTrips,
      craOverrides: state.craOverrides
    });
  }
  function craDisclaimer() {
    return '<p class="cra-disclaimer">Estimator based on CRA Simplified Method (Form TL2) guidelines for convenience — verify with your tax preparer or CRA before filing.</p>';
  }
  function craSettingsFields(s) {
    var vis = s.craMealsVisible || "auto";
    return '<h3>CRA meals (TL2)</h3><div class="grid">' +
      '<div class="field full"><label for="craMealsVisible">Show CRA Meals (TL2)</label><select id="craMealsVisible" name="craMealsVisible">' +
        '<option value="auto"' + (vis === "auto" ? " selected" : "") + '>Auto (on for Canada)</option>' +
        '<option value="on"' + (vis === "on" ? " selected" : "") + '>Always show</option>' +
        '<option value="off"' + (vis === "off" ? " selected" : "") + '>Hide</option></select>' +
        '<span class="hint">Canadian crews see this by default. Anyone can turn it on or hide it. Meal claims stay on this device.</span></div>' +
      field("craMealRate", "Simplified meal rate ($ CAD)", '<input type="number" step="0.01" min="0" inputmode="decimal" id="craMealRate" name="craMealRate" value="' + esc(s.craMealRate == null ? 23 : s.craMealRate) + '">', "CRA T4044 simplified method. Default $23 per meal, including sales tax.") +
      field("craDeductionPct", "Deduction percent", '<input type="number" step="1" min="0" max="100" inputmode="decimal" id="craDeductionPct" name="craDeductionPct" value="' + esc(s.craDeductionPct == null ? 50 : s.craDeductionPct) + '">', "Railway and standard transport employees: 50%. Change this if CRA updates the rate.") +
      field("craReimbursement", "Non-taxable meal allowance / reimbursement ($)", '<input type="number" step="0.01" min="0" inputmode="decimal" id="craReimbursement" name="craReimbursement" value="' + esc(s.craReimbursement == null ? "" : s.craReimbursement) + '" placeholder="0.00">', "Optional. Subtracted from the yearly gross claim before the deduction percent.", true) +
      '</div>';
  }
  function craYearOptions(rows, selected) {
    var years = E.craYears(rows);
    var nowY = String(nowZ().getFullYear());
    if (years.indexOf(nowY) < 0) years.unshift(nowY);
    var html = '<option value="all"' + (selected === "all" ? " selected" : "") + '>All years</option>';
    years.forEach(function (y) {
      html += '<option value="' + esc(y) + '"' + (selected === y ? " selected" : "") + '>' + esc(y) + '</option>';
    });
    return html;
  }
  function craHoursText(h) {
    if (h == null || isNaN(h)) return "—";
    return E.formatHours(h, { withDecimal: true });
  }
  function craBlankDraft() {
    return { onDate: todayStr(), onTime: "", offDate: "", offTime: "", afht: "", mealsOverride: "", notes: "" };
  }
  function craReturnText(row) {
    if (!row.offTime) return "…";
    if (row.offDate && row.onDate && row.offDate !== row.onDate) return row.offDate.slice(5) + " " + row.offTime;
    return row.offTime;
  }
  function craEditForm(row) {
    var d = craUi.draft || row;
    return '<form id="cra-edit-form" class="cra-edit" autocomplete="off" data-cra-id="' + esc(row.id) + '">' +
      '<div class="grid">' +
      field("craOnDate", "Home on-duty date", '<input type="date" id="craOnDate" name="onDate" value="' + esc(d.onDate || "") + '">') +
      field("craOnTime", "Home on-duty time", timeInput("craOnTime", d.onTime || "", "06:00")) +
      field("craOffDate", "Home return date", '<input type="date" id="craOffDate" name="offDate" value="' + esc(d.offDate || "") + '">') +
      field("craOffTime", "Home return off-duty", timeInput("craOffTime", d.offTime || "", "16:00")) +
      field("craAfht", "AFHT / destination", '<input type="text" id="craAfht" name="afht" value="' + esc(d.afht || "") + '">', "", true) +
      field("craMeals", "Meals override (optional)", '<input type="number" min="0" step="1" inputmode="numeric" id="craMeals" name="meals" value="' + esc(d.mealsOverride == null ? "" : d.mealsOverride) + '" placeholder="Auto">') +
      field("craNotes", "Notes", '<input type="text" id="craNotes" name="notes" value="' + esc(d.notes || "") + '">', "", true) +
      '<div class="field full"><label class="check"><input type="checkbox" name="exclude"' + (d.exclude ? " checked" : "") + '> Exclude from claim</label></div>' +
      '</div><div class="actions"><button class="btn small" type="submit">Save trip claim</button>' +
      '<button class="btn secondary small" type="button" data-action="cra-edit-cancel">Cancel</button>' +
      (row.manual ? '<button class="btn danger small" type="button" data-action="cra-manual-delete" data-id="' + esc(row.manualId) + '">Delete manual trip</button>' :
        '<button class="btn secondary small" type="button" data-action="cra-override-clear" data-id="' + esc(row.id) + '">Reset to Time Book</button>') +
      '</div></form>';
  }
  function craTripCard(row) {
    var flags = [];
    if (row.demo) flags.push("Example");
    if (row.manual) flags.push("Manual");
    if (row.open) flags.push("Still away / not returned");
    if (row.unpaired) flags.push("Return logged without outbound");
    if (row.overridden) flags.push("Edited");
    if (row.mealsOverride != null) flags.push("Meals override");
    if (row.exclude) flags.push("Excluded");
    var h = '<div class="cra-trip' + (row.open ? " open" : "") + (row.exclude ? " excluded" : "") + '">' +
      '<div class="r1"><span>' + esc(row.onDate) + ' · ' + esc(row.afht) + '</span><span class="mono">' + (row.open ? "open" : row.meals + " meal" + (row.meals === 1 ? "" : "s")) + '</span></div>' +
      '<div class="r2"><span>Home on-duty <span class="mono">' + esc(row.onTime) + '</span></span>' +
      '<span>Return off-duty <span class="mono">' + esc(craReturnText(row)) + '</span></span>' +
      '<span>' + craHoursText(row.hoursAway) + '</span>' +
      (row.open ? "" : '<span>Gross ' + money(row.gross) + '</span><span>Est. ' + money(row.deductible) + '</span>') +
      '</div>' +
      (flags.length ? '<div class="flags">' + esc(flags.join(" · ")) + '</div>' : '') +
      (row.notes ? '<div class="small muted">' + esc(row.notes) + '</div>' : '') +
      '<div class="card-actions no-print"><button type="button" class="btn small secondary" data-action="cra-edit" data-id="' + esc(row.id) + '">Edit claim</button></div>' +
      '</div>';
    return h;
  }
  function renderCra() {
    if (!E.craMealsVisible(state.settings)) {
      return '<div class="card empty">CRA Meals (TL2) is hidden. Turn it on in Settings → CRA meals.</div>' + disclaimer();
    }
    var rows = craBookRows();
    var years = E.craYears(rows);
    var thisYear = String(nowZ().getFullYear());
    if (!craUi.year) craUi.year = years.indexOf(thisYear) >= 0 || !years.length ? thisYear : years[0];
    var sum = E.craSummary(rows, craUi.year, state.settings);
    var yearRows = E.craFilterYear(rows, craUi.year);
    var rrName = (state.settings.railroad || "").trim();
    var h = '<div class="print-head">TrackClock CRA TL2 Simplified Method · ' + (craUi.year === "all" ? "All years" : craUi.year) +
      (rrName ? " · " + esc(rrName) : "") + (state.settings.homeTerminal ? " · Home terminal " + esc(state.settings.homeTerminal) : "") + '</div>';
    h += '<div class="card"><h2>CRA Meals (TL2)</h2>' +
      '<p class="small muted" style="margin-top:0">Simplified method for railway and transport crews: $' + Number(sum.mealRate).toFixed(2) +
      ' per meal, 1 meal after every 4 hours away, max 3 meals per 24 hours from home-terminal on-duty. Estimated deduction ' +
      sum.deductionPct + '%.</p>' +
      '<div class="toolbar no-print"><label class="lbl" for="craYear">Tax year</label><select id="craYear" aria-label="Tax year">' +
      craYearOptions(rows, craUi.year) + '</select></div>' +
      '<div class="cra-kpis">' +
        '<div class="hw-cell"><div class="k">Eligible trips</div><div class="v mono">' + sum.trips + '</div></div>' +
        '<div class="hw-cell"><div class="k">Hours away</div><div class="v mono">' + (sum.hoursAway ? sum.hoursAway.toFixed(1) : "0") + '</div></div>' +
        '<div class="hw-cell"><div class="k">Eligible meals</div><div class="v mono">' + sum.meals + '</div></div>' +
        '<div class="hw-cell"><div class="k">Gross claim</div><div class="v mono">' + money(sum.gross) + '</div></div>' +
        '<div class="hw-cell"><div class="k">Est. deductible</div><div class="v mono">' + money(sum.deductible) + '</div><div class="s">' + sum.deductionPct + '% of claim</div></div>' +
      '</div>' +
      (sum.reimbursement ? '<p class="cra-note">Non-taxable reimbursement ' + money(sum.reimbursement) + ' subtracted before the deduction percent.</p>' : '') +
      '<p class="cra-note">Hours away run from on-duty at the home terminal to off-duty when you get back. Rest at the AFHT counts as time away. Round trips are built from your Time Book so you do not enter them twice.</p>' +
      '<div class="actions no-print" style="margin-top:10px">' +
        '<button class="btn secondary small" data-action="cra-csv"' + (sum.trips ? "" : " disabled") + '>Export CSV</button>' +
        '<button class="btn secondary small" data-action="print">Print TL2 summary</button>' +
        '<button class="btn small" data-action="cra-add">＋ Manual trip</button>' +
      '</div></div>';

    if (craUi.adding) {
      var d = craUi.draft || craBlankDraft();
      h += '<form id="cra-manual-form" class="card" autocomplete="off"><h2>Add manual round trip</h2>' +
        '<p class="small muted">Punch home on-duty, home return off-duty, and the AFHT. Use this if a trip is missing from the Time Book.</p><div class="grid">' +
        field("craManOnDate", "Home on-duty date", '<input type="date" id="craManOnDate" name="onDate" value="' + esc(d.onDate) + '">') +
        field("craManOnTime", "Home on-duty time", timeInput("craManOnTime", d.onTime, "06:00")) +
        field("craManOffDate", "Home return date", '<input type="date" id="craManOffDate" name="offDate" value="' + esc(d.offDate) + '">') +
        field("craManOffTime", "Home return off-duty", timeInput("craManOffTime", d.offTime, "16:00")) +
        field("craManAfht", "AFHT / destination", '<input type="text" id="craManAfht" name="afht" value="' + esc(d.afht) + '" placeholder="e.g. away terminal">', "", true) +
        field("craManMeals", "Meals override (optional)", '<input type="number" min="0" step="1" id="craManMeals" name="meals" value="' + esc(d.mealsOverride) + '" placeholder="Auto">') +
        field("craManNotes", "Notes", '<input type="text" id="craManNotes" name="notes" value="' + esc(d.notes) + '">', "", true) +
        '</div><div class="actions"><button class="btn" type="submit">Save manual trip</button>' +
        '<button class="btn secondary" type="button" data-action="cra-add-cancel">Cancel</button></div></form>';
    }

    h += '<div class="card"><h2>Annual summary by AFHT</h2>';
    if (!sum.destinations.length) {
      h += '<p class="empty" style="padding:12px 0">No eligible round trips for this year yet. Log an outbound trip that ties up at an AFHT and the return that ties up at home, or add a manual trip.</p>';
    } else {
      h += '<div class="cra-table-wrap table-wrap"><table class="cra-table"><thead><tr><th>AFHT / Destination</th><th class="n">Trips</th><th class="n">Hours away</th><th class="n">Meals</th><th class="n">Gross</th><th class="n">Est. deduction</th></tr></thead><tbody>';
      sum.destinations.forEach(function (g) {
        h += '<tr data-action="cra-expand" data-afht="' + esc(g.afht) + '"><td>' + esc(g.afht) + '</td><td class="n">' + g.trips + '</td><td class="n">' + g.hoursAway.toFixed(2) +
          '</td><td class="n">' + g.meals + '</td><td class="n">' + money(g.gross) + '</td><td class="n">' + money(g.deductible) + '</td></tr>';
      });
      h += '<tr><td><b>Total</b></td><td class="n"><b>' + sum.trips + '</b></td><td class="n"><b>' + sum.hoursAway.toFixed(2) + '</b></td><td class="n"><b>' + sum.meals +
        '</b></td><td class="n"><b>' + money(sum.gross) + '</b></td><td class="n"><b>' + money(sum.deductible) + '</b></td></tr></tbody></table></div>';
      sum.destinations.forEach(function (g) {
        var open = !!craUi.expanded[g.afht];
        h += '<div class="cra-afht"><div class="cra-afht-head" data-action="cra-expand" data-afht="' + esc(g.afht) + '"><div><h3>' + esc(g.afht) + '</h3>' +
          '<div class="small muted">' + g.trips + ' trip' + (g.trips === 1 ? "" : "s") + ' · ' + g.meals + ' meals</div></div>' +
          '<div class="tot">' + money(g.gross) + '<br>' + money(g.deductible) + ' deductible<br><span class="no-print">' + (open ? "Hide trips" : "Show trips") + '</span></div></div>';
        if (open) h += '<div class="cra-cards">' + g.rows.map(craTripCard).join("") + '</div>' +
          '<div class="cra-table-wrap"><table class="cra-table"><thead><tr><th>Date</th><th>On duty</th><th>Return off</th><th class="n">Hours</th><th class="n">Meals</th><th class="n">Claim</th><th>Notes</th></tr></thead><tbody>' +
          g.rows.map(function (r) {
            return '<tr><td class="mono">' + esc(r.onDate) + '</td><td class="mono">' + esc(r.onTime) + '</td><td class="mono">' + esc(r.offDate + " " + r.offTime) +
              '</td><td class="n">' + (r.hoursAway == null ? "" : r.hoursAway.toFixed(2)) + '</td><td class="n">' + r.meals + '</td><td class="n">' + money(r.gross) +
              '</td><td>' + esc(r.notes || "") + '</td></tr>';
          }).join("") + '</tbody></table></div>';
        h += '</div>';
      });
    }
    h += '</div>';

    if (craUi.editId) {
      var editing = yearRows.filter(function (r) { return r.id === craUi.editId; })[0] || rows.filter(function (r) { return r.id === craUi.editId; })[0];
      if (editing) h += '<div class="card no-print"><h2>Edit trip claim</h2><p class="small muted" style="margin-top:0">' + esc(editing.onDate) + ' · ' + esc(editing.afht) + '</p>' + craEditForm(editing) + '</div>';
    }

    h += '<div class="card"><h2>Per-trip breakdown</h2>';
    if (!yearRows.length) h += '<p class="empty" style="padding:12px 0">No CRA trips in this year.</p>';
    else {
      h += '<div class="cra-table-wrap table-wrap"><table class="cra-table"><thead><tr><th>Date</th><th>AFHT</th><th>Home on-duty</th><th>Home return</th><th class="n">Elapsed</th><th class="n">Meals</th><th class="n">Claim</th><th>Notes</th><th class="no-print">Edit</th></tr></thead><tbody>';
      yearRows.forEach(function (r) {
        h += '<tr class="' + (r.open ? "open" : "") + '"><td class="mono">' + esc(r.onDate) + '</td><td>' + esc(r.afht) + '</td><td class="mono">' + esc(r.onTime) +
          '</td><td class="mono">' + (r.offDuty ? esc((r.offDate || "") + " " + r.offTime) : "still away") + '</td><td class="n">' + (r.hoursAway == null ? "" : r.hoursAway.toFixed(2)) +
          '</td><td class="n">' + (r.open ? "—" : r.meals) + '</td><td class="n">' + (r.open ? "—" : money(r.gross)) + '</td><td>' + esc([r.notes, r.manual ? "Manual" : "", r.overridden ? "Edited" : "", r.mealsOverride != null ? "Meals override" : "", r.exclude ? "Excluded" : ""].filter(Boolean).join(" · ")) +
          '</td><td class="no-print"><button type="button" class="btn small secondary" data-action="cra-edit" data-id="' + esc(r.id) + '">Edit</button></td></tr>';
      });
      h += '</tbody></table></div><div class="cra-cards">' + yearRows.map(craTripCard).join("") + '</div>';
    }
    h += '</div>' + craDisclaimer() + disclaimer();
    return h;
  }
  function paintCraNav() {
    var btn = document.getElementById("nav-cra");
    var nav = document.querySelector(".bottomnav");
    var show = E.craMealsVisible(state.settings);
    if (btn) btn.hidden = true;
    if (nav) nav.classList.add("nav-6");
    if (!show && view === "cra") view = "utility";
  }
  function craFormValue(form, ids) {
    for (var i = 0; i < ids.length; i++) {
      var el = form.querySelector("#" + ids[i]) || form.querySelector('[name="' + ids[i] + '"]');
      if (el) return el.value;
    }
    return "";
  }
  function readCraForm(form) {
    var onTime = craFormValue(form, ["craOnTime", "craManOnTime", "onTime"]);
    var offTime = craFormValue(form, ["craOffTime", "craManOffTime", "offTime"]);
    var meals = craFormValue(form, ["craMeals", "craManMeals", "meals"]);
    var excludeEl = form.querySelector('[name="exclude"]');
    var o = {
      onDate: craFormValue(form, ["craOnDate", "craManOnDate", "onDate"]),
      onTime: normalizeTime(onTime) || onTime,
      offDate: craFormValue(form, ["craOffDate", "craManOffDate", "offDate"]),
      offTime: normalizeTime(offTime) || offTime,
      afht: String(craFormValue(form, ["craAfht", "craManAfht", "afht"]) || "").trim(),
      mealsOverride: meals,
      notes: String(craFormValue(form, ["craNotes", "craManNotes", "notes"]) || "").trim(),
      exclude: !!(excludeEl && excludeEl.checked)
    };
    if (o.mealsOverride === "" || o.mealsOverride == null) o.mealsOverride = null;
    return o;
  }

  // ---------- routing ----------
  function go(v) {
    view = v;
    if (v !== "log") { /* keep draft? */ }
    render();
    var sc = document.getElementById("app");
    if (sc) sc.scrollTop = 0;
    try { window.scrollTo(0, 0); } catch (e) {}
  }

  function render() {
    var app = $("#app");
    var banner = $("#install-banner");
    if (banner && banner.parentNode) banner.parentNode.removeChild(banner);
    applyZone();
    E.setRules(rules());
    paintCraNav();
    var html = view === "welcome" ? renderWelcome() : view === "now" ? renderNow() : view === "log" ? renderLog() : view === "book" ? renderBook() : view === "cra" ? renderCra() : view === "rules" ? renderRules() : view === "updates" ? renderUpdates() : view === "statements" ? renderStatements() : view === "alerts" ? renderAlerts() : view === "library" ? renderLibrary() : view === "utility" ? renderUtility() : view === "help" ? renderHelp() : renderSettings();
    app.innerHTML = html + feedbackFooter();
    if (banner) app.insertBefore(banner, app.firstChild);
    $all(".bottomnav button").forEach(function (b) { b.classList.toggle("active", b.dataset.view === view || (view === "statements" && b.dataset.view === "utility")); });
    if (view === "log") { updatePreview(); paintCrewSuggest(); }
    paintInstall();
    paintAlertsBadge();
    tickClock();
  }

  function tickClock() {
    var d = nowZ();
    var badge = $("#rules-badge");
    if (badge) badge.innerHTML = rulesetBadge();
    var days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    $("#clock").innerHTML = days[d.getDay()] + " " + d.getDate() + "<br>" + timeStr(d) + " " + esc(zoneAbbr(d));
  }

  // ---------- events ----------
  document.addEventListener("click", function (ev) {
    if (ev.target.id === "install-modal") { closeInstallModal(); return; }
    if (ev.target.id === "feedback-modal") { closeFeedbackModal(); return; }
    if (ev.target.id === "over10-modal") { return; }
    var nav = ev.target.closest("[data-view]");
    if (nav) {
      var v = nav.dataset.view;
      if (v === "log" && view !== "log") {
        var op = openTrip();
        if (op && !editingId) { editingId = op.id; draft = Object.assign({}, op); toast("Finishing your open trip — add the tie-up time"); }
        else if (!editingId) draft = null;
      }
      go(v); return;
    }
    var term = ev.target.closest("[data-term]");
    if (term) {
      $("#terminalType").value = term.dataset.term;
      $all("#term-seg button").forEach(function (b) { b.classList.toggle("on", b === term); });
      $all(".away-only").forEach(function (el) { el.hidden = term.dataset.term !== "away"; });
      draft = readForm($("#trip-form"));
      updatePreview(); return;
    }
    var eb = ev.target.closest("[data-edit-btn]");
    if (eb) {
      ev.stopPropagation();
      var te = state.trips.filter(function (x) { return x.id === eb.dataset.editBtn; })[0];
      pendingDelete = null;
      if (te) { editingId = te.id; draft = Object.assign({}, te, { nextDay: te.overnight && te.offTime >= te.onTime }); go("log"); }
      return;
    }
    var db = ev.target.closest("[data-del-btn]");
    if (db) { ev.stopPropagation(); pendingDelete = { id: db.dataset.delBtn, where: "card" }; render(); return; }
    var dc = ev.target.closest("[data-del-confirm]");
    if (dc) {
      ev.stopPropagation();
      var did = dc.dataset.delConfirm;
      state.trips = state.trips.filter(function (x) { return x.id !== did; });
      if (editingId === did) { editingId = null; draft = null; }
      pendingDelete = null;
      save(); toast("Trip deleted"); render(); return;
    }
    if (ev.target.closest("[data-del-cancel]")) { ev.stopPropagation(); pendingDelete = null; render(); return; }
    if (ev.target.closest(".over10-loss") || (ev.target.closest("a") && ev.target.closest(".over10-log, .tcard"))) return;
    var act = ev.target.closest("[data-action]");
    if (!act) {
      var edit = ev.target.closest("[data-edit]");
      if (edit) {
        var t = state.trips.filter(function (x) { return x.id === edit.dataset.edit; })[0];
        if (t) { editingId = t.id; draft = Object.assign({}, t, { nextDay: t.overnight && t.offTime >= t.onTime }); go("log"); }
      }
      return;
    }
    var a = act.dataset.action;
    if (a === "install-dismiss") {
      try { localStorage.setItem(I.DISMISS_KEY, "1"); } catch (e) {}
      paintInstall();
      return;
    }
    if (a === "install-open") { openInstallModal(); return; }
    if (a === "install-close") { closeInstallModal(); return; }
    if (a === "install-go") { runInstallPrompt(); return; }
    if (a === "feedback-open") { openFeedbackModal(); return; }
    if (a === "feedback-close") { closeFeedbackModal(); return; }
    if (a === "feedback-copy") { copyFeedback(); return; }
    if (a === "feedback-github") { openFeedbackIssue(); return; }
    if (a === "copy-feedback-email") { copyFeedbackEmail(); return; }
    if (a === "updates-feedback-send") { sendUpdatesFeedback(ev); return; }
    if (a === "share-copy") { copyShareLink(); return; }
    if (a === "share-native") { shareTrackClock(); return; }
    if (a === "miles-off-from-book") { saveMilesOff(A ? A.tripMilesTotal(state.trips) : 0); return; }
    if (a === "miles-off-reset") { saveMilesOff(0); return; }
    if (a === "miles-calc-add") { applyMilesCalc("add"); return; }
    if (a === "miles-calc-subtract") { applyMilesCalc("subtract"); return; }
    if (a === "miles-calc-add-trip") { applyMilesCalc("add", act.dataset.miles); return; }
    if (a === "call-preset") {
      readCallCalcForm();
      callCalcUi.callMinutes = String(act.dataset.minutes || "120");
      render();
      return;
    }
    if (a === "call-rest-preset") {
      readCallCalcForm();
      callCalcUi.restHours = String(act.dataset.hours || "12");
      callCalcUi.restMins = "0";
      render();
      return;
    }
    if (a === "call-terminal") {
      readCallCalcForm();
      callCalcUi.terminal = act.dataset.term === "away" ? "away" : "home";
      if (!state.settings.callLeadMinutes) callCalcUi.callMinutes = String(A ? A.suggestedCallMinutes(callCalcUi.terminal) : (callCalcUi.terminal === "away" ? 90 : 120));
      render();
      return;
    }
    if (a === "call-use-last") {
      if (!lastClosedTrip()) { toast("No logged trip to pull yet."); return; }
      seedCallCalc(true);
      render();
      toast("Filled from the last logged trip");
      return;
    }
    if (a === "call-use-now") {
      readCallCalcForm();
      var now = nowZ();
      callCalcUi.tieDate = todayStr(now);
      callCalcUi.tieTime = timeStr(now);
      render();
      return;
    }
    if (a === "check-for-updates") { runUpdateCheck(false); return; }
    if (a === "force-refresh-app") { runUpdateCheck(true); return; }
    if (a === "statement-month") {
      persistStatementDraft();
      ensureStatementMonth();
      var shifted = S.shiftMonth(statementUi.year, statementUi.month, Number(act.dataset.delta) || 0);
      statementUi.year = shifted.year;
      statementUi.month = shifted.month;
      render();
      return;
    }
    if (a === "statement-day") {
      persistStatementDraft();
      statementUi.selected = act.dataset.date || statementToday();
      statementUi.draft = null;
      statementUi.editingId = "";
      statementUi.packet = "";
      if (view !== "statements" && view !== "utility") go("statements");
      else render();
      return;
    }
    if (a === "statement-new") { startStatement(act.dataset.date, act.dataset.type); return; }
    if (a === "statement-open") { openStatement(act.dataset.id); return; }
    if (a === "statement-cancel") {
      statementUi.draft = null;
      statementUi.editingId = "";
      statementUi.packet = "";
      go("statements");
      return;
    }
    if (a === "statement-copy") {
      persistStatementDraft();
      var packet = S.evidenceSummary(statementUi.draft || {});
      statementUi.packet = packet;
      copyTextValue(packet, function () { toast("Evidence summary copied"); render(); }, function () { toast("Could not copy automatically. The packet is shown below."); render(); });
      return;
    }
    if (a === "statement-print") {
      persistStatementDraft();
      statementUi.packet = S.evidenceSummary(statementUi.draft || {});
      render();
      window.print();
      return;
    }
    if (a === "statement-delete") {
      if (!statementUi.editingId) return;
      if (!confirm("Delete this statement and its local attachments from this device?")) return;
      var doomed = S.findStatement(state.statements, statementUi.editingId);
      (doomed && doomed.attachments || []).forEach(function (file) { idbDelete(file.id).catch(function () {}); });
      state.statements = S.removeStatement(state.statements, statementUi.editingId);
      statementUi.draft = null;
      statementUi.editingId = "";
      statementUi.packet = "";
      save();
      toast("Statement deleted");
      go("statements");
      return;
    }
    if (a === "statement-pull-trip") {
      persistStatementDraft();
      var trip = state.trips.filter(function (t) { return t.id === act.dataset.id; })[0];
      if (!trip || !statementUi.draft) { toast("That trip is no longer in the Time Book."); return; }
      statementUi.draft = S.applyTripFacts(statementUi.draft, trip, E.dutyHours(trip));
      toast("Pulled train and shift facts from the logged trip");
      render();
      return;
    }
    if (a === "statement-open-library") {
      persistStatementDraft();
      go("library");
      return;
    }
    if (a === "statement-file-open") {
      idbGet(act.dataset.id).then(function (row) {
        if (!row || !row.dataUrl) { toast("That file is no longer on this device."); return; }
        var w = window.open();
        if (w) w.document.write('<iframe src="' + row.dataUrl + '" style="border:0;width:100%;height:100%"></iframe>');
        else toast("Allow pop-ups to open the saved file.");
      }).catch(function () { toast("Could not open that local file."); });
      return;
    }
    if (a === "statement-file-remove") {
      persistStatementDraft();
      if (!statementUi.draft) return;
      var fileId = act.dataset.id;
      statementUi.draft.attachments = (statementUi.draft.attachments || []).filter(function (f) { return f.id !== fileId; });
      idbDelete(fileId).catch(function () {});
      if (statementUi.editingId) {
        state.statements = S.upsertStatement(state.statements, statementUi.draft);
        save();
      }
      render();
      return;
    }
    if (a === "over10-refresh") { refreshOver10Status(true); return; }
    if (a === "over10-submit") { submitOver10(); return; }
    if (a === "over10-edit") { editOver10Times(); return; }
    if (a === "over10-close") { closeOver10Modal(); return; }
    if (a === "over10-open-ct") { window.open(O ? O.OPEN_URL : "https://cleartrack.apps.grok.bot/", "_blank", "noopener"); return; }
    if (a === "over10-review") { openOver10Modal(act.dataset.trip); return; }
    if (a === "stub-fill") {
      syncAllHm(document);
      var g = (document.getElementById("stubGross") || {}).value;
      var hh = (document.getElementById("stubHours") || {}).value;
      var mm = (document.getElementById("stubMiles") || {}).value;
      var rr = E.ratesFromStub(g, hh, mm);
      var msg = document.getElementById("stub-msg");
      if (!rr) { if (msg) msg.textContent = "Enter gross pay and either hours worked or miles paid."; return; }
      setRateFields(rr);
      if (msg) msg.textContent = "Rates filled: $" + rr.hourly.toFixed(2) + "/hr · $" + rr.day.toFixed(2) + " per 100 mi · $" + rr.mile.toFixed(4) + "/mi. Tap Save settings to keep them.";
      return;
    }
    if (a === "crew-add" || a === "crew-remove") {
      var cform = $("#trip-form"); if (!cform) return;
      draft = readForm(cform);
      var crows = (draft.crew || []).slice();
      if (a === "crew-add") crows.push({ role: "", name: "" });
      else {
        crows.splice(Number(act.dataset.crewRemove), 1);
        if (!crows.length) crows = [{ role: "", name: "" }];
      }
      draft.crew = crows;
      var crewTop = document.getElementById("app").scrollTop;
      render();
      document.getElementById("app").scrollTop = crewTop;
      return;
    }
    if (a === "crew-fill") {
      var name = act.getAttribute("data-name") || "";
      var inputs = $all('#crew-rows [data-crew="name"]');
      var target = crewFocus && crewFocus.isConnected && !crewFocus.value.trim() ? crewFocus : null;
      if (!target) target = inputs.filter(function (el) { return !el.value.trim(); })[0];
      if (target) {
        target.value = name;
        draft = readForm($("#trip-form"));
        paintCrewSuggest();
        try { target.focus(); } catch (e) {}
        return;
      }
      var fillForm = $("#trip-form");
      if (!fillForm) return;
      draft = readForm(fillForm);
      draft.crew = (draft.crew || []).concat([{ role: "", name: name }]);
      render();
      return;
    }
    if (a === "claim-add" || a === "claim-remove") {
      var form = $("#trip-form"); if (!form) return;
      draft = readForm(form);
      var rows = claimRowsFor(draft);
      if (a === "claim-add") rows.push({ type: "", hours: "", amount: "" });
      else {
        var idx = Number(act.dataset.claimRemove);
        if (rows.length <= 1) rows = [{ type: "", hours: "", amount: "" }];
        else rows.splice(idx, 1);
      }
      draft.claims = rows;
      var keepTop = document.getElementById("app").scrollTop;
      render();
      document.getElementById("app").scrollTop = keepTop;
      var newRows = $all("#claim-rows .claim-row");
      var focusRow = newRows[a === "claim-add" ? newRows.length - 1 : Math.min(Number(act.dataset.claimRemove) || 0, newRows.length - 1)];
      if (focusRow && a === "claim-add") { var fi = focusRow.querySelector('[data-claim="type"]'); if (fi) { try { fi.focus({ preventScroll: true }); } catch (e) { fi.focus(); } } }
      return;
    }
    if (a === "onduty") {
      var now = new Date();
      draft = Object.assign(blankDraft(), { onTime: timeStr(now) });
      editingId = null; go("log");
    } else if (a === "tieup") {
      var op = openTrip();
      if (op) { editingId = op.id; draft = Object.assign({}, op, { offTime: timeStr(new Date()) }); go("log"); }
    } else if (a === "cancel-form") {
      editingId = null; draft = null; go("now");
    } else if (a === "delete-trip") {
      if (editingId) { pendingDelete = { id: editingId, where: "form" }; render(); }
    } else if (a === "delete-trip-confirm") {
      if (editingId) {
        state.trips = state.trips.filter(function (x) { return x.id !== editingId; });
        save(); editingId = null; draft = null; pendingDelete = null; toast("Trip deleted"); go("book");
      }
    } else if (a === "delete-trip-cancel") {
      pendingDelete = null; render();
    } else if (a === "csv") {
      download("TrackClock-TimeBook-" + todayStr() + ".csv", E.toCSV(state.trips, state.settings), "text/csv;charset=utf-8");
      toast("CSV downloaded");
    } else if (a === "backup") {
      download("TrackClock-backup-" + todayStr() + ".json", E.makeBackup({
        trips: state.trips, settings: state.settings, crewRoster: state.crewRoster,
        craManualTrips: state.craManualTrips, craOverrides: state.craOverrides, over10Log: state.over10Log,
        statements: state.statements
      }), "application/json");
      toast("Backup downloaded");
    } else if (a === "cra-csv") {
      download("TrackClock-CRA-TL2-" + (craUi.year || todayStr()) + ".csv", E.craToCSV(craBookRows(), craUi.year || "all", state.settings), "text/csv;charset=utf-8");
      toast("CRA TL2 CSV downloaded");
    } else if (a === "cra-add") {
      craUi.adding = true; craUi.editId = null; craUi.draft = craBlankDraft(); render();
    } else if (a === "cra-add-cancel") {
      craUi.adding = false; craUi.draft = null; render();
    } else if (a === "cra-edit") {
      var er = craBookRows().filter(function (x) { return x.id === act.dataset.id; })[0];
      craUi.editId = act.dataset.id; craUi.adding = false;
      craUi.draft = er ? { onDate: er.onDate, onTime: er.onTime, offDate: er.offDate, offTime: er.offTime, afht: er.afht, mealsOverride: er.mealsOverride, notes: er.notes, exclude: er.exclude } : null;
      render();
      var editForm = document.getElementById("cra-edit-form");
      if (editForm) { try { editForm.scrollIntoView({ block: "start" }); } catch (e) { editForm.scrollIntoView(true); } }
    } else if (a === "cra-edit-cancel") {
      craUi.editId = null; craUi.draft = null; render();
    } else if (a === "cra-expand") {
      var af = act.dataset.afht;
      craUi.expanded[af] = !craUi.expanded[af];
      render();
    } else if (a === "cra-override-clear") {
      delete state.craOverrides[act.dataset.id];
      craUi.editId = null; craUi.draft = null;
      save(); toast("Claim reset to Time Book times"); render();
    } else if (a === "cra-manual-delete") {
      state.craManualTrips = state.craManualTrips.filter(function (t) { return t.id !== act.dataset.id; });
      craUi.editId = null; craUi.draft = null;
      save(); toast("Manual trip deleted"); render();
    } else if (a === "print") {
      window.print();
    } else if (a === "demo") {
      var ex = demoTrips();
      state.trips = state.trips.filter(function (t) { return !t.demo; }).concat(ex);
      save(); toast(ex.length + " example trips loaded"); go("now");
    } else if (a === "demo-clear") {
      state.trips = state.trips.filter(function (t) { return !t.demo; });
      save(); toast("Example trips removed"); render();
    } else if (a === "wipe") {
      if (confirm("Delete ALL trips from this device? Download a backup first if you want to keep them.")) {
        state.trips = []; state.craManualTrips = []; state.craOverrides = {}; state.over10Log = [];
        save(); toast("All trips deleted"); render();
      }
    }
  });

  document.addEventListener("input", function (ev) {
    if (ev.target.classList && ev.target.classList.contains("time24")) autoColon(ev.target, ev);
    if (ev.target.getAttribute && ev.target.getAttribute("data-hm-part")) syncHm(ev.target.closest("[data-hm]"));
    if (ev.target.closest("#trip-form")) { draft = readForm($("#trip-form")); updatePreview(); }
    if (ev.target.getAttribute && ev.target.getAttribute("data-crew") === "name") paintCrewSuggest();
    if (ev.target.dataset && ev.target.dataset.rate) syncRatesFrom(ev.target);
    if (ev.target.closest && ev.target.closest(".claim-row")) refreshClaimsSubtotal();
    if (ev.target.id === "search") {
      filters.q = ev.target.value;
      var pos = ev.target.selectionStart;
      render();
      var s = $("#search"); if (s) { s.focus(); try { s.setSelectionRange(pos, pos); } catch (e) {} }
    }
    if (ev.target.id === "updates-feedback-message" || ev.target.id === "updates-feedback-topic") {
      clearUpdatesFeedbackError();
      syncUpdatesFeedbackMailto();
    }
    if (ev.target.id === "milesOffCurrent") {
      milesOffDraft = ev.target.value;
      paintMilesCalcLive();
    }
    if (ev.target.id === "milesCalcAmount") milesCalcAmount = ev.target.value;
    if (ev.target.closest && ev.target.closest("#statement-form")) persistStatementDraft();
    if (ev.target.closest && ev.target.closest("#call-figure-form")) paintCallFigureLive();
  });
  document.addEventListener("change", function (ev) {
    if (ev.target.id === "updates-feedback-topic") {
      clearUpdatesFeedbackError();
      syncUpdatesFeedbackMailto();
    }
    if (ev.target.id === "courtesyCall" && ev.target.closest && ev.target.closest("#call-figure-form")) {
      paintCallFigureLive();
      return;
    }
    if (ev.target.closest && ev.target.closest("#call-figure-form")) {
      paintCallFigureLive();
      return;
    }
    if (ev.target.id === "shortOnly") { filters.shortOnly = ev.target.checked; render(); }
    if (ev.target.id === "groupMode") { state.settings.groupMode = ev.target.value; save(); render(); }
    if (ev.target.id === "craYear") { craUi.year = ev.target.value; render(); }
    if (ev.target.closest && ev.target.closest("#statement-form") && ev.target.id !== "stmtFile") {
      persistStatementDraft();
      if ((ev.target.id === "stmtEventDate" || ev.target.id === "stmtDecisionDate") && statementUi.draft && S) {
        statementUi.draft.grievanceDate = S.grievanceDeadline(statementUi.draft.decisionDate || statementUi.draft.eventDate);
        render();
      }
      return;
    }
    if (ev.target.id === "stmtFile") {
      persistStatementDraft();
      var picked = ev.target.files && ev.target.files[0];
      if (!picked || !statementUi.draft || !S) return;
      var guard = S.guardAttachment(picked, statementUi.draft.attachments || []);
      if (!guard.ok) { toast(guard.reason); ev.target.value = ""; return; }
      fileToDataUrl(picked).then(function (dataUrl) {
        var rec = {
          id: S.uid(),
          statementId: statementUi.draft.id,
          name: picked.name || "Attachment",
          type: picked.type || "",
          size: picked.size || 0,
          dataUrl: dataUrl,
          savedAt: new Date().toISOString()
        };
        return idbPut(rec).then(function () {
          statementUi.draft.attachments = (statementUi.draft.attachments || []).concat([{
            id: rec.id, name: rec.name, type: rec.type, size: rec.size, savedAt: rec.savedAt
          }]);
          if (statementUi.editingId) {
            state.statements = S.upsertStatement(state.statements, statementUi.draft);
            save();
          }
          toast("File saved locally on this device");
          render();
        });
      }).catch(function () { toast("Could not save that file on this device."); });
      return;
    }
    if (ev.target.id === "restore") {
      var file = ev.target.files && ev.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var data = E.readBackup(String(reader.result));
          var merge = state.trips.length && confirm("OK = merge with your current trips. Cancel = replace your current trips.");
          if (merge) {
            var ids = {}; state.trips.forEach(function (t) { ids[t.id] = true; });
            state.trips = state.trips.concat(data.trips.filter(function (t) { return !ids[t.id]; }));
          } else {
            if (state.trips.length && !confirm("Replace your current " + state.trips.length + " trips with the backup?")) return;
            state.trips = data.trips;
          }
          state.settings = Object.assign({}, DEFAULT_SETTINGS, state.settings, E.migrateSettings(data.settings || {}, { legacyBook: !(data.settings && data.settings.distanceUnit) }));
          if (!E.RULESETS[state.settings.ruleset]) state.settings.ruleset = "ca";
          if (merge) state.crewRoster = E.mergeRoster(data.crewRoster || [], state.crewRoster);
          else state.crewRoster = (data.crewRoster || []).slice();
          if (merge) {
            var manIds = {};
            state.craManualTrips.forEach(function (t) { manIds[t.id] = true; });
            state.craManualTrips = state.craManualTrips.concat((data.craManualTrips || []).filter(function (t) { return !manIds[t.id]; }));
            state.craOverrides = Object.assign({}, data.craOverrides || {}, state.craOverrides);
          } else {
            state.craManualTrips = (data.craManualTrips || []).slice();
            state.craOverrides = Object.assign({}, data.craOverrides || {});
          }
          if (O) {
            if (merge) {
              (data.over10Log || []).forEach(function (row) { state.over10Log = O.upsert(state.over10Log, row); });
            } else {
              state.over10Log = O.normalizeLog(data.over10Log || []);
            }
          }
          if (S) {
            var incoming = S.normalizeList(data.statements || []);
            if (merge) {
              incoming.forEach(function (row) { state.statements = S.upsertStatement(state.statements, row); });
            } else {
              state.statements = incoming;
            }
          }
          save(); toast("Restored " + data.trips.length + " trips"); go("book");
        } catch (e) { alert("Could not restore: " + e.message); }
      };
      reader.readAsText(file);
    }
  });
  document.addEventListener("submit", function (ev) {
    ev.preventDefault();
    if (ev.target.id === "feedback-form") { submitFeedback(ev.target); return; }
    if (ev.target.id === "updates-feedback-form") { sendUpdatesFeedback(ev); return; }
    if (ev.target.id === "miles-calc-form" || ev.target.id === "miles-off-form") {
      var milesField = ev.target.querySelector("#milesOffCurrent");
      saveMilesOff(milesField ? milesField.value : "");
      return;
    }
    if (ev.target.id === "call-figure-form") {
      readCallCalcForm();
      saveCallTime(callCalcUi.callMinutes, callCalcUi.courtesy);
      return;
    }
    if (ev.target.id === "over10-form") { submitOver10(); return; }
    if (ev.target.id === "statement-form") { saveStatementDraft(); return; }
    if (ev.target.id === "trip-form") saveForm(ev.target);
    if (ev.target.id === "settings-form") {
      var f = new FormData(ev.target);
      var s = state.settings;
      ["homeTerminal", "payMode", "hourlyRate", "mileRate", "tripRate", "basicDayRate", "shiftDiffAfternoon", "shiftDiffNight", "callLeadMinutes", "clearTrackInboxKey", "clearTrackDeskKey"].forEach(function (k) { s[k] = (f.get(k) || "").trim(); });
      persistDeskKey(s.clearTrackDeskKey);
      s.otAfter8 = f.get("otAfter8") === "on";
      s.shiftDiff = f.get("shiftDiff") === "on";
      s.resetHours = Number(f.get("resetHours")) === 36 ? 36 : 32;
      s.clock24 = true;
      s.craMealsVisible = ["auto", "on", "off"].indexOf(f.get("craMealsVisible")) >= 0 ? f.get("craMealsVisible") : "auto";
      s.craMealRate = (f.get("craMealRate") || "").trim();
      s.craDeductionPct = (f.get("craDeductionPct") || "").trim();
      s.craReimbursement = (f.get("craReimbursement") || "").trim();
      s.courtesyCall = f.get("courtesyCall") === "on";
      s.alertDrpr = f.get("alertDrpr") === "on";
      s.alertMiles = f.get("alertMiles") === "on";
      s.alertStatements = f.get("alertStatements") === "on";
      state.settings = E.migrateSettings(s);
      save(); toast("Settings saved"); render();
    }
    if (ev.target.id === "cra-manual-form") {
      var man = readCraForm(ev.target);
      if (!man.onDate || !validTime(man.onTime) || !validTime(man.offTime) || !man.afht) {
        toast("Enter home on-duty, return off-duty, and AFHT.");
        return;
      }
      man.id = E.uid();
      var manNorm = E.normalizeCraManualTrip(man);
      if (!manNorm.offDuty || manNorm.offDuty <= manNorm.onDuty) {
        toast("Home return must be after on-duty at the home terminal.");
        return;
      }
      state.craManualTrips.push(manNorm);
      craUi.adding = false; craUi.draft = null;
      save(); toast("Manual CRA trip saved"); render();
      return;
    }
    if (ev.target.id === "cra-edit-form") {
      var edit = readCraForm(ev.target);
      var cid = ev.target.getAttribute("data-cra-id") || "";
      if (!edit.onDate || !validTime(edit.onTime)) { toast("Enter the home on-duty date and time."); return; }
      if (edit.offTime && !validTime(edit.offTime)) { toast("Enter a valid return off-duty time."); return; }
      if (edit.offTime) {
        var probe = E.normalizeCraManualTrip(edit);
        if (!probe.offDuty || probe.offDuty <= probe.onDuty) { toast("Home return must be after on-duty at the home terminal."); return; }
      }
      if (cid.indexOf("man:") === 0) {
        var mid = cid.slice(4);
        state.craManualTrips = state.craManualTrips.map(function (t) {
          if (t.id !== mid) return t;
          return E.normalizeCraManualTrip(Object.assign({}, t, edit, { id: mid, mealsOverride: edit.mealsOverride }));
        });
      } else {
        state.craOverrides[cid] = {
          onDate: edit.onDate, onTime: edit.onTime, offDate: edit.offDate, offTime: edit.offTime,
          afht: edit.afht, meals: edit.mealsOverride, notes: edit.notes, exclude: edit.exclude
        };
      }
      craUi.editId = null; craUi.draft = null;
      save(); toast("CRA trip claim updated"); render();
      return;
    }
    if (ev.target.id === "rules-form") {
      syncAllHm(ev.target);
      var g = new FormData(ev.target);
      var st = state.settings;
      st.ruleset = E.RULESET_IDS.indexOf(g.get("ruleset")) >= 0 ? g.get("ruleset") : "ca";
      st.distanceUnit = ["auto", "mi", "km"].indexOf(g.get("distanceUnit")) >= 0 ? g.get("distanceUnit") : "auto";
      st.railroad = railroadFromForm(g);
      var typed = (g.get("timeZoneCustom") || "").trim();
      if (typed) {
        if (!TZ.isValidZone(typed)) { alert("\"" + typed + "\" is not a valid IANA time zone. Example: Europe/London"); return; }
        st.timeZone = typed;
      } else {
        st.timeZone = g.get("timeZone") || "";
      }
      ["customCountry", "customMaxDuty", "customRestHome", "customRestAway", "customCap7", "customCap28", "customCapMode", "customResetHours", "auMaxDuty", "auRestHome", "auRestAway", "nzMaxDuty", "nzRestHome", "nzRestAway"].forEach(function (k) { st[k] = (g.get(k) || "").trim(); });
      applyZone();
      save(); toast("Saved · " + rulesetBadge().replace(/<[^>]*>/g, "").replace(/&amp;/g, "&")); render();
    }
  });
  document.addEventListener("change", function (ev) {
    if (ev.target.id === "ruleset") {
      var cf = $("#custom-fields"); if (cf) cf.hidden = ev.target.value !== "custom";
      var auf = $("#au-fields"); if (auf) auf.hidden = ev.target.value !== "au";
      var nzf = $("#nz-fields"); if (nzf) nzf.hidden = ev.target.value !== "nz";
    }
    if (ev.target.id === "ruleset-quick") {
      state.settings.ruleset = E.RULESET_IDS.indexOf(ev.target.value) >= 0 ? ev.target.value : "ca";
      save(); E.setRules(rules()); toast("Rulebook · " + rules().short); render();
    }
    if (ev.target.getAttribute && ev.target.getAttribute("data-crew") === "role") {
      var row = ev.target.closest(".crew-row");
      var custom = row && row.querySelector('[data-crew="roleCustom"]');
      if (custom) {
        custom.hidden = ev.target.value !== "__other";
        if (ev.target.value === "__other") { try { custom.focus(); } catch (e) {} }
      }
    }
  });

  function railroadFromForm(g) {
    var sel = g.get("railroadSel") || "";
    if (sel === "__other") return (g.get("railroadCustom") || "").trim();
    return sel;
  }

  var savedTimer = null;
  function showSaved(id, msg) {
    var el = document.getElementById(id || "saved-rules");
    if (!el) return;
    el.textContent = msg || "✓ Saved";
    el.classList.add("show");
    clearTimeout(savedTimer);
    savedTimer = setTimeout(function () { el.classList.remove("show"); }, 2200);
  }

  function updateBadge() {
    var badge = $("#rules-badge");
    if (badge) badge.innerHTML = rulesetBadge();
  }

  /** Auto-save the country / railroad / time zone card without re-rendering (keeps focus & typed text). */
  function autosaveRules(ev) {
    var form = $("#rules-form");
    if (!form) return;
    var t = ev.target;
    var st = state.settings;
    if (t.id === "railroadSel") {
      var wrap = $("#railroad-custom-wrap");
      if (wrap) wrap.hidden = t.value !== "__other";
      if (t.value === "__other") {
        var ci = $("#railroadCustom");
        st.railroad = ci ? ci.value.trim() : "";
        if (ci && ev.type === "change") setTimeout(function () { ci.focus(); }, 50);
      } else {
        st.railroad = t.value;
      }
    } else if (t.id === "railroadCustom") {
      st.railroad = t.value.trim();
    } else if (t.id === "ruleset") {
      st.ruleset = E.RULESET_IDS.indexOf(t.value) >= 0 ? t.value : "ca";
      var cf = $("#custom-fields"); if (cf) cf.hidden = st.ruleset !== "custom";
      var auf = $("#au-fields"); if (auf) auf.hidden = st.ruleset !== "au";
      var nzf = $("#nz-fields"); if (nzf) nzf.hidden = st.ruleset !== "nz";
      if (ev.type === "change") { save(); E.setRules(rules()); updateBadge(); showSaved(); render(); return; }
    } else if (t.id === "distanceUnit") {
      st.distanceUnit = ["auto", "mi", "km"].indexOf(t.value) >= 0 ? t.value : "auto";
    } else if (t.id === "timeZone") {
      st.timeZone = t.value || "";
      var tc = $("#timeZoneCustom"); if (tc) tc.value = "";
    } else if (t.id === "timeZoneCustom") {
      var typed = t.value.trim();
      if (typed && !TZ.isValidZone(typed)) { if (ev.type === "change") showSaved("saved-rules", "Not a valid zone yet"); return; }
      if (typed) st.timeZone = typed;
      else { var zs = $("#timeZone"); st.timeZone = zs ? zs.value || "" : ""; }
    } else if (t.closest && t.closest("[data-hm]")) {
      var box = t.closest("[data-hm]");
      syncHm(box);
      var hid = box.querySelector('input[type="hidden"]');
      if (!hid || !hid.name) return;
      st[hid.name] = hid.value.trim();
    } else if (/^(custom|au|nz)/.test(t.id)) {
      st[t.id] = (t.value || "").trim();
    } else {
      return;
    }
    applyZone();
    E.setRules(rules());
    save();
    updateBadge();
    tickClock();
    showSaved();
    // Custom rule numbers change the Status/Rules screens, which re-render on next visit.
  }

  document.addEventListener("input", function (ev) {
    if (ev.target.closest && ev.target.closest("#rules-form") && ev.target.tagName !== "SELECT") autosaveRules(ev);
  });
  document.addEventListener("change", function (ev) {
    if (ev.target.closest && ev.target.closest("#rules-form")) autosaveRules(ev);
  });

  // ---------- Mobile keyboard: keep the focused field visible ----------
  var kbActive = false;
  function isField(el) {
    if (!el || !el.matches) return false;
    if (el.matches("textarea, select")) return true;
    if (!el.matches("input")) return false;
    return ["checkbox", "radio", "file", "button", "submit", "hidden"].indexOf((el.type || "").toLowerCase()) < 0;
  }
  function scrollFieldIntoView(el) {
    if (!el || document.activeElement !== el) return;
    try { el.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" }); }
    catch (e) { el.scrollIntoView(false); }
    // If still hidden behind the bottom nav or outside the visible viewport, nudge again.
    setTimeout(function () {
      if (document.activeElement !== el) return;
      var r = el.getBoundingClientRect();
      var vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
      var nav = document.querySelector(".bottomnav");
      var navH = nav && getComputedStyle(nav).display !== "none" ? nav.getBoundingClientRect().height : 0;
      if (r.bottom > vh - navH - 8 || r.top < 8) {
        try { el.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (e) { el.scrollIntoView(false); }
      }
    }, 300);
  }
  function keyboardOpen(on) {
    kbActive = on;
    document.body.classList.toggle("kb-open", on);
  }
  document.addEventListener("focusin", function (ev) {
    var el = ev.target;
    if (el && el.getAttribute && el.getAttribute("data-crew") === "name") crewFocus = el;
    if (!isField(el)) return;
    keyboardOpen(true);
    setTimeout(function () { scrollFieldIntoView(el); }, 250);
  });
  document.addEventListener("focusout", function (ev) {
    var el = ev.target;
    if (el && el.getAttribute && el.getAttribute("data-hm-part")) {
      commitHm(el.closest("[data-hm]"));
      if (el.closest("#trip-form")) { draft = readForm($("#trip-form")); updatePreview(); }
    }
    if (el && el.classList && el.classList.contains("time24")) {
      el.value = normalizeTime(el.value);
      el.classList.toggle("bad-time", !!el.value && !validTime(el.value));
      if (el.closest("#trip-form")) { draft = readForm($("#trip-form")); updatePreview(); }
    }
    setTimeout(function () {
      if (!isField(document.activeElement)) keyboardOpen(false);
    }, 150);
  });
  if (window.visualViewport) {
    var lastVH = window.visualViewport.height;
    window.visualViewport.addEventListener("resize", function () {
      var vh = window.visualViewport.height;
      var shrunk = vh < window.innerHeight - 120;
      if (isField(document.activeElement)) {
        keyboardOpen(true);
        if (vh < lastVH) scrollFieldIntoView(document.activeElement);
      } else if (!shrunk) {
        keyboardOpen(false);
      }
      lastVH = vh;
    });
  }

  // ---------- Install / Add to Home Screen ----------
  function shareIcon() {
    return '<svg class="share-ico" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 4v10M8.5 7.5L12 4l3.5 3.5M6 12v6a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-6"/></svg>';
  }
  function stepItems(info) {
    return info.steps.map(function (s) {
      var html = esc(s);
      if (s.indexOf("Share icon") >= 0) html = html.replace("Share icon", "Share icon " + shareIcon());
      return "<li>" + html + "</li>";
    }).join("");
  }
  function stepsHtml(mode) {
    var info = I.instructions(mode);
    return "<h3>" + esc(info.title) + "</h3><p>" + esc(info.lead) + '</p><ol class="install-steps">' + stepItems(info) + "</ol>";
  }
  function currentInstallEnv() {
    var display = "browser";
    try {
      if (window.matchMedia("(display-mode: standalone)").matches) display = "standalone";
      else if (window.matchMedia("(display-mode: fullscreen)").matches) display = "fullscreen";
      else if (window.matchMedia("(display-mode: minimal-ui)").matches) display = "minimal-ui";
    } catch (e) {}
    var dismissed = false;
    try { dismissed = localStorage.getItem(I.DISMISS_KEY) === "1" || localStorage.getItem(I.LEGACY_DISMISS_KEY) === "1"; } catch (e2) {}
    return {
      ua: navigator.userAgent || "",
      touchPoints: navigator.maxTouchPoints || 0,
      displayMode: display,
      navigatorStandalone: navigator.standalone === true,
      dismissed: dismissed,
      hasPrompt: !!deferredInstall
    };
  }
  function bannerHtml(st) {
    var info = I.instructions(st.mode);
    var body = st.canNative
      ? "<p>" + esc(info.lead) + "</p>"
      : "<p>" + esc(info.lead) + '</p><ol class="install-steps">' + stepItems(info) + "</ol>";
    var btn = st.canNative ? '<button type="button" class="btn amber small" data-action="install-go">Install App</button>' : "";
    var title = st.canNative && st.platform === "desktop" ? "Install TrackClock" : info.title;
    return '<div class="install-copy"><strong>' + esc(title) + "</strong>" + body + "</div>" +
      '<div class="install-actions">' + btn +
      '<button type="button" class="install-x" data-action="install-dismiss" aria-label="Dismiss install tip">×</button></div>';
  }
  function installCardInner(st) {
    if (!st || st.installed) {
      return '<h2>Install on your phone</h2><p class="small" style="margin:0">TrackClock is installed on this device. Open it from your home screen. It works offline, and your trips stay on this phone.</p>';
    }
    return '<h2>Install on your phone</h2>' +
      '<p class="small" style="margin-top:0">There is no app-store download. Add it to your home screen and it opens like an app, offline. Your trips stay on this device.</p>' +
      (st.canNative ? '<div class="actions" style="margin-top:0"><button type="button" class="btn amber" data-action="install-go">Install App</button></div>' : "") +
      stepsHtml("ios") + stepsHtml("android-manual") + stepsHtml("desktop");
  }
  function paintInstall() {
    if (!I) return;
    var st = I.installState(currentInstallEnv());
    var menu = $("#install-menu");
    if (menu) menu.hidden = !st.showMenu;
    var banner = $("#install-banner");
    if (banner) {
      if (!st.showBanner) { banner.hidden = true; banner.innerHTML = ""; }
      else { banner.innerHTML = bannerHtml(st); banner.hidden = false; }
    }
    var card = $("#install-card");
    if (card) card.innerHTML = installCardInner(st);
  }
  function closeInstallModal() {
    var modal = $("#install-modal");
    if (!modal) return;
    modal.hidden = true;
    modal.innerHTML = "";
    var menu = $("#install-menu");
    if (menu && !menu.hidden) { try { menu.focus(); } catch (e) {} }
  }
  function openInstallModal() {
    if (!I) return;
    var st = I.installState(currentInstallEnv());
    var modal = $("#install-modal");
    if (!modal) return;
    modal.hidden = false;
    modal.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="install-title"><h2 id="install-title">Install / Add to Home Screen</h2>' +
      (st.canNative ? '<div class="actions" style="margin-top:0"><button type="button" class="btn amber" data-action="install-go">Install App</button></div>' : "") +
      (st.installed ? "<p>TrackClock is already installed on this device.</p>" : stepsHtml("ios") + stepsHtml("android-manual") + stepsHtml("desktop")) +
      '<div class="actions"><button type="button" class="btn" data-action="install-close">Close</button></div></div>';
    var closeBtn = modal.querySelector("[data-action='install-close']");
    if (closeBtn) { try { closeBtn.focus(); } catch (e) {} }
  }
  function runInstallPrompt() {
    if (!deferredInstall) { openInstallModal(); return; }
    var promptEv = deferredInstall;
    var done = promptEv.prompt();
    var choice = promptEv.userChoice || done;
    Promise.resolve(choice).then(function (result) {
      deferredInstall = null;
      if (result && result.outcome === "accepted") {
        try { localStorage.setItem(I.DISMISS_KEY, "1"); } catch (e) {}
        closeInstallModal();
        toast("Installing TrackClock");
      }
      paintInstall();
    }).catch(function () { paintInstall(); });
  }
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferredInstall = e;
    paintInstall();
  });
  window.addEventListener("appinstalled", function () {
    deferredInstall = null;
    try { localStorage.setItem(I.DISMISS_KEY, "1"); } catch (e) {}
    closeInstallModal();
    paintInstall();
    toast("TrackClock added to your home screen");
  });
  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") {
      var modal = $("#install-modal");
      if (modal && !modal.hidden) closeInstallModal();
      var fb = $("#feedback-modal");
      if (fb && !fb.hidden) closeFeedbackModal();
    }
  });

  // ---------- Feedback ----------
  function readFeedbackForm(form) {
    form = form || $("#feedback-form");
    if (!form) return feedbackDraft;
    feedbackDraft = {
      category: (form.querySelector("#feedback-category") || {}).value || "feature",
      message: (form.querySelector("#feedback-message") || {}).value || "",
      contact: (form.querySelector("#feedback-contact") || {}).value || ""
    };
    return feedbackDraft;
  }
  function parsedFeedback() {
    if (!F) return { ok: false, error: "Feedback is unavailable right now." };
    return F.validate(readFeedbackForm());
  }
  function feedbackStatusHtml() {
    if (!feedbackStatus.text) return "";
    var extra = "";
    if (feedbackStatus.issueUrl) {
      extra = '<p class="small" style="margin:8px 0 0"><a href="' + esc(feedbackStatus.issueUrl) + '" target="_blank" rel="noopener noreferrer">Open the GitHub issue form</a></p>';
    }
    var cls = feedbackStatus.kind === "error" ? "error" : "notice" + (feedbackStatus.kind === "ok" ? " info" : "");
    return '<div class="' + cls + '" id="feedback-status" role="status">' + esc(feedbackStatus.text) + extra + "</div>";
  }
  function paintFeedbackModal() {
    var modal = $("#feedback-modal");
    if (!modal || !F) return;
    var ctx = feedbackContext();
    var cats = F.CATEGORIES.map(function (c) {
      return '<option value="' + c.id + '"' + (feedbackDraft.category === c.id ? " selected" : "") + ">" + esc(c.label) + "</option>";
    }).join("");
    var sendLabel = F.hasEndpoint() ? "Send feedback" : "Send on GitHub";
    var sendHint = F.hasEndpoint()
      ? "Sends this note to the TrackClock inbox. Trip logs are never included."
      : "Opens a GitHub issue with this note filled in, so ideas stay in one place. No GitHub account? Tap Copy feedback.";
    var mail = F.mailtoHref("TrackClock feedback", "");
    modal.hidden = false;
    modal.innerHTML = '<div class="modal feedback-modal" role="dialog" aria-modal="true" aria-labelledby="feedback-title">' +
      '<h2 id="feedback-title">We\'d love to hear your feedback</h2>' +
      '<p class="small muted" style="margin-top:0">Feature ideas, missing rules, or bugs. Contact is optional — the app stays privacy-first.</p>' +
      '<form id="feedback-form" autocomplete="off" novalidate>' +
      '<div class="field"><label for="feedback-category">Category</label><select id="feedback-category" name="category">' + cats + "</select></div>" +
      '<div class="field" style="margin-top:10px"><label for="feedback-message">Your note</label>' +
      '<textarea id="feedback-message" name="message" maxlength="' + F.MAX_MESSAGE + '" placeholder="Share an idea, missing rule, or anything we can make better...">' + esc(feedbackDraft.message) + "</textarea></div>" +
      '<div class="field" style="margin-top:10px"><label for="feedback-contact">Name or email <span class="muted">(optional)</span></label>' +
      '<input type="text" id="feedback-contact" name="contact" maxlength="120" value="' + esc(feedbackDraft.contact) + '" placeholder="Only if you want a reply" autocomplete="off"></div>' +
      '<p class="hint" style="margin:10px 0 0">Included automatically: ' + esc(ctx.rulebook) + " · TrackClock " + esc(ctx.appVersion) + " (" + esc(ctx.appDate) + "). Trip logs are never attached.</p>" +
      feedbackStatusHtml() +
      '<div class="actions">' +
      '<button type="submit" class="btn amber">' + sendLabel + "</button>" +
      '<button type="button" class="btn secondary" data-action="feedback-copy">Copy feedback</button>' +
      (F.hasEndpoint() ? '<button type="button" class="btn secondary" data-action="feedback-github">Send on GitHub</button>' : "") +
      (mail ? '<a class="btn secondary" href="' + esc(mail) + '">Email feedback</a>' : "") +
      '<button type="button" class="btn secondary" data-action="feedback-close">Close</button>' +
      "</div>" +
      '<p class="small muted" style="margin:10px 0 0">' + sendHint + "</p>" +
      "</form></div>";
  }
  function openFeedbackModal() {
    if (!F) { toast("Feedback is unavailable right now."); return; }
    closeInstallModal();
    feedbackStatus = { kind: "", text: "", issueUrl: "" };
    paintFeedbackModal();
    var msg = $("#feedback-message");
    if (msg) { try { msg.focus(); } catch (e) {} }
  }
  function closeFeedbackModal() {
    var modal = $("#feedback-modal");
    if (!modal) return;
    if (!modal.hidden) readFeedbackForm();
    modal.hidden = true;
    modal.innerHTML = "";
  }
  function copyFeedback() {
    var parsed = parsedFeedback();
    if (!parsed.ok) {
      feedbackStatus = { kind: "error", text: parsed.error, issueUrl: "" };
      paintFeedbackModal();
      return;
    }
    var text = F.copyText(parsed, feedbackContext());
    function done() {
      feedbackStatus = { kind: "ok", text: "Feedback copied. Paste it wherever you can send it.", issueUrl: "" };
      paintFeedbackModal();
      toast("Feedback copied");
    }
    function fail() {
      feedbackStatus = { kind: "error", text: "Could not copy automatically. Select the note and copy it yourself.", issueUrl: "" };
      paintFeedbackModal();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(fail);
    } else {
      try {
        var ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
        done();
      } catch (e) { fail(); }
    }
  }
  function openFeedbackIssue() {
    var parsed = parsedFeedback();
    if (!parsed.ok) {
      feedbackStatus = { kind: "error", text: parsed.error, issueUrl: "" };
      paintFeedbackModal();
      return;
    }
    var url = F.issueUrl(parsed, feedbackContext());
    var opened = null;
    try {
      opened = window.open(url, "_blank");
      if (opened) opened.opener = null;
    } catch (e) { opened = null; }
    feedbackStatus = {
      kind: "ok",
      text: opened
        ? "GitHub should have opened with your note filled in. Review it, then submit the issue. If it did not open, use the link below."
        : "Tap the link below to open GitHub with your note filled in.",
      issueUrl: url
    };
    paintFeedbackModal();
  }
  function submitFeedback(form) {
    if (!F) { toast("Feedback is unavailable right now."); return; }
    readFeedbackForm(form);
    var parsed = F.validate(feedbackDraft);
    if (!parsed.ok) {
      feedbackStatus = { kind: "error", text: parsed.error, issueUrl: "" };
      paintFeedbackModal();
      return;
    }
    if (!F.hasEndpoint()) { openFeedbackIssue(); return; }
    feedbackStatus = { kind: "", text: "Sending…", issueUrl: "" };
    paintFeedbackModal();
    fetch(F.FEEDBACK_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(F.payload(parsed, feedbackContext()))
    }).then(function (res) {
      if (!res.ok) throw new Error("send failed");
      feedbackDraft = { category: "feature", message: "", contact: "" };
      feedbackStatus = { kind: "ok", text: "Thank you — your feedback was sent.", issueUrl: "" };
      paintFeedbackModal();
    }).catch(function () {
      var url = F.issueUrl(parsed, feedbackContext());
      feedbackStatus = { kind: "error", text: "Could not send just now. Copy the note, or send it as a GitHub issue.", issueUrl: url };
      paintFeedbackModal();
    });
  }

  // ---------- Over-10 / ClearTrack ----------
  function over10ForTrip(t) {
    if (!O || !t) return null;
    return O.findByTrip(state.over10Log, t.id);
  }
  function over10VisualClass(entry) {
    if (!O || !entry) return "";
    var vis = O.visualState(entry);
    if (vis === "won") return "over10-won";
    if (vis === "lost") return "over10-lost";
    if (vis === "pending") return "over10-pending";
    return "";
  }
  function over10Badges(entry) {
    if (!entry || !entry.ticketId) return "";
    var h = "";
    if (entry.status === "won") h += ' <span class="over10-badge won">Grievance Won</span>';
    else if (entry.status === "lost") h += ' <span class="over10-badge lost">Grievance Lost</span>';
    else h += ' <span class="over10-badge">Over-10</span>';
    if (entry.viewed) h += ' <span class="over10-badge viewed">Viewed</span>';
    return h;
  }
  function fmtStamp(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return d.toLocaleString();
  }
  function over10Meta(entry) {
    if (!entry || !entry.ticketId) return "";
    var h = '<div class="over10-meta">';
    h += "<span>Ticket <b>" + esc(entry.ticketId) + "</b></span>";
    if (entry.suppliedAt) h += "<span>Supplied " + esc(fmtStamp(entry.suppliedAt)) + "</span>";
    if (entry.viewed) h += "<span>Viewed by Union Rep" + (entry.viewedAt ? " · " + esc(fmtStamp(entry.viewedAt)) : "") + "</span>";
    if (entry.repComments) h += "<span>Rep comments: " + esc(entry.repComments) + "</span>";
    h += "</div>";
    if (entry.status === "lost" && entry.lossStatement) {
      h += '<details class="over10-loss"><summary>Loss Statement</summary><p>' + esc(entry.lossStatement) + "</p></details>";
    }
    if (!entry.posted) {
      h += '<p class="small" style="margin:6px 0 0"><a href="' + esc(O.OPEN_URL) + '" target="_blank" rel="noopener noreferrer">Open in ClearTrack</a></p>';
    }
    return h;
  }
  function over10LogCard() {
    var log = (state.over10Log || []).slice().reverse();
    var h = '<div class="card over10-log" id="over10-log"><div class="ledger-head" style="border-radius:8px;margin:-14px -14px 12px"><h3>Over-10 Log</h3>' +
      '<button type="button" class="btn small secondary over10-refresh" data-action="over10-refresh">Refresh Status</button></div>';
    if (!log.length) {
      return h + '<p class="small muted" style="margin:0">No Over-10 reports yet. Any trip over 10 hours opens a report you can submit to ClearTrack. This log has no item cap.</p></div>';
    }
    h += '<p class="small muted" style="margin-top:0">' + log.length + " Over-10 report" + (log.length === 1 ? "" : "s") + " · no cap.</p>";
    log.forEach(function (entry) {
      h += '<div class="over10-row tcard ' + over10VisualClass(entry) + '" data-edit="' + esc(entry.tripId) + '">' +
        '<div class="r1"><span>' + esc(entry.date || "") + (entry.train ? " · " + esc(entry.train) : "") + over10Badges(entry) + "</span>" +
        '<span class="mono">' + (entry.totalHours != null ? dur(entry.totalHours) : "") + "</span></div>" +
        over10Meta(entry) + "</div>";
    });
    return h + "</div>";
  }
  function hoursFromDraft(d) {
    if (!d || !d.date || !d.onTime || !d.offTime) return d && d.totalHours;
    var t = E.normalizeTrip({ date: d.date, onTime: d.onTime, offTime: d.offTime, terminalType: "home" });
    return E.dutyHours(t);
  }
  function readOver10Form() {
    var form = $("#over10-form");
    if (!form || !over10Ui.draft) return over10Ui.draft;
    over10Ui.draft.date = (form.querySelector("#over10-date") || {}).value || over10Ui.draft.date;
    over10Ui.draft.onTime = (form.querySelector("#over10-on") || {}).value || over10Ui.draft.onTime;
    over10Ui.draft.offTime = (form.querySelector("#over10-off") || {}).value || over10Ui.draft.offTime;
    over10Ui.draft.claims = (form.querySelector("#over10-claims") || {}).value || "";
    over10Ui.draft.comments = (form.querySelector("#over10-comments") || {}).value || "";
    over10Ui.draft.totalHours = hoursFromDraft(over10Ui.draft);
    return over10Ui.draft;
  }
  function paintOver10Modal() {
    var modal = $("#over10-modal");
    if (!modal || !over10Ui.draft) return;
    var d = over10Ui.draft;
    var hours = d.totalHours != null ? O.hoursText(d.totalHours) : "";
    var edit = over10Ui.editing;
    modal.hidden = false;
    modal.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="over10-title">' +
      '<h2 id="over10-title">Over-10 Report Notification</h2>' +
      '<p class="small muted" style="margin-top:0">This trip is over 10 hours. Review the auto-filled grievance form before it goes to ClearTrack.</p>' +
      '<form id="over10-form" autocomplete="off">' +
      '<div class="grid">' +
      '<div class="field"><label for="over10-date">Date</label><input type="date" id="over10-date" value="' + esc(d.date) + '"' + (edit ? "" : " readonly") + "></div>" +
      '<div class="field"><label for="over10-hours">Total hours</label><input type="text" id="over10-hours" value="' + esc(hours) + '" readonly></div>' +
      '<div class="field"><label for="over10-on">On-duty</label><input type="text" id="over10-on" class="time24" value="' + esc(d.onTime) + '"' + (edit ? "" : " readonly") + "></div>" +
      '<div class="field"><label for="over10-off">Off-duty</label><input type="text" id="over10-off" class="time24" value="' + esc(d.offTime) + '"' + (edit ? "" : " readonly") + "></div>" +
      '<div class="field full"><label for="over10-claims">Claim details</label><input type="text" id="over10-claims" value="' + esc(d.claims) + '"' + (edit ? "" : " readonly") + "></div>" +
      '<div class="field full"><label for="over10-comments">Comments</label><textarea id="over10-comments"' + (edit ? "" : " readonly") + ">" + esc(d.comments) + "</textarea></div>" +
      "</div>" +
      '<p class="over10-disclaimer">This report will be sent to your union representatives. You are your own timekeeper.</p>' +
      (over10Ui.status ? '<div class="notice' + (over10Ui.status.indexOf("Could not") === 0 || over10Ui.status.indexOf("offline") >= 0 ? " block" : " info") + '">' + esc(over10Ui.status) +
        (over10Ui.openUrl ? ' <a href="' + esc(over10Ui.openUrl) + '" target="_blank" rel="noopener noreferrer">Open in ClearTrack</a>' : "") + "</div>" : "") +
      '<div class="actions">' +
      '<button type="submit" class="btn amber">Yes, Submit to ClearTrack</button>' +
      '<button type="button" class="btn secondary" data-action="over10-edit">Edit / Modify Times</button>' +
      (over10Ui.openUrl ? '<button type="button" class="btn secondary" data-action="over10-open-ct">Open in ClearTrack</button>' : "") +
      '<button type="button" class="btn secondary" data-action="over10-close">Close</button>' +
      "</div></form></div>";
  }
  function openOver10Modal(tripId) {
    if (!O) return;
    var trip = state.trips.filter(function (x) { return x.id === tripId; })[0];
    if (!trip) return;
    var existing = O.findByTrip(state.over10Log, tripId);
    if (existing && existing.ticketId && existing.posted) return;
    var duty = E.dutyHours(trip);
    if (!O.isOver10(duty) && !(existing && existing.ticketId)) return;
    over10Ui = {
      tripId: tripId,
      draft: O.draftFromTrip(trip, duty, existing || {}),
      editing: false,
      status: "",
      openUrl: ""
    };
    closeInstallModal();
    closeFeedbackModal();
    paintOver10Modal();
  }
  function closeOver10Modal() {
    var modal = $("#over10-modal");
    if (!modal) return;
    modal.hidden = true;
    modal.innerHTML = "";
    over10Ui = { tripId: "", draft: null, editing: false, status: "", openUrl: "" };
  }
  function editOver10Times() {
    readOver10Form();
    over10Ui.editing = true;
    over10Ui.status = "You can change the date, times, claim details, or comments, then tap Yes, Submit to ClearTrack.";
    paintOver10Modal();
  }
  function applyOver10TimesToTrip(draft) {
    var trip = state.trips.filter(function (x) { return x.id === over10Ui.tripId; })[0];
    if (!trip || !draft) return;
    var next = E.normalizeTrip(Object.assign({}, trip, {
      date: draft.date, onTime: draft.onTime, offTime: draft.offTime,
      wageClaim: draft.claims, notes: draft.comments
    }));
    next.id = trip.id; next.createdAt = trip.createdAt; next.demo = trip.demo;
    state.trips = state.trips.map(function (x) { return x.id === trip.id ? next : x; });
  }
  function postOver10(payload) {
    function parse(res) {
      return res.json().catch(function () { return {}; }).then(function (body) {
        return { ok: res.ok, status: res.status, body: body };
      });
    }
    var deskKey = currentDeskKey();
    var headers = O.deskKeyHeaders(deskKey, { "Content-Type": "application/json" });
    return fetch(O.OVER10_URL, {
      method: "POST",
      headers: headers,
      body: JSON.stringify(payload)
    }).then(parse).then(function (res) {
      if (res.ok) return { ok: true, via: "over10", body: res.body };
      var key = (state.settings.clearTrackInboxKey || "").trim();
      return fetch(O.inboxUrl(key), {
        method: "POST",
        headers: headers,
        body: JSON.stringify(payload)
      }).then(parse).then(function (inbox) {
        if (inbox.ok) return { ok: true, via: "inbox", body: inbox.body };
        throw new Error("ClearTrack did not accept the Over-10 report.");
      });
    }).catch(function () {
      var key = (state.settings.clearTrackInboxKey || "").trim();
      return fetch(O.inboxUrl(key), {
        method: "POST",
        headers: headers,
        body: JSON.stringify(payload)
      }).then(parse).then(function (inbox) {
        if (inbox.ok) return { ok: true, via: "inbox", body: inbox.body };
        throw new Error("offline");
      });
    });
  }
  function submitOver10() {
    if (!O || !over10Ui.draft) return;
    var draft = readOver10Form();
    if (over10Ui.editing) applyOver10TimesToTrip(draft);
    if (!O.isOver10(draft.totalHours)) {
      over10Ui.status = "These times are no longer over 10 hours. Save the trip again if you still need to change it.";
      paintOver10Modal();
      save();
      return;
    }
    var ticketId = O.makeTicketId(draft.date || new Date());
    var suppliedAt = new Date().toISOString();
    var payload = O.payloadFromDraft(draft, ticketId, suppliedAt, currentDeskKey());
    var entry = O.normalizeEntry({
      tripId: over10Ui.tripId,
      ticketId: ticketId,
      suppliedAt: suppliedAt,
      date: draft.date,
      onTime: draft.onTime,
      offTime: draft.offTime,
      onDuty: draft.onDuty,
      offDuty: draft.offDuty,
      totalHours: draft.totalHours,
      train: draft.train,
      origin: draft.origin,
      destination: draft.destination,
      terminal: draft.terminal,
      claims: draft.claims,
      comments: draft.comments,
      status: "pending",
      posted: false
    });
    state.over10Log = O.upsert(state.over10Log, entry);
    save();
    over10Ui.status = "Sending to ClearTrack…";
    paintOver10Modal();
    postOver10(payload).then(function (res) {
      entry.posted = true;
      entry.status = "submitted";
      entry.postError = "";
      state.over10Log = O.upsert(state.over10Log, entry);
      save();
      toast("Over-10 report " + ticketId + " sent to ClearTrack");
      closeOver10Modal();
      go("book");
      refreshOver10Status(false);
    }).catch(function () {
      entry.posted = false;
      entry.postError = "offline";
      state.over10Log = O.upsert(state.over10Log, entry);
      save();
      over10Ui.status = "Could not reach ClearTrack. The ticket is saved in your Over-10 Log.";
      over10Ui.openUrl = O.OPEN_URL;
      paintOver10Modal();
    });
  }
  function refreshOver10Status(manual) {
    if (!O) return;
    var ids = O.ticketIds(state.over10Log);
    if (!ids.length) {
      if (manual) toast("No Over-10 tickets to refresh");
      return;
    }
    fetch(O.statusUrl(ids), { headers: O.deskKeyHeaders(currentDeskKey()) })
      .then(function (res) {
        if (!res.ok) throw new Error("status " + res.status);
        return res.json();
      })
      .then(function (data) {
        state.over10Log = O.mergeStatus(state.over10Log, data);
        save();
        if (view === "book" || view === "now") render();
        if (manual) toast("ClearTrack status updated");
      })
      .catch(function () {
        var key = (state.settings.clearTrackInboxKey || "").trim();
        if (!key) {
          if (manual) toast("Could not refresh ClearTrack status");
          return;
        }
        fetch(O.inboxUrl(key), { headers: { Accept: "application/json" } })
          .then(function (res) { return res.ok ? res.json() : []; })
          .then(function (rows) {
            var mapped = (Array.isArray(rows) ? rows : []).map(function (r) {
              return {
                ticketId: r.claimTicket,
                suppliedAt: r.receivedAt,
                viewed: !!r.grievanceId,
                status: r.grievanceId ? "viewed" : "submitted",
                repComments: r.comments
              };
            });
            state.over10Log = O.mergeStatus(state.over10Log, mapped);
            save();
            if (view === "book" || view === "now") render();
            if (manual) toast("ClearTrack inbox status updated");
          })
          .catch(function () { if (manual) toast("Could not refresh ClearTrack status"); });
      });
  }

  // ---------- start ----------
  load();
  applyDeskKeyFromUrl();
  applyZone();
  if (location.hash === "#welcome" || location.hash === "#home") view = "welcome";
  if (location.hash === "#now" || location.hash === "#status") view = "now";
  if (location.hash === "#book") view = "book";
  if (location.hash === "#cra" || location.hash === "#meals") view = "cra";
  if (location.hash === "#updates" || location.hash === "#whats-new") view = "updates";
  if (location.hash === "#utility") view = "utility";
  if (location.hash === "#alerts" || location.hash === "#messages" || location.hash === "#message-centre" || location.hash === "#message-center") view = "alerts";
  if (location.hash === "#statements" || location.hash === "#statement-calendar") view = "statements";
  if (location.hash === "#library" || location.hash === "#agreements" || location.hash === "#awards") view = "library";
  if (location.hash === "#help" || location.hash === "#share" || location.hash === "#install") view = "help";
  render();
  refreshOver10Status(false);
  setInterval(function () { tickClock(); paintAlertsBadge(); if (view === "now" || view === "alerts" || (view === "utility" && !document.getElementById("statement-form") && !document.getElementById("call-figure-form"))) render(); }, 60000);
  setInterval(function () {
    if (view === "utility" && document.getElementById("call-figure-card")) paintCallFigureLive();
  }, 1000);
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) return;
    if (view === "now") render();
    checkForAppUpdate();
  });

  var refreshingForUpdate = false;
  var hadServiceWorker = false;
  function checkForAppUpdate() {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.getRegistration().then(function (reg) {
      if (reg && reg.update) return reg.update();
    }).catch(function () {});
  }
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    hadServiceWorker = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener("controllerchange", function () {
      if (!hadServiceWorker) { hadServiceWorker = true; return; }
      if (refreshingForUpdate) return;
      refreshingForUpdate = true;
      window.location.reload();
    });
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).then(function (reg) {
        if (reg && reg.update) reg.update();
      }).catch(function () {});
    });
  }

  // Debug/testing hook (read-only helpers)
  window.TrackClock = { state: state, go: go, render: render };
})();
