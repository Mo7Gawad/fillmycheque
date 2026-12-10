# fillmycheque - Plan: cheque records with reminders, and the user's own email sender

Version 1.0 - 10 December 2026

Two features, built one after the other in the same working tree:

* **Feature A - Cheque records** (engineer A, first): a record of each real
  print, kept on request, with the statuses Printed, Scheduled, Cashed and
  Cancelled, and reminder emails 10, 3 and 1 day before the cheque date.
* **Feature B - Own email sender** (engineer B, second): a user (and the
  admin) can have their codes and notifications sent by an Apps Script web
  app in their own Google account instead of the default sender (the owner's
  Gmail relay), set up with a step-by-step guide.

Ground rules from [PLAN.md](PLAN.md) section 1 apply to every file (header,
JSDoc, no new dependencies, no secrets, `npm test` and `npm run check` pass).
Extra rules for this work:

* Never write the owner's personal address anywhere: `test/docs.test.js`
  refuses it in the docs. Say "the default sender (the owner's Gmail relay)".
* Every user-visible string goes into `public/js/i18n/en.js` and `ar.js`
  (formal Arabic). New `mail.*` keys also go into `MAIL_EN` in
  `apps-script/Code.gs`; then run `node scripts/build-mail-text.js`.
* DOM only through `h()` / `textContent` (no `innerHTML`, Trusted Types).
* No git commit or push. Do not touch `.env*`, `config.*`, `secrets.*`,
  `credentials.*`.

---

## 1. Feature A - Cheque records

### 1.1 Product rules

* After a **real** print (`printReports.arm('real')` then `afterprint`) the
  page asks "Did the cheque print correctly? Save a record of this cheque?".
  `afterprint` also fires on Cancel, so the wording must cover that. Test
  print and Ctrl+P never ask. "Not now" stores nothing.
* The live form stays on the device. Only a record the user confirms is sent
  and stored, encrypted, in the account, and deleted with the account.
* Statuses: `printed` -> `scheduled` -> `cashed`; `cancelled` can be reached
  from `printed` or `scheduled` and is final (no forward step).
* One step back is allowed to correct a mis-click: `cashed -> scheduled`,
  `scheduled -> printed`, `cancelled -> <status before cancel>` (stored as
  `prev`). The server validates every transition.
* Record details (date, beneficiary, amount, words) cannot be edited after
  creation (they are what was printed). `chequeNo` and `note` can be edited.
  To fix details: delete and save again.
* Reminders only while `scheduled`. Stages 10, 3, 1 days before the cheque
  date, in UAE calendar days (Asia/Dubai, fixed UTC+4, no DST: compute with
  `+4 h`, no `Intl` dependency). Rules in 1.5.

### 1.2 Shared pure module: `public/js/shared/cheques.js` (new, browser and server)

* `CHEQUE_STATUSES = ['printed', 'scheduled', 'cashed', 'cancelled']`.
* `nextStatus(status)`, `canTransition(from, to, prev) -> boolean`,
  `backTarget(item) -> status|null`.
* `uaeDay(ms) -> 'yyyy-mm-dd'` (`new Date(ms + 4h).toISOString().slice(0,10)`),
  `daysUntil(chequeDate, today) -> integer` (UTC date arithmetic on the two
  `yyyy-mm-dd` strings).
* `reminderStage(chequeDate, today) -> 10 | 3 | 1 | null`:
  `left = daysUntil`; `left <= 0 -> null`; `left === 1 -> 1`;
  `left <= 3 -> 3`; `left <= 10 -> 10`; else `null`.
  The stage only goes down over time, so the record keeps only the last
  stage handled (see 1.4).
* `reminderDates(chequeDate) -> [{ stage, day }]` for the UI.
* `normaliseAmount(text) -> '1500.50' | null` (reuse `parseAmount` rules
  from `words.js`; max `999999999999.99`).

### 1.3 Limits (`public/js/shared/limits.js`, A adds)

```
chequeRecordsMax: 300,        // records per account (one file)
chequeScheduledMax: 100,      // scheduled records per account
beneficiaryMax: 200,          // same as the payee input maxlength
chequeWordsMax: 300,          // same as wordsEdit maxlength
chequeNoMax: 20,              // [A-Za-z0-9-]
chequeNoteMax: 140,
reminderStages: Object.freeze([10, 3, 1]),
remindersPerRun: 25,          // emails per cron run, all senders together
reminderBatch: 5,             // parallel sends per batch
reminderSendTimeoutMs: 4000,  // relay timeout inside the cron
reminderStepBudgetMs: 5000,   // no new batch after this much of the run
uaeOffsetMs: 4 * HOUR
```

### 1.4 Data model

**Records file, one per owner**: `cheques/<ownerId>.enc` (owner = user id,
or the admin `workspaceId`). Envelope-encrypted like every object (path-bound
AAD). One file keeps the list to one read and each change to one write.

