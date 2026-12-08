# fillmycheque - Security Overview

This document is for reviewers and maintainers. It describes what the
service protects, where the trust boundaries are, the threats considered,
the controls that address them (each mapped to the code), the cryptography,
the data inventory, the logging policy, and the risks that were knowingly
accepted. The detailed rules are in [SPEC.md](SPEC.md) (sections 5 to 8, 14
and 15); deployment-side controls are in [DEPLOYMENT.md](DEPLOYMENT.md).

**Reporting a vulnerability:** email **info@gawad.dev** with a description
and steps to reproduce. Please do not open public issues or pull requests for
security reports, and do not test against the production service without
permission. See section 11.

---

## 1. System summary

fillmycheque fills in a user's own pre-printed bank cheques by printing the
date, beneficiary, amount in words and amount in figures in place, using a
per-user calibration template. It runs entirely on free tiers:

* static pages and one Node.js Vercel Function (`api/router.js`) on Vercel
  (Hobby);
* a private Vercel Blob store holding encrypted JSON files;
* a Google Apps Script web app that sends emails through Gmail;
* one daily Vercel Cron job.

There are two roles. **Users** sign in with email + password + a 6-digit
code sent by email at every sign-in. One **super admin**, fixed by the
`ADMIN_EMAIL` environment variable, signs in on a separate `/admin` page with
email + password + a Microsoft Authenticator (TOTP) code, or a one-time
recovery code; never an email code.

---

## 2. Assets

| Asset | Why it matters |
| --- | --- |
| Cheque content (date, beneficiary, amount) | Financial and personal data. Never leaves the device (see 7). |
| User accounts (email, name, password hash, sessions) | Account takeover would allow template tampering, i.e. misprinted cheques. |
| Calibration templates | Integrity matters: a moved field prints in the wrong place on a real cheque. |
| Opt-in cheque photos | May show a name, account number, IBAN and the cheque code line. |
| Admin account (password hash, TOTP secret, recovery codes) | Full control of users and support mode. |
| Server keys (`DATA_KEY`, `SESSION_KEY`, `OTP_KEY`, `INDEX_KEY`, `PASSWORD_PEPPER`, `MAIL_RELAY_SECRET`, `CRON_SECRET`) | Protect every other asset. |
| Free-tier quotas (Blob writes, Gmail sends) | Exhausting them is a denial of service. |
| Audit log and user activity | Accountability of admin actions. |

---

## 3. Trust boundaries

```
 [ Browser ]  untrusted: every request is validated and authorised on the server
     │  HTTPS, same origin, sealed HttpOnly cookies, Origin check
     ▼
 [ Vercel Function api/router.js ]  trusted code; holds the keys (Production env only)
     │  @vercel/blob SDK, token             │  HMAC-signed, timestamped, single-use requests
     ▼                                      ▼
 [ Vercel Blob, private ]                [ Apps Script relay ] ──► Gmail ──► user inbox
   stores only ciphertext,                 holds RELAY_SECRET and APP_URL only;
   paths with random ids / HMACs           fixed templates, no user data
```

* **Browser → function.** Nothing the browser sends is trusted for
  authentication, authorisation or ownership. The user id always comes from
  the sealed session cookie.
* **Function → Blob.** The store is treated as untrusted for confidentiality
  and integrity: every object is encrypted and authenticated, bound to its
  path. Putting back an older copy of the same path (rollback) is not
  detected; see A12.
* **Function → relay.** The relay is public on the internet ("Anyone"), so
  it trusts only requests carrying a valid HMAC over a fresh timestamp and an
  unseen nonce.
