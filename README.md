# fillmycheque

fillmycheque is a small web service for filling in your own pre-printed bank
cheques. You type the date, the beneficiary and the amount; the service
writes the amount in words and prints the four values exactly in place on the
cheque, using a calibration template that matches your printer. The cheque
details you type stay on your device: only account data, template positions
and the cheques you choose to save as records are stored on the server,
encrypted (records are deleted with the account). It is the online successor of the
original offline single-file Cheque Printer, and prints identically to it
(Emirates NBD cheque layout, AED).

## Features

- **User accounts** with open sign-up and admin approval (or admin invites).
- **Two-step sign-in for users**: email + password, then a 6-digit code sent
  by email at every sign-in. Password set-up and reset by emailed code.
- **Super admin** on a separate `/admin` page: email + password + Microsoft
  Authenticator (TOTP) code, never an email code; 10 one-time recovery codes;
  step-up confirmation for sensitive actions.
- **Calibration templates** per user: positions and text sizes of the five
  printed fields, a page nudge, test print with calibration crosses, rename,
  copy and delete, conflict detection across devices.
- **Support mode**: the admin can open a user's templates, adjust them and
  save as a new version (default) or overwrite with a 30-day revert. Changes
  carry an "Added by admin" badge, the user is notified by email and sees
  every action in their activity list.
- **Admin workspace ("My cheques")**: the admin prints cheques with their
  own templates and photos (test print, calibration, save) from the console,
  under the same admin sign-in, at `/admin/workspace`. The admin's templates
  are kept apart from every user, are not a user account and do not count
  towards `MAX_USERS`.
