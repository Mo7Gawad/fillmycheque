# fillmycheque - Technical Specification

Version 1.0 - 7 December 2026

This document is the technical specification for **fillmycheque**, the online
successor of the offline single-file Cheque Printer (referred to here as "V1").
It turns the agreed product design (architecture, security decisions and page
designs) into concrete files, data shapes, routes and rules. Where this
document and the design differ, this document wins for implementation detail;
where it is silent, follow the design.

Revision 1.1 (documentation module): the folder layout in section 2 now
lists the helper modules added during the build (`deps.js`, `validate.js`,
`user-limit.js`, `code-quota.js`, `user-data.js`, `timing.js`,
`user-account.js`, `admin-factors.js`, `dev-seed.js`, `check.js`), and the
note under 14.1 now describes the photo picker as built (no `capture`
attribute, see 12.3). Deployment steps and the security overview are in
[DEPLOYMENT.md](DEPLOYMENT.md) and [SECURITY.md](SECURITY.md).

Revision 1.2 (admin workspace): the admin can print cheques with their own
templates and photos from the console ("My cheques", page `/admin/workspace`)
under the same admin sign-in. New: `workspaceId` in the admin record
(6.3.10), the `adminWorkspace` guard (7.2), the `ws` limiter account
(8.3.1), the routes in 9.8, the cron orphan rule for the workspace (11),
`endpoints.js` and `workspace.js` (12.3) and control S29.

Revision 1.3 (analytics): completed print dialogs are counted (counts only,
never cheque contents) through `POST /api/prints` and
`POST /api/admin/workspace/prints` (9.9), and the console has an Analytics
view (`#analytics`, 9.10) with prints over time, active users, the access
funnel, sign-ins, emails and storage operations. The counters live in the
existing monthly usage files (6.2, `days` and `people`) and ride the meter's
flushes, so they add very few writes (section 3). New: `stats.js`,
`analytics.js` (repo), `prints.js`, `admin-analytics.js`, `print-report.js`,
the admin `analytics.js`, `analytics-model.js` and `charts.js` (section 2),
the `reports` limiter group (8.3.1), the monthly `stats` step of the daily
job (11), the `fmc.<tag>.prints.v1` key (12.4) and controls S30 and S31.

Revision 1.4 (cheque records): after a real print the page asks whether to
keep a record of the cheque. Only a record the user confirms is sent; it is
stored encrypted in the account (`cheques/<ownerId>.enc`, 6.3.11), moves
through Printed, Scheduled, Cashed by beneficiary and Cancelled (with one
step back to correct a mis-click), and is deleted with the account. While a
cheque is Scheduled, the daily job sends reminder emails 10, 3 and 1 day
before its date (UAE days), found through a due index that holds ids and
dates only (`meta/cheque-due.enc`, 6.3.12). New: principle 1 rewritten, the
paths in 6.2, the routes in 9.11, the templates `cheque_due_soon` and
`cheque_due_tomorrow` (10.3), the `reminders` step (11), the `#cheques` view,
`cheques.js` and `record-prompt.js` (12.2, 12.3), `shared/cheques.js`,
`repo/cheques.js`, `repo/cheque-due.js`, `routes/cheques.js` and
`mail/deliver.js` (section 2), and control S32.