```json
{ "v": 1, "items": [ {
  "id": "<22>", "rev": 1,
  "status": "printed | scheduled | cashed | cancelled",
  "prev": null,
  "chequeDate": "2026-12-24",
  "beneficiary": "Layla Noor",
  "amount": "1500.50",
  "words": "One Thousand Five Hundred Dirhams and Fifty Fils Only",
  "wordsLang": "en | ar",
  "templateName": "Home - Epson",
  "chequeNo": "000123",
  "note": "",
  "createdAt": "...", "updatedAt": "...",
  "statusAt": { "printed": "...", "scheduled": null, "cashed": null, "cancelled": null }
} ] }
```

**Reminder due index, one global file**: `meta/cheque-due.enc`. Holds only
ids and dates, never cheque content, so the cron never reads every user.

```json
{ "v": 1, "items": [ { "o": "<ownerId>", "k": "u | w", "r": "<recordId>", "d": "2026-12-24", "s": null } ] }
```

* `k`: `u` user, `w` admin workspace (recipient `ADMIN_EMAIL`).
* `s`: last stage handled (`10`, `3`, `1`) or `null`. A record gets a
  reminder when `reminderStage(d, today)` is not null and (`s === null` or
  stage `< s`). This is the "reminder-sent marker": it lives in the index,
  not in the records file, so a sent reminder costs no write in the user's
  file (big write saving). It also makes "each reminder at most once per
  record" hold across Scheduled -> Printed -> Scheduled, because the entry is
  kept (see lazy removal).
* Written when a record becomes `scheduled` with `d > today` (upsert by
  `o`+`r`, keeps `s`). Scheduling with a date of today or earlier writes no
  index entry (no reminder possible).
* **Lazy removal**: leaving `scheduled`, cancelling or deleting a record does
  not touch the index (saves a write). The cron drops an entry when its date
  has passed, when the record is gone, or when the owner no longer exists.
  Account deletion removes the owner's entries at once (1 write, only when
  there are any).

Repository: `server/repo/cheques.js` (new):
`chequesPath(ownerId)`, `list(ctx, owner)`, `create(ctx, owner, input)`
(`409 record_limit`), `update(ctx, owner, id, { rev, status?, chequeNo?, note? })`
(`409 conflict` with `current`, `400 invalid_input` field `status` for a bad
transition, `409 scheduled_limit`), `remove(ctx, owner, id)`,
`removeAll(ctx, owner)`, `normaliseRecord`. All writes through
`secureStore.updateJson` (ifMatch, retries). Validation helpers go in
`server/validate.js` (`validChequeDate` within today-2 years .. today+5
years, `validBeneficiary` = plain text 1..200 with `CONTROL_RE`,
`validChequeNo`, `validWords`).

Due index: `server/repo/cheque-due.js` (new): `DUE_PATH`, `upsert(ctx, entry)`,
`removeOwner(ctx, ownerId)`, `read(ctx)`, `claim(ctx, picks, today)` and
`release(ctx, failed)` used by the cron.

### 1.5 Reminder rules (cron)

Run on day `today = uaeDay(now)` (05:00 UTC = 09:00 UAE):

* Stage today = `reminderStage(d, today)`; due when stage < `s` (or `s`
  null). If scheduled late (for example 5 days before), only the nearest
  stage (10, wording "in 5 days") is sent; earlier stages are never sent in
  a burst. A stage missed because a run failed is sent on the next run only
  while it is still the current stage.
* `d <= today` (the cheque date has come): no email, entry dropped.
* 1-day email: "due to be presented tomorrow; make sure funds are available".
* Order: oldest `d` first; at most `remindersPerRun` emails per run; the rest
  wait for the next run if still applicable.

### 1.6 Routes (`server/routes/cheques.js`, new)

`registerChequeRoutes(router, { prefix, auth, kind })` registered twice, like
`registerTemplateRoutes`:

| Method | Path | Options | Body | Success |
| --- | --- | --- | --- | --- |
| GET | `/api/cheques` | `user`, `reads` | - | `{ items, limits: { max, scheduledMax } }` sorted by `chequeDate` asc, then `createdAt` |
| POST | `/api/cheques` | `user`, `writes`, `writeBudget: 'content'` | `{ chequeDate, beneficiary, amount, words, wordsLang, templateName, chequeNo?, note? }` | `201 { item }` |
| PATCH | `/api/cheques/:id` | same | `{ rev, status?, chequeNo?, note? }` | `{ item }` |
| DELETE | `/api/cheques/:id` | same | - | `{ ok }` |
| (same four) | `/api/admin/workspace/cheques` | `adminWorkspace` (limiter account `ws`) | as above | as above |

* Owner always `ctx.auth.owner` (set by both guards already; confirm in
  `user-guard.js` and `admin-guard.js`). Unknown id -> 404.
* PATCH that sets `status: 'scheduled'` with a future date also upserts the
  due index (`k: 'u'` or `'w'`). Index write failure after the record write:
  log `cheque_due_failed` and still answer 200 (the next schedule or the
  user can re-schedule; document as accepted).
