/**
 * TrackClock Message / Alert Center helpers.
 * Builds regulatory duty/rest heads-ups and 1,075-mile miles-off tracking.
 * Trip logs stay on the device; this module only reads status numbers.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TCAlerts = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var APP_VERSION = "2.4.0";
  var SHARE_URL = "https://jeffrey-cloud-code.github.io/TrackClock/";
  var HELP_EMAIL = "contact.ironwellworks@gmail.com";
  var HELP_SUBJECT = "[TrackClock] Technical Difficulty / Help";
  var MILES_OFF_LIMIT = 1075;
  var MILES_OFF_THRESHOLDS = [1075, 2150, 3225];
  var MILES_OFF_APPROACH = 150;
  var MILES_OFF_WARN = 1075 - 150;
  var SEEN_KEY = "trackclock.alertsSeen";
  var FOOTER_LINE = "Created by Ironwell Works · © 2026 Ironwell Works. All rights reserved.";
  var CALL_PRESETS = [
    { id: "afht", minutes: 90, label: "1.5 hr (90 min — AFHT)" },
    { id: "home", minutes: 120, label: "2 hr (Standard Home Terminal)" },
    { id: "toronto", minutes: 150, label: "2.5 hr (Local / Toronto)" },
    { id: "local35", minutes: 210, label: "3.5 hr (Extended local)" },
    { id: "spence", minutes: 240, label: "4 hr (Spence)" }
  ];
  var CALL_CALC_PRESETS = [
    { id: "afht", minutes: 90, label: "90m AFHT" },
    { id: "home", minutes: 120, label: "2h Home" },
    { id: "toronto", minutes: 150, label: "2.5h" },
    { id: "local35", minutes: 210, label: "3.5h" },
    { id: "spence", minutes: 240, label: "4h" }
  ];
  var REST_PRESETS = [8, 10, 12, 14, 24, 48];
  var COURTESY_MINUTES = 30;
  var AGREEMENT_LIBRARY = [
    {
      id: "agreements",
      title: "Collective Agreements",
      links: [
        { label: "2022–2023 TCRC Consolidated Collective Agreement (CP/CPKC)", href: "https://img1.wsimg.com/blobby/go/03e196c7-d689-42bf-b6cb-a6de0c89877a/downloads/2022%20-%202023%20TCRC%20Consolidated%20Collective%20Agree.pdf?ver=1770351916305" },
        { label: "2018–2021 TCRC Consolidated Collective Agreement (Article 18.20)", href: "https://tcrceast.com/Agreements/2018_2021_TCRC_Consolidated_Collective_Agreement_English.pdf" }
      ]
    },
    {
      id: "kaplan",
      title: "2025 Kaplan Award & Bulletins",
      links: [
        { label: "2025 CPKC & TCRC Kaplan Implementation Award (Dec 1, 2025 — 90-min AFHT call, Articles 57.01/80.01, 2024–2027 term)", href: "https://img1.wsimg.com/blobby/go/03e196c7-d689-42bf-b6cb-a6de0c89877a/downloads/7751cc2b-fecd-4fb1-8d6f-812ee6c0f162/2025%2012%2001%20CPKC%20%26%20TCRC%20Award.pdf?ver=1764619270940" },
        { label: "Arbitrator Kaplan's Award Highlights — TCRC Bulletin 21 (May 30, 2025)", href: "https://tcrceast.com/Bulletin__21.html" }
      ]
    },
    {
      id: "mileage",
      title: "Rest & Mileage Awards",
      links: [
        { label: "S. Lackey 48-Hour Mileage Rest Award (Article 18.20)", href: "https://img1.wsimg.com/blobby/go/03e196c7-d689-42bf-b6cb-a6de0c89877a/downloads/S-Lackey-48-hours-Rest.pdf?ver=1751492897891" },
        { label: "2018 Memorandum of Settlement (MOS — 48-hr rest & 30-min courtesy calls)", href: "https://tcrceast.com/Agreements/2018MOS.pdf" },
        { label: "Ad Hoc Award AH657 — Over-Hours & Rest (Articles 27.01, 27.04, 27.05)", href: "https://tcrceast.com/CROA/ad_hoc/AH657_Final_Award_Over_Hours_TCRC_CP_Mar_23_2018.pdf" }
      ]
    },
    {
      id: "drpr",
      title: "DRPR Pilot",
      links: [
        { label: "DRPR & Turn Service at AFHT Pilot Agreement", href: "https://www.tcrccalgary.ca/Agreements/AFHT_Pilot_Agree.pdf" }
      ]
    }
  ];

  function num(v) {
    if (v === "" || v == null) return 0;
    var n = Number(v);
    return isFinite(n) && n > 0 ? n : 0;
  }

  function formatMiles(n) {
    return Number(n || 0).toLocaleString("en-CA");
  }

  function nextMilesThreshold(miles) {
    var current = num(miles);
    for (var i = 0; i < MILES_OFF_THRESHOLDS.length; i++) {
      if (current < MILES_OFF_THRESHOLDS[i]) return MILES_OFF_THRESHOLDS[i];
    }
    return MILES_OFF_THRESHOLDS[MILES_OFF_THRESHOLDS.length - 1];
  }

  function reachedMilesThreshold(miles) {
    var current = num(miles);
    var reached = 0;
    for (var i = 0; i < MILES_OFF_THRESHOLDS.length; i++) {
      if (current >= MILES_OFF_THRESHOLDS[i]) reached = MILES_OFF_THRESHOLDS[i];
    }
    return reached;
  }

  function milesOffStatus(miles) {
    var current = num(miles);
    var next = nextMilesThreshold(current);
    var reached = reachedMilesThreshold(current);
    var remaining = Math.max(0, next - current);
    var approaching = current < next && remaining <= MILES_OFF_APPROACH;
    var atCap = current >= MILES_OFF_THRESHOLDS[MILES_OFF_THRESHOLDS.length - 1];
    var level = atCap || (reached && !approaching) ? "over" : approaching ? "warn" : "ok";
    var text;
    if (atCap) {
      text = "You have reached " + formatMiles(3225) + " chargeable miles. You are eligible to book up to 48 hours personal rest upon tie-up at the Home Terminal.";
    } else if (approaching) {
      text = "A 48-hour rest is approaching — " + formatMiles(remaining) + " miles left to " + formatMiles(next) + " chargeable miles.";
    } else if (reached) {
      text = "You have reached " + formatMiles(reached) + " chargeable miles. You are eligible to book up to 48 hours personal rest upon tie-up at the Home Terminal.";
    } else {
      text = formatMiles(remaining) + " miles left to " + formatMiles(next) + " chargeable miles.";
    }
    return {
      miles: current,
      remaining: remaining,
      limit: next,
      next: next,
      reached: reached,
      warnAt: next - MILES_OFF_APPROACH,
      approachMiles: MILES_OFF_APPROACH,
      thresholds: MILES_OFF_THRESHOLDS.slice(),
      level: level,
      approaching: approaching,
      text: text
    };
  }

  function applyMilesChange(current, amount, direction) {
    var cur = num(current);
    var amt = Number(amount);
    if (!isFinite(amt) || amt < 0) return cur;
    var next = direction === "subtract" ? cur - amt : cur + amt;
    if (next < 0) next = 0;
    return Math.round(next * 10) / 10;
  }

  function milesProgress(miles) {
    var st = milesOffStatus(miles);
    var prev = 0;
    for (var i = 0; i < MILES_OFF_THRESHOLDS.length; i++) {
      if (st.miles >= MILES_OFF_THRESHOLDS[i]) prev = MILES_OFF_THRESHOLDS[i];
    }
    if (st.miles >= MILES_OFF_THRESHOLDS[MILES_OFF_THRESHOLDS.length - 1]) {
      return { pct: 100, from: 3225, to: 3225, remaining: 0 };
    }
    var span = st.next - prev;
    var pct = span > 0 ? Math.max(0, Math.min(100, ((st.miles - prev) / span) * 100)) : 0;
    return { pct: pct, from: prev, to: st.next, remaining: st.remaining };
  }

  function tripMilesTotal(trips) {
    var total = 0;
    (trips || []).forEach(function (t) {
      var m = Number(t && t.miles);
      if (isFinite(m) && m > 0) total += m;
    });
    return Math.round(total * 10) / 10;
  }

  function pushAlert(list, alert) {
    if (!alert || !alert.id) return;
    list.push(alert);
  }

  function regulatoryAlerts(st) {
    st = st || {};
    var rs = st.rules || {};
    var out = [];
    if (st.state === "onDuty") {
      if (st.level === "over") {
        pushAlert(out, {
          id: "duty-over",
          kind: "duty",
          level: "block",
          title: "Past the 12-hour duty period",
          body: "You are past the " + (rs.maxDuty || 12) + "-hour DRPR duty limit. Tie up as soon as it is safe, and check the official rules."
        });
      } else if (st.level === "warn") {
        pushAlert(out, {
          id: "duty-warn",
          kind: "duty",
          level: "warn",
          title: "Approaching the 12-hour duty period",
          body: "You are getting close to the " + (rs.maxDuty || 12) + "-hour DRPR duty limit. Plan the tie-up before you run out of time."
        });
      }
    }
    if (st.state === "resting" && st.restPhase === "mandatory") {
      pushAlert(out, {
        id: "rest-min",
        kind: "rest",
        level: "warn",
        title: "Mandatory rest is still running",
        body: "DRPR mandatory rest is not finished yet. Rest up before you can be available for the next call."
      });
    }
    if (st.level7 === "over") {
      pushAlert(out, { id: "cap7-over", kind: "hours", level: "block", title: "Over 60 hours in 7 days", body: "Your rolling 7-day duty total is over the DRPR 60-hour cap. Check the official hours before your next call." });
    } else if (st.level7 === "warn") {
      pushAlert(out, { id: "cap7-warn", kind: "hours", level: "warn", title: "Approaching 60 hours in 7 days", body: "You are close to the DRPR 60-hour / 7-day cap. Watch the remaining hours on Status." });
    }
    if (st.level28 === "over") {
      pushAlert(out, { id: "cap28-over", kind: "hours", level: "block", title: "Over 192 hours in 28 days", body: "Your rolling 28-day duty total is over the DRPR 192-hour cap. Check the official hours before your next call." });
    } else if (st.level28 === "warn") {
      pushAlert(out, { id: "cap28-warn", kind: "hours", level: "warn", title: "Approaching 192 hours in 28 days", body: "You are close to the DRPR 192-hour / 28-day cap. Watch the remaining hours on Status." });
    }
    if (st.levelMonth === "over") {
      pushAlert(out, { id: "month-over", kind: "hours", level: "block", title: "Over the monthly hours limit", body: "Your calendar-month duty total is over the rulebook cap." });
    } else if (st.levelMonth === "warn") {
      pushAlert(out, { id: "month-warn", kind: "hours", level: "warn", title: "Approaching the monthly hours limit", body: "You are close to the calendar-month duty cap." });
    }
    if (st.reset && st.reset.level === "block") {
      pushAlert(out, { id: "reset-block", kind: "rest", level: "block", title: "Reset break needs attention", body: st.reset.text || "A required reset break looks overdue. Check the official rest rules." });
    } else if (st.reset && st.reset.level === "warn") {
      pushAlert(out, { id: "reset-warn", kind: "rest", level: "warn", title: "Reset break coming due", body: st.reset.short || st.reset.text || "A required reset break is coming due. Check the official rest rules." });
    }
    if (st.consecutive && (st.consecutive.level === "block" || st.consecutive.level === "warn")) {
      pushAlert(out, {
        id: "consecutive-" + st.consecutive.level,
        kind: "rest",
        level: st.consecutive.level === "block" ? "block" : "warn",
        title: st.consecutive.level === "block" ? "Consecutive-day rest required" : "Approaching consecutive-day rest",
        body: st.consecutive.text || "Check consecutive-day rest under your rulebook."
      });
    }
    return out;
  }

  function milesOffAlerts(miles) {
    var st = milesOffStatus(miles);
    var out = [];
    if (st.reached) {
      out.push({
        id: "miles-over-" + st.reached,
        kind: "miles",
        level: "block",
        title: formatMiles(st.reached) + " chargeable miles reached",
        body: "You are eligible to book up to 48 hours personal rest upon tie-up at the Home Terminal. Check local terminal rules and Article 18.20."
      });
    }
    if (st.approaching) {
      out.push({
        id: "miles-warn-" + st.next,
        kind: "miles",
        level: "warn",
        title: "48-hour rest is approaching",
        body: "You are within " + MILES_OFF_APPROACH + " miles of " + formatMiles(st.next) + " chargeable miles. A 48-hour rest is approaching. Check local terminal rules."
      });
    }
    return out;
  }

  function buildAlerts(status, miles) {
    return regulatoryAlerts(status).concat(milesOffAlerts(miles));
  }

  function storeGet(store, key) {
    try { return store && store.getItem ? store.getItem(key) : null; } catch (e) { return null; }
  }
  function storeSet(store, key, value) {
    try { if (store && store.setItem) store.setItem(key, value); } catch (e) {}
  }

  function readSeen(store) {
    var raw = storeGet(store, SEEN_KEY);
    if (!raw) return [];
    try {
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch (e) { return []; }
  }

  function unreadAlerts(alerts, store) {
    var seen = {};
    readSeen(store).forEach(function (id) { seen[id] = true; });
    return (alerts || []).filter(function (a) { return a && a.id && !seen[a.id]; });
  }

  function markSeen(alerts, store) {
    var ids = (alerts || []).map(function (a) { return a && a.id; }).filter(Boolean);
    storeSet(store, SEEN_KEY, JSON.stringify(ids));
    return ids;
  }

  function helpMailto(extraBody) {
    var body = "I need help with TrackClock " + APP_VERSION + ".\n\nWhat happened:\n" + (extraBody || "");
    return "mailto:" + HELP_EMAIL + "?subject=" + encodeURIComponent(HELP_SUBJECT) + "&body=" + encodeURIComponent(body);
  }

  function suggestedCallMinutes(terminalType) {
    return terminalType === "away" ? 90 : 120;
  }

  function callLeadTotal(callMinutes, courtesy) {
    var mins = Number(callMinutes);
    if (!isFinite(mins) || mins < 0) mins = 0;
    if (courtesy) mins += COURTESY_MINUTES;
    return mins;
  }

  function earliestCallMs(availableMs, callMinutes, courtesy) {
    var avail = Number(availableMs);
    if (!isFinite(avail)) return null;
    return avail - callLeadTotal(callMinutes, courtesy) * 60000;
  }

  function restHoursUsed(bookedHours, mandatoryHours) {
    var booked = Number(bookedHours);
    var mandatory = Number(mandatoryHours);
    if (!isFinite(booked) || booked < 0) booked = 0;
    if (!isFinite(mandatory) || mandatory < 0) mandatory = 0;
    return Math.max(booked, mandatory);
  }

  function formatCountdown(ms) {
    if (ms == null || !isFinite(ms)) return "—";
    var past = ms < 0;
    var abs = Math.abs(ms);
    var totalSec = Math.floor(abs / 1000);
    var h = Math.floor(totalSec / 3600);
    var m = Math.floor((totalSec % 3600) / 60);
    var s = totalSec % 60;
    var text = h ? h + "h " + String(m).padStart(2, "0") + "m" : m + "m " + String(s).padStart(2, "0") + "s";
    return past ? text + " ago" : text;
  }

  function computeCallFigure(opts) {
    opts = opts || {};
    var tieUpMs = Number(opts.tieUpMs);
    if (!isFinite(tieUpMs)) {
      return { ok: false, reason: "Enter a tie-up date and time." };
    }
    var restHours = restHoursUsed(opts.bookedRestHours, opts.mandatoryRestHours);
    var restUpMs = tieUpMs + restHours * 3600000;
    var availableMs = restUpMs;
    var callMinutes = Number(opts.callMinutes);
    if (!isFinite(callMinutes) || callMinutes < 0) callMinutes = 0;
    var courtesy = !!opts.courtesy;
    var earliestLegalCallMs = availableMs - callMinutes * 60000;
    var courtesyCallMs = courtesy ? earliestLegalCallMs - COURTESY_MINUTES * 60000 : null;
    var nowMs = Number(opts.nowMs);
    if (!isFinite(nowMs)) nowMs = Date.now();
    var manualMs = opts.manualMs == null || opts.manualMs === "" ? NaN : Number(opts.manualMs);
    var hasManual = isFinite(manualMs);
    var kind = opts.manualKind === "onduty" ? "onduty" : "call";
    var callMs = null;
    var onDutyMs = null;
    if (hasManual) {
      if (kind === "onduty") {
        onDutyMs = manualMs;
        callMs = manualMs - callMinutes * 60000;
      } else {
        callMs = manualMs;
        onDutyMs = manualMs + callMinutes * 60000;
      }
    }
    var restViolation = hasManual && onDutyMs < restUpMs;
    var shortCall = hasManual && callMs < earliestLegalCallMs;
    var legal = hasManual ? !(restViolation || shortCall) : null;
    var legalText = "";
    if (!hasManual) legalText = "Enter a call-in or on-duty time to check if it is legal.";
    else if (legal) legalText = "Legal call — rest and call window are both covered.";
    else if (restViolation && shortCall) legalText = "Short call. Violates rest — on-duty is before Rest Up, and the call is earlier than the Earliest Legal Call Time.";
    else if (restViolation) legalText = "Violates rest — on-duty is before Rest Up Time.";
    else legalText = "Short call — the call-in is earlier than the Earliest Legal Call Time.";
    return {
      ok: true,
      restHours: restHours,
      restUpMs: restUpMs,
      availableMs: availableMs,
      earliestLegalCallMs: earliestLegalCallMs,
      courtesyCallMs: courtesyCallMs,
      callMs: callMs,
      onDutyMs: onDutyMs,
      legal: legal,
      restViolation: !!restViolation,
      shortCall: !!shortCall,
      legalText: legalText,
      countdownRestMs: restUpMs - nowMs,
      countdownCallMs: (callMs != null ? callMs : earliestLegalCallMs) - nowMs,
      countdownOnDutyMs: (onDutyMs != null ? onDutyMs : availableMs) - nowMs
    };
  }

  function sharePayload() {
    return {
      title: "TrackClock",
      text: "TrackClock — Duty & Rest Logbook for Rail Crews, by Ironwell Works.",
      url: SHARE_URL
    };
  }

  return {
    APP_VERSION: APP_VERSION,
    SHARE_URL: SHARE_URL,
    HELP_EMAIL: HELP_EMAIL,
    HELP_SUBJECT: HELP_SUBJECT,
    MILES_OFF_LIMIT: MILES_OFF_LIMIT,
    MILES_OFF_THRESHOLDS: MILES_OFF_THRESHOLDS,
    MILES_OFF_APPROACH: MILES_OFF_APPROACH,
    MILES_OFF_WARN: MILES_OFF_WARN,
    nextMilesThreshold: nextMilesThreshold,
    reachedMilesThreshold: reachedMilesThreshold,
    SEEN_KEY: SEEN_KEY,
    FOOTER_LINE: FOOTER_LINE,
    CALL_PRESETS: CALL_PRESETS,
    CALL_CALC_PRESETS: CALL_CALC_PRESETS,
    REST_PRESETS: REST_PRESETS,
    COURTESY_MINUTES: COURTESY_MINUTES,
    AGREEMENT_LIBRARY: AGREEMENT_LIBRARY,
    suggestedCallMinutes: suggestedCallMinutes,
    callLeadTotal: callLeadTotal,
    earliestCallMs: earliestCallMs,
    restHoursUsed: restHoursUsed,
    formatCountdown: formatCountdown,
    computeCallFigure: computeCallFigure,
    milesOffStatus: milesOffStatus,
    applyMilesChange: applyMilesChange,
    milesProgress: milesProgress,
    tripMilesTotal: tripMilesTotal,
    regulatoryAlerts: regulatoryAlerts,
    milesOffAlerts: milesOffAlerts,
    buildAlerts: buildAlerts,
    readSeen: readSeen,
    unreadAlerts: unreadAlerts,
    markSeen: markSeen,
    helpMailto: helpMailto,
    sharePayload: sharePayload
  };
});