Revision 1.5 (own email sender): a user, and the admin, can have their codes
and notices sent by an Apps Script web app in their own Google account
instead of the default sender (the owner's Gmail relay). A step-by-step
guide in the profile (and, for a user, in the admin console under the user)
serves a copy of the relay script fixed to the account's address, creates a
per-account secret shown once, takes the web app URL and activates the
sender only after a test code sent through it is typed back. There is no
fallback: while the own sender is active its failures fail the send
(`503 own_mail_failed`), and the user or the admin switches back to the
default sender. New: the `mail` field (6.3.1, 6.3.10), `sender` in the
directory (6.3.2), the `sender` limiter group (8.3.1), the routes in 9.12,
the `sender_test` template (10.3), the user's own relay (10.5), the panel
and the `#sender` console view (12.2, 12.3), `mail/user-mail.js`,
`mail/user-relay-source.js`, `repo/mail-sender.js`, `routes/mail-sender.js`
and `scripts/build-user-relay.js` (section 2), and control S33. No new
environment variable (section 4).

Revision 1.6 (cheque setup): the cheque sits at the Middle (default),
Right side or Left side of a portrait A4 page, top edge first; a template is
for Emirates NBD (known layout) or another bank measured with a 7-step
ruler wizard, and stores its cheque (bank, size, placement), field widths
and a "ready" flag (template version 2, 6.3.5). Templates stored before are
read as Emirates NBD at the Middle with the old page offset moved into their
shift, so they print on exactly the same spot, and are written as version 2
only by the user's next save (no extra writes). New: the "Get your printer
ready" card, a test print on plain A4 with a 10 cm scale line, the
whole-text adjust screen, the first-print settings card, Ctrl+Enter, the
Printing guide (`#guide`), the `X-Layout: 2` request header with
`409 reload_required` for pages loaded before the change (7.3, 7.4), the
`/ready` routes (9.4, 9.8), the cheque block and cm units in admin support
mode (9.6), audit and activity details in cm, `shared/cheque-geometry.js`,
`lib/svg.js`, `app/setup.js`, `setup-art.js`, `print-help.js` and `guide.js`
(section 2), the placement and test page rules (13) and control S34. All
measures the user sees are in cm; storage and the API stay in mm.

Contents

1. Scope and principles
2. Architecture and folder layout
3. Platform limits and budgets
4. Configuration (environment variables)
5. Cryptography
6. Storage and data model
7. Sessions, cookies and request guards
8. Rate limits, lockouts and quotas
9. API reference
10. Email relay protocol (Google Apps Script)
11. Daily cron job
12. Front end: pages, modules and client storage
13. Printing and calibration (parity with V1)
14. Security controls checklist
15. Logging and privacy
16. Local development and tests

---

## 1. Scope and principles

fillmycheque prints the date, beneficiary, amount in words and amount in
figures onto a user's own pre-printed bank cheque, using a per-user
calibration template. It currently supports the Emirates NBD cheque layout
(AED), exactly as V1.

Principles that drive every decision below:

* **Cheque content stays on the device unless the user saves a record.**
  The live form (date, beneficiary, amount and the amount in words) stays on
  the device while the user types and prints, and is never sent with a
  template. Only a cheque the user chooses to save as a record after a real
  print is sent; it is stored encrypted in the user's account (6.3.11), the
  reminder emails of a Scheduled record carry its beneficiary, amount, date
  and number (10.3), and records are deleted with the account.
* **The server decides everything that matters.** The browser is never
  trusted for authentication, authorisation or ownership checks.
* **Zero running cost.** Vercel Hobby, Vercel Blob (private store), and a
  Google Apps Script mail relay on the owner's Gmail. One runtime dependency:
  `@vercel/blob`.
* **Printing is identical to V1.** Same constants, same text fitting, same
  print CSS. In English the print is byte for byte V1's; in Arabic only the
  amount in words differs (Arabic words, right to left, section 13).
* **Small and boring.** Plain HTML, CSS and vanilla ES modules. No framework,
  no build step, no CDN, no external fonts or scripts.
* **Two interface languages.** English (the source text) and formal Modern
  Standard Arabic (`ar`), with a right-to-left layout for Arabic (section
  12.5). With Arabic selected the amount in words is printed in Arabic
  (section 13); everything else on the cheque is the same in both.

Roles:

| Role | How they sign in | Where |
| --- | --- | --- |
| User | email + password, then a 6-digit code sent by email, at every sign-in | `/` |
| Super admin (one account) | email + password, then a 6-digit Microsoft Authenticator (TOTP) code or a recovery code; never an email code | `/admin` |

The admin email is fixed by the `ADMIN_EMAIL` environment variable and is
never stored as a role flag in data. The admin is not a user: the admin email
is treated as unknown on every user route.

---

## 2. Architecture and folder layout

```
Browser (static pages + ES modules)
   |  HTTPS, same origin, JSON, HttpOnly cookies
   v
Vercel: static files from source/public
        one Node.js function: source/api/router.js  (all /api/* routes)
   |                       |
   v                       v
Vercel Blob (private)    Google Apps Script web app -> Gmail
encrypted JSON files     HMAC-signed "send this template" requests
```

Vercel project settings: Root Directory `source`, Framework preset "Other",
no build command, output directory `public`, Node.js 20.x or newer.

```
source/
  package.json            "type": "module"; only dependency @vercel/blob (exact)
  package-lock.json
  vercel.json             headers, rewrites, clean URLs, cron, function config
  .env.example            placeholders only
  api/
    router.js             the ONLY serverless function; delegates to server/app.js
  server/
    app.js                createApp(deps) -> (req, res) handler; route table
    config.js             reads and validates env; dev fallbacks
    deps.js               production wiring (Blob store, relay client, clock, logger)
    validate.js           shared input validation (names, emails, CONTROL_RE)
    log.js                safe structured logger (allow-listed fields)
    clock.js              injectable now() for tests
    http/                 body.js, respond.js, cookies.js, guards.js, router-core.js, ip-limit.js,
                          user-limit.js
    crypto/               keys.js, envelope.js, seal.js, password.js, codes.js,
                          totp.js, base32.js, ids.js, mac.js
    storage/              store.js (interface + errors), blob-store.js,
                          memory-store.js, file-store.js, secure-store.js, usage.js,
                          stats.js (analytics counters in the usage files)
    repo/                 users.js, email-index.js, directory.js, otp.js,
                          templates.js, photos.js, audit.js, activity.js,
                          admin-account.js, meta.js, code-quota.js, user-data.js,
                          analytics.js (event counts, anonymising removed accounts),
                          cheques.js (cheque records), cheque-due.js (reminder due index),
                          mail-sender.js (own email sender state, pure)
    auth/                 sessions.js, user-guard.js, admin-guard.js,
                          lockout.js, otp-limits.js, device.js, flows.js,
                          timing.js, user-account.js, admin-factors.js
    mail/                 relay-client.js, console-relay.js, templates.js,
                          lang.js (which language an email goes out in),
                          deliver.js (sends to an account holder through their sender),
                          user-mail.js (own sender client and script filling),
                          user-relay-source.js (generated user relay script)
    routes/               auth.js, me.js, templates.js, admin-auth.js,
                          admin-profile.js, admin-users.js, admin-support.js,
                          admin-audit.js, admin-workspace.js, admin-analytics.js,
                          prints.js, cheques.js, mail-sender.js, cron.js, health.js
  public/
    index.html            user sign-in (step 1 + step 2)
    request.html          request access
    setup.html            set up password (after approval or invite)
    reset.html            forgot password
    app.html              main app (#templates, #cheques, #profile views); also served at
                          /admin/workspace as the admin's own workspace
    admin.html            admin sign-in and console (#users, #support, #analytics, #audit, #profile;
                          "My cheques" links to /admin/workspace)
    admin-setup.html      one-time admin setup (served at /admin/setup)
    404.html
    robots.txt            Disallow: /
    css/                  base.css, auth.css, app.css, print.css, admin.css
    js/lib/               api.js, dom.js, otp-input.js, password-field.js,
                          status.js, format.js, dialog.js, router-hash.js,
                          i18n.js (dictionary lookup and page binding),
                          lang-switch.js (language switcher), detail-text.js
                          (stored English details shown in the page language),
                          number-field.js (number fields with Western digits),
                          mail-sender.js (own email sender panel and guide),
                          svg.js (SVG pictures built safely: no style or on*
                          attributes, text through textContent)
    js/i18n/              en.js (source text), ar.js
    js/shared/            password-policy.js, common-passwords.js, limits.js,
                          langs.js (language list, browser match, plural rules,
                          earlier codes read as ar), cheques.js (record statuses,
                          steps, UAE days and reminder stages), cheque-geometry.js
                          (cheque size, placement on A4, cm/mm, legacy
                          normalisation, wizard measures)
                          (imported by both browser and server)
    js/pages/             signin.js, request.js, setup.js, reset.js,
                          admin-setup.js
    js/app/               main.js, cheque.js (V1 port), words.js, words-ar.js
                          (amount in Arabic words), positions.js,
                          templates.js, photos.js, photo-db.js, profile.js,
                          banners.js, offline.js, endpoints.js, workspace.js,
                          print-report.js, cheques.js (#cheques records page),
                          record-prompt.js (the record question after a print),
                          setup.js (printer ready card, bank choice, measure
                          wizard, placement picker, test question, adjust
                          screen), setup-art.js (pictures), print-help.js
                          (print settings card and reminder), guide.js
                          (#guide Printing guide)
    js/admin/             main.js, signin.js, users.js, support.js, audit.js,
                          profile.js, stepup.js, meters.js, analytics.js,
                          analytics-model.js, charts.js, sender.js (#sender/<id> view)
    vendor/               qrcode.js (MIT, licence header kept; upstream SHA-256 recorded in the header and checked by a test)
    assets/               cheque-enbd.jpg (sanitised standard cheque image), icons
  apps-script/
    Code.gs               mail relay (paste into Google Apps Script); English email text
    MailText.gs           email text in Arabic (generated from js/i18n/, paste next to Code.gs)
    appsscript.json
  scripts/
    dev-server.js         local server (no Vercel CLI)
    dev-seed.js           creates or approves local test accounts (file store only)
    check.js              syntax check of every JavaScript file (npm run check)
    build-mail-text.js    writes apps-script/MailText.gs from the dictionaries (--check compares)
    build-user-relay.js   writes server/mail/user-relay-source.js from Code.gs and MailText.gs (--check compares)
  test/                   node:test suites + helpers/
  docs/                   SPEC.md, PLAN.md, DEPLOYMENT.md, SECURITY.md
```

`server/` and `public/js/shared/` are bundled into the function by Vercel's
file tracing because `api/router.js` imports them. Only files under `api/`
become functions, so the deployment has exactly **one** function (Hobby
allows 12).

Routing: `vercel.json` rewrites `/api/:path*` to `/api/router?__route=:path*`.
`router.js` takes the route from `__route` when present, otherwise from the
request path (dev server and tests call the handler with the real path). The
`__route` parameter is stripped before handlers see the query. The function
is also reachable directly at `/api/router?__route=...`; the function cannot
tell that form from the rewrite, so the Firewall rule (DEPLOYMENT.md section 7)
matches every `POST` under `/api/` rather than named auth paths.

Clean URLs: `cleanUrls: true`, `trailingSlash: false`, plus the rewrites
`/admin/setup -> /admin-setup` and `/admin/workspace -> /app` (clean URLs; a `.html` destination 404s on Vercel with cleanUrls). Pages are therefore `/`, `/request`,
`/setup`, `/reset`, `/app`, `/admin`, `/admin/setup`, `/admin/workspace`.

---

## 3. Platform limits and budgets

| Limit | Value | How the app respects it |
| --- | --- | --- |
| Serverless functions per deployment | 12 | one function (`api/router.js`) |
| Request body | 4.5 MB | JSON bodies capped at 64 KB; photo upload capped at 600 KB |
| Function duration | default | `maxDuration: 10` s; mail relay timeout 8 s |
| Cron jobs | daily only | one job, `0 5 * * *` (about 09:00 Gulf time) |
| Blob storage | 1 GB | photos max 400 KB, max 20 templates per user, max `MAX_USERS` users |
| Blob writes (advanced ops) | about 2,000 / month | writes only when state changes; unknown emails cause no write; counters written only on failures |
| Blob reads | about 10,000 / month | one read per authenticated request for the session check; template list served from one index file |
| Analytics | inside the Blob budgets above | counters ride the usage meter's flushes (no write of their own); a print report flushes at most once a minute and 6 times an hour per instance, and not above 70 % of the month's writes; the analytics page writes nothing and reads the directory plus one file per month (closed months cached an hour) |
| Gmail (consumer) | about 100 emails / day | code sent only after a correct password; per-account limits; relay keeps a reserve of 10 for security notices and the admin digest; cheque reminders are not priority emails and at most 25 are sent per daily run (the rest wait for the next run) |
| Cheque records | inside the Blob budgets above | saving a record is 1 write, scheduling a future cheque 2 (record and due index, the index only the first time), other changes 1; a day of the daily job with no reminder due writes nothing, a day with reminders 1 write plus 1 more only when a send failed |

When Blob reports the store is suspended or over quota
(`BlobStoreSuspendedError`, or 403/429 from the store), write routes answer
`503 {"error":"service_paused"}` and the UI shows "Saving is paused until next
month (free limit reached). Printing still works."

---

## 4. Configuration (environment variables)

All secrets are set in Vercel **for the Production environment only**. Preview
deployments therefore have no secrets and fail closed. Nothing secret is ever
committed. `source/.env.example` lists every variable with placeholder values.

| Variable | Required | Purpose / format |
| --- | --- | --- |
| `APP_ORIGIN` | yes | Exact public origin, e.g. `https://fillmycheque.vercel.app`. Used for the Origin check. |
| `ADMIN_EMAIL` | yes | The super admin's email (lower-case compare). |
| `ADMIN_SETUP_TOKEN` | first setup only | Random string, at least 32 characters. Delete after setup. |
| `DATA_KEY` | yes | 32 random bytes, base64. Master key that wraps per-object data keys (AES-256-GCM). |
| `DATA_KEY_ID` | yes | Short id of `DATA_KEY`, e.g. `k1`, `[a-z0-9]{1,8}`. |
| `DATA_KEY_PREVIOUS` | no | `<id>:<base64 key>` of the previous master key, decrypt-only, for rotation. |
| `SESSION_KEY` | yes | 32 bytes base64. Seals cookies (AES-256-GCM). |
| `OTP_KEY` | yes | 32 bytes base64. HMAC key for email codes and recovery codes. |
| `INDEX_KEY` | yes | 32 bytes base64. HMAC key for the email index file names. |
| `PASSWORD_PEPPER` | yes | 32 bytes base64. HMAC pepper applied before scrypt. |
| `BLOB_READ_WRITE_TOKEN` | yes | Added automatically when the Blob store is connected to the project. |
| `MAIL_RELAY_URL` | yes | Apps Script web app `/exec` URL. |
| `MAIL_RELAY_SECRET` | yes | 32 bytes base64. Shared HMAC secret with the Apps Script (Script Properties). Must be 32 to 512 printable ASCII characters without spaces (both sides check this). |
| `CRON_SECRET` | yes | Random string. Vercel sends it as `Authorization: Bearer <CRON_SECRET>` to the cron route. |
| `MAX_USERS` | no | Default `50` (active + pending + blocked). |
| `GMAIL_DAILY_LIMIT` | no | Default `100`, used only for the usage meter. |

The five cryptographic keys (`DATA_KEY`, `SESSION_KEY`, `OTP_KEY`,
`INDEX_KEY`, `PASSWORD_PEPPER`) must be different values. `config.js`
rejects keys that do not decode to exactly 32 bytes, and rejects duplicates.
`MAIL_RELAY_SECRET` and `CRON_SECRET` are also kept outside the function
(Apps Script properties, the cron request header), so each must differ from
the five keys and from each other, compared as text and as decoded bytes:
a value that decodes to 32 bytes as base64 (with or without padding),
base64url or hex must not give the bytes of a key or of the other secret;
a clash is reported by variable name.

Production detection: `process.env.VERCEL === '1'`. On Vercel, any missing or
invalid required variable makes every API route answer
`503 {"error":"not_configured"}` and logs only the variable name. Keys are
never created on Vercel. A Vercel deployment whose `VERCEL_ENV` (set by the
platform) is not `production` also fails closed (`VERCEL_ENV` is reported),
so a preview can never run with the production keys against the production
store; `ALLOW_NON_PRODUCTION=1`, set for the Preview environment only,
allows a preview that has its own keys and store.

Development (`npm run dev`, tests): missing keys are created at start with
`crypto.randomBytes(32)` (see section 16). `ADMIN_EMAIL` defaults to
`admin@example.test`, `APP_ORIGIN` to `http://localhost:3000`, and a random
`ADMIN_SETUP_TOKEN` is created and printed once to the console.

Generate a key: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.

---

## 5. Cryptography

Only `node:crypto` is used. All random values come from `crypto.randomBytes`
or `crypto.randomInt`. All secret comparisons use `crypto.timingSafeEqual` on
equal-length buffers (compare HMACs, never raw strings).

### 5.1 Identifiers

* Ids (user, template, session, flow, audit suffix): 16 random bytes,
  base64url, 22 characters. Validated with `^[A-Za-z0-9_-]{22}$`.
* Email index key: `hex(HMAC-SHA256(INDEX_KEY, "email:" + normalisedEmail))`.
  `normalisedEmail` = trimmed, NFC, lower-case.

### 5.2 Encrypted storage envelope (`server/crypto/envelope.js`)

Every stored object is JSON, serialised, then encrypted:

1. Generate a random 32-byte data key (DEK) and 12-byte IV.
2. `ct = AES-256-GCM(DEK, iv, plaintext, aad)`.
3. Wrap the DEK: `wk = AES-256-GCM(DATA_KEY, wiv, DEK, aad)`.
4. Store this JSON text (content type `application/json`):

```json
{ "v": 1, "kid": "k1", "wiv": "<b64>", "wk": "<b64>", "wtag": "<b64>",
  "iv": "<b64>", "ct": "<b64>", "tag": "<b64>" }
```

`aad = "fillmycheque|v1|" + pathname`. Because the path contains the owner's
user id (e.g. `templates/<userId>/<tplId>.enc`), a file copied to another
user's path fails to decrypt. Decryption picks the key by `kid`
(`DATA_KEY_ID` or the id in `DATA_KEY_PREVIOUS`). Any failure (bad tag,
unknown kid, bad JSON) throws `IntegrityError`; routes treat it as a server
error and log `integrity_failure` with the pathname (pathnames contain only
random ids).

Exports: `seal(pathname, obj) -> string`, `open(pathname, text) -> obj`;
`envelopeKeyId(text)` reads the `kid` without decrypting.

Rotation: while `DATA_KEY_PREVIOUS` is set, the daily job re-seals objects
still sealed under another key id (section 11, step 8), so the previous key
can be removed once it reports `remaining: 0`.

Freshness: the AAD binds an object to its path, not to a version. Someone
with write access to the store could put back an older ciphertext of the
same path (for example an older user record with a lower
`sessionVersion`). This rollback is an accepted risk (SECURITY.md A12):
any version counter kept in the same store could be rolled back with it.

### 5.3 Cookie tokens (`server/crypto/seal.js`)

Cookie values are sealed, not just signed, so they reveal nothing:
`base64url(iv(12) || ciphertext || tag(16))` with AES-256-GCM under
`SESSION_KEY` and `aad = "fillmycheque|cookie|" + cookieName`. Payload is
compact JSON with an `exp` (ms epoch) checked on open. Exports:
`sealToken(name, payload)`, `openToken(name, value, now) -> payload | null`.

### 5.4 Passwords (`server/crypto/password.js`)

* Input normalised with NFC. Length 10 to 128 characters (code points).
* `pre = HMAC-SHA256(PASSWORD_PEPPER, password)`.
* `hash = scrypt(pre, salt16, 32, { N: 32768, r: 8, p: 1, maxmem: 64 MiB })`.
* Stored string: `scrypt$v1$32768$8$1$<b64 salt>$<b64 hash>`.
* `verifyPassword(plain, stored)` recomputes with the stored parameters and
  compares with `timingSafeEqual`.
* `dummyVerify(plain)` runs the same scrypt against a fixed dummy hash so that
  unknown emails take similar time.
* Tests may lower N through `config.scryptN` (never below 16384 when
  `VERCEL === '1'`).
* Policy (`public/js/shared/password-policy.js`, shared with the browser):
  `checkPassword(password, email) -> { ok, rules: { length, notCommon, noEmailName }, strength: 0..4, label }`.
  `notCommon`: the lower-cased password, and the same with trailing digits and
  symbols removed, are not in `common-passwords.js` (at least 500 entries).
  `noEmailName`: if the email local part (letters only, lower-case) is 3 or
  more characters, the lower-cased password must not contain it. Strength
  labels: Weak, Fair, Good, Strong (length and character variety; text label,
  never colour alone). The server always re-checks.

### 5.5 Email codes (`server/crypto/codes.js`)

* Code: `String(crypto.randomInt(0, 1_000_000)).padStart(6, '0')`.
* Stored only as `hex(HMAC-SHA256(OTP_KEY, "otp|" + userId + "|" + purpose + "|" + flowId + "|" + code))`.
* Purposes: `signin`, `setup`, `reset`, `pwchange`.
* Valid 5 minutes, 5 wrong tries per code, single use, a new code replaces
  the previous one.

### 5.6 Recovery codes

* 10 codes, format `XXXX-XXXX` from the alphabet
  `ABCDEFGHJKMNPQRSTVWXYZ23456789` (no 0/O/1/I/L/U), about 39 bits each.
* Input normalised: upper-case, remove spaces and dashes, then re-insert the
  dash.
* Stored as `hex(HMAC-SHA256(OTP_KEY, "recovery|" + code))` with `usedAt`.
* Shown to the admin exactly once. Generating new codes replaces all old ones.

### 5.7 TOTP (`server/crypto/totp.js`, `server/crypto/base32.js`)

* RFC 6238: HMAC-SHA1, 6 digits, 30-second period, T0 = 0.
* Secret: 20 random bytes; base32 (RFC 4648 alphabet, no padding) for the
  QR and the manual key (shown in groups of 4).
* `otpauth://totp/fillmycheque:admin?secret=<B32>&issuer=fillmycheque&algorithm=SHA1&digits=6&period=30`
* Verification accepts steps `now-1`, `now`, `now+1`; each candidate is
  compared with `timingSafeEqual`; the matched step must be greater than
  `lastUsedStep`, which is then saved with a conditional write (ETag). A
  conflict on that write means the code was used concurrently and the request
  fails.
* Must pass the RFC 6238 SHA-1 test vectors (8-digit vectors truncated
  appropriately in tests, plus 6-digit known values).

---

## 6. Storage and data model

### 6.1 Store interface (`server/storage/store.js`)

```js
/** @typedef {{ text: string, etag: string } | null} ReadResult */
interface Store {
  read(pathname): Promise<ReadResult>          // always fresh (no cache)
  write(pathname, text, { ifMatch?, createOnly? }): Promise<{ etag }>
  delete(pathname, { ifMatch? }): Promise<void>  // missing is not an error
  list(prefix, { cursor?, limit? }): Promise<{ items: [{ pathname, size, uploadedAt }], cursor?, hasMore }>
}
```

Errors: `PreconditionFailedError` (ETag mismatch or `createOnly` on an
existing path), `ServicePausedError` (store suspended or over quota),
`StoreUnavailableError` (anything else, after one retry for transient errors).

Implementations:

* `blob-store.js` uses `@vercel/blob` (pinned exact version, 2.9.0 at the
  time of writing): `put(path, text, { access: 'private', addRandomSuffix: false, allowOverwrite: !createOnly, ifMatch, contentType: 'application/json', cacheControlMaxAge: 60 })`,
  `get(path, { access: 'private', useCache: false })` (read the stream to
  text, return `blob.etag`), `del(path, { ifMatch })`, `list({ prefix, cursor, limit })`.
  Map `BlobPreconditionFailedError` and the "already exists" error to
  `PreconditionFailedError`, `BlobStoreSuspendedError` to `ServicePausedError`.
* `memory-store.js`: a `Map` with incrementing ETags (for tests).
* `file-store.js`: files under `source/.data/blob/` (git-ignored), ETag =
  sha256 of content, atomic write via temp file + rename, path traversal
  rejected (pathname must match `^[a-z]+(/[A-Za-z0-9_.-]+)+$`).
* `secure-store.js`: wraps any store and adds the envelope:
  `getJson(path) -> { value, etag } | null`, `putJson(path, value, opts)`,
  `updateJson(path, mutateFn, { retries: 3 })` (read fresh, mutate, write with
  `ifMatch`; on `PreconditionFailedError` re-read and retry; `mutateFn` may
  return `undefined` to skip the write).
* `usage.js`: counts storage operations per process and flushes approximate
  monthly totals into `meta/usage-<yyyy-mm>.enc`: writes (put, delete and
  list, the operations billed as advanced) at most once every 15 minutes
  after a request that wrote something; reads at most every 6 hours on their
  own. Writes made by a signed-in account's request are also counted per
  account (`accounts`, at most 500 entries), which carries the per-account
  monthly allowance (8.3.1) across instances and cold starts. Shown as
  "approx." in the admin meters; failures are ignored. The same file holds
  the analytics counters (`stats.js`, 9.10): passive events (sign-ins,
  requests, emails, daily activity) are buffered and ride the next flush;
  a print report (9.9) is flushed at once when the instance's last flush is
  at least 60 s old (`LIMITS.printFlushGap`), fewer than 6 report flushes
  ran in the last hour (`LIMITS.printFlushesPerHour`), the reporting
  account had fewer than 2 immediate flushes that UTC day in the instance
  (`LIMITS.printInstantFlushesPerDay`), its monthly write allowance (8.3.1)
  is not used up and the month's writes are below the content share
  (70 %); the flush write is charged to that account's allowance. Otherwise
  the report waits for the next normal flush. Each flush adds its own writes and reads to the day (`w`, `r`).
  Unflushed passive counts are dropped when the UTC month changes (like the
  operation counts); print counts are kept per month and written to their
  own month's file.

### 6.2 Object paths

All files end in `.enc` and contain the envelope from 5.2. No path ever
contains an email, a name or a template name.

| Path | Content | Written when |
| --- | --- | --- |
| `users/<userId>.enc` | user record | request access, approval, sign-in, lockout changes, profile changes |
| `emails/<emailMac>.enc` | `{ "userId": "..." }` | user created (create-only), email changed, user deleted |
| `meta/directory.enc` | admin user list cache | user created / status / name / email / perms change, first sign-in of the day, template count change |
| `otp/<userId>.enc` | one code slot per purpose + send logs | code sent, wrong code, code used |
| `templates/<userId>/index.enc` | template list (`<userId>` is the admin's `workspaceId` for the admin's own templates, 9.8) | template create, rename, delete, admin save, revert, ack |
| `templates/<userId>/<tplId>.enc` | template | template save |
| `templates/<userId>/<tplId>.prev.enc` | previous version after an admin overwrite | admin overwrite; deleted on revert or after 30 days |
| `photos/<userId>/<tplId>.enc` | opt-in photo | photo upload / replace |
| `activity/<userId>.enc` | admin actions on this user (last 100) | each admin action on the user |
| `cheques/<ownerId>.enc` | the owner's cheque records (6.3.11); `<ownerId>` is a user id or the admin's `workspaceId` | record saved, status, number or note changed, record deleted; deleted with the account |
| `meta/cheque-due.enc` | reminder due index (6.3.12): ids and dates only | a record becomes Scheduled with a future date (first time only); the daily job's claim and release; account deletion |
| `audit/<inv>_<act>_<subject>_<rand>.enc` | one audit event | each admin action, admin sign-in, lock events |
| `admin/account.enc` | admin record | setup, sign-in, TOTP use, profile changes |
| `meta/usage-<yyyy-mm>.enc` | `{ "writes": n, "reads": n, "accounts": { "u:<userId>": n, "admin": n, "ws": n }, "days": { "<dd>": { counters } }, "people": { "u:<userId>" \| "admin" \| "x:merged": { "r", "t", "a", "n": { "<dd>": n } } }, "updatedAt": iso }`; never purged | see 6.1 and 9.10 |
| `meta/unauth-codes.enc` | `{ "day": "yyyy-mm-dd", "count": n }` shared daily count of setup and reset codes | setup or reset code sent |
| `meta/cron.enc` | `{ "lastRunAt", "lastDigestAt", "statsMonth" }` | daily cron |

Audit file name parts: `<inv>` = `String(9999999999999 - Date.now()).padStart(13, '0')`
so the newest sorts first in `list`; `<act>` = the short action code from
6.3.9; `<subject>` = target user id or `-`; `<rand>` = 6 random base64url
characters. This lets the audit page filter by action and user using `list`
alone and read only the page being shown.

### 6.3 Record shapes

All times are ISO 8601 UTC strings unless stated. Unknown fields are ignored
on read and dropped on write.

#### 6.3.1 User (`users/<userId>.enc`)

```json
{
  "v": 1,
  "id": "u22chars...",
  "email": "layla@example.net",
  "name": "Layla Noor",
  "status": "pending | active | blocked",
  "requestNote": "Ahmed's colleague",
  "createdAt": "...", "approvedAt": null, "invited": false,
  "passwordHash": null,
  "passwordChangedAt": null,
  "sessionVersion": 1,
  "sessions": [ { "sid": "...", "at": "...", "device": "Windows · Edge" } ],
  "perms": { "editPositions": true, "photo": false },
  "lock": { "fails": 0, "windowStart": null, "pausedUntil": null,
            "dayFails": 0, "dayStart": null, "lockedUntil": null, "warnedAt": null },
  "lastSigninAt": null,
  "activitySeenAt": null,
  "lang": "en | ar | null",
  "mail": {
    "mode": "default | own",
    "own": { "url": "https://script.google.com/macros/s/<id>/exec", "secret": "<43 chars>",
             "since": "...", "by": "user | admin", "failedAt": null, "failReason": null } | null,
    "setup": { "id": "<22>", "secret": "<43 chars> | null", "secretAt": "...", "url": null,
               "test": { "mac": "hex", "expiresAt": "...", "tries": 0 } | null,
               "tests": [ "..." ], "startedAt": "..." } | null
  }
}
```

`mail` names the sender of the account's emails (9.12). Default
`{ "mode": "default", "own": null, "setup": null }`; anything malformed reads
as the default sender. `setup` is a separate slot, so a new set-up never
breaks a working `own` sender; a correct test code moves `setup` to `own`
and sets `mode: "own"`. The secret (`randomBytes(32)` in base64url) is
returned once by the route that creates it and never again. The test code
is stored as `HMAC(OTP_KEY, "sender|" + ownerKey + "|" + setup.id + "|" + code)`
(ownerKey: the user id, or `admin`), valid 10 minutes with 5 tries; `tests`
keeps the send times of the last 24 hours (at most 5 tests a day).
`failedAt`/`failReason` note a failure of the own sender at most once a day
(only while the lockout write budget allows, 8.1) and are cleared by the
next send that works. An admin email change resets `mail` to the default in
the same write (the script sends only to the old address).

`lang` is the language of the person's emails (12.5); null means English.
It is set when the admin invites (the language the admin picks) and inside
the first sign-in write from the `fmc_lang` cookie, and changed with
`PATCH /api/me` only when it differs. A request for access stores no
language: anybody can request access for any address, so the approval and
set-up emails of a request go out in English. Records written by an earlier
version may hold `ar-AE` or `ar-EG`; they are read as `ar` (`normaliseUser`,
`normaliseLang` in `langs.js`), never refused or shown as stored, and `ar` is
stored by the next write that happens anyway (no rewrite of all records).

`sessions`: newest first, at most 10; adding an 11th drops the oldest (that
device is signed out). The profile shows the newest 5 as "Recent sign-ins".

#### 6.3.2 Directory (`meta/directory.enc`)

```json
{ "v": 1, "users": [ { "id": "...", "email": "...", "name": "...", "status": "pending",
  "note": "...", "createdAt": "...", "lastSigninAt": null, "templates": 0,
  "perms": { "editPositions": true, "photo": false }, "sender": "own" } ] }
```

`sender: "own"` is present only while the user's own email sender is
active (written on activation and reset), so the admin list can show an
"Own email" tag without reading user files.

A cache of the user records for the admin list and the pending cap. The user
file is the source of truth; the daily cron rebuilds the directory from
`list('users/')` when it finds a difference.

#### 6.3.3 OTP (`otp/<userId>.enc`)

```json
{ "v": 2,
  "current": {
    "signin":   { "mac": "hex", "purpose": "signin", "flowId": "...", "issuedAt": "...",
                  "expiresAt": "...", "attempts": 0, "pendingHash": null },
    "setup": null, "reset": null, "pwchange": null },
  "sends": [ "iso", "iso" ],
  "sendsUnauth": [ "iso" ] }
```

Each purpose has its own slot, so a setup or reset code (which anyone who
knows the email can ask for) never replaces an outstanding sign-in code. A
slot is `null` when no code of that purpose is outstanding (used, cancelled
or expired). `sends` keeps send times of sign-in and password-change codes
from the last 24 hours; `sendsUnauth` does the same for setup and reset codes
(limits in 8.2). Version 1 records (a single `current` code) are read as
version 2 with that code in the slot of its purpose.
`pendingHash` holds the new password hash during a password change (purpose
`pwchange`); it is encrypted with the rest of the file.

#### 6.3.4 Template index (`templates/<userId>/index.enc`)

```json
{ "v": 1, "items": [ {
  "id": "...", "name": "Home – Epson V2", "createdAt": "...", "updatedAt": "...",
  "updatedBy": "user | admin", "rev": 3,
  "origin": { "kind": "added | edited", "at": "...", "note": "Amount moved 2 mm left",
              "changed": ["figures"], "ack": false } ,
  "prevUntil": null, "photoOnline": false } ] }
```

`origin` is `null` for templates the user made and last saved. It is set only
by the server during an admin support save. A user save of an admin-tagged
template keeps `origin` (with `ack: true`) until the user saves a change, at
which point `origin` becomes `null`. `prevUntil` is set when an admin overwrite
kept the old version. The index is unchanged by cheque setup: it has no
`cheque` or `ready` (the page reads them from the opened template).

#### 6.3.5 Template (`templates/<userId>/<tplId>.enc`)

```json
{ "v": 2, "id": "...", "name": "Home – Epson",
  "cheque": { "bank": "enbd", "w": 195, "h": 95, "place": "middle" },
  "fields": {
    "date":    { "x": 120.0, "y": 26.1, "w": 52,  "pt": null },
    "payee":   { "x": 18.5,  "y": 35.6, "w": 144, "pt": null },
    "words1":  { "x": 14.5,  "y": 45.6, "w": 96,  "pt": null },
    "words2":  { "x": 3.5,   "y": 55.6, "w": 113, "pt": null },
    "figures": { "x": 136.5, "y": 54.4, "w": 37,  "pt": null } },
  "nudge": { "x": 0, "y": 0 },
  "ready": false,
  "rev": 3, "createdAt": "...", "updatedAt": "...", "updatedBy": "user | admin",
  "origin": null, "photoOnline": false }
```

Field values are in the same coordinate system as V1's `FIELDS` (mm from the
scan's top-left; the UI shows them plus `SCAN_DX/SCAN_DY`). `w` is the room
the text may use (mm), stored per template since cheque setup.
`cheque` is the cheque the template is for: `bank` `enbd` (Emirates NBD,
known layout) or `other` (measured by the user), its size in mm and its
`place` on the A4 page (`middle`, `right`, `left`; 13). `ready` is true once
the user confirmed a test print (9.4 `/ready`). Validation
(`server/validate.js`, `shared/cheque-geometry.js`):

* exactly the five keys above; `x` in [-20, 215], `y` in [-20, 125], rounded
  to 0.01; `w` optional in a body, in [5, 210] rounded to 0.01 (absent gives
  the V1 width: date 52, payee 144, words1 96, words2 113, figures 37);
* `pt` is `null` or a number in [6, 16] rounded to 0.25; `words2.pt` is
  always stored as `null` (it follows line 1, as in V1);
* `nudge.x`, `nudge.y` in [-25, 25], rounded to 0.01;
* `cheque`: exactly `bank`, `w`, `h`, `place`; `bank` in `enbd`/`other`, `w`
  in [100, 210] and `h` in [50, 120] mm rounded to 0.01, `place` in
  `middle`/`right`/`left`;
* `ready`: a boolean;
* `name`: trimmed, internal whitespace collapsed, 1 to 60 characters, no
  control, zero-width or bidi characters (`CONTROL_RE`), unique per user (case-insensitive).

**Legacy templates (version 1)** were stored without `cheque`, `ready` and
widths, and printed with the cheque at 10.55 mm / 0.35 mm on the page.
Every read (`cleanTemplate`: GET, list-open, kept copies, ack, photo flag,
revert, support) normalises them with `normaliseLayout`: Emirates NBD
195 x 95 at the Middle (7.5 mm / 0 mm), `nudge.x + 3.05`, `nudge.y + 0.35`
(`LEGACY_SHIFT`, so every text prints on exactly the same spot; a stored
shift of 20 becomes 23.05, inside the 25 mm limit), V1 widths, `ready: true`.
Normalising is idempotent and never writes: the version 2 record is stored
by the next write that happens anyway (the user's next real save, an ack or
a photo flag change). A save identical to the normalised template writes
nothing. A version 2 file with an invalid `cheque` is malformed and refused.

#### 6.3.6 Previous version (`templates/<userId>/<tplId>.prev.enc`)

`{ "v": 1, "template": { ...template as it was... }, "indexItem": { ... }, "keptUntil": "..." }`
(keptUntil = overwrite time + 30 days). The kept template is normalised on
read like any template (a copy kept before cheque setup reads as version 2);
a revert restores its cheque, positions, shift and ready flag.

#### 6.3.7 Photo (`photos/<userId>/<tplId>.enc`)

`{ "v": 1, "mime": "image/jpeg", "data": "<base64>", "bytes": 312345, "updatedAt": "...", "updatedBy": "user | admin" }`.
JPEG only (starts `FF D8 FF`, ends `FF D9`), decoded size at most 409,600
bytes. The browser always re-encodes through a canvas before upload, which
strips EXIF/GPS data.

#### 6.3.8 Activity (`activity/<userId>.enc`)

`{ "v": 1, "items": [ { "at", "action", "templateId", "templateName", "note", "detail", "revertable" } ] }`
newest first, capped at 100. Users read this; it never contains codes,
cookies or cheque text.

#### 6.3.9 Audit event (`audit/...enc`)

```json
{ "v": 1, "at": "...", "actor": "admin | user | system", "action": "support.saved_new",
  "userId": "... or null", "userEmail": "... or null", "templateId": null,
  "templateName": null, "detail": "Amount X 14 cm → 13.8 cm", "note": null }
```

Position details (audit and activity, written by `describeChanges` and the
support `supportDetail`) are in cm, as the editors show them: X and Y are
the stored value plus the scan offset, up to two decimals with trailing
zeros dropped, and 0.001 cm when two values look the same at 0.01 cm, e.g.
`Amount X 13.995 cm → 13.997 cm`, `Date width 5.2 cm → 4.9 cm`,
`Shift X 0.31 cm → 0.41 cm`, `Cheque Emirates NBD 19.5 × 9.5 cm, middle →
Other bank 18 × 8.5 cm, right`. Entries written before revision 1.6 keep
their stored text (mm values without a unit); `detail-text.js` words both
forms in the page language.

Action codes (`<act>` in the file name in brackets):

| Action | Code | Action | Code |
| --- | --- | --- | --- |
| admin.setup | `as` | user.approved | `ua` |
| admin.signin | `an` | user.rejected | `ur` |
| admin.locked | `al` | user.invited | `ui` |
| admin.recovery_used | `ru` | user.blocked | `ub` |
| admin.recovery_regenerated | `rg` | user.unblocked | `uu` |
| admin.password_changed | `ap` | user.removed | `ux` |
| admin.totp_replaced | `at` | user.email_changed | `ue` |
| admin.logout_all | `ao` | user.deleted_self | `ud` |
| support.started | `ss` | user.reverted_admin_change | `uv` |
| support.ended | `se` | support.viewed_template | `sv` |
| support.saved_new | `sn` | support.viewed_photo | `sp` |
| support.overwrote | `so` | support.replaced_photo | `sr` |
| system.purge | `yp` | system.digest | `yd` |

#### 6.3.10 Admin account (`admin/account.enc`)

```json
{ "v": 1, "email": "admin@example.com", "name": "Site owner",
  "passwordHash": "scrypt$...", "passwordChangedAt": "...",
  "totp": { "status": "pending | active", "secret": "<base32>", "since": "...",
            "lastUsedStep": 0 },
  "totpPending": null,
  "recovery": [ { "mac": "hex", "usedAt": null } ],
  "sessionVersion": 1,
  "sessions": [ { "sid": "...", "at": "...", "device": "Windows · Edge",
                  "sup": { "uid": "...", "id": "...", "notified": false } } ],
  "lock": { "fails": 0, "windowStart": null, "pausedUntil": null,
            "dayFails": 0, "dayStart": null, "lockedUntil": null },
  "createdAt": "...",
  "workspaceId": "<22-char id> | null",
  "lang": "en | ar | null",
  "mail": { "mode": "default | own", "own": null, "setup": null } }
```

`mail` has the same shape and rules as in 6.3.1 (ownerKey `admin`); the
admin's own sender sends the daily summary and the reminders of the
workspace records, to `ADMIN_EMAIL`.

`lang` is the console language, used for the admin's own emails (the daily
summary); it is kept in the sign-in write and changed with
`PATCH /api/admin/me` only when it differs.

