/**
 * TrackClock feedback helper.
 * Builds a privacy-safe note (rulebook + app version only — never trip logs)
 * and the GitHub Issue / optional form-endpoint payload used to send it.
 *
 * Owner config (edit the two constants below):
 *   FEEDBACK_ENDPOINT  — Formspree / Web3Forms / webhook URL. Empty = GitHub Issue.
 *   FEEDBACK_ACCESS_KEY — optional Web3Forms access key, sent as access_key.
 *   FEEDBACK_CONTACT_EMAIL — public contact address shown as Email feedback.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.RRCFeedback = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var APP_VERSION = "2.3.0";
  var APP_DATE = "2026-12-27";
  var REPO_ISSUES_NEW = "https://github.com/Jeffrey-cloud-code/TrackClock/issues/new";
  var FEEDBACK_ENDPOINT = "";
  var FEEDBACK_ACCESS_KEY = "";
  var FEEDBACK_CONTACT_EMAIL = "contact.ironwellworks@gmail.com";
  var MAX_MESSAGE = 4000;
  var MAX_CONTACT = 120;
  var MAX_TITLE = 80;

  var CATEGORIES = [
    { id: "feature", label: "Feature Idea" },
    { id: "rulebook", label: "Rulebook Request" },
    { id: "bug", label: "Bug Report" },
    { id: "general", label: "General Feedback" }
  ];

  var UPDATES_TOPICS = [
    { id: "feature", label: "Feature Idea" },
    { id: "bug", label: "Bug Report" },
    { id: "rulebook", label: "Rulebook Suggestion" },
    { id: "general", label: "General Feedback" }
  ];

  function trim(s) { return String(s == null ? "" : s).trim(); }

  function categoryById(id) {
    id = trim(id);
    for (var i = 0; i < CATEGORIES.length; i++) {
      if (CATEGORIES[i].id === id) return CATEGORIES[i];
    }
    return CATEGORIES[0];
  }

  function updatesTopicById(id) {
    id = trim(id);
    for (var i = 0; i < UPDATES_TOPICS.length; i++) {
      if (UPDATES_TOPICS[i].id === id) return UPDATES_TOPICS[i];
    }
    return UPDATES_TOPICS[0];
  }

  function updatesMailSubject(topicId) {
    return "[TrackClock Feedback] " + updatesTopicById(topicId).label;
  }

  function updatesMailBody(message) {
    var note = trim(message);
    return (note ? note + "\n\n" : "") + "App version: v" + APP_VERSION;
  }

  function updatesMailtoHref(topicId, message) {
    return mailtoHref(updatesMailSubject(topicId), updatesMailBody(message));
  }

  function hasEndpoint() { return !!trim(FEEDBACK_ENDPOINT); }
  function contactEmail() { return trim(FEEDBACK_CONTACT_EMAIL); }
  function mailtoHref(subject, body) {
    var email = contactEmail();
    if (!email) return "";
    return "mailto:" + email + "?subject=" + encodeURIComponent(subject || "") + "&body=" + encodeURIComponent(body || "");
  }

  function contextFrom(opts) {
    opts = opts || {};
    return {
      rulebook: trim(opts.rulebook) || "Canada DRPR",
      appVersion: APP_VERSION,
      appDate: APP_DATE
    };
  }

  function validate(input) {
    input = input || {};
    var message = trim(input.message);
    var contact = trim(input.contact);
    var cat = categoryById(input.category);
    if (!message) return { ok: false, error: "Please share a short note so we know how to help." };
    if (message.length > MAX_MESSAGE) return { ok: false, error: "Please keep the note under " + MAX_MESSAGE + " characters." };
    if (contact.length > MAX_CONTACT) return { ok: false, error: "Please keep the optional contact under " + MAX_CONTACT + " characters." };
    return {
      ok: true,
      category: cat.id,
      categoryLabel: cat.label,
      message: message,
      contact: contact
    };
  }

  function firstLine(message) {
    var line = trim(message).split(/\r?\n/)[0] || "Feedback";
    if (line.length > MAX_TITLE) line = line.slice(0, MAX_TITLE - 1).replace(/\s+\S*$/, "") + "…";
    return line;
  }

  function issueTitle(parsed) {
    return "[" + parsed.categoryLabel + "] " + firstLine(parsed.message);
  }

  function formatBody(parsed, ctx) {
    ctx = contextFrom(ctx);
    var contact = parsed.contact ? parsed.contact : "not provided";
    return [
      "**Category:** " + parsed.categoryLabel,
      "",
      "**Message:**",
      parsed.message,
      "",
      "**Contact (optional):** " + contact,
      "",
      "---",
      "Rulebook: " + ctx.rulebook,
      "App: TrackClock " + ctx.appVersion + " (" + ctx.appDate + ")",
      "",
      "_Trip logs and personal Time Book data are not included._"
    ].join("\n");
  }

  function copyText(parsed, ctx) {
    return issueTitle(parsed) + "\n\n" + formatBody(parsed, ctx);
  }

  function issueUrl(parsed, ctx) {
    var title = issueTitle(parsed);
    var body = formatBody(parsed, ctx);
    return REPO_ISSUES_NEW + "?title=" + encodeURIComponent(title) + "&body=" + encodeURIComponent(body);
  }

  function payload(parsed, ctx) {
    ctx = contextFrom(ctx);
    var data = {
      category: parsed.categoryLabel,
      message: parsed.message,
      contact: parsed.contact || "",
      rulebook: ctx.rulebook,
      appVersion: ctx.appVersion,
      appDate: ctx.appDate,
      _subject: "TrackClock: " + issueTitle(parsed)
    };
    if (trim(FEEDBACK_ACCESS_KEY)) data.access_key = trim(FEEDBACK_ACCESS_KEY);
    return data;
  }

  function containsPrivateTripData(text) {
    text = String(text || "");
    return /trip logs stay|localStorage|railrestcrew\.v1/i.test(text);
  }

  return {
    APP_VERSION: APP_VERSION,
    APP_DATE: APP_DATE,
    REPO_ISSUES_NEW: REPO_ISSUES_NEW,
    FEEDBACK_ENDPOINT: FEEDBACK_ENDPOINT,
    CATEGORIES: CATEGORIES,
    UPDATES_TOPICS: UPDATES_TOPICS,
    MAX_MESSAGE: MAX_MESSAGE,
    categoryById: categoryById,
    updatesTopicById: updatesTopicById,
    updatesMailSubject: updatesMailSubject,
    updatesMailBody: updatesMailBody,
    updatesMailtoHref: updatesMailtoHref,
    hasEndpoint: hasEndpoint,
    contactEmail: contactEmail,
    mailtoHref: mailtoHref,
    contextFrom: contextFrom,
    validate: validate,
    issueTitle: issueTitle,
    formatBody: formatBody,
    copyText: copyText,
    issueUrl: issueUrl,
    payload: payload,
    containsPrivateTripData: containsPrivateTripData
  };
});
