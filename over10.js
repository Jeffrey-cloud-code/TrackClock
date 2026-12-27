/**
 * TrackClock Over-10 logbook and ClearTrack handoff.
 * Unlimited submissions. Ticket IDs look like TC-YYYYMMDD-XXXX.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TCOver10 = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var CLEARTRACK_ORIGIN = "https://cleartrack.apps.grok.bot";
  var OVER10_URL = CLEARTRACK_ORIGIN + "/api/over10";
  var INBOX_URL = CLEARTRACK_ORIGIN + "/api/inbox";
  var OPEN_URL = CLEARTRACK_ORIGIN + "/";
  var THRESHOLD_HOURS = 10;
  var TICKET_RE = /^TC-\d{8}-[A-Z0-9]{4}$/;
  var ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  var DESK_KEY_HEADER = "X-ClearTrack-Desk-Key";
  var DESK_KEY_STORAGE = "trackclock.deskKey";

  function trim(s) { return String(s == null ? "" : s).trim(); }

  function pad(n) { return String(n).padStart(2, "0"); }

  function ymdCompact(d) {
    d = d || new Date();
    if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}/.test(d)) return d.slice(0, 10).replace(/-/g, "");
    var dt = d instanceof Date ? d : new Date(d);
    if (isNaN(dt.getTime())) dt = new Date();
    return String(dt.getFullYear()) + pad(dt.getMonth() + 1) + pad(dt.getDate());
  }

  function randomSuffix(rng) {
    rng = rng || Math.random;
    var out = "";
    for (var i = 0; i < 4; i++) out += ALPHABET.charAt(Math.floor(rng() * ALPHABET.length) % ALPHABET.length);
    return out;
  }

  function makeTicketId(date, rng) {
    return "TC-" + ymdCompact(date) + "-" + randomSuffix(rng);
  }

  function isTicketId(id) { return TICKET_RE.test(String(id || "")); }

  function isOver10(dutyHours) {
    var n = Number(dutyHours);
    return isFinite(n) && n > THRESHOLD_HOURS;
  }

  function hoursText(dutyHours) {
    var n = Number(dutyHours);
    if (!isFinite(n)) return "";
    return (Math.round(n * 100) / 100).toFixed(2);
  }

  function emptyLog() { return []; }

  function normalizeEntry(raw) {
    raw = raw || {};
    var status = trim(raw.status).toLowerCase() || "pending";
    if (status === "submitted" || status === "pending" || status === "viewed" || status === "won" || status === "lost") {
      /* keep */
    } else if (raw.won) status = "won";
    else if (raw.lost) status = "lost";
    else status = "pending";
    return {
      id: trim(raw.id) || ("o" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)),
      tripId: trim(raw.tripId),
      ticketId: trim(raw.ticketId),
      suppliedAt: trim(raw.suppliedAt),
      date: trim(raw.date),
      onTime: trim(raw.onTime),
      offTime: trim(raw.offTime),
      onDuty: trim(raw.onDuty),
      offDuty: trim(raw.offDuty),
      totalHours: raw.totalHours == null || raw.totalHours === "" ? null : Number(raw.totalHours),
      train: trim(raw.train),
      origin: trim(raw.origin),
      destination: trim(raw.destination),
      terminal: trim(raw.terminal),
      claims: trim(raw.claims),
      comments: trim(raw.comments),
      memberName: trim(raw.memberName),
      status: status,
      viewed: !!raw.viewed || status === "viewed" || !!raw.viewedAt,
      viewedAt: trim(raw.viewedAt),
      repComments: trim(raw.repComments),
      lossStatement: trim(raw.lossStatement),
      posted: !!raw.posted,
      postError: trim(raw.postError),
      createdAt: trim(raw.createdAt) || new Date().toISOString(),
      updatedAt: trim(raw.updatedAt) || null
    };
  }

  function normalizeLog(list) {
    if (!Array.isArray(list)) return [];
    return list.map(normalizeEntry);
  }

  function findByTrip(log, tripId) {
    tripId = trim(tripId);
    if (!tripId) return null;
    for (var i = 0; i < (log || []).length; i++) {
      if (log[i] && log[i].tripId === tripId) return log[i];
    }
    return null;
  }

  function findByTicket(log, ticketId) {
    ticketId = trim(ticketId);
    if (!ticketId) return null;
    for (var i = 0; i < (log || []).length; i++) {
      if (log[i] && log[i].ticketId === ticketId) return log[i];
    }
    return null;
  }

  function upsert(log, entry) {
    log = normalizeLog(log);
    entry = normalizeEntry(entry);
    var idx = -1;
    for (var i = 0; i < log.length; i++) {
      if (entry.tripId && log[i].tripId === entry.tripId) { idx = i; break; }
      if (entry.ticketId && log[i].ticketId === entry.ticketId) { idx = i; break; }
    }
    if (idx < 0) {
      for (var j = 0; j < log.length; j++) {
        if (entry.id && log[j].id === entry.id) { idx = j; break; }
      }
    }
    entry.updatedAt = new Date().toISOString();
    if (idx >= 0) log[idx] = Object.assign({}, log[idx], entry);
    else log.push(entry);
    return log;
  }

  function draftFromTrip(trip, dutyHours, extras) {
    trip = trip || {};
    extras = extras || {};
    var claims = extras.claims != null ? extras.claims : (trip.wageClaim || "");
    if (!claims && trip.claims && trip.claims.length) {
      claims = trip.claims.map(function (c) {
        return [c.type, c.hours != null ? c.hours + " h" : "", c.amount != null ? "$" + c.amount : ""].filter(Boolean).join(" ");
      }).join("; ");
    }
    var comments = extras.comments != null ? extras.comments : (trip.notes || "");
    return {
      tripId: trip.id || "",
      date: trip.date || "",
      onTime: trip.onTime || "",
      offTime: trip.offTime || "",
      onDuty: trip.onDuty || "",
      offDuty: trip.offDuty || "",
      totalHours: dutyHours,
      train: trip.train || "",
      origin: trip.origin || "",
      destination: trip.destination || "",
      terminal: trip.tieUpStation || trip.terminalType || "",
      claims: claims,
      comments: comments,
      memberName: extras.memberName || ""
    };
  }

  function parseDeskKeyFromSearch(search) {
    var raw = String(search == null ? "" : search);
    if (raw.charAt(0) === "?") raw = raw.slice(1);
    if (!raw) return "";
    var params;
    try { params = new URLSearchParams(raw); } catch (e) { return ""; }
    return trim(params.get("deskKey") || params.get("key") || "");
  }

  function deskKeyHeaders(deskKey, extra) {
    var headers = Object.assign({ Accept: "application/json" }, extra || {});
    var key = trim(deskKey);
    if (key) headers[DESK_KEY_HEADER] = key;
    return headers;
  }

  function shareInstallUrl(baseUrl, deskKey) {
    var key = trim(deskKey);
    var base = trim(baseUrl) || "./";
    if (!key) return base;
    return base + (base.indexOf("?") >= 0 ? "&" : "?") + "key=" + encodeURIComponent(key);
  }

  function payloadFromDraft(draft, ticketId, suppliedAt, deskKey) {
    draft = draft || {};
    var payload = {
      ticketId: ticketId,
      suppliedAt: suppliedAt,
      source: "TrackClock",
      violationCategory: "Over 10",
      category: "Over 10",
      incidentDate: draft.date || "",
      date: draft.date || "",
      onDutyTime: draft.onTime || "",
      offDutyTime: draft.offTime || "",
      onDuty: draft.onDuty || "",
      offDuty: draft.offDuty || "",
      totalHours: hoursText(draft.totalHours),
      claimDetails: draft.claims || "",
      claimTicket: ticketId,
      comments: draft.comments || "",
      notes: draft.comments || "",
      trainId: draft.train || "",
      train: draft.train || "",
      terminal: draft.terminal || "",
      origin: draft.origin || "",
      destination: draft.destination || "",
      memberName: draft.memberName || "",
      tripId: draft.tripId || "",
      facts: [
        "Over-10 from TrackClock",
        draft.date ? "Date " + draft.date : "",
        draft.onTime || draft.offTime ? "On " + (draft.onTime || "—") + " / Off " + (draft.offTime || "—") : "",
        draft.totalHours != null ? "Total " + hoursText(draft.totalHours) + " h" : "",
        draft.claims ? "Claims: " + draft.claims : "",
        draft.comments ? "Comments: " + draft.comments : ""
      ].filter(Boolean).join(". ")
    };
    var key = trim(deskKey);
    if (key) payload.deskKey = key;
    return payload;
  }

  function inboxUrl(inboxKey) {
    var key = trim(inboxKey);
    return key ? INBOX_URL + "?key=" + encodeURIComponent(key) : INBOX_URL;
  }

  function statusUrl(ticketIds) {
    var ids = (ticketIds || []).map(trim).filter(Boolean);
    return OVER10_URL + (ids.length ? "?ticketIds=" + encodeURIComponent(ids.join(",")) : "");
  }

  function asArray(data) {
    if (!data) return [];
    if (Array.isArray(data)) return data;
    if (Array.isArray(data.tickets)) return data.tickets;
    if (Array.isArray(data.reports)) return data.reports;
    if (Array.isArray(data.items)) return data.items;
    if (Array.isArray(data.results)) return data.results;
    if (typeof data === "object") {
      var keys = Object.keys(data);
      if (keys.length && keys.every(function (k) { return /^TC-/.test(k); })) {
        return keys.map(function (k) {
          var row = data[k] && typeof data[k] === "object" ? data[k] : {};
          if (!row.ticketId) row = Object.assign({ ticketId: k }, row);
          return row;
        });
      }
    }
    return [];
  }

  function truthy(v) {
    if (v === true || v === 1) return true;
    var s = trim(v).toLowerCase();
    return s === "true" || s === "yes" || s === "won" || s === "lost" || s === "viewed";
  }

  function parseRemote(row) {
    row = row || {};
    var statusRaw = trim(row.status || row.outcome || row.result || row.grievanceStatus).toLowerCase();
    var won = truthy(row.won) || statusRaw === "won" || statusRaw === "allowed" || statusRaw === "allowed_default" || /won|allowed/.test(statusRaw);
    var lost = !won && (truthy(row.lost) || statusRaw === "lost" || statusRaw === "denied" || /lost|denied|declined/.test(statusRaw));
    var viewedAt = trim(row.viewedAt || row.viewed_at || row.seenAt || row.readAt);
    var viewed = truthy(row.viewed) || truthy(row.viewedByRep) || truthy(row.viewedByUnion) || !!viewedAt || statusRaw === "viewed";
    var status = "pending";
    if (won) status = "won";
    else if (lost) status = "lost";
    else if (viewed) status = "viewed";
    else if (statusRaw === "submitted" || statusRaw === "inbox" || statusRaw === "open") status = "submitted";
    return {
      ticketId: trim(row.ticketId || row.ticket_id || row.claimTicket || row.id),
      suppliedAt: trim(row.suppliedAt || row.supplied_at || row.receivedAt),
      viewed: viewed,
      viewedAt: viewedAt,
      repComments: trim(row.repComments || row.rep_comments || row.commentsFromRep || row.unionComments || row.representativeComments),
      status: status,
      won: won,
      lost: lost,
      lossStatement: trim(row.lossStatement || row.loss_statement || row.loss || row.resolvedNote || row.statement)
    };
  }

  function applyRemote(entry, remote) {
    entry = normalizeEntry(entry);
    remote = parseRemote(remote);
    if (remote.ticketId && entry.ticketId && remote.ticketId !== entry.ticketId && remote.ticketId !== entry.id) {
      /* still apply if caller matched */
    }
    if (remote.suppliedAt && !entry.suppliedAt) entry.suppliedAt = remote.suppliedAt;
    if (remote.viewed) {
      entry.viewed = true;
      if (remote.viewedAt) entry.viewedAt = remote.viewedAt;
    }
    if (remote.repComments) entry.repComments = remote.repComments;
    if (remote.lossStatement) entry.lossStatement = remote.lossStatement;
    if (remote.won) entry.status = "won";
    else if (remote.lost) entry.status = "lost";
    else if (remote.viewed && entry.status !== "won" && entry.status !== "lost") entry.status = "viewed";
    else if (remote.status === "submitted" && entry.status === "pending") entry.status = "submitted";
    entry.updatedAt = new Date().toISOString();
    return entry;
  }

  function mergeStatus(log, remotePayload) {
    log = normalizeLog(log);
    var rows = asArray(remotePayload).map(parseRemote);
    rows.forEach(function (remote) {
      if (!remote.ticketId) return;
      for (var i = 0; i < log.length; i++) {
        if (log[i].ticketId === remote.ticketId) {
          log[i] = applyRemote(log[i], remote);
          break;
        }
      }
    });
    return log;
  }

  function visualState(entry) {
    entry = entry || {};
    if (entry.status === "won") return "won";
    if (entry.status === "lost") return "lost";
    if (entry.ticketId) return "pending";
    return "none";
  }

  function ticketIds(log) {
    return normalizeLog(log).map(function (e) { return e.ticketId; }).filter(Boolean);
  }

  return {
    CLEARTRACK_ORIGIN: CLEARTRACK_ORIGIN,
    OVER10_URL: OVER10_URL,
    INBOX_URL: INBOX_URL,
    OPEN_URL: OPEN_URL,
    THRESHOLD_HOURS: THRESHOLD_HOURS,
    DESK_KEY_HEADER: DESK_KEY_HEADER,
    DESK_KEY_STORAGE: DESK_KEY_STORAGE,
    parseDeskKeyFromSearch: parseDeskKeyFromSearch,
    deskKeyHeaders: deskKeyHeaders,
    shareInstallUrl: shareInstallUrl,
    makeTicketId: makeTicketId,
    isTicketId: isTicketId,
    isOver10: isOver10,
    hoursText: hoursText,
    emptyLog: emptyLog,
    normalizeEntry: normalizeEntry,
    normalizeLog: normalizeLog,
    findByTrip: findByTrip,
    findByTicket: findByTicket,
    upsert: upsert,
    draftFromTrip: draftFromTrip,
    payloadFromDraft: payloadFromDraft,
    inboxUrl: inboxUrl,
    statusUrl: statusUrl,
    parseRemote: parseRemote,
    applyRemote: applyRemote,
    mergeStatus: mergeStatus,
    visualState: visualState,
    ticketIds: ticketIds,
    asArray: asArray
  };
});