* No audit or activity entries (the user's own data).
* `app.js`: add `chequeRoutes` to `ROUTE_MODULES` after `printRoutes`; the
  workspace registration lives in `cheques.js` `registerRoutes` (both
  prefixes), so `admin-workspace.js` is untouched.

### 1.7 Mail templates (A)

`server/mail/templates.js` `MAIL_TEMPLATES` and `Code.gs` `TEMPLATES` +
`VALUE_RULES` (same rules on both sides), both non-priority:

| Template | Data |
| --- | --- |
| `cheque_due_soon` | `days` (int 2..10), `chequeDate` (`DD-MM-YYYY`, like the print), `beneficiary` (plain text <= 200), `amount` (`^\d{1,3}(,\d{3}){0,3}\.\d{2}$`), `chequeNo` (`^[A-Za-z0-9-]{0,20}$`, may be empty), `place` (`app` or `ws`) |
| `cheque_due_tomorrow` | `chequeDate`, `beneficiary`, `amount`, `chequeNo`, `place` |

* Link built by the script from `APP_URL` only: `/app#cheques` or
  `/admin/workspace#cheques` by `place`.
* Subjects carry no request data. Plural text uses `L(key, { count: d.days })`.
* Text keys (en, professional tone; Arabic formal):
  `mail.chequeSoon.subject` "Reminder: a cheque you issued is due soon",
  `mail.chequeSoon.text#one/#other` "This is a reminder that the cheque below
  is dated {chequeDate}, {count} days from today.",
  `mail.cheque.beneficiary` "Beneficiary: {beneficiary}",
  `mail.cheque.amount` "Amount: AED {amount}",
  `mail.cheque.number` "Cheque number: {chequeNo}",
  `mail.cheque.funds` "Please make sure sufficient funds are available in
  your account by the cheque date so the cheque is not returned.",
  `mail.chequeTomorrow.subject` "Reminder: your cheque is due tomorrow",
  `mail.chequeTomorrow.text` "The cheque below is dated tomorrow,
  {chequeDate}, and may be presented for payment from tomorrow. Please make
  sure the funds are available in your account today.",
  `mail.cheque.why` "You receive this reminder because the cheque is marked
  as Scheduled in your fillmycheque records. Mark it as Cashed once the
  beneficiary has cashed it to stop further reminders.",
  `mail.cheque.open` "Open my cheque records".
* Backward compatibility: additive only. A server with an old `Code.gs`
  gets `bad_template` for reminders; the cron treats it as a failed send
  (claim released, retried next run), sign-in is unaffected. DEPLOYMENT.md:
  "after updating, paste the new Code.gs and MailText.gs into the Apps Script
  project and deploy a **new version of the same deployment** (Deploy ->
  Manage deployments -> Edit -> New version) so the URL stays the same".

**Delivery seam (A creates, B extends)**: `server/mail/deliver.js` (new):

```js
export async function deliverToUser(ctx, user, template, data, lang)  // default relay for now
export async function deliverToAdmin(ctx, template, data, lang)       // default relay, to ADMIN_EMAIL
```

A uses these for reminders only (A does not change existing call sites).
B later routes them through the own-sender logic and moves the existing
call sites onto them.

### 1.8 Cron step `reminders` (`server/routes/cron.js`)

New step right after `digest` (needs no directory). In `runDaily`:
`await step('reminders', () => sendReminders(ctx, run, now))`, output
`reminders: { sent, failed, carried, dropped }`.

1. Read `meta/cheque-due.enc` (1 read). Nothing due and nothing expired:
   return (no write). This is the normal day: **0 writes**.
2. Pick candidates (stage due), oldest first, up to `remindersPerRun`.
3. Group by owner. Per owner (batches of `reminderBatch` in parallel): read
   the user (`getUser`; skip unless `status === 'active'`; missing -> drop
   all its entries) or, for `k: 'w'`, the admin record; read
   `cheques/<owner>.enc` once. Record missing -> drop entry; not
   `scheduled` -> skip (no mark); else candidate confirmed.
4. **Claim** (1 conditional write): set `s` for confirmed picks, drop expired
   and dropped entries.
5. Send each with `deliverToUser` / `deliverToAdmin` using the
   `reminderSendTimeoutMs` timeout, language `mailLang(ctx, user.lang)`.
   No new batch once `reminderStepBudgetMs` of the run is used or the run
   budget is low. After a `MailUnavailableError` with reason `quota` from the
   default sender, stop default-sender sends for this run.
6. **Release** (1 write, only if something failed or was not attempted):
   restore the previous `s` of those entries so the next run retries.
7. Amount formatting for email: `1,500.50` (en-US grouping, Western digits);
   date `DD-MM-YYYY`.

`STORED_PREFIXES` gets `'cheques/'` (re-seal). `OWNER_RE` in `purgeOrphans`
gets `cheques/<id>.enc` (the workspace id is already exempted).
`deleteUserData` (`server/repo/user-data.js`): delete `cheques/<id>.enc` in
both passes and `chequeDue.removeOwner(ctx, id)` (step-wrapped).

Relay timeout per call: add an optional per-call `{ timeoutMs }` to
`createRelayClient().send` (5th argument, an options object) and pass it
through `countingMail`; console relay ignores it.

### 1.9 Front end (A)

* `public/app.html`: new view `<section id="view-cheques">` with root
  `cheques-root`; menu entry `menu-cheques` "Cheque records" (also on the
  workspace page). Do not call it "My cheques" (that is the admin workspace
  name).
* `public/js/app/endpoints.js`: `cheques(id)` -> `/api/cheques[/id]` or
  `/api/admin/workspace/cheques[/id]`.
* `public/js/app/cheques.js` (new, loaded with `import()` like profile):
  list view. Filter radio group (All, Printed, Scheduled, Cashed by
  beneficiary, Cancelled) with counts; sorted by cheque date (upcoming
  first). Each record is a card: date, beneficiary (`bdi`, `dir="auto"`),
  amount (`dir="ltr"`, "AED 1,500.50"), template name, cheque number, note,
  status with icon and words (○ Printed, ℹ Scheduled, ✓ Cashed by
  beneficiary, ✕ Cancelled). Actions: one primary next step ("Mark as
  scheduled" / "Mark as cashed"), "Cancel cheque" (confirm dialog), "Undo:
  back to <status>" (step back), "Edit number or note" (form dialog),
  "Delete record" (confirm dialog). Scheduled cards show "Reminder emails on
  14 Dec, 21 Dec and 23 Dec" from `reminderDates` (past ones left out, and
  "No reminders: the cheque date has passed" when none). Conflicts (409)
  reload the item with a status message. Empty state explains how records
  are made. `429`/`503` follow the existing allowance and paused notices.
* `public/js/app/record-prompt.js` (new): `armRecord(snapshot)` from
  `printCheque()` (the form values at print time: date, payee, amount,
  words as printed and their language, active template name); on the next
  `afterprint` (30 min TTL, same as print-report) it opens the dialog
  (`lib/dialog.js` / `lib/form-dialog.js`): summary of the details,
  editable date, beneficiary and amount fields prefilled (needed when a
  field was unticked or empty), optional cheque number and note, buttons
  "Save record" (primary) and "Not now". Saving offline or failing keeps
  the dialog open with the error and "Try again". Not shown while signed
  out or offline (`offline.isOffline()`).
* `main.js`: wire the view in `views` and `onChange`, add `armRecord` call
  in `printCheque()` only (never in `testPrint()`).
* CSS in `public/css/app.css` with logical properties only.
* Privacy texts (en and ar, plus the default text in the HTML):
  `auth.signin.privacy` -> "The details you type stay on your device. Only
  cheques you choose to save as records are stored, encrypted, in your
  account."; `app.form.privacy` -> "Date, beneficiary and amount stay on
  this device while you type. Only cheques you choose to save as records
  are stored, encrypted, in your account; reminder emails include their
  details. Records are deleted with your account."; `app.form.privacyShort`
  -> "Stays on this device unless you save a record." Update
  `public/index.html`, `public/app.html` defaults; and the repository-root
  `../README.md` sentence when present (it says the details never leave the
  device).

### 1.10 Docs (A)

* SPEC: revision note 1.4; section 1 principle "Cheque content never leaves
  the device" rewritten (live form stays on device; saved records stored
  encrypted; reminder emails carry beneficiary, amount, date, number);
  6.2 paths; new 6.3.11 records file and 6.3.12 due index; 8.3.1 (records
  are content writes); new 9.11 Cheque records; 10.3 new templates; 11 new
  step "Reminders" (after Digest); 12.2/12.3/12.4 (view, modules, no new
  local storage); 14 new control S32 (records encrypted, owner-bound,
  index holds ids and dates only, deleted with the account, reminder
  quota cap).