* **Admin workspace.** The admin's own templates and photos ("My cheques",
  `/admin/workspace`) are reached only with the admin session cookie through
  the `adminWorkspace` guard: every admin session check (4 h absolute,
  30 min idle, session version and list, `Origin` on writes) plus the
  admin's `workspaceId`. The owner of the data is that id, never anything
  the browser sends. It has no user file, so a user session can never
  reach it, and the user guard never accepts it; support routes refuse it
  and never read it, so support mode (a user's data) and the workspace (the
  admin's data) stay separate.
* **Print reports and analytics.** A signed-in page reports how many print
  dialogs completed per day (`POST /api/prints`, or the workspace route for
  the admin) with the session cookie, the `Origin` check and a strict body
  of counts only; the server cannot check that a print really happened, so
  the counts are treated as untrusted and bounded (T21). The workspace
  report route checks the admin session without extending its idle time,
  so reports sent without an admin action never keep it alive. The analytics view
  (`GET /api/admin/analytics`) needs the admin session and only reads.
* **Vercel Cron → function.** Authenticated with `CRON_SECRET`.
* **Platform accounts.** Vercel, GitHub and Google accounts are the outer
  perimeter: whoever controls Vercel holds both the data and the keys.

---

## 4. Threat model

| # | Threat | Impact | Mitigation | Residual |
| --- | --- | --- | --- | --- |
| T1 | Spamming "request access" or "send code" to burn Blob writes or the Gmail quota | Service paused, users cannot sign in | Unknown emails cause no write and no email; code only after a correct password; per-account code limits; setup/reset codes on their own budget plus a global daily cap reserved before sending; max 20 pending requests and `MAX_USERS` reserved in one conditional write; one daily digest; write-budget guards; per-account request limits on every authenticated write and read, and a monthly write allowance per account (the admin has its own separate share for support work, so support views and saves never exhaust a user's share or block every support save); reads and lists metered; per-IP limiter; Firewall rules | Distributed attacks can still consume the Firewall allowance; accepted |
| T2 | Tampering with stored files (e.g. making oneself admin) | Privilege escalation | Admin fixed by `ADMIN_EMAIL`, never by data; every file AES-256-GCM sealed with path-bound AAD; conditional writes and fresh reads | Requires keys; see T12 |
| T3 | Lost updates from concurrent saves | Silent template corruption | ETag `ifMatch` writes, `baseRev` check, conflict dialog | None known |
| T4 | Guessing email codes | Account takeover | `crypto.randomInt` codes; HMAC storage; 5 tries per code; 5 minutes validity; lockout 5 / 15 min and 15 / day; attempts reserved before checking | About 1 in 200,000 per code; accepted |
| T5 | Offline cracking after a store leak | Credential exposure | scrypt (N = 32768) with an HMAC pepper; codes and recovery codes stored as keyed HMACs | Requires keys as well |
| T6 | Admin account takeover through email | Full compromise | Admin never uses email codes; password + TOTP; recovery codes; step-up for sensitive actions; short sessions | Phishing of TOTP codes (A4) |
| T7 | TOTP replay or brute force | Admin takeover | ±1 step window; `lastUsedStep` saved with a conditional write; lockout | ~3 in 1,000,000 per try |
| T8 | Relay abuse (open mail relay, replay, content injection) | Spam or phishing from the owner's Gmail | HMAC-SHA256 signature, 5-minute timestamp window, nonce cache, fixed templates built in the script, strict data validation, HTML escaping, links only from `APP_URL`, quota reserve; the optional `lang` field picks only between fixed texts (`en` and `ar`, with the codes of an earlier version read as `ar`, anything else refused), and the language of an email anybody can trigger comes from the recipient's account, never from the request (an access request stores no language; it is first stored at sign-in, after the address is proved) | Secret leak allows sending only the fixed templates |
| T9 | Stolen or stale cookies after block / password change | Continued access | Session version and session list checked on every request; bump on block, password change, logout everywhere, email change; a sign-in waiting for its code is bound to the account state and ends on any of these; support mode is kept on the server, so an older admin cookie cannot reopen it | Theft of a live cookie until revoked (HttpOnly limits this) |
| T10 | Cross-site request forgery | Unwanted actions | `SameSite=Strict` `__Host-` cookies; exact Origin check; `Sec-Fetch-Site` check; JSON content type required | None known |
| T11 | Insecure direct object reference | Reading another user's data | User id from the session only; random 128-bit ids; paths built server-side; AAD binds files to paths | None known |
| T12 | Cross-site scripting and look-alike text | Session riding, data theft, misleading names | No inline script or style; DOM built with `textContent`; strict CSP (`script-src 'self'`, `default-src 'none'`, Trusted Types enforced); input validation; control, bidi, invisible and blank characters, lone surrogates and long runs of combining marks refused; names need a letter or digit; template names cannot start like the "Added by admin" badge; the `approved` email carries no requester-typed text; translated text is plain text placed with `textContent` (placeholders filled by code in one pass, never parsed as HTML; dictionaries contain no HTML, checked by a test); names and values in translated sentences are isolated with `<bdi>` or `dir="auto"` so right-to-left text cannot reorder the sentence around them | None known |
| T13 | Account enumeration | Targeted attacks | Same answers and minimum answer times for every email; dummy scrypt; fixed-size flow cookies for unknown emails | Lock responses reveal registered emails (A2) |
| T14 | Secrets leaking through logs or previews | Key compromise | Allow-listed logger; secrets in Production only; previews fail closed | None known |
| T15 | Large or malicious uploads | Quota exhaustion, parser abuse | Body limits (64 KB, photos 600 KB); session checked before the body is read; JPEG marker structure checked (frame and scan before the end marker, nothing after it); 400 KB cap; browser re-encoding strips EXIF; photos only shown as images | None known |
| T16 | Admin overreach in support mode | Privacy, integrity | Server-enforced user permissions (positions on by default, photo off by default); "save as new version" default; 30-day revert; audit; user activity list; email notice | Admin is trusted by design |
| T17 | Vercel / GitHub / Google account takeover | Total compromise | Passkeys or 2-step verification on all three (DEPLOYMENT step 1) | Accepted (A5) |
| T18 | Malicious or vulnerable dependency | Code execution | One runtime dependency, pinned exact, lock file committed; vendored QR encoder checked against its upstream SHA-256 by a test; `npm audit` | Upstream compromise of `@vercel/blob` |
| T19 | Cross-session access to the admin workspace (a user reaching the admin's templates, the workspace reaching a user's, or the workspace being used to weaken admin session rules) | Privacy, integrity | Separate guard built on the full admin guard (no step-up needed, every other admin rule applies); owner id from the admin record only; no user file, email or directory entry for the workspace; support start and views refuse its id; its own `ws` write allowance | None known |
| T20 | The daily orphan sweep deleting the admin's workspace (it has no user file) | Loss of the admin's templates | The admin record is read after the listing and its `workspaceId` is kept; if the record cannot be read nothing is deleted and the run is partial | None known |
| T21 | Inflating print counts (a script posting reports) or using reports to burn the write budget | Misleading analytics, Blob writes | Session and `Origin` required; `reports` limiter (6 an hour, 10 a day per account); strict body (only `days`, at most 7 recent days, earlier-month days only on the 1st, counts 0-20); at most 50 prints per account and day stored, enforced on the stored count across instances; a report is flushed at once at most twice a UTC day per account and instance, at most once a minute and 6 times an hour per instance, never above 70 % of the month's writes, and each such flush is charged to the account's monthly write allowance (stored, across instances); other reports ride the normal flushes | One account can add about 50 prints a day; it shows in the top users table (A16) |
| T22 | Analytics leaking cheque contents or linking a removed person to their history | Privacy | Only counts and day masks are stored, never amounts, names, dates or template names; the body of a report cannot carry anything else; on removal or self-deletion only the print counts of the per-account entries are kept, merged into one shared entry per month with other removed accounts, and the activity masks, per-day counts and write counts are dropped; a monthly sweep catches late counts and checks each user file before anonymising, so a live account is never touched; the page lists users from the directory only | Day totals keep the removed account's prints without a name; removed accounts no longer count as active users |

---

## 5. Controls mapped to the code

Paths are relative to `source/`.

| # | Control | Implemented in |
| --- | --- | --- |
| S1 | Unknown emails cause no Blob write and no email | `server/routes/auth.js`, `server/auth/flows.js`, `server/auth/lockout.js`, `server/repo/email-index.js` |
| S2 | Per-account code limits: 60 s gap, 3 per 15 min, 10 per day; separate setup/reset budget and shared daily cap | `server/auth/otp-limits.js`, `server/repo/otp.js`, `server/repo/code-quota.js`, `public/js/shared/limits.js` |
| S3 | Max 20 pending requests; one daily admin digest; no email to requesters | `server/routes/auth.js` (request access), `server/repo/directory.js`, `server/routes/cron.js` |
| S4 | Vercel Firewall rate-limit rule on every `POST` under `/api/` (mandatory before go-live). The rule matches the path the client sends, so it also covers the direct function path `/api/router?__route=...`, which a rule listing only `/api/auth/...` paths would miss | `docs/DEPLOYMENT.md` section 7; in-app per-IP limiter `server/http/ip-limit.js` |
| S5 | Admin fixed by `ADMIN_EMAIL`, never by data; the admin email is unknown on user routes | `server/config.js`, `server/auth/admin-guard.js`, `server/routes/admin-auth.js`, `server/routes/auth.js` |
| S6 | One encrypted file per user under a random id; email index by HMAC | `server/repo/users.js`, `server/repo/email-index.js`, `server/crypto/mac.js`, `server/crypto/ids.js` |
| S7 | Conditional writes (`ifMatch`, `createOnly`) and fresh reads | `server/storage/secure-store.js`, `server/storage/blob-store.js`, `server/storage/store.js` |
| S8 | Codes from `crypto.randomInt`, HMAC with a secret key, constant-time compare, new code cancels old, 5 tries, lock rules | `server/crypto/codes.js`, `server/repo/otp.js`, `server/auth/lockout.js` |
| S9 | Admin uses password + TOTP, never email; 10 recovery codes stored as HMACs | `server/routes/admin-auth.js`, `server/auth/admin-factors.js`, `server/repo/admin-account.js` |
| S10 | TOTP replay protection via `lastUsedStep`; ±1 step | `server/crypto/totp.js`, `server/crypto/base32.js`, `server/auth/admin-factors.js` |
| S11 | Relay requests signed, timestamped, nonce-checked; fixed templates built in the script; quota reserve; email language limited to `ar` (English when absent), chosen by the server from the recipient's stored language (the page language only for what the signed-in person asked for), missing text falls back to English | `server/mail/relay-client.js`, `server/mail/templates.js`, `server/mail/lang.js`, `apps-script/Code.gs`, `apps-script/MailText.gs` |
| S12 | Session version and session list checked on every request; block and logout revoke immediately | `server/auth/sessions.js`, `server/auth/user-guard.js`, `server/auth/admin-guard.js` |
| S13 | `__Host-` cookies, HttpOnly, Secure, SameSite=Strict, sealed with AES-256-GCM | `server/http/cookies.js`, `server/crypto/seal.js`, `server/config.js` |
| S14 | Origin check and JSON content type on every state change | `server/http/guards.js`, `server/http/body.js`, `server/http/router-core.js` |
| S15 | Photo stored separately, JPEG only, max 400 KB, re-encoded in the browser | `server/repo/photos.js`, `server/routes/templates.js`, `public/js/app/photos.js`, `public/js/app/photo-db.js` |
| S16 | User id from the session only; random ids; strict validation of every field | `server/routes/templates.js`, `server/routes/me.js`, `server/validate.js`, `server/repo/templates.js` |
| S17 | No inline script or style; DOM built safely; strict CSP and security headers | `vercel.json`, `public/js/lib/dom.js`, all `public/*.html` |
| S18 | Same answers and similar timing for every email (dummy scrypt, minimum answer time, fixed-size flow cookies) | `server/routes/auth.js`, `server/auth/timing.js`, `server/crypto/password.js`, `server/auth/sessions.js` |
| S19 | Secrets in Production env only; logs never contain emails, codes, cookies, passwords or IPs | `server/config.js`, `server/log.js`, `docs/DEPLOYMENT.md` section 4 |
| S20 | "Delete my account" needs `DELETE` typed and the current password (scrypt, timing-safe compare, counts towards the lockout; a wrong password deletes nothing and gets one generic answer) and removes everything: sessions end first, content then the record, a second pass, and a daily sweep of files left without an account; pending requests purged after 30 days | `server/routes/me.js`, `server/repo/user-data.js`, `server/routes/cron.js`, `public/js/app/profile.js` |
| S21 | Admin session 4 h max, 30 min idle; step-up within 10 min for approve, invite, block, unblock, remove, change email, support start | `server/auth/sessions.js`, `server/auth/admin-guard.js`, `server/routes/admin-users.js`, `public/js/admin/stepup.js` |
| S22 | Support mode: active users only; the open support session kept with the admin session on the server (ending it, switching user, blocking or removing the user ends it for every cookie copy); permissions enforced by the server; photo never loaded without permission; every action audited and shown to the user; revert for 30 days (with a revision check) | `server/routes/admin-support.js`, `server/repo/admin-account.js`, `server/repo/templates.js`, `server/repo/activity.js`, `server/repo/audit.js` |
| S23 | Envelope encryption AES-256-GCM with path-bound AAD and key id for rotation; the daily job re-seals objects under the current key while `DATA_KEY_PREVIOUS` is set and reports the count per key id | `server/crypto/envelope.js`, `server/crypto/keys.js`, `server/storage/secure-store.js`, `server/routes/cron.js` |
| S24 | Passwords: 10-128 characters, common-list and email-name checks, scrypt + pepper | `server/crypto/password.js`, `public/js/shared/password-policy.js`, `public/js/shared/common-passwords.js` |
| S25 | Setup token compared timing-safe; setup closed once an admin exists | `server/routes/admin-auth.js` |
| S26 | Cron route requires `CRON_SECRET` (timing-safe bearer compare, GET only) | `server/routes/cron.js` |
| S27 | Fail closed on missing or invalid configuration in production (`503 not_configured`), including a relay or cron secret equal to a key or to each other, and a Vercel environment other than production (unless `ALLOW_NON_PRODUCTION=1`) | `server/config.js`, `server/app.js`, `server/deps.js` |
| S28 | `Cache-Control: no-store` on all API responses | `vercel.json`, `server/http/respond.js` |
| S29 | Admin workspace isolated: own owner id with no user file, directory or email entry (not a user, not under `MAX_USERS`); only the admin session reaches it; never a support target; own `ws` write allowance; never removed by the orphan sweep | `server/auth/admin-guard.js`, `server/routes/admin-workspace.js`, `server/routes/templates.js`, `server/routes/admin-support.js`, `server/routes/cron.js`, `public/js/app/endpoints.js`, `public/js/app/workspace.js` |
| S30 | Analytics hold counts only and are anonymised when an account is removed or deleted (totals kept); admin-only, read-only route; usage files never purged | `server/storage/stats.js`, `server/storage/usage.js`, `server/repo/analytics.js`, `server/repo/user-data.js`, `server/routes/admin-analytics.js`, `server/routes/cron.js` |
| S31 | Print reports bounded: session and `Origin` checks, `reports` limiter, strict body, 50 prints per account and day stored, immediate flushes limited per account and day and charged to its monthly allowance, stopped at 70 % of the write budget; workspace reports never extend the admin idle time | `server/routes/prints.js`, `server/http/user-limit.js`, `server/storage/usage.js`, `public/js/app/print-report.js` |

Further controls:

* **Lockout and attempt reservation**: failures are written (conditional
  write) before the secret is checked, so parallel requests cannot test more
  guesses than allowed (`server/auth/lockout.js`, `server/auth/admin-factors.js`).
* **Per-account limits and content budget**: every authenticated route that
  writes (templates, photos, profile, sign out) is limited to 20 requests per
  minute and 300 per day per account, signed-in reads to 60 per minute and
  3000 per day; each account may cause at most a fixed share of the month's
  content writes (counted in storage writes and kept in the usage file, so
  parallel instances and cold starts do not reset it); content and
  non-essential profile saving pauses at 70 % of the monthly Blob write
  budget, lockout persistence at 80 %. Reads and list calls are metered too
  (`server/http/user-limit.js`, `server/http/router-core.js`,
  `server/storage/usage.js`).
* **Caps reserved atomically**: the pending-request cap and `MAX_USERS` are
  checked in the same conditional write that reserves the directory place,
  and the daily setup/reset code cap is reserved before a code is sent
  (`server/repo/directory.js`, `server/repo/code-quota.js`).
* **Route resolution**: the `__route` parameter is honoured only on the
  function path and only for plain values (`api/router.js`).
* **Client IP**: forwarding headers are trusted only on Vercel
  (`server/http/ip-limit.js`).
* **Flow cookies bound to account state**: sign-in verification and setup
  and reset completion check a keyed fingerprint of the password hash,
  session version and email (`server/auth/sessions.js`,
  `server/auth/flows.js`, `server/routes/auth.js`).
* **Device separation in the browser**: drafts, template choice and photos
  on the device are tagged per account (`public/js/app/device-data.js`).
* **Development safety**: the dev server and seed helper refuse to run with
  `VERCEL=1`; the console mail relay exists only in development; the dev
  server sends its security headers with every answer and never redirects
  to another host (`scripts/dev-server.js`, `scripts/dev-seed.js`). Its key
  file `source/.data/dev-keys.local.json` holds development keys only, is
  git-ignored, and is written with mode 0600 (no effect on Windows).
* **Ignore rules**: `.env*`, keys, `secrets.*`, `credentials.*`,
  `config.json`/`config.yaml`/`config.yml`, `rollback_*.json` and token
  caches are git-ignored (repository `.gitignore`).

### 5.1 Security headers (`vercel.json`)

`Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; manifest-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; require-trusted-types-for 'script'; trusted-types 'none'; upgrade-insecure-requests`,
`Strict-Transport-Security: max-age=63072000; includeSubDomains`,
`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
`Referrer-Policy: no-referrer`,
`Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`,
`Cross-Origin-Opener-Policy: same-origin`,
`Cross-Origin-Resource-Policy: same-origin`,
`X-Robots-Tag: noindex, nofollow`; `Cache-Control: no-store` on `/api/*`.

---

## 6. Cryptography

Only Node's built-in `node:crypto` is used. Randomness comes from
`crypto.randomBytes` / `crypto.randomInt`; secret comparisons use
`crypto.timingSafeEqual` on equal-length HMACs.

| Purpose | Construction | Key | Code |
| --- | --- | --- | --- |
| Stored objects | Envelope: random 256-bit data key per object, AES-256-GCM, 96-bit IV; data key wrapped with AES-256-GCM; AAD `fillmycheque\|v1\|<pathname>`; key id (`kid`) for rotation | `DATA_KEY` (+ `DATA_KEY_PREVIOUS`, decrypt only) | `server/crypto/envelope.js` |
| Cookies | Sealed (not only signed): AES-256-GCM, AAD bound to the cookie name, expiry inside | `SESSION_KEY` | `server/crypto/seal.js` |
| Passwords | NFC, HMAC-SHA256 pepper, then scrypt N = 32768, r = 8, p = 1, 16-byte salt, 32-byte output | `PASSWORD_PEPPER` | `server/crypto/password.js` |
| Email codes | 6 digits from `randomInt`; stored as HMAC-SHA256 over user, purpose, flow id and code | `OTP_KEY` | `server/crypto/codes.js` |
| Recovery codes | 10 × `XXXX-XXXX` from a 30-character alphabet (~39 bits); stored as HMAC-SHA256 | `OTP_KEY` | `server/crypto/codes.js` |
| Email index | `HMAC-SHA256("email:" + normalised email)` as the file name | `INDEX_KEY` | `server/crypto/mac.js` |
| Ids | 128-bit random, base64url | - | `server/crypto/ids.js` |
| Admin TOTP | RFC 6238, HMAC-SHA1, 6 digits, 30 s, ±1 step, replay protected; 160-bit secret | per-admin secret (stored encrypted) | `server/crypto/totp.js` |
| Mail relay | HMAC-SHA256 over the base64url payload, timestamp ±300 s, nonce kept 600 s | `MAIL_RELAY_SECRET` | `server/mail/relay-client.js`, `apps-script/Code.gs` |
| Cron | Bearer secret, timing-safe compare | `CRON_SECRET` | `server/routes/cron.js` |

The five keys must be 32 bytes each and all different; `server/config.js`
refuses anything else. Rotation rules are in DEPLOYMENT.md section 11.

---

## 7. Data inventory

| Data | Where | Protection | Retention |
| --- | --- | --- | --- |
| Date, beneficiary, amount, amount in words | Browser only (`localStorage` `fmc.lastInput.v1`, `fmc.customWords.v1`) | Never sent to the server | Cleared on log out and account deletion |
| Print ticks, active template, unsaved position drafts | Browser `localStorage` (drafts and template choice tagged per account) | Device only | Until saved / account deletion |
| Cheque photos (default) | Browser IndexedDB `fillmycheque/photos`, tagged per account | Device only; never printed | Until removed / deletion of that account (its own photos only) |
| Cheque photo (opt-in, per template) | Blob `photos/<userId>/<tplId>.enc` | Envelope encryption; JPEG re-encoded, no EXIF, ≤ 400 KB | Until switched off, template or account deleted |
| User record: email, name, status, password hash, sessions (time + device label), permissions, lock counters, request note, language | Blob `users/<userId>.enc` | Envelope encryption | Until account deleted; pending requests 30 days |
| Email → id index | Blob `emails/<hmac>.enc` | HMAC file name; envelope encryption | With the account |
| Admin user list cache | Blob `meta/directory.enc` | Envelope encryption | Rebuilt daily |
| Email codes and send times | Blob `otp/<userId>.enc` | HMAC only; envelope encryption | Purged daily when stale |
| Templates, index, previous versions | Blob `templates/<userId>/…` | Envelope encryption | Until deleted; previous versions 30 days |
| Admin's own templates and photos (admin workspace) | Blob `templates/<workspaceId>/…`, `photos/<workspaceId>/…` | Envelope encryption; same rules as a user's | Until deleted by the admin |
| Admin actions on a user | Blob `activity/<userId>.enc` | Envelope encryption | Last 100, deleted with the account |
| Audit events | Blob `audit/…enc` | Envelope encryption; file names hold only time, action code and random ids | 400 days |
| Admin account (password hash, TOTP secret, recovery-code HMACs, sessions, workspace id) | Blob `admin/account.enc` | Envelope encryption | Permanent |
| Usage counters, cron state, daily code count | Blob `meta/…enc` | Envelope encryption | Rolling |
| Analytics: day totals (prints real/test, sign-ins and failures, requests, approvals, invites, rejections, removals, emails sent, storage operations) and per-account counts (prints, days with activity) | Blob `meta/usage-<yyyy-mm>.enc` (`days`, `people`) | Envelope encryption; counts only, no cheque content; keys are random account ids; when the account is removed or deleted only its print counts are kept, merged into one shared entry per month | Kept (history is never purged) |
| Unsent print counts | Browser `localStorage` `fmc.<tag>.prints.v1` | Device only; counts per day | Until reported; at most 7 days |
| Language choice | Browser `localStorage` `fmc.lang.v1` and cookie `fmc_lang` (not HttpOnly; only a language code) | Device; the server accepts only `en` and `ar` (codes of an earlier version, `ar-AE` and `ar-EG`, are read as `ar`) | One year (cookie); until changed |
| Emails in transit | Apps Script → Gmail → recipient | TLS; contents: codes or short notices only, never cheque data | Gmail "Sent" folder of the relay account |
| Server keys | Vercel environment variables (Production) | Vercel encryption at rest; never in the repository | Until rotated |

No file name contains an email, a name or a template name. IP addresses are
used in memory for rate limiting only and are never stored or logged.

---

## 8. Logging policy

`server/log.js` writes one JSON line per event with an allow-list of fields:
`event`, `route`, `method`, `status`, `ms`, `error` (a code), `uid` and `tid`
(random ids), `path` (Blob path, random ids only), `count`, `kid`. Any other
field is dropped.

Never logged: email addresses, names, notes, codes, passwords, hashes,
cookies, tokens, IP addresses, user agents, request bodies or cheque
content. Unexpected errors are logged with the error class name instead of
the message. A configuration error logs only the names of the invalid
variables. The relay client never logs the recipient, the code or the body.

The development console relay prints emails (including codes) to the local
terminal; it cannot run on Vercel.

Security-relevant events are kept in the encrypted audit log (admin
sign-in, setup, recovery use, lock events, every admin action including
views in support mode, daily jobs), and admin actions on an account are
also shown to that user.

---

## 9. Known limitations and accepted risks

| # | Risk | Decision |
| --- | --- | --- |
| A1 | **Email is the key for users.** Anyone who controls a user's mailbox and knows or resets the password can sign in. | Accepted. Users are advised to protect their email with 2-step verification. |
| A2 | **Lock responses reveal registered emails.** A paused or locked answer only happens for real accounts. | Owner decision. No counters are kept for unknown emails (to protect the write budget); the Vercel Firewall rule limits probing. |
| A3 | **In-memory per-IP and per-account request limiters per instance.** They are not shared between function instances and reset on cold starts. | Accepted. The Firewall rule is the platform-wide limit and is mandatory before go-live. It matches every `POST` under `/api/`, so the direct `/api/router?__route=...` form is limited as well as the rewritten paths; a second rule for `GET` is recommended. The monthly per-account write allowance is kept in the usage file and survives cold starts. |
| A4 | **Phishing of TOTP codes.** A look-alike site could relay a live authenticator code. | Accepted. Open `/admin` from a bookmark; codes expire within about a minute and are single use. Passkeys may be added later. |
| A5 | **Vercel account takeover** exposes both the keys and the data; encryption protects against a storage-only leak. | Accepted. Passkeys or 2-step verification on Vercel, GitHub and Google (DEPLOYMENT step 1). |
| A6 | **Relay secret leak** would let someone send the fixed templates from the relay Gmail account. | Accepted. The secret can be rotated at any time; the content is fixed and links come only from `APP_URL`. |
| A7 | **Admin is trusted.** Support mode lets the admin change templates (positions on by default) and, if allowed, view photos. | By design. Server-enforced permissions, audit, user activity list, email notice and 30-day revert. |
| A8 | **No automatic backups.** | Accepted for this version; manual download from the Blob dashboard (DEPLOYMENT section 13). |
| A9 | **`INDEX_KEY` and `PASSWORD_PEPPER` cannot be rotated**, and only one previous `DATA_KEY` is supported. | Accepted. Rotation is documented in DEPLOYMENT section 11. |
| A10 | **Usage meters are approximate** (write counts are kept per instance and flushed periodically). | Accepted. The budget guards use conservative thresholds (70 % and 80 %). |
| A11 | **Shared computers.** Cheque details typed on a shared device stay in that browser until log out. | Accepted. Log out clears them; account deletion clears all app data on the device. |
| A12 | **Rollback of stored objects.** The envelope binds each object to its path but not to a version, so someone with write access to the Blob store could put back an older copy of the same path (for example a user record from before "sign out everywhere", or an admin record with an older password hash). | Accepted. It needs the Blob token (the store is private), which already allows deleting or replacing every object. A version counter kept in the same store could be rolled back together with the object, so a real fix needs a separate trusted store that the free plan does not offer. Protect the token as a key (DEPLOYMENT step 1 and section 11). |
| A13 | **Relay nonce cache is best effort.** The Apps Script `CacheService` may drop nonces before 600 s. | Accepted. A replay also needs a captured signed request (TLS between the function and Google), the request must be within the 300 s window, and the content is a fixed template to the same recipient. |
| A14 | **Admin workspace without step-up.** Using "My cheques" needs only a live admin session, not a fresh authenticator code. | Accepted. It is the admin's own data, like a user's templates; the session itself is 4 h with a 30-minute idle limit, and every user-facing or support action keeps its step-up. |
| A15 | **A counted print is a completed print dialog.** Browsers fire `afterprint` when the dialog closes, also when it is cancelled, and no web API tells the two apart. Prints from the browser menu (Ctrl+P) are not counted. | Accepted and stated on the Analytics page. |
| A16 | **Analytics are approximate and can be inflated a little.** Counts buffered in an instance that is recycled before a flush are lost; reports during a flush gap or above 70 % of the budget wait for a later flush; one account can add at most about 50 prints a day. | Accepted. Labelled "approx." in the console; the cap bounds inflation and the top users table makes it visible. |

---

## 10. Assessment history

Each security assessment (vulnerability assessment and penetration test) is
recorded here after its findings are remediated.

| Date | Scope | Method | Findings (critical / high / medium / low) | Status | Report |
| --- | --- | --- | --- | --- | --- |
| 2026-12-07 | Full service before first production deployment (dev server, memory store, in-process tests with simulated store latency) | OWASP ASVS level 2 style review and manual testing | 0 / 0 / 4 / 9 (and 13 informational) | Remediated; see below | Internal report |

### 2026-12-07 - Pre-production VAPT
Scope:       API, pages, dev server, Apps Script relay, configuration; this version
Method:      OWASP ASVS level 2 style review, manual tests against the local dev
             server, in-process tests with a store that adds network-like delays
Findings:    medium 4 (key rotation never re-sealed objects; parallel access
             requests passed the pending cap; profile routes had no per-account
             write limit; setup/reset daily cap was not atomic), low 9, info 13
Remediation: daily re-seal step with per-key counts; directory place and code
             cap reserved in one conditional write; per-account write and read
             limits on every authenticated route and a monthly write allowance
             per account; reads and lists metered; support mode kept on the
             server and refused for blocked users; sign-in flow bound to the
             account state; account deletion ends sessions first, second pass
             and daily orphan sweep, and needs the current password; invisible
             and blank characters refused; no requester text in the approved
             email; JPEG structure check; Trusted Types; dev server redirect and
             header fixes; route resolver hardening; client IP from trusted
             headers only; independence of relay and cron secrets; previews
             fail closed; revert revision check; badge look-alike names refused.
             Rollback of stored objects recorded as accepted risk A12. Every fix
             has a regression test (npm test).
Retest:      2026-12-07, all fixes verified by the test suite and against the
             local dev server

Entry template:

```
### YYYY-MM-DD - <assessment name>
Scope:       <components, version / commit>
Method:      <standards, tools, manual tests>
Findings:    <count by severity>
Remediation: <summary of fixes and tests added>
Retest:      <date and result>
```

---

## 11. Reporting a vulnerability

Please email **info@gawad.dev** with:

* a description of the issue and its impact;
* steps to reproduce (requests, screenshots or a short proof of concept);
* any suggested fix.

Please do not open public GitHub issues or pull requests for security
reports, do not access or change other people's data, and do not run
denial-of-service tests against the production service. We will acknowledge
the report, keep you informed while it is investigated and fixed, and credit
you if you wish.

---

fillmycheque · Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
For collaboration or licensing: info@gawad.dev