`workspaceId` is the owner id of the admin's own templates and photos
(`templates/<workspaceId>/`, `photos/<workspaceId>/`, 9.8). It is created
with one conditional write on the first workspace request (two racing
requests both end with the id written first) and then never changes. No
`users/<workspaceId>.enc`, email index entry or directory entry ever exists
for it.

`sup` is the open support session of that admin session (null when none).
It is the server's record: the cookie's `sup` must match it (same `uid` and
`id`), so ending support, starting it for another user, blocking or
removing the user ends it for every copy of the cookie.

`totpPending` holds `{ "secret", "createdAt" }` while the authenticator is being
replaced; it becomes `totp` only after a correct code.

#### 6.3.11 Cheque records (`cheques/<ownerId>.enc`)

```json
{ "v": 1, "items": [ {
  "id": "<22>", "rev": 1,
  "status": "printed | scheduled | cashed | cancelled",
  "prev": "printed | scheduled | null",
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

One file per owner (a user, or the admin's workspace), so the list is one
read and each change one conditional write (`updateJson`, `ifMatch`). At
most `LIMITS.chequeRecordsMax` (300) records and
`LIMITS.chequeScheduledMax` (100) Scheduled at once. `prev` is the status a
record was cancelled from (the target of its step back). The date,
beneficiary, amount and words are what was printed and never change; only
`chequeNo` (0-20 letters, digits and dashes) and `note` (0-140 characters)
can be edited. Values pass the same plain-text checks as names (`CONTROL_RE`,
no lone surrogates or mark runs); `beneficiary` 1-200 characters, `words`
0-300, `chequeDate` from two years before to five years after the UAE day of
the request. The reminder state is not kept here (see 6.3.12), so a sent
reminder costs no write in this file.

#### 6.3.12 Reminder due index (`meta/cheque-due.enc`)

```json
{ "v": 1, "items": [ { "o": "<ownerId>", "k": "u | w", "r": "<recordId>", "d": "2026-12-24", "s": null } ] }
```

One file for the whole service, read once a day by the daily job, so it
never reads every account. It holds no cheque details: `o` owner, `k` who
gets the emails (`u` the user, `w` the admin's workspace, sent to
`ADMIN_EMAIL`), `r` record id, `d` cheque date, `s` the last reminder stage
handled (10, 3, 1) or null. An entry is added when a record becomes
Scheduled with a date after today (UAE), and kept as it is (with `s`) when
the record is scheduled again, so a reminder is never sent twice for the
same record. Removal is lazy: leaving Scheduled, cancelling or deleting a
record does not write the index; the daily job drops entries whose date has
come, whose record is gone or whose owner no longer exists, and an index
write for an owner also drops that owner's entries of deleted records.
Account deletion removes the owner's entries (one write, only when there
are any).

---

## 7. Sessions, cookies and request guards

### 7.1 Cookies

All cookies: `HttpOnly; Secure; SameSite=Strict; Path=/`, sealed (5.3),
`__Host-` prefix in production. In development on `http://localhost` the
prefix and `Secure` are dropped (names become `fmc_s`, etc.).

| Cookie | Payload | Lifetime |
| --- | --- | --- |
| `__Host-fmc_s` user session | `{ k:"u", uid, sid, ver, iat, exp }` | 7 days absolute (Max-Age 604800) |
| `__Host-fmc_f` user flow (between steps) | `{ flow, flowId, k, uid, em, exp, t, ca, s, ia, p }` (+ `ph` on `signin`, `setup_ok` and `reset_ok`) where `flow` is `signin`, `setup`, `setup_ok`, `reset`, `reset_ok`, `pwchange` | 10 minutes |
| `__Host-fmc_a` admin session | `{ k:"a", sid, ver, iat, exp, la, sf, sup }` | 4 h absolute, 30 min idle |
| `__Host-fmc_a1` admin step (password passed, setup, forgot) | `{ stage, exp }` where `stage` is `pw_ok`, `setup`, `reset_ok`, `replace` | 5 minutes (`reset_ok`: 10 minutes; `setup` and `replace`: 15 minutes) |

One more cookie is not sealed and not HttpOnly: `fmc_lang` (the language
code picked on the pages, `SameSite=Strict; Path=/`, `Secure` on HTTPS, one
year). The pages set it; the server only reads it for the language of the
signed-in person's emails and accepts only the codes of 12.5 (`en`, `ar`;
`ar-AE` and `ar-EG` set by an earlier version are read as `ar`).

Admin session fields: `la` = last activity (ms); the cookie is re-issued on
every authenticated admin request with a new `la` (sliding idle timeout), but
`exp` never moves. `sf` = time of the last successful TOTP or recovery code
(step-up freshness). `sup` = `{ uid, id, notified, v }` while support mode
is active; it only names the support session, which must match the copy
kept with the admin session on the server (6.3.10). `v` lists views already
audited in this support session.

For unknown emails the flow cookie is still issued so the response is
identical; verification then always fails with `bad_code`. Every flow cookie,
real or not, has the same fields: `k` is `r` (account) or `s` (no account,
read back as `uid: null`), `uid` is the account id or a random stand-in id of
the same length, `t` wrong tries, `ca` code time, `s` send times and `ia`
flow start (all ms). Real and shadow cookies are re-issued at the same steps
(start, wrong code, resend), and the JSON is padded with the filler `p` to a
fixed 512 bytes before sealing, so the cookie length never shows whether an
email has an account. For flows without an account this state makes the
answers follow the real rules: tries left go down, the 5th wrong code gives
`code_cancelled`, 5 minutes give `code_expired`, and resend applies the same
limits as the flow's purpose (8.2). Nothing is stored for it.

`setup_ok` and `reset_ok` also carry `ph`, a keyed fingerprint of the
account's password hash, `sessionVersion` and email at the time the code was
confirmed. Setup and reset complete require it to still match (otherwise
`410 flow_expired`), so a copy of the cookie cannot set the password again,
and a flow confirmed before an email change, block, unblock or "sign out
everywhere" cannot finish.

The `signin` flow carries the same kind of fingerprint (under its own
label, so it can never stand in for a confirmed flow), taken when the
password was accepted. `verify` and `resend` require it to still match, and
`verify` checks it again inside the session write: a password reset or
change, "sign out everywhere", an email change or a block made while a
sign-in waits for its code ends that sign-in (`410 flow_expired`).

### 7.2 Session validation (every authenticated request)

User: open cookie, check `exp`, read `users/<uid>.enc` fresh, require
`status === 'active'`, `sessionVersion === ver`, and `sid` present in
`sessions`. Any failure: clear the cookie and answer
`401 {"error":"signed_out"}` (blocked, removed, expired and revoked all look
the same).

Admin: open cookie, check `exp` and `now - la <= 30 min`, read
`admin/account.enc`, require `totp.status === 'active'`,
`sessionVersion === ver`, and `sid` in `sessions`.

Admin workspace (`adminWorkspace` guard, 9.8): every admin check above,
then the admin record's `workspaceId` (created on first use). The guard
returns `owner = workspaceId` and `workspace: true`; it never reads or
changes `sup`. A user cookie can never pass it, and the workspace id can
never pass the user guard (it has no user file).

Step-up: routes marked **[fresh]** need `now - sf <= 10 min`, otherwise
`403 {"error":"stepup_required"}`. The UI then asks for a code via
`POST /api/admin/stepup` and retries.

Version bumps (sign out everywhere): password reset or change, "Log out
everywhere", block, email change, admin password change or forgot, admin
"Log out everywhere", admin authenticator replacement. A bump also clears `sessions` (the current device gets a
fresh session where the flow says it stays signed in).

### 7.3 Request guards (all `/api` routes)

* Methods other than GET/HEAD: require `Origin` exactly equal to
  `APP_ORIGIN`; if `Sec-Fetch-Site` is present it must be `same-origin`.
  Otherwise `403 {"error":"bad_origin"}`.
* Bodies: `Content-Type: application/json` required for bodies
  (`415 unsupported_media_type`); size limit 64 KB (photo route: 600 KB) else
  `413 too_large`; invalid JSON `400 invalid_json`; unknown top-level fields
  rejected with `400 invalid_input`.
* Response headers on every API response: `Cache-Control: no-store`,
  `Content-Type: application/json; charset=utf-8`,
  `X-Content-Type-Options: nosniff`.
* The cron route instead requires `Authorization: Bearer <CRON_SECRET>`
  (timing-safe compare) and is GET only.
* Layout version: the pages send `X-Layout: 2` on every request. The
  template routes that read or write positions (9.4 GET one, POST, PUT,
  revert, ready; the same on the workspace; support GET template and save)
  answer `409 {"error":"reload_required"}` without it, so a page loaded
  before cheque setup can neither print a normalised shift at the old page
  offset nor save without `cheque`; a reload fixes it. The list, ack and
  photo routes do not check it. A correctness gate, not a security control.
* Unknown routes: `404 {"error":"not_found"}`; wrong method:
  `405 {"error":"method_not_allowed"}`.