* SECURITY: assets table, data inventory (records, due index), threat
  notes (reminder content through Gmail), S32.
* DEPLOYMENT: Apps Script redeploy step (new version of the same
  deployment); cron section mentions reminders.

### 1.11 Tests (A)

* `test/cheques-shared.test.js`: transitions table (all allowed and refused
  pairs, back steps, cancelled -> prev), `uaeDay` across the UTC/UAE
  midnight, `reminderStage` for 11, 10, 9, 4, 3, 2, 1, 0, -1 days,
  `reminderDates`, `normaliseAmount`.
* `test/cheques.test.js` (routes, `makeApp`): create/list/patch/delete;
  validation of every field (control characters, lengths, dates out of
  range, unknown fields); owner isolation (user A cannot see/patch B's id;
  user id vs workspace id 404s both ways); rev conflict 409 with `current`;
  `record_limit`, `scheduled_limit`; content budget 503 and monthly 429;
  schedule writes the index once, re-schedule keeps `s`; past date writes no
  index entry; workspace routes under `adminWorkspace` only.
* `test/cron-reminders.test.js`: no due entries -> 0 writes; stage 10 sent
  once, not again next day, stage 3 sent at 3 days, 1 at 1 day with the
  tomorrow template; late schedule at 5 days sends only one (days 5); record
  moved back to printed -> skipped and not marked; deleted record and
  deleted user -> entry dropped; inactive (blocked) user skipped; relay
  failure -> released and retried next run; `quota` error stops further
  default sends; cap `remindersPerRun`; time budget respected
  (`elapsedMs` hook); workspace entry goes to `ADMIN_EMAIL` with
  `place: 'ws'`; Arabic user gets `lang: 'ar'`.
