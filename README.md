# TrackClock — Duty & Rest Logbook for Rail Crews

TrackClock by Ironwell Works. Unofficial, mobile-first Duty & Rest Logbook for rail crews worldwide.
Canada (Transport Canada Duty & Rest Period Rules) is the default rulebook. Other presets cover the US, UK, Australia, New Zealand, and a custom worldwide rulebook.
Works offline, needs no account, and keeps every trip in the browser on the device (localStorage). Over-10 reports go to ClearTrack only when the crew member submits them.
Rulebooks are reference presets — always verify against your local collective agreement and regulator.

## Open it
- Live app: [https://jeffrey-cloud-code.github.io/TrackClock/](https://jeffrey-cloud-code.github.io/TrackClock/)
- Online: host this folder on any static host (itch.io HTML5 upload, GitHub Pages at `/TrackClock/`). `index.html` is the entry file. Asset paths are relative, so the same files work at `/TrackClock/` and when opened locally.
- Locally: open `index.html` in a browser.
- Phone: open the hosted link. Use **Install** in the header, or the install banner: Android Chrome can install in one tap; iPhone Safari is Share → Add to Home Screen. It then opens like an app and works offline.
- Home-screen icon: a brass railroad pocket watch resting on a warm timber-and-rail track.

## Screens
- **Welcome** – landing tab with a plain-English overview, quick-launch cards for Status, Log trip, Time Book, Utility, Statement Calendar, and Updates, plus Share and Add to Home Screen.
- **Utility** – Call Figure Time Calculator, 48-Hour Miles Calculator, Statement Calendar & Evidence Tracker, CRA Meal/Tax helper, Share & Add to Home Screen, Check for Updates, Support TrackClock tip, and Help / Report Issue.
- **Message Centre** – dedicated screen opened from the top-right **Message Centre** button, with an unread/active badge for DRPR duty/rest heads-ups, 48-hour mileage rest at 1,075 / 2,150 / 3,225 chargeable miles, and upcoming Statement Calendar / grievance deadline alerts.
- **Library** – dedicated screen opened from the top-right **Library** button, with collapsible Collective Agreement & Awards tabs and clickable source links.
- **Time & Call Figure Calculator** – always available in Utility, even with no trip logged. Enter tie-up date and time (or Use Last Logged Trip / Now), rest booked pills, Kaplan call windows, optional 30-min courtesy call, and a manual call-in or on-duty time. Rest Up, Earliest Legal Call Time, Courtesy Call Time, legal/short-call status, and countdowns update as you type.
- **Statement Calendar** – month calendar and Upcoming & Active Statements list for Formal Investigations, notices, witness follow-ups, and 60-day grievance deadlines. Each statement has an evidence packet, Pull from Logged Trip, a local photo/file checklist, and Copy Evidence Summary.
- **Status** – live on-duty / resting / available state, Rest up at, Available (and Earliest call if a call lead is set),
  rolling 7-day (60 h), 28-day (192 h), 14-day reference (112 h) and year-to-date (2,500 h reference) bars, reset-break tracker, warnings.
- **Log trip** – fast phone entry: date, train/symbol, subdivision, origin → destination, tie-up terminal (home / away / remote home),
  on-duty and off-duty times (overnight tie-ups roll to the next day automatically), next-day tick, deadhead, short claim,
  end-of-duty reason for trips over 12 h, room-ready time away from home, rest booked and held away as hours and minutes
  (stored as decimal hours, same as before), optional crew members with remembered names, miles, wage claim, notes.
  A live preview shows duty time, rest, rest up, available, undisturbed 8 h and rolling totals before saving.
  Leave the off-duty time blank to start an open trip; **Tie up now** on Status finishes it.
  A trip over 10 hours opens the Over-10 Report Notification so the crew can submit it to ClearTrack or edit the times first.
- **Time Book** – ledger grouped by month or semi-monthly (1–15 / 16–end), search, short-claim filter, tap a trip to edit or delete,
  CSV export, print. On phones the ledger shows as cards. The Over-10 Log keeps every submitted ticket with no cap.
  Pending Over-10 rows glow metallic crimson. Won grievances turn green. Lost grievances return to normal styling and show the union Loss Statement.
- **CRA Meals (TL2)** – Canadian simplified-method meal claim estimator. Builds round trips from home-terminal on-duty to
  home return off-duty, groups them by AFHT, and totals eligible meals for the tax year. Shown by default for Canada; can be
  turned on or hidden in Settings.
- **Rules** – plain summary of the active rulebook (Canada DRPR by default), plus a link to **Updates**.
- **Updates** – changelog for TrackClock, plus **Check for Updates**, **Force Refresh App**, and **We'd love to hear your ideas**. Open it from the header, Rules, or Settings. TrackClock has no ads or promo banners.
- **Message Centre** – header **Message Centre** button with an unread/active badge. Heads-ups when you are approaching DRPR duty or rest limits, or a 48-hour mileage rest at 1,075 / 2,150 / 3,225 chargeable miles.
- **48-Hour Miles Calculator** – enter current period miles, add or subtract trips or custom amounts, and see miles left to the next 48-hour rest with a progress bar. Cites Article 18.20. After book-off, Status shows Call Figure, Rest Up Time, and the rest booked, citing Articles 57.01 / 80.01 and the 2025 Kaplan Award.
- **Library** – Collective Agreement & Awards Library with collapsible tabs and external links to the consolidated agreements, Kaplan Award, mileage-rest awards, and DRPR AFHT pilot.
- **Help, Share & Install** – Copy Link / Share for `https://jeffrey-cloud-code.github.io/TrackClock/`, Add to Home Screen steps, an older-version reinstall notice, and **Help / Report a Technical Difficulty**.
- **Settings** – railroad and ruleset, time zone, home terminal, pay estimate, default call window and courtesy call, alert toggles, display preferences, CRA meal rates, ClearTrack keys, JSON backup/restore, CSV export, example trips, and delete all.
- **Feedback** – a footer link on every screen, plus a Settings card. Opens a short form for a feature idea, rulebook request, bug report, or general note.
  Contact is optional. The note includes the active rulebook name and app version only — never trip logs. With no extra setup, **Send on GitHub**
  opens a pre-filled issue on this repository, and **Copy feedback** is there for anyone without a GitHub account.
  The Updates page also has an inline form: pick a topic, write a note, then **Send Feedback** to open a pre-filled email to `contact.ironwellworks@gmail.com`, or **Copy Email** if the phone has no mail app.

## Over-10 and ClearTrack
- The Over-10 Log has no item cap.
- Submitting posts to `https://cleartrack.apps.grok.bot/api/over10`. If that route is unavailable, TrackClock posts the same Over-10 form to the live ClearTrack inbox.
- A union desk key can be entered in Settings, or opened from a shared link such as `https://jeffrey-cloud-code.github.io/TrackClock/?key=YOUR_DESK_KEY` (or `?deskKey=`). TrackClock saves the key in localStorage and sends it as the `X-ClearTrack-Desk-Key` header and `deskKey` body field.
- **Refresh Status** polls `GET https://cleartrack.apps.grok.bot/api/over10?ticketIds=...` for viewed, comments, won, and lost updates.
- If the phone is offline, the ticket stays in the Over-10 Log and **Open in ClearTrack** is offered.

## Rules encoded (public Transport Canada DRPR, freight rules in force 25 May 2023)
- 12 h maximum duty (s. 7.1); +45 min admin/briefing only (s. 7.6); deadhead/re-crew/wait (s. 7.7); emergency up to +4 h (s. 7.8).
- Rest extension after long duty: by the time over 12 h or until 08:00, whichever extension is shorter (ss. 7.7, 7.8).
- Rest 12 h at the home terminal (s. 8.1); 10 h away from home or at a remote home terminal (ss. 8.2, 8.3); away rest starts when the room is ready.
- 8 h undisturbed in each rest period (s. 8.4).
- Booked rest (agreement practice, e.g. up to 24 h at home) can delay availability, never shorten mandatory rest.
- 60 h / 7 days and 192 h / 28 days, rolling (ss. 9.1, 9.2); reset breaks do not zero them.
- Freight reset break: at least 32 h (36 h option) with two 8 h undisturbed periods between 22:00 and 08:00, beginning within any 7 days (s. 10.1).

## Tests
`node tests/ux.test.js`
`node tests/rulesets.test.js`
`node tests/cra.test.js`
`node tests/feedback.test.js`
`node tests/over10.test.js`
`node tests/updates.test.js`
`node tests/alerts.test.js`
`node tests/statements.test.js`

## Files
index.html, styles.css, rules.js (DRPR engine from Canadian Crew Log), engine.js (Time Book logic), app.js (screens),
sw.js + manifest.webmanifest (offline/install on https; HTML, CSS, JS, and the manifest are network-first), install.js (Add to Home Screen helper), feedback.js (feedback notes),
over10.js (Over-10 tickets and ClearTrack handoff), updates.js (changelog), alerts.js (Message Centre and miles-off heads-ups), statements.js (Statement Calendar and evidence packets), icons/, tests/, screenshots/.

Not affiliated with any railway, regulator or union. Not an official timeslip, crew system or clearance to work.

## v1.1 — Country / ruleset and time zone
- **Settings → Country, railroad & time zone**: choose Canada — Transport Canada DRPR (default), United States — FRA Hours of Service
  (49 USC 21103 / 49 CFR 228), or Custom / other railroad (any country) with your own max duty, home/away rest, 7-day cap,
  28-day or monthly cap and reset-break hours. Optional railroad / employer name appears in the header and on printed / CSV Time Books.
- **US FRA**: 12 h max on duty; 10 h off-duty rest; limbo time (waiting for / in deadhead to final release) entered per trip — rest starts
  at final release and grows by the amount on-duty + limbo exceeds 12 h; 276 h per calendar month (progress bar); consecutive-day
  tracker (6 consecutive start days → 48 h off at home terminal; 7 → 72 h).
- **Time zone**: defaults to the device zone; pick a North American railroad zone, UTC, or type any IANA zone. The clock, rest-up,
  available, earliest-call and ledger times are shown in that zone with a short label (MST, CST, EST, PST…). Trip times are stored
  as entered wall-clock times in the selected zone; durations are true elapsed hours across daylight-saving changes.
- Header badge shows railroad (if set), active ruleset and time-zone label.
- Tests: `node tests/ux.test.js`.

## v1.11 — CRA TL2 simplified meal claims
- **CRA Meals (TL2)** tab for the simplified method in Guide T4044 and Form TL2: $23 CAD per meal by default, one meal after
  every 4 hours away from the home terminal, maximum 3 meals per 24-hour period from departure, and a 50% deduction estimate
  for railway / standard transport employees. Meal rate and deduction percent are editable in Settings.
- Round trips are built from logged Time Book trips (on-duty leaving home through off-duty back at home) and grouped by AFHT.
  Manual round trips can be added in the Meals view. CSV export and a printable TL2 summary are included.
- Estimator only — verify with a tax preparer or CRA before filing.

## v1.10 — Worldwide rulebooks
- Status, Rules and Settings have a **Country / rest rulebook** selector. Canada DRPR stays the default, so existing Canadian users see the same calculations.
- Presets: Canada DRPR, US FRA Hours of Service, UK ORR / Hidden Fatigue Limits, Australia ONRSR baseline (customisable), New Zealand baseline (customisable), and Custom / Worldwide.
- Distance can be shown in miles or kilometres, with Auto (miles for US/UK, km otherwise). Saved trip numbers are not converted.
- Older Time Books without a rulebook or distance unit keep Canada and miles.

## v1.9 — Hours & minutes, crew, install
- Durations (rest booked, held away, limbo, claim hours, custom rule hours, pay-stub hours) are entered as **Hrs** and **Min**. The Time Book still stores decimal hours, so older trips, rest math, and backups stay the same. Screens show `8h 45m` plus the decimal when it helps payroll.
- Optional **Crew members** on each trip (Engineer, Conductor, Trainee/Brakeman, or any role). Names are remembered on this device for tap-to-fill. They show on the trip card, in search, in print, and in the CSV.
- **Install** in the header, a dismissible banner, and a Settings guide: one-tap install when the browser offers it, two-step Add to Home Screen on iPhone Safari, and a short tip on a computer. Hidden when the app is already installed. Dismissal is remembered on this device.

## v1.12 — Feedback
- **We'd love to hear your feedback** is on every screen footer and as a Settings card. The form asks for a category, a note, and an optional name or email.
- Default delivery needs no backend: the app opens `https://github.com/Jeffrey-cloud-code/TrackClock/issues/new` with the category, title, and formatted body. **Copy feedback** covers crews without a GitHub account. Crews can also email `contact.ironwellworks@gmail.com`.
- To send notes straight to an inbox later, set `FEEDBACK_ENDPOINT` in `feedback.js` to a Formspree, Web3Forms, or webhook URL. For Web3Forms, also set `FEEDBACK_ACCESS_KEY`. Leave both empty to keep the GitHub Issue flow.

## v2.0 — TrackClock and ClearTrack
- Rebranded to **TrackClock** by **Ironwell Works**, with the TCRC red, white, and black palette.
- Unlimited Over-10 Log, submit-or-edit modal, TrackClock Ticket IDs, and live ClearTrack status sync.

## v2.1 — Pocket-watch icon, TrackClock paths, desk key
- Home-screen icon is a brass railroad pocket watch on a warm timber track.
- GitHub Pages lives at `/TrackClock/`. Feedback issues open on the TrackClock repository.
- ClearTrack desk keys auto-save from `?key=` or `?deskKey=` share links.

## v2.2 — Automatic updates, Updates page, Teamsters / TCRC banner
- Service worker is network-first for HTML, CSS, JS, and the manifest, with cache fallback offline. A new worker reloads the page once so phones pick up the latest look and fixes.
- **Updates / What's New** page, header pill, and a one-time upgrade banner.
- Slim Teamsters / TCRC ClearTrack banner. Independent app; not an official union endorsement.
- ClearTrack crimson (`#c8102e`) and charcoal (`#111111`) stay the primary look, with warm brass accents. Saved RailRestCrew trips, CRA meals, roster, and Over-10 logs still carry over from `railrestcrew.v1`.

## v2.2.1 — Ad-free
- Teamsters / TCRC banner, What's New header pill, and upgrade promo strip are removed. TrackClock stays 100% ad-free.
- The Updates page stays available from Rules and Settings. Service worker cache is `trackclock-v2.2.1`.

## v2.2.2 — Feedback on Updates
- The Updates page has a **We'd love to hear your ideas** card for feature ideas, rulebook tweaks, and bug reports.
- **Send Feedback** opens a pre-filled email to `contact.ironwellworks@gmail.com` with subject `[TrackClock Feedback] <Topic>` and the app version. **Copy Email** is there for phones without a default mail app.
- Service worker cache is `trackclock-v2.2.2`. TrackClock stays 100% ad-free.

## v2.3.0 — Message Center, share, install, and help
- **Message / Alert Center** with an unread badge for approaching DRPR limits and 48-hour mileage rest at 1,075, 2,150, and 3,225 chargeable miles.
- **48-Hour Miles Calculator** adds or subtracts trip or custom miles and shows miles left to the next threshold.
- After book-off, Status shows Call Figure, Rest Up Time, and the rest booked, with the 60-minute revise-rest note.
- Call time presets follow the 2025 CPKC/TCRC Kaplan Award (90 min AFHT, 2 hr Home Terminal) plus 2.5 / 3.5 / 4 hr local options, a custom input, and an optional 30-min courtesy call.
- **Collective Agreement & Awards Library** uses collapsible tabs with clickable source links for the consolidated agreements, 2025 Kaplan Award, mileage-rest awards, and the DRPR AFHT pilot.
- **Welcome** and **Utility** tabs keep the phone layout clean: Welcome explains the app, Utility holds the crew tools.
- Warm night-shift palette with lantern-amber accents, a Welcome rail banner, and light inline SVG tool icons.
- **Share TrackClock** with Copy Link and Share, plus a plain-English Add to Home Screen guide.
- Older home-screen copies: remove the old icon and re-add TrackClock from the live link.
- **Help / Report a Technical Difficulty** emails `contact.ironwellworks@gmail.com`.
- Footer: Created by Ironwell Works · © 2026 Ironwell Works. All rights reserved.
- **Check for Updates** fetches a cache-busted `version.json`, updates the service worker, and reloads when a newer copy is ready. If you are already current, it says so and offers Force Refresh App.
- Service worker cache is `trackclock-v2.3.0`. HTML, CSS, JS, JSON, and the manifest stay network-first. The Stripe tip link, pocket-watch icon, and ad-free look stay the same.

## v2.4.0 — Statement Calendar & Evidence Tracker
- **Statement Calendar** in Utility: tap a day to log a Formal Investigation / Statement, Notice Received, Witness / Follow-up, or Grievance Deadline.
- The **60-day grievance filing deadline** is calculated from the decision or event date. Color-coded day badges and an **Upcoming & Active Statements** list keep every date in view.
- Each statement has an **Evidence & Easily Obtained Info Packet**: incident and notice details, train and shift facts, people and records, and a quick evidence checklist.
- **Pull from Logged Trip** fills train, subdivision, on-duty, tie-up, hours, rest booked, and Home / AFHT terminal from a saved Time Book trip.
- Photos and files stay on this device, with a size guard. **Copy Evidence Summary** builds a plain-text packet for a union rep or ClearTrack.
- Welcome **quick-launch cards** open Status, Utility, and the Statement Calendar.
- **Time & Call Figure Calculator** stays interactive with no trip logged, and checks whether a typed call or on-duty time is legal.
- **Message Centre** is a dedicated screen from the top-right button, so Utility stays focused on crew tools and calculators.
- **Library** is a dedicated screen for the Collective Agreement & Awards Library.
- Message Centre also lists upcoming Statement Calendar dates and 60-day grievance deadline alerts.
- Service worker cache is `trackclock-v2.4.0`. Existing v2.3.0 tools, the Stripe tip link, Help / Report Issue, and the Ironwell Works footer stay the same.

## License & Copyright

© 2026 Ironwell Works (Ontario BIN 1001862103). All rights reserved. No license is granted to copy, redistribute, or resell this software.