- **Analytics** in the admin console: prints over time (real and test, by
  day, week or month, the admin's own prints apart), active users, access
  requests and approvals, sign-ins and failures, emails per day against the
  daily limit, storage operations against the free monthly limits with a
  projection, top and inactive users, templates per user and plain-word
  insights. Counts only, never cheque details; a removed account keeps
  only its print counts, merged without a name. Charts are SVG with text summaries and table views.
- **Audit log** of every admin action, sign-in and lock event, filterable by
  user, action and period.
- **Cheque photos stay on the device** (IndexedDB) by default. Per template,
  a user may opt in to "Keep this photo in my account": the photo is
  re-encoded as JPEG (max 400 KB, no EXIF) and stored encrypted.
- **Profile pages** for users and the admin: name, password change, recent
  sign-ins, sign out everywhere, admin permissions, account deletion,
  authenticator replacement and new recovery codes.
- **Cheque records**: after a real print the page asks whether to keep a
  record of the cheque. Records (stored encrypted, deleted with the account)
  move from Printed to Scheduled to Cashed by beneficiary, or Cancelled, with
  one step back to correct a mis-click. While a cheque is Scheduled, reminder
  emails go out 10, 3 and 1 day before its date.
- **Daily maintenance job**: admin digest of pending requests, cheque
  reminder emails and purges of expired data.
- **Two languages**: English and formal Modern Standard Arabic on every
  page, dialog, message and email, with a right-to-left layout for Arabic
  and Western digits everywhere. A switcher on every page (each language
  named in its own language); the choice is kept on the device and, for
  signed-in people, with the account so emails arrive in it. With Arabic
  selected the amount in words prints in Arabic, right to left ("فقط ألف
  وخمسمائة درهم وخمسون فلساً لا غير"); in English the print is unchanged.
  Choices saved by earlier versions (Emirati or Egyptian Arabic) are read
  as Arabic.

## Architecture

```
            HTTPS (same origin, JSON, HttpOnly cookies)
 Browser  ─────────────────────────────────────────────►  Vercel
 static pages + ES modules                                 ├─ static files   source/public
 (cheque text, drafts and photos stay here)                └─ one function   source/api/router.js
                                                                 │                    │
                                                                 ▼                    ▼
                                                     Vercel Blob (private)   Google Apps Script relay
                                                     encrypted JSON files    HMAC-signed requests
                                                                                      │
                                                                                      ▼
                                                                                    Gmail
```

- Every `/api/*` request is rewritten to a single Vercel Function
  (`api/router.js`), which hands it to the route table in `server/app.js`.
  One function keeps the deployment well inside the Hobby plan limits.
- Every stored object is a JSON file sealed with AES-256-GCM envelope
  encryption; file names contain only random ids or HMACs, never emails.
- Emails are sent by a small Google Apps Script web app that accepts only
  signed, timestamped, single-use requests and builds every message from a
  fixed template list.
- A daily Vercel Cron job sends the admin digest and purges expired data.

The full technical specification is in
[source/docs/SPEC.md](source/docs/SPEC.md).

## Tech stack

- Front end: plain HTML, CSS and vanilla JavaScript (ES modules). No
  framework, no build step, no CDN, no external fonts or scripts.
- Back end: Node.js 20+ Vercel Functions (ESM).
- Storage: Vercel Blob (private store) through `@vercel/blob`, the only
  runtime dependency (pinned exact version, lock file committed).
- Cryptography: Node's built-in `node:crypto` only (scrypt, AES-256-GCM,
  HMAC-SHA256, TOTP per RFC 6238).
- Email: Google Apps Script mail relay on a Gmail account.
- Tests: `node:test` and `node:assert`.

## Repository layout

The repository root holds only this readme, the licence, the ignore rules
and the `source/` folder. **Everything Vercel deploys is under `source/`**;
set the Vercel project's Root Directory to `source`.

```
source/
  package.json          scripts (dev, test, check); single dependency @vercel/blob
  package-lock.json     exact dependency tree
  vercel.json           security headers, clean URLs, rewrites, function config, daily cron
  .env.example          every environment variable, placeholder values only
  api/
    router.js           the only serverless function; delegates to server/app.js
  server/
    app.js              createApp(deps): request handler and route table
    config.js           reads and validates environment variables (fails closed)
    deps.js             production wiring: Blob store, relay client, clock, logger
    log.js              structured logger with an allow-list of fields
    clock.js            injectable clock (tests use a fake one)
    validate.js         input validation helpers
    auth/               sessions, user and admin guards, lockout, code limits, flows
    crypto/             envelope, cookie sealing, passwords, codes, TOTP, ids, HMAC
    http/               body parsing, cookies, origin guards, IP and account limiters
    mail/               relay client, development console relay, template names,
                        email language choice
    repo/               users, email index, directory, codes, templates, photos,
                        audit, activity, admin account, metadata, analytics
    routes/             auth, me, templates, prints, admin-* (including the admin workspace
                        and analytics), cron, health
    storage/            store interface, Blob / file / memory stores, encryption
                        wrapper, usage meter and analytics counters
  public/               static site (the Vercel output directory)
    *.html              sign-in, request access, set-up, reset, app, admin, admin setup, 404
    css/                base, auth, app, print and admin styles
    js/lib/             API client, DOM builder, code input, dialogs, QR rendering,
                        language runtime and switcher, helpers
    js/i18n/            interface text: en.js (source), ar.js
    js/shared/          limits, password policy and language list shared with the server
    js/pages/           scripts of the sign-in, request, set-up, reset and admin setup pages
    js/app/             main app: cheque engine, amount in words, positions,
                        templates, photos, profile, banners, API paths, print
                        counts and the admin workspace banner
    js/admin/           admin console: sign-in, users, support mode, analytics and
                        SVG charts, audit, profile
    vendor/qrcode.js    QR encoder (MIT, licence header kept)
    assets/             standard cheque image and icon
  apps-script/
    Code.gs             mail relay to paste into Google Apps Script (English email text)
    MailText.gs         email text in Arabic, generated from js/i18n/
    appsscript.json     Apps Script manifest
  scripts/
    dev-server.js       local server (no Vercel CLI needed)
    dev-seed.js         creates or approves local test accounts
    check.js            syntax check of every JavaScript file
    build-mail-text.js  writes apps-script/MailText.gs from the dictionaries
  test/                 node:test suites, helpers and fixtures
  docs/
    SPEC.md             technical specification
    PLAN.md             build plan and review gates
    DEPLOYMENT.md       step-by-step production deployment and operations
    SECURITY.md         security model, controls and accepted risks
```

## Getting started

### Prerequisites

- Node.js 20 or newer (`node --version`).
- Git.
- No Vercel CLI, Google account or secrets are needed for local work.

### Install and run

```sh
cd source
npm ci
npm run dev
```

Open <http://localhost:3000>. The development server:

- serves `public/` with the same clean URLs, rewrites and security headers as
  `vercel.json` (it reads that file), and routes `/api/*` to the same handlers
  that run on Vercel;
- creates random throwaway keys at start when the key variables are not set,
  and never runs when `VERCEL=1`;
- prints every email (including sign-in codes) to the terminal as
  `[dev mail]` lines instead of sending it. This console relay exists only in
  development;
- uses an in-memory store by default (data is lost on restart). Set
  `DEV_STORE=file` to keep data under `source/.data/` (git-ignored); the
  development keys are then kept in
  `source/.data/dev-keys.local.json` so the data stays readable between
  runs;
- prints the admin email (`admin@example.test` by default), a one-time admin
  setup token and the cron command at start. Open
  <http://localhost:3000/admin/setup>, enter the token, the admin email and a
  new password, then scan the QR code with an authenticator app;
- listens on `PORT` if set, otherwise 3000.

```sh
# Windows PowerShell
$env:DEV_STORE = 'file'; npm run dev
# macOS / Linux
DEV_STORE=file npm run dev
```

### Local test accounts

With the file store running at least once, `scripts/dev-seed.js` manages test
accounts without going through email:

```sh
node scripts/dev-seed.js list                       # accounts, status, password set or not
node scripts/dev-seed.js approve user@example.com   # approve a pending request
node scripts/dev-seed.js user user@example.com "Test User"             # approved, set the password at /setup
node scripts/dev-seed.js user user@example.com "Test User" --password  # password taken from DEV_SEED_PASSWORD
```

The helper refuses to run on Vercel, with `NODE_ENV=production` or when
`BLOB_READ_WRITE_TOKEN` is set.

## Testing

```sh
cd source
npm test         # node:test unit and integration tests (no network, no secrets)
npm run check    # syntax check of every JavaScript file
```

Tests run the real route handlers against an in-memory store, fixed test
keys, a fake clock and a capturing mail relay. They include the RFC 6238
TOTP vectors, the relay signing protocol, and a print-position comparison
between the original offline engine and the online one (to 0.01 mm). The
language tests check that the two dictionaries have the same keys,
placeholders and plural forms, that no English is hard-coded in page code
or markup (reasoned exceptions in `source/test/i18n-allow.js`), the
right-to-left markup, that the English print is unchanged and that the
Arabic amount in words is correct and printed right to left.

### Translating

Translators edit only the values in `source/public/js/i18n/ar.js`; the
rules are at the top of the file (keep every
key and `{placeholder}`, give all six plural forms, no HTML, Western
digits). A key missing in a language is shown in English. After
changing `mail.*` texts run `node scripts/build-mail-text.js` and paste the
new `apps-script/MailText.gs` into the Apps Script project.

For page checks, run the dev server and take a headless Chrome screenshot
with a throwaway profile, for example:

```sh
chrome --headless=new --user-data-dir=<temp folder> --window-size=1280,900 --screenshot=page.png http://localhost:3000/
```

## Configuration

All configuration comes from environment variables. In production they are
set in Vercel for the **Production** environment only; nothing secret is ever
committed. [source/.env.example](source/.env.example) lists every variable
with placeholder values, and
[source/docs/DEPLOYMENT.md](source/docs/DEPLOYMENT.md) explains how to create
and set each one.

| Variable | Purpose |
| --- | --- |
| `APP_ORIGIN` | Exact public origin of the site; used for the Origin check |
| `ADMIN_EMAIL` | Email of the single super admin |
| `ADMIN_SETUP_TOKEN` | One-time token for the first admin setup; removed afterwards |
| `DATA_KEY` | Master key that wraps the per-object data keys |
| `DATA_KEY_ID` | Short id of `DATA_KEY` (for rotation) |
| `DATA_KEY_PREVIOUS` | Optional previous master key (`<id>:<key>`), decrypt only |
| `SESSION_KEY` | Seals the session and flow cookies |
| `OTP_KEY` | HMAC key for email codes and recovery codes |
| `INDEX_KEY` | HMAC key for the email index file names |
| `PASSWORD_PEPPER` | HMAC pepper applied to passwords before scrypt |
| `BLOB_READ_WRITE_TOKEN` | Token of the private Blob store (added by Vercel) |
| `MAIL_RELAY_URL` | URL of the Apps Script mail relay (`/exec`) |
| `MAIL_RELAY_SECRET` | Shared HMAC secret with the mail relay |
| `CRON_SECRET` | Bearer secret Vercel sends to the daily cron route |
| `MAX_USERS` | Optional cap on accounts (default 50) |
| `GMAIL_DAILY_LIMIT` | Optional daily mail limit shown in the admin meter (default 100) |

On Vercel, a missing or invalid required variable makes every API route
answer `503 not_configured`; keys are never created on the server.

## Deployment

Production runs on Vercel (Hobby plan) with a private Vercel Blob store, the
Apps Script mail relay and a Vercel Firewall rate-limit rule. Follow
[source/docs/DEPLOYMENT.md](source/docs/DEPLOYMENT.md) step by step; it also
covers the first admin setup, verification, key rotation and
troubleshooting.

## Security

The security model, threat model, controls (each mapped to the code), data
inventory, logging policy and accepted risks are described in
[source/docs/SECURITY.md](source/docs/SECURITY.md).

**Reporting a vulnerability:** please email **info@gawad.dev** with the
details and steps to reproduce. Please do not open public issues for security
reports. We will acknowledge your report and keep you informed while it is
fixed.

## Coding conventions

- Every source file starts with a header comment:

  ```js
  /*
   * fillmycheque - <file purpose>
   * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
   */
  ```

  (`<!-- ... -->` in HTML, `/* ... */` in CSS and Apps Script.)
- JSDoc on every exported function; short comments explain why, not what.
- ES modules, `const`/`let`, semicolons, two-space indentation, single quotes.
- Small, focused modules; the server never trusts the browser for
  authentication, authorisation or ownership.
- No inline scripts, inline event handlers or `style` attributes; dynamic
  positions use CSSOM. Untrusted data is never assigned to `innerHTML`; the
  DOM is built with `textContent` (`public/js/lib/dom.js`). The strict
  Content Security Policy in `vercel.json` enforces this.
- Text shown to people comes from the dictionaries (`t('key')`,
  `data-i18n="key"`), never hard-coded; values are filled into `{name}`
  placeholders as plain text. Layout uses logical CSS properties
  (`margin-inline-start`, not `margin-left`), except on the printed cheque.
- No new runtime dependencies; development tooling uses Node built-ins only.
- Never commit secrets or real personal data; logs never contain emails,
  codes, passwords, cookies or IP addresses.
- `npm test` and `npm run check` must pass before every change is merged.

## Contributing and collaboration

This is a private project. Contributions are accepted only by prior
agreement. For collaboration, licensing or any other enquiry, contact
Mohamed Abdelgawwad at **info@gawad.dev**.

## Licence and copyright

Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.

The source code is published for viewing only. No permission is granted to
use, copy, modify, distribute or deploy it without prior written permission.
See [LICENSE](LICENSE). Third-party components keep their own licences
(`@vercel/blob`: Apache-2.0; vendored QR encoder: MIT).

---

fillmycheque · Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
For collaboration or licensing: info@gawad.dev