* `test/account-delete.test.js` (extend): records file and index entries
  removed; orphan sweep removes a stray `cheques/<id>.enc`; re-seal covers
  `cheques/`.
* `test/relay-protocol.test.js` / `i18n-dictionaries` (extend): new
  templates and value rules agree between `templates.js` and `Code.gs`;
  `MAIL_EN` matches `en.js`; `MailText.gs` up to date.
* `test/app-modules.test.js` or new `test/cheques-ui.test.js`: pure helpers
  of `cheques.js` and `record-prompt.js` (filter counts, card action
  choice, prompt armed only for real prints and expires after 30 min).
* `i18n-static`: no hard-coded English in the new modules.

---

## 2. Feature B - Own email sender

### 2.1 Product rules

* Default: everything is sent by the default sender (owner's Gmail relay).
* Option: the user's own Google account sends **their** emails through an
  Apps Script web app they deploy. While active it sends: `signin_code`,
  `reset_code`, `pwchange_code`, `password_changed`, `account_locked`,
  `support_change`, `account_deleted`, `cheque_due_soon`,
  `cheque_due_tomorrow`, `sender_test`. Always by the default sender:
  `approved`, `invited`, `setup_code` (no sender can exist yet),
  `email_changed` (the email change resets the sender, see below),
  `admin_digest` unless the admin uses their own sender.
* **No fallback**: once active, a failure of the own sender fails the send.
* Activation needs a successful round trip (a code sent through the new
  sender and typed back).
* Switch back to the default is always possible (user settings, and the
  admin under each user). An admin email change for the user resets the
  user's sender to default in the same user write (the script only sends
  to the old address).
* Admin's own account: included. The admin profile page is a list of cards
  (`public/js/admin/profile.js`), so one more card with the shared
  component is cheap. The admin's own sender sends the `admin_digest` and
  the workspace reminders.

### 2.2 Data model

Stored inside the existing records (no new files, no extra reads on
sign-in, since `users/<id>.enc` is already read there; envelope-encrypted):

`users/<id>.enc` and `admin/account.enc` gain `mail` (add to
`normaliseUser` in `server/repo/users.js` and the admin normaliser in
`server/repo/admin-account.js`; default `{ mode: 'default', own: null, setup: null }`):

```json
"mail": {
  "mode": "default | own",
  "own":   { "url": "https://script.google.com/macros/s/<id>/exec", "secret": "<b64url 43>",
             "since": "...", "by": "user | admin", "failedAt": null, "failReason": null },
  "setup": { "id": "<22>", "secret": "<b64url 43> | null", "secretAt": "...", "url": null,
             "test": { "mac": "hex", "expiresAt": "...", "tries": 0 } | null,
             "tests": [ "iso" ], "startedAt": "..." }
}
```

* `setup` is a separate slot, so reconfiguring never breaks a working
  `own` sender; activation moves `setup` -> `own` and sets `mode: 'own'`.
* Secret: `randomBytes(32).toString('base64url')` (43 printable
  characters, meets the 32..512 rule of `Code.gs`). Returned once by the
  generate route; never returned again by any route or logged.
* Test code: 6 digits, stored as
  `hmacHex(OTP_KEY, 'sender|' + ownerKey + '|' + setup.id + '|' + code)`,
  valid 10 minutes, 5 tries, single use. `tests` keeps send times of the
  last 24 hours (max `senderTestsPerDay`).
* `failedAt` / `failReason`: set when an own-sender send fails, written at
  most once per 24 hours (piggybacks on the sign-in failure path only when
  allowed by `lockWritesAllowed`), cleared on the next activation. Shown in
  settings and in the admin panel.
* Directory entry (`server/repo/directory.js` `entryFromUser`): add
  `sender: 'own'` when `mode === 'own'` (directory written on activation and
  reset only), so the admin users list shows an "Own email" tag without
  reading user files.
* `GET /api/me` adds `mailSender: { mode, failedAt }` (no secret, no URL).

Limits (`limits.js`, B adds): `senderTestTtl: 10 * MINUTE`,
`senderTestTries: 5`, `senderTestsPerDay: 5`, `senderUrlMax: 300`,
`senderFailNoteEvery: DAY`. `server/http/user-limit.js` adds group
`sender`: 10 per hour, 30 per day.

### 2.3 URL rule (no SSRF)

`validRelayUrl(text)` in `server/validate.js`:
`^https://script\.google\.com/(?:macros/s|a/macros/[a-z0-9.-]{1,253}/s)/[A-Za-z0-9_-]{20,200}/exec$`
(second form = Google Workspace accounts), length <= `senderUrlMax`, no
query, no fragment, no credentials, no port.