* Route resolution (`api/router.js`): the `__route` query parameter set by
  the `vercel.json` rewrite is honoured only on the function path
  `/api/router`, or when it names the same route as the request path. A
  value holding `?`, `#`, `\`, `%` or a `.`/`..` segment, a repeated
  `__route`, or a URL that cannot be parsed answers 404.

### 7.4 Error format

`{ "error": "<code>", ...extra }`. Extras: `retryAfter` (seconds),
`triesLeft`, `field`, `current` (conflicts). Messages for people are written
by the UI from the code. Status codes: 400, 401, 403, 404, 405, 409, 410,
413, 415, 429, 500, 503. `409 reload_required` (7.3) is shown as "This page
is out of date. Reload the page to continue."

---

## 8. Rate limits, lockouts and quotas

### 8.1 Account lockout (`server/auth/lockout.js`)

Applies to real, active user accounts and to the admin account only. Unknown
emails have no counters (no writes); the Vercel Firewall rule (DEPLOYMENT.md)
covers them.

* Each wrong password or wrong code adds one failure (`fails` within a
  15-minute window starting at `windowStart`; `dayFails` within 24 hours
  starting at `dayStart`).
* 5 failures in the window: `pausedUntil = now + 15 min`. Response
  `429 {"error":"paused","retryAfter":...}`.
* 15 failures in the day: `lockedUntil = max(now + 60 min, dayStart + 24 h)`
  (locked until the 24-hour window ends) and (users) one `account_locked`
  warning email at most once per 24 hours. Response
  `429 {"error":"locked","retryAfter":...}`. Locking for the rest of the
  window caps lock writes at about 15 per account per day, so a targeted
  account cannot drain the monthly Blob write budget.
* Write budget guard: when `usage.getApproxWrites()` is at or above
  `LIMITS.lockWriteBudgetShare` (80 %) of `blobWriteLimit`, auth routes do not
  persist lockout failures (`lockWritesAllowed()` returns false). Existing
  pauses and locks are still enforced; the per-IP limiter, the second factor
  and the Firewall rule remain the protection in that state.
* While paused or locked, requests are refused before any password check and
  **without a write**.
* Attempts are reserved before the secret is checked (admin:
  `reserveAdminAttempt()`): the failure is written first with a conditional
  write on the record that was read, and only then is the password or code
  checked. A parallel request that loses that write answers
  `429 {"error":"paused","retryAfter":2}` without checking anything, so a
  burst of requests cannot test more guesses than the counters allow. A
  correct secret removes the provisional failure in its success write.
* A successful sign-in resets `fails` and `windowStart` (not the day count).
* Users accept that lock responses can show an email is registered (owner
  decision).

### 8.2 Email code limits (`server/auth/otp-limits.js`, per account)

* At least 60 s between codes: `429 {"error":"resend_wait","retryAfter"}`.
* At most 3 codes per 15 minutes and 10 per 24 hours:
  `429 {"error":"too_many_codes","retryAfter"}`.
* Setup and reset codes (started with only an email) have their own send
  log and a cap of 3 per 24 hours per account, so they never use up the
  sign-in budget. Setup/reset start always answers the neutral 200.
* All setup and reset codes together are capped at 30 per UTC day
  (`meta/unauth-codes.enc`), which keeps the mail relay quota for sign-in
  codes. A slot is reserved before the code is issued, in one conditional
  write that refuses at the cap, and given back when nothing is sent
  (limits, mail failure), so parallel requests cannot pass the cap. Past
  the cap, or when the reservation cannot be written, start and resend
  answer the usual 200 and send nothing.
* 5 wrong tries cancel the code: `410 {"error":"code_cancelled"}`.
* Expired: `410 {"error":"code_expired"}`.

### 8.3 Per-IP limiter (`server/http/ip-limit.js`)

Best effort, in memory per function instance (not shared between instances):
auth routes 20 requests per minute per IP, other API routes 120 per minute.
Response `429 {"error":"rate_limited","retryAfter"}`. On Vercel the client
IP comes from the first value of `x-vercel-forwarded-for`, then `x-real-ip`,
then `x-forwarded-for` (all set by the platform). Anywhere else (the dev
server, other hosts) forwarding headers are ignored and the socket address
is used, because a client could set them itself. IPs are never logged or
stored.

Routes with a session guard check the session before the request body is
read, so a request without a valid session never costs a body read (up to
600 KB for photos).

### 8.3.1 Per-account write limit and content budget (`server/http/user-limit.js`)

Every authenticated route that writes is also limited per signed-in
account, in memory per instance: template and photo writes (create, save,
delete, revert, ack, photo upload and delete), the profile routes
(`PATCH /me`, `PUT /me/permissions`, `POST /me/activity/seen`,
`POST /me/logout-all`, `POST /me/delete`, password change) and
`POST /auth/logout`: `LIMITS.userWritesPerMinute` (20) and
`LIMITS.userWritesPerDay` (300) requests. Response
`429 {"error":"rate_limited","retryAfter"}`. Once the approximate writes of
the month reach `LIMITS.contentWriteBudgetShare` (70 %) of `blobWriteLimit`,
template and photo writes and the non-essential profile writes (name,
permissions, activity seen) answer `503 {"error":"service_paused"}`, so the
rest of the budget stays available for sign-in and session writes; sign out
everywhere and account deletion keep working.

Monthly allowance: the storage writes (not requests) each of those requests
makes are charged to the account in the usage meter (6.1). An account may
cause at most `floor(blobWriteLimit × contentWriteBudgetShare / min(MAX_USERS,
LIMITS.contentShareAccounts))` writes a month (280 with the defaults); past
that, the budget-gated routes answer `429 {"error":"rate_limited","retryAfter","scope":"month"}`
with `retryAfter` set to the start of the next month (the per-minute and
per-day limits answer without `scope`). The set-up steps of the own email
sender (9.12) also use the `sender` group: `LIMITS.senderStepsPerHour` (10)
an hour and `LIMITS.senderStepsPerDay` (30) a day per account, since each
may call the account's own web app. So one account can never pause
saving for everyone. Successful answers of the budget-gated routes carry
`X-Write-Allowance: <used>/<allowance>` and `GET /me` returns
`saveAllowance: { used, limit, retryAfter }`, so the page can warn before
the allowance runs out (12.2).

Support mode: the admin is one limiter account (`admin`). Support-mode
writes are charged to the admin's **own** monthly share,
`floor(blobWriteLimit × contentWriteBudgetShare × LIMITS.adminContentShare)`
(560 with the defaults), never to the user's share; all writes together
still stop at the content share of the monthly budget (503 above). Support
saves and photo replaces use the `writes` limits (20 a minute, 300 a day).
Support views (template and photo) are reads: they use the `reads` limits,
and only the first view of each template or photo in a support session,
which writes the audit entry and the user's activity item, takes one step of
the `writes` limit and is charged to the admin's share; reloading a view
already recorded writes nothing and is not counted as a write. When the
first view would pass the per-minute write limit it answers `429` instead of
showing the content without its audit entry; when the month's budget or the
admin's share is used up, the view is shown without being recorded (as
before).

Admin workspace: the admin's own templates and photos (9.8) are a separate
limiter account, `ws`, with the same monthly allowance as one user (280
with the defaults) and the user `writes` and `reads` limits. Workspace
writes never use the admin's support share, nor the other way round, and
the content stop at 70 % applies to them as to every user.

Cheque records (9.11) are content writes: saving, changing and deleting a
record use the `writes` limits and the content budget, and their storage
writes (the record file, and the due index the first time a record is
scheduled) are charged to the account's monthly allowance, or to `ws` for
the admin's workspace. Reading the list uses the `reads` limits.

Print reports (9.9) have their own group, `reports`, per account:
`LIMITS.printReportsPerHour` (6) and `LIMITS.printReportsPerDay` (10)
requests, answering `429 rate_limited` beyond. They write nothing directly
(no `writeBudget`); the admin workspace reports under the `ws` account. A
report flushed to storage at once (6.1) is charged one write to the
account's monthly allowance, at most `LIMITS.printInstantFlushesPerDay` (2)
times a UTC day per account and instance; once the allowance is used up,
reports wait for the next normal flush instead. One account can therefore
cause at most its allowance in report writes a month, however it sends.

Signed-in reads (`GET /me`, `/me/activity`, `/templates`, `/templates/:id`,
`/templates/:id/photo`) are limited per account to
`LIMITS.userReadsPerMinute` (60) and `LIMITS.userReadsPerDay` (3000), and
every storage read is counted in the usage meter (`blobReadsApprox`).

### 8.4 Other caps

| Item | Cap |
| --- | --- |
| Pending access requests | 20 (beyond that, requests are dropped silently); the place is reserved in the directory with one conditional write that checks both caps before the user file is written |
| Users in total | `MAX_USERS` (default 50), reserved the same way for requests and invitations |
| Templates per user | 20 |
| Template geometry | cheque 100-210 x 50-120 mm; field `x` -20..215, `y` -20..125, width 5-210 mm, size 6-16 pt; shift ±25 mm (a legacy shift of 20 plus 3.05 must still pass); measures within 5 mm of a cheque edge are warned about in the setup |
| Photo size | 400 KB JPEG (409,600 bytes decoded) |
| Name | 1-60 characters, at least one letter or digit |
| Request note | 0-140 characters |
| Admin support note | 0-200 characters |
| Email | 3-254 characters, simple syntax check, lower-cased |
| Gmail reserve | relay refuses non-priority templates when fewer than 10 sends remain today |
| Cheque records | 300 per account, 100 Scheduled at once; beneficiary 1-200, words 0-300, number 0-20 (`[A-Za-z0-9-]`), note 0-140 characters |
| Reminder emails | at most 25 per daily run, 5 sent in parallel, 4 s relay timeout each |

---

## 9. API reference

Auth column: **none** (public), **flow** (user flow cookie), **user** (user
session), **a1** (admin step cookie), **admin** (admin session), **[fresh]**
(admin step-up within 10 minutes), **cron** (bearer secret). All bodies and
responses are JSON. Rate limits from section 8 apply to all auth routes.

### 9.1 Public

| Method | Path | Auth | Body | Response |
| --- | --- | --- | --- | --- |
| GET | `/api/health` | none | - | `{ ok: true }` |

### 9.2 User authentication (`server/routes/auth.js`)

| Method | Path | Auth | Body | Success | Notes |
| --- | --- | --- | --- | --- | --- |
| POST | `/api/auth/request-access` | none | `{ email, name, note? }` | `200 { ok: true }` | Always the same answer. Creates a pending user only if the email is new, not `ADMIN_EMAIL`, pending < 20 and users < `MAX_USERS` (checked in the directory write that reserves the place; if a later step fails, the user file, index claim and directory entry are removed again). No email to the requester. |
| POST | `/api/auth/signin` | none | `{ email, password }` | `200 { ok, masked, expiresIn: 300, resendIn: 60 }` + flow cookie `signin` | Wrong/unknown/pending/blocked/no password: `401 bad_credentials` after a dummy or real scrypt. Paused/locked: 429. Code limits: 429. Mail failure: `503 mail_unavailable`. |
| POST | `/api/auth/verify` | flow `signin` | `{ code }` | `200 { ok: true }` + session cookie, flow cookie cleared | `401 { error: "bad_code", triesLeft }`, 410 cancelled/expired, 429 paused/locked. `410 flow_expired` when the account changed since the password was accepted (7.1, `ph`). Success adds a session entry and updates `lastSigninAt`. |
| POST | `/api/auth/resend` | flow `signin`, `setup`, `reset` or `pwchange` | `{}` | `200 { ok, expiresIn, resendIn }` | Same limits; new code replaces the old one of the same purpose. Neutral for `uid: null` and when the shared setup/reset cap is reached. |
| POST | `/api/auth/setup/start` | none | `{ email }` | `200 { ok: true, expiresIn, resendIn }` + flow `setup` | Code only if the account is active and has no password. |
| POST | `/api/auth/setup/verify` | flow `setup` | `{ code }` | `200 { ok }` + flow `setup_ok` | |
| POST | `/api/auth/setup/complete` | flow `setup_ok` | `{ password }` | `200 { ok }` + session cookie | `400 { error: "weak_password", rules }`. Signs in on this device. |
| POST | `/api/auth/reset/start` | none | `{ email }` | `200 { ok, expiresIn, resendIn }` + flow `reset` | Code only for active accounts with a password. |
| POST | `/api/auth/reset/verify` | flow `reset` | `{ code }` | `200 { ok }` + flow `reset_ok` | |
| POST | `/api/auth/reset/complete` | flow `reset_ok` | `{ password }` | `200 { ok }` + session cookie | Bumps `sessionVersion`, signs in on this device, sends `password_changed`. |
| POST | `/api/auth/logout` | user | `{}` | `200 { ok }` | Removes this `sid` from `sessions`, clears the cookie. Per-account write limit (8.3.1). |

Flow steps answer `410 {"error":"flow_expired"}` when the flow cookie is
missing, tampered, expired or of another type, or when the account changed
in between (blocked, removed, password already set); the page then starts
again. Malformed fields answer `400 invalid_input` with the field name only.
`request-access`, failed `signin` and the `setup`/`reset` start steps are
held to a minimum answer time (400 ms for failed `signin`; 1.2 s for
`request-access` and the start steps) so the work done for a real account is
not visible in the timing. `request-access` also does the same reads
(directory counts, email index) for every email. Measure the p95 of these
answers on the Blob store after deploying and raise the floor if needed. The start steps
never reveal code limits or mail failures; the page offers "send a new code".

### 9.3 Current user (`server/routes/me.js`)

| Method | Path | Auth | Body | Success |
| --- | --- | --- | --- | --- |
| GET | `/api/me` | user | - | `{ id, email, name, perms, passwordChangedAt, sessions: [{ device, at, current }], activityUnread, lang, mailSender: { mode, failedAt }, saveAllowance: { used, limit, retryAfter } | null }` (`lang`: stored language or null; `id` is the opaque account id; the page uses it only to keep device data of different accounts apart, see 12.4) |
| PATCH | `/api/me` | user | `{ name }`, `{ lang }` or both | `{ ok, name }` (+ `lang` when sent); `lang` must be `en` or `ar` (`400 invalid_input`, field `lang`; `ar-AE` and `ar-EG` from a page of an earlier version are taken as `ar`); nothing is written when both are unchanged |
| PUT | `/api/me/permissions` | user | `{ editPositions: bool, photo: bool }` | `{ ok, perms }` |
| POST | `/api/me/password/start` | user | `{ currentPassword, newPassword }` | `{ ok, masked, expiresIn, resendIn }` + flow `pwchange` |
| POST | `/api/me/password/confirm` | user + flow `pwchange` | `{ code }` | `{ ok }`; bumps version, re-issues this device's session, sends `password_changed` |
| POST | `/api/me/logout-all` | user | `{}` | `{ ok }`; bumps version, clears cookie |
| GET | `/api/me/activity` | user | - | `{ items, unread }` |
| POST | `/api/me/activity/seen` | user | `{}` | `{ ok }` |
| POST | `/api/me/delete` | user | `{ confirm: "DELETE", password }` | `{ ok }`; re-checks the current password (`401 bad_password`, counts as a lockout failure like `password/start`) before deleting all the user's files, email index (only entries that still point to this user, for the email read fresh just before) and directory entry, audits `user.deleted_self`, sends `account_deleted`, clears the cookie |

`password/start` with a wrong current password counts as a lockout failure
and answers `401 { error: "bad_password" }`.

### 9.4 Templates and photos (`server/routes/templates.js`)

| Method | Path | Auth | Body | Success |
| --- | --- | --- | --- | --- |
| GET | `/api/templates` | user | - | `{ items }` (index items) |
| POST | `/api/templates` | user | `{ name, fields, nudge, cheque?, ready? }` | `201 { template }`; `cheque` absent gives Emirates NBD 195 x 95 at the Middle; `ready` defaults to false |
| GET | `/api/templates/:id` | user | - | `{ template }` |
| PUT | `/api/templates/:id` | user | `{ baseRev, name?, fields, nudge, cheque?, ready? }` | `{ template }`; `cheque` absent keeps the stored one; `ready: true` marks it ready in the same write; a changed cheque (bank, size or placement) without `ready: true` clears ready, other changes keep it; `409 { error: "conflict", current: { rev, updatedAt, updatedBy } }` |
| DELETE | `/api/templates/:id` | user | - | `{ ok }` (also deletes photo and previous version) |
| POST | `/api/templates/:id/revert` | user | `{ baseRev? }` | `{ template }` (restores `.prev`, audits `user.reverted_admin_change`); with `baseRev`, `409 { error: "conflict", current }` when the stored revision differs (a save made in another tab is not replaced without warning). The page always sends it. |
| POST | `/api/templates/:id/ack` | user | `{}` | `{ ok }` (sets `origin.ack = true`, hides the banner everywhere) |
| POST | `/api/templates/:id/ready` | user | `{}` | `{ ok }`; sets `ready: true` in the template file only (no `rev` change, index untouched); already ready (legacy templates count as ready) writes nothing; unknown id 404 |
| GET | `/api/templates/:id/photo` | user | - | `{ mime, data }` or 404 |
| PUT | `/api/templates/:id/photo` | user | `{ data }` (base64 JPEG) | `{ ok, bytes }`; sets `photoOnline: true` |
| DELETE | `/api/templates/:id/photo` | user | - | `{ ok }`; sets `photoOnline: false` |

Conflict rule: the server reads the template fresh and compares `rev` with
`baseRev`; the write uses `ifMatch`. Either mismatch gives 409. Every
successful save that writes increments `rev`; a user save identical to the
stored template (same name, positions, widths, nudge, cheque and ready flag,
no unseen admin tag; compared with the normalised template, 6.3.5) writes
nothing and returns the template unchanged. A changed cheque counts as a
position change for the admin badge rule (6.3.4). Template routes that read
or write positions need `X-Layout: 2` (7.3, `409 reload_required`). Duplicate names give
`409 { error: "name_taken" }`. More than 20 templates gives
`409 { error: "template_limit" }`. Ids not belonging to the session user
give 404 (the user id always comes from the session).

### 9.5 Admin authentication and profile (`server/routes/admin-auth.js`, `admin-profile.js`)

| Method | Path | Auth | Body | Success |
| --- | --- | --- | --- | --- |
| GET | `/api/admin/setup/status` | none | - | `{ open: bool }` (true only if the setup token is configured and no active admin exists) |
| POST | `/api/admin/setup/start` | none | `{ token, email, password }` | `{ otpauthUri, secret }` + a1 `setup`; token compared timing-safe; `email` must equal `ADMIN_EMAIL`; refused (`403 setup_closed`) once an active admin exists |
| POST | `/api/admin/setup/confirm` | a1 `setup` | `{ code }` | `{ recoveryCodes: [10] }` + admin session; audits `admin.setup` |
| POST | `/api/admin/signin` | none | `{ email, password }` | `{ ok }` + a1 `pw_ok`; neutral `401 bad_credentials` |
| POST | `/api/admin/verify` | a1 `pw_ok` | `{ code }` or `{ recoveryCode }` | `{ ok, recoveryLeft }` + admin session; `401 { error: "bad_code", triesLeft }` |
| POST | `/api/admin/stepup` | admin | `{ code }` | `{ ok }` (re-issues the cookie with a new `sf`) |
| POST | `/api/admin/logout` | admin | `{}` | `{ ok }` |
| POST | `/api/admin/logout-all` | admin | `{}` | `{ ok }` |
| POST | `/api/admin/forgot` | none | `{ email, code, recoveryCode }` | `{ ok }` + a1 `reset_ok`; both factors required; consumes the recovery code |
| POST | `/api/admin/forgot/complete` | a1 `reset_ok` | `{ password }` | `{ ok }` + admin session; bumps version |
| GET | `/api/admin/me` | admin | - | `{ email, name, lang, totpSince, recoveryLeft, sessions, sessionEndsAt, idleEndsAt, passwordChangedAt, lastCodeAt, support }` (`lastCodeAt`: time of the last accepted authenticator code; `support`: `{ uid }` while support mode is active, else null) |
| PATCH | `/api/admin/me` | admin | `{ name }`, `{ lang }` or both | `{ ok, name }` (+ `lang` when sent); same rules as `PATCH /api/me` |
| POST | `/api/admin/password` | admin | `{ currentPassword, newPassword, code }` | `{ ok }`; bumps version, re-issues this session |
| POST | `/api/admin/recovery-codes` | admin | `{ code }` | `{ recoveryCodes: [10] }` |
| POST | `/api/admin/totp/replace/start` | admin | `{ code }` or `{ recoveryCode }` | `{ otpauthUri, secret }` (stored in `totpPending`) |
| POST | `/api/admin/totp/replace/confirm` | admin | `{ code }` (from the new app entry) | `{ ok }`; bumps version, re-issues this session, audits `admin.totp_replaced` |

Admin lockout follows 8.1 (5 failures: 15 minutes; 15 per day: 1 hour). Audit
writes happen on successful sign-in and on lock events only, never per
failure, to protect the write budget.

### 9.6 Admin console (`admin-users.js`, `admin-support.js`, `admin-audit.js`)

| Method | Path | Auth | Body | Success |
| --- | --- | --- | --- | --- |
| GET | `/api/admin/users` | admin | query `status=pending|active|blocked` | `{ items, counts }` from the directory |
| GET | `/api/admin/usage` | admin | - | `{ emailsToday, emailLimit, emailsRemaining, blobWritesApprox, blobReadsApprox, blobWriteLimit: 2000, pending }` |
| POST | `/api/admin/users/invite` | admin [fresh] | `{ email, name, lang? }` | `{ ok }`; active user without password, `invited` email with the setup link in `lang` (stored with the account; default English) |
| POST | `/api/admin/users/:id/approve` | admin [fresh] | `{}` | `{ ok }`; `approved` email (without the requester-typed name) |
| POST | `/api/admin/users/:id/reject` | admin | `{}` | `{ ok }`; deletes the pending user and its email index; no email |
| POST | `/api/admin/users/:id/block` | admin [fresh] | `{}` | `{ ok }`; active or pending users; bumps version; ends any support session for the user. A request blocked before approval is still request data: it is purged 30 days after it was made and does not count towards `MAX_USERS` |
| POST | `/api/admin/users/:id/unblock` | admin [fresh] | `{}` | `{ ok, status }`; back to active, or to pending when never approved |
| POST | `/api/admin/users/:id/remove` | admin [fresh] | `{ confirmEmail }` | `{ ok }`; must match the user's email; deletes all their data |
| POST | `/api/admin/users/:id/email` | admin [fresh] | `{ newEmail }` | `{ ok }`; re-indexes (create-only on the new index), bumps version, `email_changed` to old and new address |
| POST | `/api/admin/support/:uid/start` | admin [fresh] | `{}` | `{ user: { email, name, perms }, items }`; active users only (`409 invalid_state` for pending and blocked); stores the support session with this admin session (6.3.10) and sets `sup` in the admin cookie; audits `support.started` |
| POST | `/api/admin/support/end` | admin | `{}` | `{ ok }`; clears the server copy first, so earlier copies of the cookie stop working; audits `support.ended` |
| GET | `/api/admin/support/:uid/templates/:tid` | admin + support for `:uid` (cookie and server copy match, user active; else `403 support_not_started` or `409 invalid_state`) | - | `{ template }`; audits `support.viewed_template` once per support session and template, and only while the content write budget and the admin's share allow; `reads` limit, the first (audited) view also takes one `writes` step (8.3.1) |
| GET | `/api/admin/support/:uid/templates/:tid/photo` | same | - | `{ mime, data }`; `403 photo_not_allowed` unless `perms.photo`; audits `support.viewed_photo` (once per session and template, same rules as above) |
| PUT | `/api/admin/support/:uid/templates/:tid/photo` | same + `perms.photo` | `{ data, note? }` | `{ ok }`; audits `support.replaced_photo`; `409 photo_not_online` when the user keeps the photo on their device only; the write is conditional on the template record just read (ifMatch on its etag), so a change by the user in between (for example switching to "this device only") answers `409 conflict`, the admin's photo is removed again (or the earlier one put back) and `photoOnline` is never turned back on |
| POST | `/api/admin/support/:uid/templates/:tid/save` | same + `perms.editPositions` | `{ mode: "new" | "overwrite", confirmOverwrite?, baseRev, fields, nudge, cheque?, name?, note? }` | `{ template }`; see below |
| GET | `/api/admin/audit` | admin | query `user`, `action`, `days` (1-365, default 30), `cursor` | `{ items, cursor }`, 20 per page, newest first |

Support save rules:

* `mode: "new"` (default in the UI): creates a new template for the user named
  `name` or `<original name> V2` (then V3, ...), truncated to 60 characters;
  `origin = { kind: "added", at, note, changed, ack: false }`; the original is
  untouched.
* `mode: "overwrite"` requires `confirmOverwrite: true` and `baseRev`; copies
  the current version to `.prev.enc` with `keptUntil = now + 30 days`
  (replacing any older `.prev`), saves the new values with
  `origin = { kind: "edited", ... }`, sets `prevUntil` in the index.
* `cheque` absent keeps the source template's cheque. An overwrite keeps
  `ready` unless the cheque changed (then false); a new version starts with
  `ready: false`. The admin never sets ready (it is not a body field).
* `changed` lists the keys whose values differ from the source template
  (`date`, `payee`, `words1`, `words2`, `figures`, `nudge`, `cheque`; a
  field differs in `x`, `y`, `w` or `pt`); `detail` in the audit says e.g.
  `Amount X 14 cm → 13.8 cm`, `Date width 5.2 cm → 4.9 cm`,
  `Cheque Emirates NBD 19.5 × 9.5 cm, middle → Other bank 18 × 8.5 cm, right`
  (cm, see 6.3.9). A cheque change needs `perms.editPositions` like the
  positions, and sets `cheque` in `origin.changed`; the user's setup card
  marks step 1 "changed by admin".
* Support view (`public/js/admin/support.js`): a "Cheque" block above the
  positions with the bank (choosing Emirates NBD fills 19.5 × 9.5 cm; the
  positions are not replaced), width and height in cm (one decimal, − / +,
  10-21 and 5-12 cm), the placement pictures (`placePicker` from
  `app/setup.js`, never mirrored) and the read-only line "Printer ready:
  Yes / Not yet"; the positions table shows X, Y and Width in cm with two
  decimals (`shownCm` / `storedFromCm` from `positions.js`, only the box
  typed in is read, so untouched stored values are never re-rounded), size
  in pt, and the shift in cm (±2.5 cm). The preview follows the edited
  cheque (`setGeometry`). The save body always carries `cheque`.
* The GET template and the save need `X-Layout: 2` (7.3); the GET answers
  the normalised template (6.3.5) and writes nothing to it.
* Each save appends to `activity/<uid>.enc` and the audit log. The first
  change in a support session sends one `support_change` email to the user
  (template name and note) and sets `notified` in the server copy of the
  support session (and the cookie); later saves in the same session send
  nothing, even with an older copy of the cookie. Viewing alone sends no email but is audited and
  shown in the user's activity.
* `403 { error: "edit_not_allowed" }` when `perms.editPositions` is false.

### 9.7 Cron (`server/routes/cron.js`)

| Method | Path | Auth | Success |
| --- | --- | --- | --- |
| GET | `/api/cron/daily` | cron | `{ ok, partial: bool, digest: bool, purged: { pending, prev, otp, audit, orphans }, reconciled: { added, removed }, reseal? }` (`reseal: { keys: { <kid>: n }, resealed, remaining }` only while `DATA_KEY_PREVIOUS` is set) |

### 9.8 Admin workspace (`server/routes/admin-workspace.js`)

The admin's own templates and photos, used from the print page served at
`/admin/workspace` ("My cheques" in the console). Auth `adminWorkspace`
(7.2): an admin session with every admin check (4 h absolute, 30 min idle,
session version and list, `Origin` on writes), no step-up, no second
account and no email codes. All routes work only in
`templates/<workspaceId>/` and `photos/<workspaceId>/`, so a user's
template id answers 404 here and a workspace template id answers 404 on
the user routes. The workspace is not a user: it is never in the directory
or the user list, does not count towards `MAX_USERS`, and
`/api/admin/support/<workspaceId>/...` and `/api/admin/users/<workspaceId>/...`
answer 404. Support mode is unchanged and independent: the admin cookie
keeps `sup` while the workspace is used.

| Method | Path | Body | Success |
| --- | --- | --- | --- |
| GET | `/api/admin/workspace/me` | - | `{ id: workspaceId, email, name, perms: { editPositions: true, photo: true }, sessions: [], activityUnread: 0, saveAllowance, workspace: true, sessionEndsAt, idleEndsAt }` (`reads` limit) |
| GET, POST | `/api/admin/workspace/templates` | as 9.4 | as 9.4 |
| GET, PUT, DELETE | `/api/admin/workspace/templates/:id` | as 9.4 | as 9.4 |
| POST | `/api/admin/workspace/templates/:id/ready` | as 9.4 | as 9.4 |
| GET, PUT, DELETE | `/api/admin/workspace/templates/:id/photo` | as 9.4 | as 9.4 |

The template and photo routes are the 9.4 handlers registered a second
time (`registerTemplateRoutes`), with the same validation, limits and
`writeBudget: 'content'`, charged to the `ws` account (8.3.1). There is no
revert or ack (workspace templates never carry an admin origin tag), saves
are recorded with `updatedBy: "user"`, and the directory's template count
is not touched.

### 9.9 Print reports (`server/routes/prints.js`)

The print page counts completed print dialogs (`afterprint` after a print
started from Print or Test print, with the checks passed; Ctrl+P is not
counted) per UTC day in `fmc.<tag>.prints.v1` and reports them five minutes
after the last print, when the page is hidden or closed, before log out and
at the next start when anything is left (12.3). Browsers fire `afterprint`
when the dialog closes, also on Cancel, so a count means "print dialog
completed". Only counts are sent.

| Method | Path | Auth | Body | Success |
| --- | --- | --- | --- | --- |
| POST | `/api/prints` | user | `{ days: [ { day: "yyyy-mm-dd", r, t } ] }` | `{ ok: true }` |
| POST | `/api/admin/workspace/prints` | adminWorkspaceReport | same | `{ ok: true }` |

The workspace route's guard is `adminWorkspace` without sliding the idle
time: a report is sent without an admin action (on hide, or five minutes
after a print), so it never keeps the admin session alive.

`days` holds 1 to 7 entries, each a different day that is today or one of
the 6 UTC days before; days of an earlier month are ignored except on the
first UTC day of a month; `r` (real) and `t` (test) are whole numbers from 0 to
`LIMITS.printReportMax` (20). Anything else, including any other field,
answers `400 invalid_input`. Limits: `reports` group (8.3.1), `Origin`
check, body at most 4 KB. The counts are buffered by the usage meter (6.1)
under `u:<userId>` (users, day counters `pr`/`pt`) or `admin` (the admin's
own workspace, `ar`/`at`); when stored, at most `LIMITS.printsCountedPerDay`
(50) prints per account and day are counted, on the stored count, so the cap
holds across instances. One account can therefore add at most about 50
prints a day, and such an account stands out in the top users table.

### 9.10 Analytics (`server/routes/admin-analytics.js`, `server/storage/stats.js`)

| Method | Path | Auth | Success |
| --- | --- | --- | --- |
| GET | `/api/admin/analytics?months=1..36\|all` | admin (`reads` limit) | see below |

```
{ generatedAt, today: "yyyy-mm-dd", since: "yyyy-mm",
  limits: { emailDaily, emailReserve, blobWrites, blobReads, contentShare, maxUsers,
            printsCountedPerDay, inactiveDays },
  months: [ { month, writes, reads, mau, adminPrints: { r, t },
              days: { "<dd>": { ...counters, au } } } ],
  people: [ { id, name, email, status, approved, createdAt, lastSigninAt, templates,
              prints: { real, test }, lastPrintDay, activeDays } ],
  removed: { real, test, entries },
  activeUsers: { today, last7, last30 },
  directory: { pending, active, blocked, total } }