The client must not follow redirects freely: add a `redirect: 'google'`
mode to `createRelayClient` (`server/mail/relay-client.js`): POST with
`redirect: 'manual'`; on 302/303 accept only a `Location` whose URL is
`https:` and host exactly `script.googleusercontent.com`, then GET it with
`redirect: 'manual'`; anything else -> `MailUnavailableError('redirect')`.
Reply read capped at 8 KB. A Google sign-in HTML page (deployment not open
to "Anyone") parses as non-JSON -> reason `bad_reply`. The default relay
keeps `redirect: 'follow'` (trusted config URL).

### 2.4 The user's relay script

* `apps-script/Code.gs` gets two globals at the top, both `null` in the
  default relay: `var FIXED_TO = null; var FIXED_APP_URL = null;`. When
  `FIXED_TO` is set, `payload.to` must equal it (lower-case compare) or the
  reply is `bad_recipient`; when `FIXED_APP_URL` is set it replaces the
  `APP_URL` Script Property. Add template `sender_test` (`code`,
  non-priority) with keys `mail.senderTest.subject`, `.intro`, `.ignore`.
  Old servers never send it, so the change is backward compatible.
* `scripts/build-user-relay.js` (new, with `--check` like
  `build-mail-text.js`) writes `server/mail/user-relay-source.js` exporting
  `USER_RELAY_SOURCE`: a header comment ("fillmycheque - your own mail
  sender; Script Property RELAY_SECRET"), then `Code.gs` with the two
  globals replaced by the placeholders `__FIXED_TO__` / `__FIXED_APP_URL__`,
  then `MailText.gs`. A JS module, so Vercel bundles it (no runtime file
  reads).
* The server fills the placeholders with `JSON.stringify(email)` and
  `JSON.stringify(config.appOrigin)`, after re-validating both (no line
  breaks, no `</`).
* The only Script Property the user sets is `RELAY_SECRET`.

### 2.5 Server modules

* `server/mail/user-mail.js` (new):
  `senderOf(account) -> { kind: 'default' } | { kind: 'own', url, secret }`;
  `ownClient(ctx, url, secret)` uses `ctx.userRelayFactory` (new app dep,
  default `createRelayClient({ ..., redirect: 'google' })`; tests and the
  dev server inject a fake / console relay marked `[dev mail own]`).
  `OwnMailError extends MailUnavailableError` (`own: true`).
* `server/mail/deliver.js` (from A): `deliverToUser` picks the sender from
  `user.mail` (by template: the list in 2.1); `deliverToAdmin` from the
  admin record. On own-sender failure: throw `OwnMailError` and note
  `failedAt` (rate-limited write). Own-sender sends are not counted in the
  analytics `ms`/`mr` counters (those describe the default relay): call the
  raw client, not `ctx.mail`.
* Move existing call sites to the seam (B): `server/routes/auth.js`
  `sendCode` (signin, reset, pwchange; setup stays default),
  `server/auth/user-account.js` (`account_locked`; add
  `sendQuietlyToUser(ctx, user, template, data, lang)` next to
  `sendQuietly`), `server/routes/me.js` (`password_changed`,
  `account_deleted` - use the record loaded before deletion),
  `server/routes/admin-support.js` `notifyOnce`, `server/routes/cron.js`
  digest (`deliverToAdmin`). `approved`, `invited`, `email_changed` stay on
  `sendQuietly` (default).
* `server/http/router-core.js`: map `OwnMailError` to
  `503 { error: 'own_mail_failed' }` (before the generic
  `MailUnavailableError` -> `mail_unavailable`).
* Sign-in: `own_mail_failed` is only reachable after a correct password
  (codes are sent only then), so it reveals nothing the 503
  `mail_unavailable` answer does not already. `setup/start` and
  `reset/start` keep their neutral 200 answers; their pages add a short
  line "No code? If you set up your own email sender, check it in Google
  Apps Script or ask the admin to switch you back to the default sender."
* `server/repo/mail-sender.js` (new): pure state changes on the `mail`
  object (`startSetup`, `setUrl`, `issueTest`, `verifyTest`, `activate`,
  `reset`), used by both the user and admin routes through `updateUser` /
  `adminAccount.update`.
* Admin email change (`admin-users.js changeEmail`): reset `mail` to
  default in the same write; directory entry updated by the existing write.

### 2.6 Routes

User (`server/routes/mail-sender.js`, new; `{ auth: 'user' }`):

| Method | Path | Limits | Body | Success |
| --- | --- | --- | --- | --- |
| GET | `/api/me/mail-sender` | reads | - | `{ mode, own: { since, by, urlHint, failedAt, failReason } \| null, setup: { step, secretAt, urlHint, testSentAt, testExpiresAt } \| null, email }` (`urlHint` = first 6 and last 4 characters of the id) |
| GET | `/api/me/mail-sender/script` | reads | - | `{ code }` (the filled `USER_RELAY_SOURCE`) |
| POST | `/api/me/mail-sender/secret` | writes + sender, content | `{}` | `{ secret }` (new setup slot; replaces an older setup) |
| POST | `/api/me/mail-sender/url` | writes + sender, content | `{ url }` | `{ ok }`; `400 invalid_input` field `url` |
| POST | `/api/me/mail-sender/test` | writes + sender, content | `{}` | `{ ok, expiresIn }`; `409 setup_incomplete`; `429 too_many_tests`; `502 { error: 'sender_test_failed', reason }` with `reason` in `auth`, `not_configured`, `bad_recipient`, `bad_reply`, `http`, `network`, `redirect`, `quota`, `refused` |
| POST | `/api/me/mail-sender/verify` | writes + sender, content | `{ code }` | `{ ok, mode: 'own' }`; `401 bad_code { triesLeft }`; `410 code_expired` / `code_cancelled` |
| POST | `/api/me/mail-sender/reset` | writes (no content gate: always works) | `{ scope: 'all' \| 'setup' }` | `{ ok, mode }` |

Admin for a user (`{ auth: 'admin' }` for GETs, `adminFresh` for the rest):
the same seven under `/api/admin/users/:id/mail-sender...`; active users only
(`409 invalid_state`); the workspace id answers 404. Test codes go to the
user's address (the admin types the code the user reads out, or the user
finishes from their own settings: the setup slot is shared).

Admin own: the same seven under `/api/admin/me/mail-sender...`
(`admin` / `adminFresh`), recipient `ADMIN_EMAIL`.

Every activation and reset: audit (new actions `user.mail_sender_on` code
`mo`, `user.mail_sender_off` code `mf`, `admin.mail_sender_on` `am`,
`admin.mail_sender_off` `af`; add to `ACTION_CODES`, the admin audit filter
and `detail-text.js`), and an activity item for the user when the admin
made the change. Secret generation and URL changes are not audited (no
value is logged anyway).

### 2.7 Front end (B)

Shared component `public/js/lib/mail-sender.js` (new):
`createMailSenderPanel({ root, base, owner: 'self' | 'admin', onChange })`.

* Status block: "Emails are sent by: fillmycheque (default)" or "Your own
  Gmail (since 10 Dec 2026)"; last failure warning with guidance;
  "Switch back to the default sender" (confirm dialog).
* Wizard (ordered list, one step open at a time, resumes from the server's
  `setup.step`, progress "Step 3 of 6", every step has Back):
  1. Before you start: what changes, no fallback, Google daily limit, the
     emails come from your Gmail address.
  2. Create the project: link `https://script.google.com/home/projects/create`
     (`target="_blank" rel="noopener noreferrer"`), name it.
  3. Copy the code: "Copy script" (fetch `/script`, `navigator.clipboard`),
     plus a read-only textarea fallback; replace everything in `Code.gs`;
     save.
  4. Secret: "Create my secret" -> shown once with Copy; Project Settings ->
     Script Properties -> Add `RELAY_SECRET`. Creating a new one replaces
     the old (warning).
  5. Deploy: Deploy -> New deployment -> Web app; Execute as **Me**; Who
     has access **Anyone**; authorise (Google shows "unverified app":
     Advanced -> Go to project); copy the Web app URL.
  6. Paste the URL -> Save; "Send test code" -> six-box code input
     (`lib/otp-input.js`) -> "Activate". Failure reasons map to fixed help
     texts (for example `auth`: "The secret in Script Properties does not
     match. Copy it again or create a new one.").
* Placement: user profile `public/js/app/profile.js` new card `pf-sender`
  "Email sender" (after Password; add to `PHONE_SECTIONS`); admin
  per-user: new console view `#sender/<uid>` (`public/admin.html`
  `view-sender`, `public/js/admin/main.js` views, new
  `public/js/admin/sender.js` that loads the user's entry and the panel
  with `base = /api/admin/users/<uid>/mail-sender`, step-up through
  `stepup.js` on `stepup_required`); "Email sender" button on active rows
  in `public/js/admin/users.js` plus an "Own email" tag from
  `entry.sender`; admin own: card in `public/js/admin/profile.js` with
  `base = /api/admin/me/mail-sender`.
* Sign-in page (`public/js/pages/signin.js`): message for
  `own_mail_failed`; setup/reset pages: the "No code?" line.
* i18n: `sender.*` (shared component), `admin.sender.*`, `admin.users.*`
  additions, `auth.signin.ownMailFailed`, `mail.senderTest.*`, audit action
  labels, all in en and ar.

### 2.8 Docs (B)

SPEC: revision note 1.5; 4 (no new variable); 6.3.1 / 6.3.10 `mail`;
6.3.2 `sender`; 8.3.1 `sender` limiter group; new 9.12 Mail sender routes;
10 new 10.5 "The user's own relay" (same protocol and HMAC, `FIXED_TO`,
`FIXED_APP_URL`, redirect rule, no fallback); 10.3 `sender_test`;
12.x component and views; 14 new control S33. SECURITY: trust boundary
(user relays), assets (per-user relay secrets), threats (SSRF, relay
pointing at another address, secret disclosure, lost own sender -> admin
reset), S33. DEPLOYMENT: Apps Script redeploy for `FIXED_TO`/`sender_test`,
troubleshooting entry "a user gets no codes" -> admin resets the sender.

### 2.9 Tests (B)

* `test/mail-sender.test.js`: full wizard for a user with a fake relay
  factory (secret shown once and never again; URL validation including
  `http:`, other hosts, `@`, ports, query, Workspace form; test send;
  wrong code tries -> 410; activation; sign-in code then goes only through
  the own relay; own relay failure -> `503 own_mail_failed`, no default
  send; reset by user and by admin [fresh]; email change resets; another
  user's id 404; workspace id 404; audit and activity entries; limits
  (`too_many_tests`, `sender` group).
* `test/relay-client.test.js` (extend): `redirect: 'google'` follows only
  `script.googleusercontent.com`, refuses other hosts and `http:`, caps the
  reply, maps an HTML reply to `bad_reply`.
* `test/user-relay.test.js`: `USER_RELAY_SOURCE` up to date
  (`build-user-relay.js --check`), placeholders filled safely, `Code.gs`
  with `FIXED_TO` refuses another recipient (run `handleRequest` in a
  `node:vm` sandbox with stubbed `PropertiesService`, `CacheService`,
  `LockService`, `MailApp`, `Utilities`, as the existing relay tests do if
  present; otherwise test the pure functions).
* Extend `cron-reminders` / digest tests: reminder and digest through the
  own sender, failure releases the claim and does not fall back.
* `account-delete`: nothing extra stored outside the user record (assert).
* `i18n-*`: new keys in both files, no hard-coded English.

---

## 3. Shared files and hand-off from A to B

| File | A | B |
| --- | --- | --- |
| `server/app.js` | add `chequeRoutes` to `ROUTE_MODULES` | add `mailSenderRoutes`; add `userRelayFactory` to deps/ctx |
| `public/js/shared/limits.js` | cheque and reminder limits | sender limits (append, separate comment block) |
| `server/http/user-limit.js` | - | `sender` group |
| `server/routes/cron.js` | `reminders` step, prefixes | digest and reminders through `deliver.js` own-sender path |
| `server/mail/deliver.js` | create (default relay only) | route by `mail.mode`, `OwnMailError` |
| `server/mail/templates.js`, `apps-script/Code.gs`, `MailText.gs` | 2 reminder templates, value rules | `sender_test`, `FIXED_TO` / `FIXED_APP_URL` |
| `server/mail/relay-client.js` | per-call `timeoutMs` | `redirect: 'google'` mode |
| `server/repo/user-data.js` | delete records and index entries | nothing (data is in the user record) |
| `server/repo/users.js` | - | `mail` field in `normaliseUser` |
| `server/validate.js` | cheque validators | `validRelayUrl` |
| `public/js/i18n/en.js`, `ar.js` | `app.cheques.*`, `app.record.*`, `mail.cheque*`, privacy texts | `sender.*`, `admin.sender.*`, `mail.senderTest.*`, sign-in texts |
| `public/app.html`, `public/js/app/main.js` | cheques view and menu | - |
| `public/js/app/profile.js` | - | sender card |
| `docs/SPEC.md`, `SECURITY.md`, `DEPLOYMENT.md` | revision 1.4 | revision 1.5 |

B starts only after A's `npm test` and `npm run check` pass. B must not
rename A's functions; it extends `deliver.js` behind the same signatures
and re-runs A's tests.

---

## 4. Write budget estimate (Blob, about 2,000 a month)

| Action | Writes |
| --- | --- |
| Save a record | 1 |
| Mark scheduled (future date) | 2 (records + index) |
| Mark cashed / cancelled / step back / edit note / delete | 1 |
| Cron day with no reminder due | 0 |
| Cron day with reminders | 1 claim + 1 release only on failures |
| Own-sender wizard (start to active) | about 5 (secret, url, test, verify + directory) |
| Own-sender reset | 2 (user + directory) |
| Own-sender failure note | at most 1 per account per day |

Typical month, 10 active users x 8 cheques each: 80 x (1 + 2 + 1) = 320
record writes + about 40 cron writes = about 360 (18 % of the budget). All
record and wizard writes are content writes: the per-account allowance (280
a month) and the 70 % content stop already apply, so one account cannot
exhaust the budget. Reads: records page 1 read per view; cron 1 read a day
plus 2 per owner on reminder days.

Email quota (default sender, about 100 a day): reminders are non-priority
(the relay's reserve of 10 stays for security notices), at most 25 per run,
and users with their own sender use their own Google quota.

---

## 5. Order of work

A: shared module + limits -> repo + validators -> routes + tests -> mail
templates + Code.gs + MailText -> cron step + tests -> deletion, orphans,
re-seal -> UI (view, prompt, privacy texts) -> docs -> `npm test`,
`npm run check`.

B: relay-client redirect mode -> Code.gs globals + `sender_test` + build
script -> `mail` field + repo -> deliver.js routing + call-site moves +
router error mapping -> user routes -> admin routes -> UI component, profile
card, admin view, admin own card, sign-in texts -> docs -> `npm test`,
`npm run check`.

---

fillmycheque · Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
For collaboration or licensing: info@gawad.dev