```

`months` defaults to 12; `all` starts at the month the admin account was
created; at most 36 months (`LIMITS.analyticsMaxMonths`). Reads: the
directory and one usage file per month; closed months are cached per
instance for an hour, the current month is read fresh and adds this
instance's unflushed counts. Nothing is written.

Day counters (UTC days): `pr`, `pt` user prints real and test; `ar`, `at`
the admin's own prints; `si` sign-ins; `sf` failed sign-in attempts (wrong
password or code on a real account, and unknown or ineligible emails at
step 1); `sl` failures that paused or locked an account; `rq` access
requests created; `ap` approvals; `iv` invitations; `rj` rejections; `rm`
admin removals; `dl` self-deletions; `ms` emails the relay accepted and `mr`
the lowest relay "remaining" seen; `w`, `r` storage writes and reads
flushed that day (approximate). `au` (users active that day) and `mau`
(users active in the month) come from the `people` activity masks; the
admin is left out.

`people` entries (per month) hold counts only: `r`, `t` prints, `a` a
31-bit mask of the days with activity (a user request or a print), `n`
prints counted per day (for the daily cap). No amounts, payees, dates,
template names or other cheque content are ever stored. At most 500 entries
a month.

Removal: when an account is removed by the admin or deleted by its owner,
`anonymiseAccount`, in every month since the account was created, adds its
real and test print counts to the month's shared `x:merged` entry and drops
its activity mask, per-day counts and `accounts` write count, so nothing
left can be matched back to the person by an activity pattern. Day totals
stay; a removed account no longer counts in `au`, `mau` or the active user
counts. It writes only months that hold the account, and
the instance's unflushed counts of the account are dropped. The response
lists users from the directory only, so a removed account (anonymised or
not yet) is counted in `removed`; the monthly `stats` step of the daily
job (11) catches entries another instance flushed after a deletion. The
admin's workspace never appears in `people` (its prints are under `admin`).
Usage files are never purged: the history is kept.

### 9.11 Cheque records (`server/routes/cheques.js`)

| Method | Path | Auth | Body | Success |
| --- | --- | --- | --- | --- |
| GET | `/api/cheques` | user | - | `{ items, limits: { max, scheduledMax } }`, sorted by `chequeDate`, then `createdAt` |
| POST | `/api/cheques` | user | `{ chequeDate, beneficiary, amount, words?, wordsLang?, templateName?, chequeNo?, note? }` | `201 { item }` (status `printed`) |
| PATCH | `/api/cheques/:id` | user | `{ rev, status?, chequeNo?, note? }` | `{ item }`; `{ item, reminders: false }` when the record became Scheduled but the due index could not be written after two tries (the page asks the user to move it back and schedule it again) |
| DELETE | `/api/cheques/:id` | user | - | `{ ok: true }` |
| (same four) | `/api/admin/workspace/cheques[/:id]` | adminWorkspace | as above | as above |

Every route works only on the records of `ctx.auth.owner` (the user, or the
admin's workspace), so another owner's id answers 404. Writes use the
`writes` limits and the content budget (8.3.1); reads the `reads` limits.
Unknown fields answer `400 invalid_input` with the field; the amount is
normalised to two decimals (`"1,500.5"` becomes `"1500.50"`, more than zero,
at most 999,999,999,999.99). Statuses: `printed` -> `scheduled` ->
`cashed`, `cancelled` from `printed` or `scheduled`, and exactly one step
back (`cashed` -> `scheduled`, `scheduled` -> `printed`, `cancelled` -> the
status it was cancelled from); anything else answers `400 invalid_input`
with `field: "status"`. The same status again writes nothing. `rev` must be
the record's current revision, otherwise `409 { error: "conflict", current }`
with the current record. `409 record_limit` / `409 scheduled_limit` (with
`max`) past the limits of 6.3.11. When a record becomes Scheduled with a
date after today (UAE), the due index (6.3.12) gets its entry; if that write
fails after the record was saved, `cheque_due_failed` is logged and the
answer is still the saved record (scheduling it again adds the entry). No
audit or activity entries: records are the owner's own data.

### 9.12 Own email sender (`server/routes/mail-sender.js`)

The same seven routes exist for three kinds of account. `<base>` is
`/api/me/mail-sender` (auth `user`), `/api/admin/users/:id/mail-sender`
(reads `admin`, changes `adminFresh`; active users only, `409 invalid_state`
otherwise; unknown ids and the admin workspace id answer 404) and
`/api/admin/me/mail-sender` (reads `admin`, changes `adminFresh`; recipient
`ADMIN_EMAIL`).

| Method | Path | Limits | Body | Success |
| --- | --- | --- | --- | --- |
| GET | `<base>` | reads | - | `{ mode, own: { since, by, urlHint, failedAt, failReason } \| null, setup: { step: "url" \| "test" \| "verify", secretAt, urlHint, testExpiresAt, testsLeft } \| null, email }`; `urlHint` is the first 6 and last 4 characters of the web app id; never a secret or a full URL |
| GET | `<base>/script` | reads | - | `{ code, email }`: the user relay (10.5) filled for this account |
| POST | `<base>/secret` | writes + sender, content | `{ password }` on `/api/me/mail-sender` (the current password: a session alone cannot move the account's codes; a wrong one is `401 bad_password` and counts towards the lockout, `400 invalid_input` field `password` when missing); `{}` on the admin routes (fresh authenticator code) | `{ secret }` (shown once; starts a new set-up slot, keeps the test count of the last 24 hours) |
| POST | `<base>/url` | writes + sender, content | `{ url }` | `{ ok }`; `400 invalid_input` field `url` unless `validRelayUrl` (10.5); `409 setup_incomplete` without a secret |
| POST | `<base>/test` | writes + sender, content | `{}` | `{ ok, expiresIn }` after `sender_test` was sent through the set-up's web app; `409 setup_incomplete`; `429 too_many_tests { retryAfter }`; `502 { error: "sender_test_failed", reason }` with `reason` in `auth`, `not_configured`, `bad_recipient`, `bad_reply`, `http`, `network`, `redirect`, `quota`, `refused` |
| POST | `<base>/verify` | writes + sender, content | `{ code }` | `{ ok, mode: "own" }`, and `sender_changed` is sent to the account's address through the **default** sender (best effort); `401 bad_code { triesLeft }`; `410 code_expired` / `code_cancelled` |
| POST | `<base>/reset` | writes (never content-gated) | `{ scope: "all" \| "setup" }` | `{ ok, mode }`: `all` switches back to the default sender, `setup` drops only the set-up in progress |

Activation and switching back are audited (`user.mail_sender_on` /
`user.mail_sender_off`, actor user or admin; `admin.mail_sender_on` /
`admin.mail_sender_off` for the admin's own sender); when the admin changes
a user's sender the user also gets an activity item (`sender.admin_on`,
`sender.admin_off`). Secret and URL changes are not audited (no value is
ever logged).

Delivery (`server/mail/deliver.js`): while `mode` is `own`, these emails go
only through the account's own sender: `signin_code`, `reset_code`,
`pwchange_code`, `support_change`, `account_deleted`, `cheque_due_soon`,
`cheque_due_tomorrow`, `sender_test`, and for the admin `admin_digest`.
`setup_code`, `approved`, `invited` and `email_changed` always use the
default sender, and so do the security notices `password_changed`,
`account_locked` and `sender_changed`, so a sender that is not the holder's
cannot hide a credential change, a lockout or its own activation. **No fallback**: a failure of
the own sender fails the send with `OwnMailError`, which the API answers as
`503 { error: "own_mail_failed" }` (sign-in, password change, and a resend
in those flows). The sign-in can only reach it after a correct password, so
it reveals nothing that `503 mail_unavailable` does not; `setup/start`,
`reset/start` and a resend in a setup or reset flow keep their neutral
answers (a failed send is logged and answered like an unknown address). Own sends call the user's relay directly and are not
counted in the analytics email counters (those describe the default relay).

---

## 10. Email relay protocol (Google Apps Script)

The Apps Script web app is a mail sender only. It holds no user data and no
logic beyond checks.

### 10.1 Request (server to relay)

`POST MAIL_RELAY_URL` with header `Content-Type: text/plain;charset=utf-8`
and body:

```json
{ "p": "<base64url of the payload JSON>", "s": "<hex HMAC-SHA256(MAIL_RELAY_SECRET, p)>" }
```

Payload:

```json
{ "v": 1, "ts": 1765100000000, "nonce": "<22 chars>", "action": "send | quota",
  "template": "signin_code", "to": "user@example.com",
  "data": { "code": "481902", "name": "Layla" }, "lang": "ar" }
```

`lang` is optional and sent only when the email is not in English, so an
English request is exactly as before languages existed. The server picks it
with `mailLang` (`server/mail/lang.js`): an email the signed-in person asked
for from a page (password change code and confirmation, account deleted)
follows that page's language; every other email, including those anybody
can trigger by typing an address (sign-in, set-up and reset codes, lockout
notice) and those the admin triggers, uses only the language stored with
the recipient's account (6.3.1, 6.3.10), else English. A stranger therefore
cannot choose the language of someone else's email. If the relay answers
`bad_request` to a request with `lang` (a relay without language support),
the client sends it once more in English. The only code sent is `ar`; a
code stored by an earlier version (`ar-AE`, `ar-EG`) is sent as `ar`, which
the current and the previous `Code.gs` both accept.

The client (`server/mail/relay-client.js`) follows the Apps Script redirect,
times out after 8 seconds, and returns `{ ok, remaining }` or throws
`MailUnavailableError`. It never logs the recipient, the code or the body.

### 10.2 Checks in `Code.gs` (`doPost`)

1. Parse the body; recompute the HMAC with the `RELAY_SECRET` Script Property
   and compare in constant time (compare every byte); otherwise
   `{ ok: false, error: "auth" }`.
2. `|now - ts| <= 300 s`.
3. Nonce not seen before: `CacheService.getScriptCache()` key `n:<nonce>`
   kept for 600 s; seen means `{ ok: false, error: "replay" }`.
4. `template` must be in the fixed list below; `to` must be a single address
   (`^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]{2,}$`, max 254).
5. `data` is validated per template (`code` `^\d{6}$`; `name` 0-60 plain
   characters; `note` 0-200; `templateName` 0-60; `count` integer). Text
   values must not contain the characters refused by `CONTROL_RE` in
   `server/validate.js` (C0/C1 controls, U+2028/2029, zero-width and bidi
   controls U+061C, U+200B-200F, U+202A-202E, U+2060-2064, U+2066-2069,
   U+FEFF, and characters that show as a blank: U+00AD, U+034F, U+115F,
   U+1160, U+17B4-17B5, U+180B-180F, U+2800, U+3164, U+FE00-FE0F, U+FFA0,
   U+1D173-1D17A, tag characters U+E0000-E007F, U+E0100-E01EF), lone
   surrogates and runs of four or more combining marks; the script uses the
   same checks. Unknown keys are rejected. All values are HTML-escaped by
   the script. `lang`, when present, must be `ar` (`MAIL_LANGS`; otherwise
   `bad_request`, and the server sends the email again in English); it is
   not allowed with `action: "quota"`.
6. Quota: `MailApp.getRemainingDailyQuota()`; for non-priority templates,
   refuse with `{ ok: false, error: "quota" }` when 10 or fewer remain.
   Priority templates: `account_locked`, `password_changed`, `admin_digest`,
   `email_changed`, `account_deleted`, `sender_changed`.
7. Send with `MailApp.sendEmail({ to, subject, body, htmlBody, name: "fillmycheque" })`.
   Links are built by the script from the `APP_URL` Script Property, never
   taken from the request.
8. Reply `{ ok: true, remaining }`. `action: "quota"` only replies with
   `{ ok: true, remaining }`.

### 10.3 Templates

| Template | Data | Content |
| --- | --- | --- |
| `signin_code` | `code` | "Your sign-in code is 481902. It expires in 5 minutes." |
| `setup_code` | `code` | code to set up the password |
| `reset_code` | `code` | code to reset the password |
| `pwchange_code` | `code` | code to confirm a password change |
| `password_changed` | - | confirmation; "If this wasn't you, contact the admin" |
| `account_locked` | - | warning; suggests changing the password |
| `approved` | - | access approved ("Hello,"), link `APP_URL/setup`. No name: it was typed by the requester, and the email comes from the owner's address. |
| `invited` | `name` | invitation, link `APP_URL/setup` |
| `support_change` | `templateName`, `note` | the admin changed or added a template; test on plain paper first; link `APP_URL/app` |
| `email_changed` | - | sent to the old and the new address |
| `account_deleted` | - | confirmation of deletion |
| `admin_digest` | `count`, `newCount` | daily summary of pending requests, link `APP_URL/admin` |
| `cheque_due_soon` | `days` (2-10), `chequeDate` (`DD-MM-YYYY`), `beneficiary` (plain text, 1-200), `amount` (`1,500.50`), `chequeNo` (`[A-Za-z0-9-]{0,20}`, may be empty), `place` (`app` or `ws`) | reminder that a Scheduled cheque is dated in `days` days: the details, "make sure sufficient funds are available", link `APP_URL/app#cheques` or `APP_URL/admin/workspace#cheques` |
| `cheque_due_tomorrow` | the same without `days` | the cheque is dated tomorrow and may be presented from tomorrow; make sure the funds are available today (no separate funds line); same link; says it is the last reminder for this cheque |
| `sender_test` | `code` | test code of a user's own email sender (9.12), valid 10 minutes; sent only through that sender; not a priority email |
| `sender_changed` | - | an own email sender now sends the account's codes and notices; "If this wasn't you, reply to let the admin know"; always sent by the default sender; priority |

The two reminder templates are not priority emails (the reserve of 10 stays
for security notices). A relay with an older `Code.gs` answers
`bad_template` for them; the daily job counts that as a failed send and
tries again on the next run, and nothing else is affected. After updating
`Code.gs` and `MailText.gs`, the relay is deployed as a new version of the
same deployment (DEPLOYMENT.md), so its URL does not change.

Every email ends with: "fillmycheque · Copyright (c) 2026 Mohamed Abdelgawwad".

The text comes from the `mail.*` keys of the dictionaries (12.5). `Code.gs`
holds the English text (`MAIL_EN`, checked against `en.js` by a test);
`MailText.gs` (`MAIL_TEXT`, generated by `node scripts/build-mail-text.js`)
holds Arabic. A text missing in a language falls back to English, so the
security meaning never changes; values are filled into `{name}` placeholders
as plain text, then HTML-escaped. Arabic emails get `dir="rtl"` and
`lang` on the HTML wrapper with the code on its own left-to-right line; the
English HTML and text are byte for byte what they were. Without
`MailText.gs` every email is in English.

### 10.4 Script Properties

`RELAY_SECRET` (same value as `MAIL_RELAY_SECRET`), `APP_URL` (same as
`APP_ORIGIN`). The web app is deployed as "Execute as: Me", "Who has access:
Anyone"; the HMAC is what protects it.

### 10.5 The user's own relay

A user's own sender runs the same `Code.gs` and `MailText.gs`, so the
protocol (10.1), the checks (10.2), the HMAC and the templates are the
same. `Code.gs` starts with `var FIXED_TO = null; var FIXED_APP_URL = null;`
(both null in the default relay). `scripts/build-user-relay.js` (with
`--check`) writes `server/mail/user-relay-source.js`, a module holding a
short header, `Code.gs` with the two globals replaced by `__FIXED_TO__` and
`__FIXED_APP_URL__`, and `MailText.gs`. `GET <base>/script` fills them with
`JSON.stringify` of the account's address and `APP_ORIGIN` after checking
both again (no white space or `</`, `<` escaped). With `FIXED_TO` set the
script refuses any other recipient (`bad_recipient`, compared in lower
case); `FIXED_APP_URL` replaces the `APP_URL` property. The only Script
Property the user sets is `RELAY_SECRET`, the secret of 9.12.

URL rule (`validRelayUrl`, no SSRF): only
`https://script.google.com/macros/s/<id>/exec` or the Google Workspace form
`https://script.google.com/a/macros/<domain>/s/<id>/exec`, id of 20-200
characters `[A-Za-z0-9_-]`, at most `LIMITS.senderUrlMax` (300) characters,
no query, fragment, port or credentials. The client of an own relay
(`createRelayClient({ redirect: 'google' })`) posts with `redirect: manual`;
it follows only a 302 or 303 whose `Location` is `https:` on exactly
`script.googleusercontent.com` (no port or credentials), with one `GET` that
again follows nothing; any other redirect fails with `redirect`. Replies are
read up to 8 KB; an HTML reply (the Google sign-in page of a deployment not
open to "Anyone") fails with `bad_reply`. The default relay keeps
`redirect: follow` (its URL is the server's configuration). Tests and the
dev server inject a stand-in relay (`userRelayFactory`, printed as
`[dev mail own]`), never a network call.

---

## 11. Daily cron job

`vercel.json`: `"crons": [{ "path": "/api/cron/daily", "schedule": "0 5 * * *" }]`.
Steps (each step catches its own errors so one failure does not stop the
others):

1. **Digest**: if there are pending requests, send `admin_digest` to
   `ADMIN_EMAIL` (in the admin's stored language) with the pending count and the number new since
   `lastDigestAt`; audit `system.digest`. At most one digest per UTC day
   (a run started again the same day skips it). The day is claimed first
   with a conditional write of `lastDigestAt` in `meta/cron.enc`, so two
   overlapping runs send one email, and nothing is sent if the state cannot
   be read; a digest that could not be sent gives the claim back and is tried
   again on the next run. Only the two counts are sent.
1a. **Reminders** (cheque records, 6.3.11 and 6.3.12): on the UAE day of
   the run (`today`), a record's reminder stage is 10 (10 to 4 days before
   its date), 3 (3 or 2 days before), 1 (the day before) or none; a
   reminder is due when the stage is lower than the last one handled (`s`).
   A cheque scheduled late gets only the stage that applies that day (for
   example "in 5 days"), never a burst of earlier ones; a stage missed
   because a run failed is sent on the next run only while it still
   applies. Steps: read the index (1 read; nothing due and nothing expired
   means no write, the normal day); take the due entries, oldest cheque date
   first, at most `LIMITS.remindersPerRun` (25), taken in turns across the
   owners (each owner's oldest, then each owner's second, ...) so one
   account cannot fill the run; read each owner (a user
   must be `active`, a workspace entry must match the admin's `workspaceId`)
   and its records file, 5 owners at a time; drop entries whose owner or
   record is gone or whose date has come; for a record that is no longer
   Scheduled, mark the stage as handled without an email in the same claim
   (so it does not take a place every day; scheduled again, it gets the
   later stages); owners whose own sender failed within the last day are
   sent last; claim the reminders with one conditional write (`s` set before sending,
   so two runs never send the same one); send `cheque_due_soon` (with the
   days left) or, at stage 1, `cheque_due_tomorrow` through `deliver.js`
   (`deliverToUser`, or `deliverToAdmin` for the workspace) in the
   recipient's stored language, 5 at a time with a 4 s relay timeout; stop
   the default sender's sends for the run once it answers `quota`; no new
   batch after 5 s of the run; give back failed and unsent claims with one
   more write so the next run tries again. Output
   `reminders: { sent, failed, carried, dropped, skipped }` (`skipped`:
   stages handled without an email).
2. **Purge pending**: delete access requests older than 30 days (user file,
   email index, directory entry): pending users, and users blocked before
   they were ever approved.
3. **Purge previous versions**: delete `.prev.enc` files past `keptUntil` and
   clear `prevUntil` in the index.
4. **Purge stale codes**: delete `otp/*.enc` whose `current` is null or
   expired and whose `sends` are older than 24 hours.
5. **Purge audit**: delete audit files older than 400 days (the `<inv>`
   prefix gives the time without reading).
6. **Purge orphans**: files under `templates/<id>/`, `photos/<id>/`,
   `activity/<id>.enc` and `cheques/<id>.enc` whose `users/<id>.enc` does not exist (content a
   request wrote while the account was being deleted). The user is read
   again before deleting. The admin's `workspaceId` (9.8) is never an
   orphan: the admin record is read after the listing (the id is written
   before any workspace file), and when it cannot be read nothing is
   deleted and the step is skipped (`partial: true`).
7. **Reconcile directory** with `list('users/')` (also removes directory
   places reserved by a request whose user file was never written).
7a. **Stats** (first run of each UTC month, recorded as `statsMonth` in
   `meta/cron.enc` with the run's own state write): in the previous and the
   current month's usage files, entries of users whose file no longer exists
   are anonymised (9.10). It uses the user ids listed by step 6 or 7 (no
   extra list) and is skipped when neither ran; an id missing from that list
   is checked with its user file first, so an account created during the run
   is never anonymised. A few reads and at most 2 writes a month. Usage files (`meta/usage-*.enc`) are never purged.
8. **Re-seal** (only while `DATA_KEY_PREVIOUS` is set): objects of every
   prefix still sealed under another key id are re-sealed with the current
   `DATA_KEY` (raw read, open, seal, write with `ifMatch`), at most 300 per
   run and none once the month's writes pass 80 % of the budget. The count
   per key id is returned (`reseal`) and logged (`cron_reseal`, `kid`,
   `count`).
9. Write `meta/cron.enc`; audit `system.purge` only if something was deleted.

Time budget: no new step or batch starts after 8 s of wall time, so the run
stays inside the 10 s function limit. Skipped work is logged as
`cron_partial`, the reply has `partial: true` and `ok: false`, and the next
daily run continues (every step only acts on what is still due).

---

## 12. Front end: pages, modules and client storage

### 12.1 Visual language

Same as V1: system font stack `"Segoe UI", system-ui, sans-serif`, 15 px base,
background `#f4f5f7`, white cards with `1px solid #d8dce2` borders and 10 px
radius, ink `#1b1f24`, muted `#5d6672`, accent `#0b5cad`, success
`#1f8a3b`, warning `#b26a00`, danger `#b42318`. One primary button per
screen; red only for destructive actions and the support-mode banner.
Status always has an icon and words (✓ ⚠ ✕ ℹ ○). 3 px focus ring. Text
contrast at least 4.5:1. Phones: one column, 48 px controls, 44 px minimum tap
targets. Messages use `role="status"` or `role="alert"`. No dark mode.
Arabic pages are laid out right to left with logical CSS properties
(`margin-inline-start`, `inset-inline-end`, `text-align: start`) and use the
system's Arabic fonts (Segoe UI, Tahoma, Noto Sans Arabic, Geeza Pro); no
web font is loaded (12.5).

### 12.2 Pages

| URL | File | Purpose | Design section |
| --- | --- | --- | --- |
| `/` | `index.html` + `js/pages/signin.js` | sign in step 1 (email + password) and step 2 (6-digit code) | 11.2, 11.3, 11.17 |
| `/request` | `request.html` | request access and the identical confirmation | 11.5 |
| `/setup` | `setup.html` | email → code → password, then signed in | 11.6 |
| `/reset` | `reset.html` | email → code → new password → done | 11.7 |
| `/app` | `app.html` | main app; `#templates` list; `#cheques` cheque records; `#profile` profile and settings; `#setup/measure` (Measure my cheque wizard) and `#setup/adjust` (move all the text) in `view-setup`; `#guide` Printing guide (menu: Help, after Admin activity) | 11.8-11.11, 11.17 |
| `/admin` | `admin.html` | admin sign-in (password, then authenticator or recovery code), forgot password; console with `#users`, `#support`, `#analytics`, `#audit`, `#profile`, `#sender/<id>` (email sender of one user) | 11.4, 11.12-11.15, 11.17 |
| `/admin/setup` | `admin-setup.html` | one-time authenticator setup with QR and recovery codes | 11.16 |
| `/admin/workspace` | `app.html` (rewrite) | the admin's own workspace (9.8): the main app with the admin's templates, photos and cheque records, under the admin sign-in | - |

Rules for all page code:

* No inline scripts, no inline event handlers, no `style` attributes in HTML
  and none set with `setAttribute`. Positions and sizes are set through
  CSSOM (`el.style.left = ...`) or CSS custom properties.
* Never assign untrusted data to `innerHTML`; build DOM with
  `js/lib/dom.js` (`h(tag, attrs, ...children)` using `textContent`).
* Every input has a visible `<label>`. Password fields have a real
  Show/Hide `<button>` with `aria-pressed`. Sign-in uses
  `autocomplete="username"` and `"current-password"`; new passwords use
  `"new-password"`; code fields use `inputmode="numeric"` and
  `autocomplete="one-time-code"`.
* The 6-digit code input (`js/lib/otp-input.js`) is six boxes that behave
  like one field labelled "6-digit code": typing moves forward, Backspace
  moves back, pasting `481902` or `481 902` fills all, submit on the sixth
  digit. Countdown (5:00) and resend wait (60 s) mirror the server.
* `js/lib/api.js`: `api(method, path, body)` with `credentials: 'same-origin'`,
  JSON, and a standard error object `{ status, error, retryAfter, triesLeft }`.
  A `401 signed_out` on the app or admin page shows the signed-out notice
  ("You've been signed out. Sign in again to save templates. What you typed
  is still here.") without losing typed data. `503 service_paused` shows the
  paused notice. Network failure shows the offline notice. `429
  rate_limited` gives the wait in plain words ("Please wait 2 minutes and
  try again", or days for the monthly allowance) and, on template and photo
  saves, says the changes are still here and kept on this device; unsaved
  positions stay in the editor and in the device draft. When the account has
  used `LIMITS.allowanceWarnAt` (80 %) of its monthly save allowance
  (`X-Write-Allowance` or `GET /me` `saveAllowance`) the app shows an
  "allowance" banner; once it is used up the banner says when saving starts
  again and the save buttons are disabled until then (printing works). The
  admin console shows the same kind of notice for the admin's own share, and
  its support save and photo messages say the edits are still in the editor.
* The user pages never mention the admin page, and `/admin` is not linked
  from any user page. `app.html` itself has no admin link; on
  `/admin/workspace` only, `endpoints.js` switches the API paths to
  `/api/admin/workspace/*` and `workspace.js` (loaded with `import()` on
  that page only) adds the "My cheques (admin workspace) · your own
  templates, not a user's account." banner, "Back to admin console", the
  admin session timer with the idle warning and "Stay signed in" (announced,
  without moving the focus), and makes Log out end the admin session and
  return to `/admin`. `main.js` removes the profile and activity entries
  (there is no "Delete my account") before the page starts, and shows a
  plain banner itself if `workspace.js` cannot be loaded. A `401` shows the signed-out
  notice with "Sign in again" pointing to `/admin`; typed data stays.
* The `#setup/...` and `#guide` views and the "Get your printer ready" card
  work the same on `/admin/workspace` (the admin's own templates).

### 12.3 Main app modules (`public/js/app/`)

* `cheque.js`: the V1 engine as a module. Constants and functions copied
  exactly (`DEFAULT_FIELDS` with widths, `SCAN_DX = 3.45`, `SCAN_DY = 0.15`,
  `CHEQUE_ON_PAGE_X = 10.55`, `CHEQUE_ON_PAGE_Y = 0.35` (the V1 page offset, `LEGACY_PAGE`), `PT = 11`, `PT_MM`,
  `validPt`, `widthMM`, `fitPt`, `splitTwoLines`, `render(sample)` logic,
  calibration crosses at 20/20 and 175/75 mm, corner marks, `figures()` with
  `**` stars, `ddmmyyyy()` producing `DD-MM-YYYY`). Rendering uses DOM and
  CSSOM only (the V1 `innerHTML` in `cross()` becomes DOM building with CSS
  classes). Additions for cheque setup: each field's width is its stored
  `w` (else the V1 width); `splitTwoLines(text, pt, measure, width)` takes
  the words1 width; `crossesFor(cheque)` puts the crosses 20 mm from the
  top-left and bottom-right corners (195 × 95 gives 20/20 and 175/75);
  `testPageLayout(cheque)` (pure) and the test page DOM (13);
  `createCheque(...).setGeometry(cheque)` sets `--cx`, `--cy`, `--cw`,
  `--ch` and the `is-plain` class (another bank: no Emirates NBD image).
  The engine never reads the page language: the test page wording comes
  from `main.js` (`testText`).
* `words.js`: `toWords`, `under1000`, `parseAmount`, `amountWords` exactly as
  V1 (Dirham/Dirhams, Fils, "Only"), `amountWordsFor(a, lang)` (Arabic words
  for Arabic, see 13.1), plus the "Edit amount in words" logic.
* `positions.js`: the Text positions table (locked by default, unlock tick,
  "(changed)" marks, Reset to template): Across (X), Down (Y) and Width in
  **cm with two decimals** (`step` 0.01), text size in pt. X and Y are shown
  as field value plus `SCAN_DX/SCAN_DY` (`formatCm(stored + offset, 2)`),
  the width as stored. Typing is read with `parseCm` and the offset taken
  off; the model changes only on a usable typed value, so a stored value
  that is never touched is saved exactly as it was (never re-rounded to the
  0.01 cm shown). On phones one card per item with − / + steppers for X, Y
  and Width (0.5 mm per tap, shown as 0.05 cm; 0.25 pt for size). The shift
  (`#nx`, `#ny`) is in cm too (two decimals, ±2.5 cm). Range messages
  (X and Y ends rounded inward to 0.01 cm, so both numbers are accepted),
  phone values and the change summary of the conflict dialog
  (`describeEdits`, e.g. `Date Y 2.63 cm → 2.58 cm`, 0.001 cm when two
  values look the same at 0.01 cm) are in cm. The exports `OFF`, `r2`,
  `rangeText`, `snapshot`, `describeEdits` and `nudgeRangeText` keep their
  signatures for the admin support page.
* `templates.js`: template bar (select, Save to "<name>", Save as copy…;
  with no template "Set up my cheque" brings the setup card's step 1 into
  view), My templates view (Use, Rename, Delete with confirm dialog, Revert
  admin change, "+ New template" which first asks the bank: Emirates NBD
  creates the standard layout after a name dialog, Other bank opens the
  wizard for a new template), `saveLayout(layout, { msgEl })` (one write:
  PUT on the open template, POST when none is open or with `asNew`; a
  failed POST puts the positions on screen back), `markReady({ msgEl })`,
  `view()` (state of the bar), the admin badge and banner, the
  conflict dialog (Keep editing, focused first / Save mine as a copy /
  Reload their version; Esc = Keep editing),
  unsaved position drafts kept in `localStorage` per template until saved.
* `photo-db.js`: IndexedDB database `fillmycheque`, store `photos`, key
  `<templateId>`, value `{ blob, owner, updatedAt }` where `owner` is the
  account tag (12.4); records of another account are ignored.
* `photos.js`: choose or take a photo (`<input type="file" accept="image/*">`,
  no `capture` attribute so phones offer the gallery as well as the camera),
  decode with `createImageBitmap(file, { imageOrientation: 'from-image' })`,
  draw to a canvas (long edge at most 1600 px), `toBlob('image/jpeg', q)`
  stepping quality 0.85 → 0.5 and then scaling down until at most 400 KB.
  Stored on the device by default. The switch "Keep this photo in my account
  (encrypted)" uploads it (`PUT /api/templates/:id/photo`) and Off deletes the
  online copy (the device copy stays; an account copy that was only shown
  is written to the device first). An account copy opened on a device
  without its own copy is shown from memory only and never written to
  IndexedDB, so nothing of it stays on a shared computer. The photo is shown as the cheque
  background through an object URL (`blob:`), stretched to the cheque size (`--cw` × `--ch`, 195 × 95 mm by default); with
  no photo the standard image `assets/cheque-enbd.jpg` is used at
  `SCAN_DX/SCAN_DY`, 188.1 × 94.7 mm, exactly as V1. Photos never print.
* `profile.js`, `banners.js`, `offline.js`, `main.js` (wires everything,
  hash views `#templates`, `#cheques`, `#profile`, `#setup/...` and
  `#guide`; no `#profile` on the workspace page; the date field starts at
  today on every load; Ctrl+Enter / Cmd+Enter prints from the print view
  when no dialog is open, `aria-keyshortcuts="Control+Enter Meta+Enter"` on
  Print cheque, the hint names Cmd+Enter on a Mac; the page's Test print
  goes through `setup.testPrint()`, so while the template is not ready the
  card asks "Does the text line up?" afterwards; leaving the wizard with
  typed measures asks first).
* `setup.js` (cheque setup, loaded with the page): the "Get your printer
  ready" card between the template bar and the form (`setupState`: hidden
  while templates load or could not be loaded; three steps Choose your
  cheque / Choose where it goes in the printer / Print a test page; one line "✓ Printer ready · Re-check"
  once the template is ready; Re-check is local only). Step 1: Emirates NBD
  (asks first on an Other bank template, since it replaces the positions)
  or Measure my cheque; with no template either creates one named
  "My cheque" (no name dialog). Step 2: the placement picker (three A4
  pictures, physical order Left side / Middle / Right side, a radio group;
  in the card arrow keys move and Space, Enter or a click saves, in the
  wizard arrow keys also pick; the small pictures carry no words). A cheque
  change from the card saves the whole layout, so with unsaved position or
  shift edits it asks first ("Save all"). A failed `saveLayout` puts the
  positions, shift and cheque on screen back, unless the conflict dialog
  opened another template. Step 3: Print a test, then after
  `afterprint` the check list, the scale note, the tip and "Does the text
  line up?": "Yes, it's ready" (`markReady`) or "Not quite" (`#setup/adjust`).
  Write buttons are `aria-disabled` while writing is not possible. The
  wizard (`#setup/measure`): seven screens (size; date box; Pay line;
  amount in words lines 1 and 2; amount box; placement), cm inputs with one
  decimal and −/+ (`numberField`, `withSpinButtons`, step 0.1, rounded to
  0.1 cm on change), the animated picture with the live preview, errors
  (`checkMeasures`) block Next and focus the first bad input, edge
  warnings do not; values in memory only; "Save measurements" is one save
  (`finishLayout`: `bank: 'other'`, measured positions and widths, every size
  auto, shift kept; a new template starts at no shift). The adjust screen:
  the preview, four physical arrows moving the shift 1 mm (`moveNudge`,
  stops at ±2.5 cm), "Print test again", and a link to Text positions.
* `setup-art.js`: the pictures as SVG built with `lib/svg.js` (`svg()`
  refuses `style` and `on*`, text through `textContent`): `chequeArt`,
  `a4Art`, `printSettingsArt`, `testPageArt`; viewBox in mm, `role="img"` with a
  translated label and `<title>`; animations are CSS classes (`.art-dim`,
  `.art-area--on`, `.art-ruler`, `.art-feed`) stopped under
  `prefers-reduced-motion`.
* `print-help.js`: before the first print (test or cheque) on a device and
  account, a dialog with the print window picture and Paper A4, Scale 100% /
  Default, Margins None, Headers and footers off; "Open the print window"
  prints (the browser's print window always opens), Cancel prints nothing.
  Afterwards a one-line expandable reminder under the print buttons.
  `isPrintShortcut` (pure).
* `guide.js` (loaded with `import()` when `#guide` is opened): the Printing
  guide, one column for a phone at the printer, read only: choose the
  cheque, put the paper in (placement pictures), test on plain A4 (test
  page picture), print window settings, print and sign.
* `lib/mail-sender.js`: `createMailSenderPanel({ root, base, owner })`, the
  "Email sender" card used on the profile (`/api/me/mail-sender`), in the
  admin console under a user (`#sender/<id>`, `admin/sender.js`, changes
  behind the authenticator step-up) and on the admin profile
  (`/api/admin/me/mail-sender`). It shows which sender is in use (with the
  last noted failure and its fixed help text), "Switch back to the default
  sender" with a confirmation, and a six-step guide: 1 open
  script.google.com in a new tab (`noopener noreferrer`), 2 create a
  project, 3 copy the script (a read-only box and a copy button), 4 create
  the secret and set it as the `RELAY_SECRET` Script Property (shown once),
  5 deploy as a web app ("Execute as: Me", "Who has access: Anyone",
  authorise), 6 paste the URL, send a test code and type it back. A set-up
  in progress resumes at the step the server reports. DOM built with `h()`
  and `textContent`; every string in `en.js` and `ar.js`.
* `record-prompt.js`: `createRecordPrompt` is armed by the Print button only
  (`arm(snapshot)` with the form values just before `window.print()`; Test
  print disarms it, Ctrl+P never arms it); on the next `afterprint` within
  30 minutes, while signed in and online, it opens "Save a record of this
  cheque?" (`lib/form-dialog.js`): did the cheque print correctly, the
  date, beneficiary and amount prefilled and editable, an optional cheque
  number and note, "Save record" and "Not now". Only "Save record" sends
  anything (`POST` to the records route of the page); a failure keeps the
  dialog open with the reason and "Try again". The amount in words is the
  printed one, or worded again when the amount was corrected.
* `cheques.js` (loaded with `import()` when `#cheques` is first opened):
  the records list, one read per visit. Filters with counts (All, Printed,
  Scheduled, Cashed, Cancelled); upcoming cheques first by date, then past
  ones; each card shows the date, beneficiary (`bdi`, `dir="auto"`), amount
  (`AED 1,500.50`), template, number, note and the status with its icon and
  words (○ Printed, ℹ Scheduled, ✓ Cashed by beneficiary, ✕ Cancelled), the
  reminder days still to come for a Scheduled cheque, and the actions: the
  next step, Cancel cheque (confirm), "Undo: back to <status>", Edit number
  or note, Delete record (confirm). A `409` shows the current record with a
  message; `429` and `503` follow the allowance and paused notices.
* `endpoints.js`: the API paths of the page (`me`, `templates(id, sub)`,
  `cheques(id)`, `logout`, `home`), the user's own routes or, on
  `/admin/workspace`, the admin workspace routes (9.8), and `prints` (9.9). `workspace.js`: the
  workspace banner, console link and admin session timer (12.2), loaded
  only on that page.
* `print-report.js`: counts completed print dialogs started by Print and
  Test print (`arm(kind)` before `window.print()`, one-shot on the next
  `afterprint`; a started print without `afterprint` is forgotten after 30
  minutes) in `fmc.<tag>.prints.v1` (at most 7 days) and sends them with
  `api()` (`keepalive`, no page-wide hooks) as in 9.9. The queue is cleared
  only for what the server accepted; a `400` drops the batch, anything else
  keeps it for later.

Admin analytics (`public/js/admin/`): `analytics-model.js` (pure: daily
rows, day/ISO-week/month periods, totals, comparison with the period
before, inactive users, templates histogram, top users, projections and
the insights text), `charts.js` (SVG built with `createElementNS`, colours
from CSS classes, no `style` attribute; each chart is a `<figure>` with an
`<svg role="img">` titled and described, a legend when more than one thing
is drawn, a readout of the values under the pointer or chosen with the
arrow keys, and "Show as table" with the same numbers) and `analytics.js`
(the `#analytics` view: period choice Days / Weeks / Months / All as a
radio group, "Include my own prints", summary tiles, charts, top and
inactive users, templates per user and the insights list; Weeks by default
under 600 px; charts scroll sideways on phones).

### 12.4 Client storage

| Key | Where | Content |
| --- | --- | --- |
| `fmc.lastInput.v1` | localStorage | last date, beneficiary, amount (device only, as V1; a saved record is sent only from the record dialog and is not stored on the device); only the beneficiary and amount are restored, the date starts at today on every load |
| `fmc.<tag>.printHelp.v1` | localStorage | `1` once the print settings card was seen on this device by this account (later prints show the one-line reminder) |
| `fmc.printToggles.v1` | localStorage | Print the date / beneficiary / amount ticks |
| `fmc.customWords.v1` | localStorage | edited amount in words for the current amount and language (`{ amount, text, lang }`; no `lang` means English) |
| `fmc.<tag>.activeTemplate.v1` | localStorage | id of the template in use |
| `fmc.<tag>.draft.<templateId>` | localStorage | unsaved positions, widths and nudge, `{ lv: 2, fields, nudge, baseRev, at }`; a draft without `lv` (made before cheque setup) gets `LEGACY_SHIFT` added to its nudge and the template's widths when restored (`upgradeDraft`) |
| `fmc.<tag>.prints.v1` | localStorage | completed print dialogs not yet reported: `{ "yyyy-mm-dd": { r, t } }`, at most 7 days (9.9) |
| `fillmycheque/photos` | IndexedDB | photos picked on this device, per template, with `owner = <tag>` |
| `fmc.lang.v1` | localStorage | the language picked with the switcher (12.5) |
| `fmc_lang` | cookie (not HttpOnly) | the same code, so the server can send the person's own emails in it (7.1) |

`<tag>` is a 16-hex-character FNV-1a tag of the account id from `GET /api/me`
(`device-data.js` `userTag`; on the admin workspace the `workspaceId` from
`GET /api/admin/workspace/me`), so accounts sharing one browser profile do not
see each other's drafts, template choice or photo notes. It separates data
only and is not used for any access decision.

"Log out" clears `fmc.lastInput.v1` and `fmc.customWords.v1` and empties the
form, also when the server cannot be reached (the page then says the session
could not be ended on the server). "Delete my account" opens a dialog that
needs the word `DELETE` typed and the **current password** (field labelled
"Current password", `autocomplete="current-password"`, described by a
short note); the button stays disabled until both are filled. A wrong
password marks the field invalid (`aria-invalid`, message linked with
`aria-describedby`, focus moved back to it) and says that nothing was
deleted; a paused account shows the wait time. There is no admin route that
deletes the signed-in admin's own account; the admin removes other users
with `POST /api/admin/users/:id/remove`, which needs a fresh authenticator
code and the user's email typed. After a successful deletion the page
clears that account's own device data only: its `fmc.<tag>.*` keys
(template choice and drafts), the cheque details and edited wording of the
session (`fmc.lastInput.v1`, `fmc.customWords.v1`) and the IndexedDB photos
whose `owner` is its tag (`photo-db.js` `clearOwner`, `device-data.js`
`clearAccountKeys`). Other accounts that use the same browser profile keep
their drafts, template choice and photos; the print ticks
(`fmc.printToggles.v1`) are a device setting and stay. If the
delete request finds the session already ended, only the cheque details are
cleared, as on Log out. A session expiry clears nothing. Account copies
of photos are never stored on the device (12.3), so there is nothing of them
to clear.

### 12.5 Languages and right-to-left layout

Languages: `en` (English, the source text) and `ar` (Modern Standard Arabic,
formal). The list, the browser match and the plural rules are in
`public/js/shared/langs.js`. Any Arabic browser language (`ar`, `ar-AE`,
`ar-SA`, ...) matches `ar`.

* **Earlier codes**: earlier versions also offered `ar-AE` and `ar-EG`.
  Wherever a language is read (localStorage `fmc.lang.v1`, the `fmc_lang`
  cookie, the `lang` of user and admin records, a request body from a page
  still open) these two are taken as `ar` by `normaliseLang`; they are never
  refused or shown as stored. Nothing is rewritten in bulk: a record keeps
  its stored code until a write happens anyway, which stores `ar`.
* **Dictionaries**: `public/js/i18n/en.js` and `ar.js`,
  each `export default Object.freeze({ ... })` with flat dotted keys grouped
  by area (`common.*`, `auth.*`, `app.*`, `admin.*`, `mail.*`, ...).
  Placeholders are written `{name}`. Counted texts have plural forms
  `key#one` / `key#other` in English and all six (`#zero`, `#one`, `#two`,
  `#few`, `#many`, `#other`) in Arabic; the count is the `count` parameter.
  The Arabic files have every English key; values not yet translated are
  English and are shown as they are.
* **Runtime** (`public/js/lib/i18n.js`): `t(key, params)` gives plain text,
  `tParts` status parts and `tNodes` a fragment where values sit in `<bdi>`.
  Values are always inserted with `textContent` or as text nodes, never
  parsed as HTML, and placeholders are filled in one pass. A key missing in
  a language falls back to English; an unknown key gives an empty text,
  never the key. Markup is bound with `data-i18n`, `data-i18n-args`,
  `data-i18n-attr` (`aria-label:key;title:key`) and `data-slot` children;
  modules redraw what they built through `onLangChange`.
* **Choice**: the saved choice (`fmc.lang.v1`), else the best match of the
  browser's languages, else English. Every page has a switcher (a labelled
  select, each option named in its own language). Picking a language
  changes the page without a reload and saves it in localStorage and the
  `fmc_lang` cookie; a choice made with the arrow keys on the closed select
  applies on Enter or when focus leaves, so browsing does not switch the
  page at every press. Live regions stay quiet for 400 ms while the page is
  translated again. A signed-in user or admin page also sends it once with
  `PATCH /api/me` / `PATCH /api/admin/me`, which write only when it
  differs; the language is otherwise stored inside writes that happen
  anyway (sign-in, invitation), so languages cost no extra
  Blob writes in normal use.
* **Direction**: `<html lang dir>` is set before the page shows (the page
  stays hidden until then, or 1.2 s at most). Emails, codes, passwords,
  amounts, dates and positions stay left to right (`dir="ltr"` on their
  inputs); names typed by people use `dir="auto"`. Arrows that point the
  way of reading flip (`.icon-dir`). Digits are Western (0-9) everywhere:
  numbers are formatted with `en-US` rules, and the amount field, the
  six-box code, recovery codes and the position fields convert
  Arabic-Indic digits typed on an Arabic keyboard. Position, size and shift
  fields are text fields with a decimal keypad (`lib/number-field.js`;
  ArrowUp/ArrowDown step), because a browser number input shows the
  browser's own digits. The cheque date uses the browser's date picker,
  which shows the date in the browser's own format and digits; the value
  and the printed date are the same in every language. Short durations
  ("3 min", "2 h") are counted plurals, so Arabic numbers agree with the
  noun, and no unit is abbreviated to one letter (in the UAE "د" reads as
  dirham).
* **Pictures** (cheque, A4 page, placement, print window, test page) and the
  adjust arrows are physical and never mirrored: their wrappers are
  `dir="ltr"` with `direction: ltr; unicode-bidi: isolate`, Left is always the
  paper's left; only their labels are translated (`سم` for cm).
* **Printed cheque**: with Arabic selected the amount in words, the test
  print's sample beneficiary and the grey placeholders are Arabic (13);
  date, beneficiary and figures print the same in both languages.
* **Not translated**: the brand and copyright line,
  Microsoft Authenticator, the word `DELETE` typed to delete an account.
  Details the server stored in English (audit and activity) are shown in
  the page language by `public/js/lib/detail-text.js`; unknown details are
  shown as stored.
* **Emails**: see 10.1 and 10.3.

Translators edit only the values in `ar.js` (the rules are at the top of
the file), then run `node scripts/build-mail-text.js` and paste
`MailText.gs` into the Apps Script project. The tests check that both files
have the same keys, placeholders and plural forms.

---

## 13. Printing and calibration (parity with V1)

* `@page { size: A4 portrait; margin: 0; }`; only the preview prints; the
  sheet becomes 210 × 297 mm fixed at 0,0; the cheque is placed at
  `--cx`/`--cy` = the cheque's place on the page, `chequeOnPage(cheque)` from
  `shared/cheque-geometry.js` (Middle `(210 - w) / 2`, Right `210 - w`, Left
  0; top at 0), set by `setGeometry` whenever a template is applied (legacy
  templates carry the old 10.55 / 0.35 mm offset in their shift, 6.3.5, so
  they print on the same spot); the background
  photo is removed when printing; text is Arial bold, black, `line-height: 1`;
  baseline placement `top = y + SCAN_DY - pt * PT_MM * 0.78 + nudge.y`.
* The cheque's size comes from the template: `--cw`/`--ch` size `#cheque`
  on paper and `#sheet`, `#cheque`, the photo and the phone scaling
  (`.sheet-fit`) on screen (default 195 × 95 mm). Each field fits its text
  into its stored width (6.3.5; V1 widths when absent), so the text fits
  each bank's boxes.
* **Legacy invariant**: for a template stored before cheque setup with
  shift `n`, every printed item lands where it did:
  `10.55 + f.x + 3.45 + n.x` before, `7.5 + f.x + 3.45 + round2(n.x + 3.05)`
  now (and `0.35 + ... + n.y` against `0 + ... + round2(n.y + 0.35)`), equal
  to within 1e-9 mm in English and Arabic (`rightMm` too), tested in
  `test/print-placement.test.js`. Only the dashed outline and crosses of the
  test print, which follow the cheque, sit 3.05 mm left / 0.35 mm up of
  where V1 drew them.
* Auto text size starts at 11 pt and shrinks to fit (`fitPt`); amount in
  words prefers one line down to 8 pt, then wraps onto line 2 (V1 algorithm
  unchanged); a fixed size wraps at that size.
* Test print (`body.guide`) is made for plain A4: the dashed outline of the
  cheque at its placement and size, sample values when fields are empty,
  the crosses, and a `.testpage` layer (shown on paper only) built by
  `render({ sample: true })` in page mm from `testPageLayout(cheque)`:
  "↑ Top edge of the cheque: goes into the printer first" centred 4 mm under
  the outline; a 0.3 mm scale line from x = 55 to 155 mm (exactly 10 cm) at
  `min(cy + h + 25, 270)` mm with ticks every 1 cm (3 mm, 5 mm at the ends),
  "0" and "10 cm" under the ends and "Measure me: must be exactly 10 cm"
  above it; then the printed steps and the "Line not 10 cm? The print was
  scaled" note, in the page language (`dir`/`lang` attributes on the
  blocks, positions physical). Lines are borders, so they print without
  the browser's background graphics. A normal render removes the layer.
* Print validation messages are V1's ("Nothing is ticked to print…",
  "Please fill in … first (or untick it).", "Click ✓ in the amount-in-words
  box to apply your edit first…").
* Printing locks the positions table (as V1).
* English prints exactly as before: with English selected the layout is
  byte for byte the V1 one. The preview, sheet and cheque are
  `direction: ltr` and keep physical positions, and `print.css` has no
  language or direction rules (`test/i18n-print.test.js`).
* With Arabic selected only the amount in words changes (13.1). Both words
  lines (`words1`, `words2`) are printed right to left and anchored at the
  right edge of their field box: the line's box starts at `x` and is `w` mm
  wide (`x` and `w` from the field, plus the scan offset and the nudge), it
  has `dir="rtl"` and `text-align: right` (set on the element with CSSOM),
  so the text ends at `x + w`; a line too long for the box at the smallest
  size runs out to the left. The layout items carry `dir: 'rtl'`,
  `rightMm` and `widthMm`. Size fitting and the split over two lines use
  the same rules and the same measure (bold Arial on a canvas, which shapes
  Arabic); words stay in reading order, so line 1 holds the first words.
  The font is the same (Arial, which has Arabic letters). Date, beneficiary
  and figures (Western digits) are placed as in English. The test print
  uses the Arabic words of the sample amount and an Arabic sample
  beneficiary (`SAMPLE_PAYEE_AR`, placed like any beneficiary); the grey
  placeholders shown while positions are unlocked are Arabic too.
* "Edit amount in words" works in both languages: the text box takes the
  language and direction of the words (`dir="rtl"` for Arabic), and an
  edited wording is kept with the amount and the language it was written
  for. A wording only applies in its own language, so the cheque never
  prints the wrong language: after a language change the automatic words
  of the new language are used and the edited wording stays saved, coming
  back when its language is selected again (a wording for another amount
  is still dropped). Unsaved typing in the text box is kept on a language
  change, with a note.

### 13.1 Amount in Arabic words (`public/js/app/words-ar.js`)

Formal Arabic as written on UAE cheques: `فقط <dirhams> و<fils> لا غير`,
for example `فقط ألف وخمسمائة درهم وخمسون فلساً لا غير` (1,500.50). The
fils part is left out when it is zero; below one dirham only the fils part
is written. Hundreds are always `مائة` (as UAE banks write it), never
`مئة`. Parts are joined with `و`. درهم and فلس are masculine, so 3 to 10 take
the feminine form of the number (`ثلاثة دراهم`). The counted noun follows
the last part of the number:

| Last part | Form | Examples |
| --- | --- | --- |
| 1, 2 | noun alone; after a larger part the count is named and the noun follows once, as UAE banks write it | `درهم واحد`, `درهمان`, `مائة وواحد درهم`, `ألف واثنان درهم`, `مائة وواحد ألف درهم` |
| 3-10 | plural genitive | `ثلاثة دراهم`, `مائة وعشرة دراهم` |
| 11-99 | singular accusative | `أحد عشر درهماً`, `واحد وعشرون درهماً` |
| round hundreds and above | singular genitive | `مائة درهم`, `ألف درهم`, `مليون درهم` |

Thousands, millions and billions follow the same rules: `ألف`, `ألفان`,
`آلاف`, `ألفاً`; `مليون`, `مليونان`, `ملايين`, `مليوناً`; `مليار`,
`ملياران`, `مليارات`, `ملياراً`. A dual or a number directly followed by
the noun it counts takes the construct form: `ألفا درهم` (2,000),
`مائتا درهم` (200), `مائتا ألف درهم` (200,000), `أحد عشر ألف درهم`
(11,000), but `ألفان وخمسمائة درهم` (2,500) and `أحد عشر ألفاً وخمسمائة
درهم` (11,500). One dirham followed by fils is the bare noun, `درهم
وخمسون فلساً` (1.50), so `واحد وخمسون` cannot be read as 51 fils; one
dirham alone stays `درهم واحد`. The largest amount is the English one,
999,999,999,999.99 (`MAX_DIRHAMS`). `test/words-ar.test.js` checks more
than 60 amounts.
* A test page comparing a V1 print preview with the online print preview for
  the same inputs must show identical element positions (automated check in
  the main app module's tests: compute positions from both engines and
  compare to 0.01 mm).

---

## 14. Security controls checklist

From design section 9 (infosec review) and section 12.3; each item lists
where it is implemented.

| # | Control | Where |
| --- | --- | --- |
| S1 | Unknown emails cause no Blob write and no email | auth routes, lockout |
| S2 | Per-account code limits: 60 s gap, 3 / 15 min, 10 / day | otp-limits |
| S3 | Max 20 pending requests; one daily admin digest; no email to requesters | request-access, cron |
| S4 | Vercel Firewall rate-limit rule on every `POST` under `/api/` (covers the direct `/api/router` path too): **mandatory before go-live** | DEPLOYMENT.md |
| S5 | Admin is fixed by `ADMIN_EMAIL`, never by data | config, admin guard |
| S6 | One encrypted file per user under a random id; email index by HMAC | repo, envelope |
| S7 | Conditional writes (`ifMatch`, `createOnly`) and fresh reads | secure-store |
| S8 | Codes from `crypto.randomInt`; HMAC with secret key; constant-time compare; new code cancels old; 5 tries; lock rules | codes, otp, lockout |
| S9 | Admin uses password + TOTP, never email; 10 recovery codes stored as HMACs | admin-auth |
| S10 | TOTP replay protection via `lastUsedStep`; ±1 step | totp |
| S11 | Relay requests signed, timestamped, nonce-checked; fixed templates built in the script; quota reserve | relay-client, Code.gs |
| S12 | Session version and session list checked on every request; block/logout revoke immediately | sessions |
| S13 | `__Host-` cookies, HttpOnly, Secure, SameSite=Strict, sealed | cookies, seal |
| S14 | Origin check and JSON content type on every state change | guards |
| S15 | Photo separate, JPEG only, max 400 KB, re-encoded in the browser | photos |
| S16 | User id from the session only; random ids; strict validation of every field | routes, validate |
| S17 | No inline script or style; DOM built safely; strict CSP (Trusted Types enforced) and security headers | public, vercel.json |
| S18 | Same answers and similar timing for every email (dummy scrypt) | auth routes |
| S19 | Secrets in Production env only; logs never contain emails, codes, cookies, passwords or IPs | config, log |
| S20 | Delete my account needs `DELETE` and the current password (wrong password counts towards lockout) and removes everything, sessions first, with a second pass and a daily orphan sweep; pending purged after 30 days | me, user-data, cron |
| S21 | Admin session 4 h max, 30 min idle; step-up within 10 min for approve, invite, block, unblock, remove, change email, support start | admin guard |
| S22 | Support mode: permissions enforced by the server; photo never loaded without permission; every action audited and shown to the user; revert for 30 days | admin-support |
| S23 | Envelope encryption AES-256-GCM with path-bound AAD and key id for rotation; daily re-seal while a previous key is set | envelope, cron |
| S24 | Passwords: 10-128 chars, common-list and email-name checks, scrypt + pepper | password, policy |
| S25 | Setup token compared timing-safe; setup closed once an admin exists | admin-auth |
| S26 | Cron route requires `CRON_SECRET` | cron |
| S27 | Fail closed on missing configuration in production, on duplicate keys or secrets, and on non-production Vercel environments | config |
| S28 | `Cache-Control: no-store` on all API responses | vercel.json, respond |
| S29 | Admin workspace isolated: own owner id with no user file, directory or email entry (not a user, not under `MAX_USERS`); only the admin session reaches it (all admin session checks, `Origin` on writes); user sessions never reach it and it is never a support target; own `ws` write allowance; never removed by the orphan sweep | admin-guard, admin-workspace, admin-support, cron |
| S30 | Analytics hold counts only (prints, activity days, sign-in and request counts), never cheque contents; per-account entries are anonymised when the account is removed or deleted, totals kept; the analytics route is admin only and writes nothing | stats, analytics, admin-analytics, user-data, cron |
| S31 | Print reports bounded: same-origin, session-bound, `reports` limiter (6 an hour, 10 a day), strict body (`days` of at most 7 recent days, counts 0-20), at most 50 prints per account and day stored, immediate flushes at most 2 a day per account and charged to its monthly allowance, stopped at 70 % of the write budget; workspace reports never extend the admin idle time | prints, usage, user-limit, admin-guard |
| S33 | Own email sender: only Apps Script web app URLs, manual redirects limited to `script.googleusercontent.com`, 8 KB replies (no SSRF); the served script sends only to the account's address (`FIXED_TO`); per-account random secret stored encrypted in the account record, shown once, never logged; same HMAC protocol as the default relay; activation only after a test code sent through the new sender is typed back (10 min, 5 tries, 5 tests a day, `sender` limiter, content budget); no fallback once active; switching back always possible for the user and, with a fresh authenticator code, for the admin; an email change resets it; changes audited and shown to the user when the admin made them; nothing stored outside the account record | mail-sender (repo, routes), user-mail, relay-client, deliver, Code.gs, admin-users |
| S32 | Cheque records: sent only after the user confirms "Save record" after a real print; stored encrypted (path-bound envelope) in one file per owner and reachable only by that owner (user or admin workspace, 404 otherwise); strict input checks; content writes with the per-account allowance; no audit or activity copies; the due index holds ids and dates only; records and index entries deleted with the account and swept as orphans; reminders only for Scheduled records, each stage at most once (claimed before sending), at most 25 non-priority emails per run so the relay's reserve stays for security notices | cheques (shared, repo, routes), cheque-due, cron, user-data, record-prompt |
| S34 | Cheque setup: strict validation of the new data (cheque `bank`/`place` enums, size 100-210 x 50-120 mm, widths 5-210 mm, shift ±25 mm, boolean `ready`; unknown body fields refused); legacy templates normalised on read after decryption and before any use, a malformed stored template still refused, no write on any read path; `X-Layout: 2` gate (`409 reload_required`) so a page loaded before the change can neither print with the old offset nor save without `cheque` (a correctness gate, not authentication or CSRF protection); `/ready` behind the user guard, same-origin check, write limiter and content budget, idempotent; the admin cannot mark a user's template ready and cheque changes need `editPositions`, are audited and marked for the user; pictures built with `svg()` (no `style`/`on*` attributes, text through `textContent`), animations in CSS only, CSP unchanged | cheque-geometry, validate, templates (repo, routes), guards, admin-support, svg, setup-art |

### 14.1 Security headers (`vercel.json`, all paths)

```
Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; manifest-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; require-trusted-types-for 'script'; trusted-types 'none'; upgrade-insecure-requests
Strict-Transport-Security: max-age=63072000; includeSubDomains
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: no-referrer
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Resource-Policy: same-origin
X-Robots-Tag: noindex, nofollow
```

`/api/(.*)` additionally: `Cache-Control: no-store`. HTML, CSS and JS:
`Cache-Control: public, max-age=0, must-revalidate`. `/assets/(.*)`:
`public, max-age=86400`.

(The photo picker is a plain `<input type="file" accept="image/*">` without
a `capture` attribute, so it needs no camera permission policy; phones offer
the camera and the gallery from the system picker.)

---

## 15. Logging and privacy

`server/log.js` writes one JSON line per event with an allow-list of fields:
`event`, `route`, `method`, `status`, `ms`, `error` (code only), `uid`
(random id), `tid`, `path` (Blob path), `count`, `kid`. Anything else passed
in is dropped. Never logged: emails, names, notes, codes, passwords, hashes,
cookies, tokens, IP addresses, user agents, request bodies, cheque content
(saved records and reminder emails included; a failed reminder logs only the
relay's reason code).
Stack traces are logged for unexpected errors only after the message has been
replaced with the error class name.

The development console relay (section 16) prints emails including codes to
the terminal; it is never available on Vercel.

---

## 16. Local development and tests

* `npm run dev` → `node scripts/dev-server.js` (port `PORT` or 3000). Serves
  `public/` with the same clean URLs, rewrites and headers as `vercel.json`
  (it reads `vercel.json`), and sends `/api/*` to `createApp()` with:
  * the memory store by default, or the file store under `source/.data/` with
    `DEV_STORE=file`;
  * keys from the environment, else random keys created at start (with
    `DEV_STORE=file`, these keys are kept in
    `source/.data/dev-keys.local.json` so data stays readable between runs;
    the dev server refuses to start if `VERCEL=1`);
  * the console relay, which prints each email (template, masked recipient,
    data) to the terminal, clearly marked `[dev mail]`;
  * cookies without `__Host-` and `Secure` on `http://localhost`.
* `npm test` → `node --test test/` using `node:test` and `node:assert/strict`.
  Helpers in `test/helpers/`: `makeApp({ now })` with memory store, fixed
  test keys, fake clock and a capturing mail relay; `call(app, { method, path, headers, body, cookies })`
  returning `{ status, headers, json, cookies }`; a cookie jar. Tests must not
  need the network or real secrets.
* Language tests: `i18n-dictionaries` (same keys, placeholders and plural
  forms in both files; every key the pages use exists; `Code.gs` and
  `MailText.gs` match the dictionaries), `i18n-static` (no hard-coded English
  in page code or markup, with the reasoned exceptions in
  `test/i18n-allow.js`; `lang`/`dir` markup; logical CSS), `i18n-runtime`
  (fallback, placeholders, plurals, language choice, email language),
  `i18n-print` (English print unchanged, Arabic words right to left and
  anchored at the right edge), `words-ar` (Arabic amount in words),
  `i18n-server` (one write per change, earlier codes read as `ar`, no
  language stored with an access request) and `i18n-input` (Arabic-Indic
  digits in code, recovery and number fields; counted durations; Arabic
  quotes and arrows; email text safety; bindable attributes).
* `npm run check` → `node --check` over all JS files and both `.gs` files
  (syntax only).
* Headless Chrome for page checks:
  `"C:\Program Files\Google\Chrome\Application\chrome.exe" --headless=new --user-data-dir=<temp dir> --screenshot=<file> --window-size=1280,900 http://localhost:3000/`.

---

fillmycheque · Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
For collaboration or licensing: info@gawad.dev
