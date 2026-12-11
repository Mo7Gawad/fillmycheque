# fillmycheque - Deployment and Operations Guide

This guide takes you from the GitHub repository to a working production site
on Vercel, step by step. It also covers the daily checks, key rotation,
free-plan limits and troubleshooting. No programming is needed, but you will
copy a few values between dashboards, so take your time and keep this page
open.

What you will set up:

| Piece | What it does | Cost |
| --- | --- | --- |
| Vercel project (Hobby) | serves the pages and runs the single API function and the daily job | free |
| Vercel Blob store (private) | keeps the encrypted account and template files | free tier |
| Google Apps Script web app | sends the emails (sign-in codes, notices) through your Gmail | free |
| Vercel Firewall rule | slows down password guessing on the sign-in endpoints | included |

Everything in angle brackets, such as `<your-app>`, is a placeholder for your
own value. The examples use `admin@example.com`; use your real admin address
where the guide says so.

> **Golden rule for secrets.** The keys you create in step 4 are the keys to
> all stored data. Create them on your own computer, paste them only into the
> Vercel dashboard, and keep a copy in a password manager. Never paste them
> into chats, emails, tickets, screenshots or the repository.

---

## 1. Prerequisites

1. A **GitHub** account with access to the `fillmycheque` repository.
2. A **Vercel** account on the Hobby plan, signed in with GitHub or email.
3. A **Google** account whose Gmail will send the service's emails. A
   dedicated account (not your personal mailbox) is recommended.
4. **Node.js 20 or newer** on your computer, only to create the keys in
   step 4 (`node --version` shows the version).
5. Turn on strong sign-in everywhere, because whoever controls these
   accounts controls the service:
   * Vercel: Account Settings → Authentication → add a passkey or
     two-factor authentication.
   * GitHub: Settings → Password and authentication → enable two-factor
     authentication or a passkey.
   * Google: myaccount.google.com → Security → 2-Step Verification (and a
     passkey).
6. Install **Microsoft Authenticator** on your phone (for the admin
   sign-in). Make sure the phone's date and time are set automatically.

---

## 2. Import the repository into Vercel

1. In the Vercel dashboard choose **Add New… → Project**.
2. Pick the `fillmycheque` GitHub repository and click **Import**.
3. On the configuration screen set:
   * **Framework Preset:** `Other`
   * **Root Directory:** click **Edit** and choose `source`
   * **Build Command:** leave empty (override it to empty if a value is
     shown; there is no build step)
   * **Output Directory:** `public`
   * **Install Command:** leave the default (`npm install`) or set `npm ci`
4. Do not add environment variables yet. Click **Deploy**.
5. The first deployment succeeds, but every API call answers
   `503 not_configured` until steps 3 to 6 are done. That is expected: the
   service refuses to run without its configuration.
6. Open **Settings → Build and Deployment → Node.js Version** and choose
   **20.x** or a newer version (22.x is fine). Save.
7. Note the production address shown on the project page, for example
   `https://<your-app>.vercel.app`. This is your **APP_ORIGIN** (no trailing
   slash). If you add a custom domain later, APP_ORIGIN must be changed to
   that domain.

The deployment contains exactly one serverless function
(`source/api/router.js`) and one daily cron job, both within the Hobby
limits.

---

## 3. Create the private Blob store

1. In the project, open the **Storage** tab and choose **Create Database**
   (or **Connect Store → Create New**), then **Blob**.
2. Give it a name such as `fillmycheque-data`, choose the region **Mumbai
   (bom1)** (the same region as the function, set by `regions` in
   `vercel.json`; change both together if you pick another), set the access
   to **Private**, and tick **Add a read-write token env var**. A public store must not be used:
   the service writes every file with private access and will fail on a
   public store.
3. When asked which environments to connect, select **Production only**
   (untick Preview and Development).
4. Vercel adds the variable `BLOB_READ_WRITE_TOKEN` to the project
   automatically. Check it under **Settings → Environment Variables**. It
   may also add other `BLOB_*` variables; leave them as they are.

---

## 4. Create the keys and set the environment variables

### 4.1 Create the keys on your computer

Open a terminal (PowerShell on Windows, Terminal on macOS) and run this
command **once for each key** below. Every run prints a new random value:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

You need six values from this command: `DATA_KEY`, `SESSION_KEY`, `OTP_KEY`,
`INDEX_KEY`, `PASSWORD_PEPPER` and `MAIL_RELAY_SECRET`. The five keys must
all be different (the service refuses duplicates).

For `ADMIN_SETUP_TOKEN` and `CRON_SECRET` use a longer random string:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

Store every value in your password manager under clear names. Close the
terminal afterwards.

### 4.2 Add the variables in Vercel

Open **Settings → Environment Variables**. For each variable below: enter
the name, paste the value, tick **Production only** (untick Preview and
Development), mark it **Sensitive** when the option is offered, and save.

Keeping secrets out of Preview means a preview deployment of a branch
cannot reach the real data: it answers `503 not_configured` and fails
closed.

| Variable | Value | Notes |
| --- | --- | --- |
| `APP_ORIGIN` | `https://<your-app>.vercel.app` | Exact production address, `https://`, no trailing slash. Every state-changing request must come from this origin. |
| `ADMIN_EMAIL` | your admin address, e.g. `admin@example.com` | The single super admin. This address can never be used as a user account. |
| `ADMIN_SETUP_TOKEN` | long random string from 4.1 | At least 32 characters. Needed only for the first admin setup (step 8); delete it afterwards. |
| `DATA_KEY` | key from 4.1 | Master key that protects every stored file. Losing it means losing all data. |
| `DATA_KEY_ID` | `k1` | A short name for `DATA_KEY` (1-8 lower-case letters or digits). Change it only when rotating (section 11). |
| `DATA_KEY_PREVIOUS` | leave unset | Used only during a key rotation (section 11). |
| `SESSION_KEY` | key from 4.1 | Seals the sign-in cookies. |
| `OTP_KEY` | key from 4.1 | Protects email codes and the admin recovery codes. |
| `INDEX_KEY` | key from 4.1 | Turns email addresses into anonymous file names. |
| `PASSWORD_PEPPER` | key from 4.1 | Extra secret mixed into every password hash. |
| `BLOB_READ_WRITE_TOKEN` | already set in step 3 | Do not edit. |
| `MAIL_RELAY_URL` | set in step 5 | The Apps Script `/exec` address. |
| `MAIL_RELAY_SECRET` | key from 4.1 | Shared with the Apps Script (step 5). 32-512 printable characters, no spaces. |
| `CRON_SECRET` | long random string from 4.1 | Vercel sends it automatically to the daily job; at least 16 characters. |
| `MAX_USERS` | optional, default `50` | Maximum accounts (active, pending and blocked together). |
| `GMAIL_DAILY_LIMIT` | optional, default `100` | Only used for the admin's email meter. |

`source/.env.example` lists the same variables with placeholder values. It
is a reference only; never put real values in a file in the repository.

---

## 5. Deploy the email relay (Google Apps Script)

The relay is a small script that runs in your Google account and sends the
service's emails from that account's Gmail. It accepts only requests signed
with `MAIL_RELAY_SECRET` and builds every email itself.

1. Signed in with the Google account that should send the emails, open
   <https://script.google.com> and click **New project**.
2. Rename the project (click "Untitled project") to `fillmycheque relay`.
3. Delete the sample code in `Code.gs`, then paste the whole content of
   `source/apps-script/Code.gs` from the repository. Click **Save**.
   For emails in Arabic, add a second script file: click **+** next to
   **Files → Script**, name it `MailText` (the editor adds `.gs`), paste
   the whole content of `source/apps-script/MailText.gs` and click
   **Save**. Without it every email is sent in English. When updating an
   existing relay, replace both files: the current files know only `ar`
   besides English (the earlier `ar-AE` and `ar-EG` texts are gone; the
   server sends those accounts `ar`). The server works with the previous
   `Code.gs` too, and with one that has no language support (it then sends
   the email again in English), so the order of the updates does not
   matter.
4. Show the manifest: click **Project Settings** (gear icon on the left) and
   tick **Show "appsscript.json" manifest file in editor**. Go back to the
   **Editor**, open `appsscript.json`, replace its content with
   `source/apps-script/appsscript.json` from the repository and save. The
   manifest limits the script to the "send email as you" permission and
   sets the time zone to Asia/Dubai.
5. Add the Script Properties: **Project Settings → Script Properties → Add
   script property**:
   * `RELAY_SECRET` = the same value as `MAIL_RELAY_SECRET` in Vercel.
   * `APP_URL` = the same value as `APP_ORIGIN` in Vercel (for example
     `https://<your-app>.vercel.app`, no trailing slash). Links in emails
     are built only from this value.

   Click **Save script properties**.
6. Click **Deploy → New deployment**. Next to "Select type" click the gear
   and choose **Web app**. Set:
   * **Description:** `v1`
   * **Execute as:** **Me** (your account)
   * **Who has access:** **Anyone**

   Click **Deploy**. "Anyone" is required so Vercel can call the script
   without a Google sign-in; the signature check is what protects it.
7. Google asks you to authorise the script. Click **Authorize access**,
   choose the account, and if a "Google hasn't verified this app" screen
   appears click **Advanced → Go to fillmycheque relay (unsafe)** (it is your
   own script), then **Allow**. The only permission requested is to send
   email as you.
8. Copy the **Web app URL**; it ends in `/exec`. In Vercel set
   `MAIL_RELAY_URL` to this address (Production only).
9. Optional check: opening the `/exec` address in a browser shows
   `{"ok":false}`. That means the relay is reachable and refuses unsigned
   requests, as intended.

**Updating the text of the emails.** `MailText.gs` is generated from the
dictionaries in `source/public/js/i18n/`. After the translations change, run
`node scripts/build-mail-text.js` in `source/` (`--check` only reports
whether the file is up to date; the tests fail when it is not), paste the
new `MailText.gs` into the Apps Script project and publish a new version as
below. The relay keeps sending English for anything not yet translated.

**Updating the script later.** After pasting a new `Code.gs` (or `MailText.gs`), choose **Deploy
→ Manage deployments**, select the existing deployment, click the pencil
(**Edit**), set **Version** to **New version**, and click **Deploy**. The URL
stays the same, so nothing changes in Vercel. Do not use "New deployment"
for updates: that creates a new URL.

**Cheque record reminders (update needed once).** The cheque records
feature adds two email templates, `cheque_due_soon` and
`cheque_due_tomorrow`. A relay running an older `Code.gs` refuses them
(`bad_template`): the daily job counts each as a failed reminder and tries
again on the next run, and every other email keeps working. To turn the
reminders on, paste the current `apps-script/Code.gs` and
`apps-script/MailText.gs` into the Apps Script project and deploy a new
version of the same deployment, as above. No Script Property or Vercel
variable changes.

**Own email sender (update needed once).** Users (and the admin) can now
send their codes and notices from their own Google account (profile →
Email sender). `Code.gs` gained two lines at the top,
`var FIXED_TO = null; var FIXED_APP_URL = null;`, and the `sender_test`
template; `MailText.gs` gained its Arabic text. Paste the current
`apps-script/Code.gs` and `apps-script/MailText.gs` into the default relay's
Apps Script project and deploy a **new version of the same deployment**, as
above. Leave both values `null` in the default relay: it must keep sending
to any address. No Script Property or Vercel variable changes. The script
users copy is generated from these two files by
`node scripts/build-user-relay.js` (run it after any change to `Code.gs` or
`MailText.gs`; `--check` only compares, and the tests fail when it is out of
date). It is part of the deployed code, so users always copy the current
version; a user's script made before a template was added answers
`bad_template` for it, and the user fixes it by repeating the guide.

**Sender notice and last reminder (update needed once).** `Code.gs` gained
the `sender_changed` template (the notice sent through the default relay
when an account turns on its own sender) and the last cheque reminder
(`cheque_due_tomorrow`) no longer repeats the funds line and says it is the
last reminder (`mail.cheque.whyLast`). Paste the current
`apps-script/Code.gs` and `apps-script/MailText.gs` into the default relay's
project and deploy a **new version of the same deployment**, as above.
Until then the old relay refuses `sender_changed` (`bad_template`); the
activation still succeeds and the server only logs `sender_notice_failed`.
Users' own scripts need no update for this (they never send
`sender_changed`).

**Quota.** A normal Gmail account can send about 100 emails per day through
Apps Script (Google Workspace accounts more). The relay keeps the last 10 of
the day for security notices (password changed, account locked, email
changed, account deleted) and the admin digest; sign-in codes and other
emails are refused below that reserve. The admin console shows today's
remaining emails.

---

## 6. Redeploy so the variables take effect

Environment variables apply only to new deployments.

1. Open the **Deployments** tab, click the three dots on the latest
   production deployment and choose **Redeploy** (leave "use existing build
   cache" as offered).
2. When it is ready, open `https://<your-app>.vercel.app/api/health`. It
   must show `{"ok":true}`.
3. Open `https://<your-app>.vercel.app/admin/setup`. The setup form must be
   shown (not "already set up"). If any page says the service is not
   configured, see Troubleshooting (section 14).

---

## 7. Add the Firewall rate-limit rule (mandatory before go-live)

The service limits wrong passwords and codes per account, but it keeps no
counters for email addresses that have no account, and its own per-IP limit
lives in the memory of each function instance. The Vercel Firewall rule
adds a platform-wide limit per IP address on every API `POST` request,
which includes all sign-in, code and reset endpoints.

1. In the project open the **Firewall** tab and click **Configure** (or
   **Edit rules**), then **+ New Rule**.
2. **Name:** `auth rate limit`.
3. **If** (add both conditions with **AND** between them):
   * Request Path **Starts with** `/api/`
   * Method **Equals** `POST`

   Why so broad: the one function file is also reachable at its own path,
   `/api/router?__route=...`, and the Firewall sees the path the client
   sends, not the path after the `vercel.json` rewrite. A rule that lists
   only `/api/auth/...` and `/api/admin/...` paths can be bypassed that
   way. Every sign-in, code, reset, setup and request-access endpoint is a
   `POST`, and a normal user sends only a few `POST` requests a minute, so
   one condition on `/api/` plus `POST` covers every route form (rewritten,
   direct and encoded) without getting in the way. Reads (`GET`) and the
   daily cron job are not affected.
4. **Then:** **Rate Limit**, algorithm **Fixed Window**, window **60
   seconds**, **30 requests**, keyed by **IP address**, and the follow-up
   action **Deny** (answers 429). "Deny" is preferred over "Challenge":
   these endpoints are called by page scripts, which cannot show a browser
   challenge.
5. Click **Save**, then **Review Changes** and **Publish**. Rules take effect
   within seconds and need no redeploy.

**Second rule, for reads (recommended).** Signed-in reads (`GET`) are
limited per account inside the app, and every storage read is counted in
the admin usage meter, but a flood of unauthenticated `GET` requests still
reaches the function. If your plan allows a second rule, add **Name:**
`api read limit`, **If** Request Path **Starts with** `/api/` **AND** Method
**Equals** `GET`, **Then** Rate Limit, Fixed Window, 60 seconds, **150
requests**, keyed by IP address, action **Deny**. The pages make far fewer
reads than that. The daily cron job comes from Vercel itself and is not
affected in practice; if you ever see it refused, exclude the path
`/api/cron/daily` from this rule.

Plan limits, honestly: the Hobby plan allows only a few custom rules and a
basic (fixed-window) rate limit, and Vercel changes these allowances from
time to time. One rule with the two AND conditions above is all this
service needs. If your plan does not offer the rate-limit action, add the
same conditions with the **Challenge** action only while under attack, and
use **Attack Challenge Mode** (Firewall tab) in an emergency; the in-app
limits keep working either way.

---

## 8. First admin setup

1. Make sure `ADMIN_SETUP_TOKEN` and `ADMIN_EMAIL` are set (step 4) and the
   project was redeployed (step 6).
2. Open `https://<your-app>.vercel.app/admin/setup`.
3. Enter the **setup token**, the **admin email** (exactly the value of
   `ADMIN_EMAIL`) and a **new password** (at least 10 characters, not a
   common password, not containing your email name). Continue.
4. The page shows a QR code and the same key as text. In **Microsoft
   Authenticator** tap **+ → Other account (Google, Facebook, etc.)** and scan
   the QR code (or choose "enter code manually" and type the key). The
   entry appears as **fillmycheque**.
5. Type the 6-digit code shown in the app and confirm.
6. The page shows **10 recovery codes**, once only. Save them offline:
   print them or write them down, and keep them somewhere safe and separate
   from your phone. Each code works once. They are the only way back in if
   you lose the phone.
7. You are now signed in to the admin console.
8. In Vercel, **delete `ADMIN_SETUP_TOKEN`** (Settings → Environment
   Variables → three dots → Delete) and **redeploy** (step 6.1). Setup is
   already closed once an admin exists, but removing the token leaves
   nothing to attack.

---

## 9. Verify the service

1. `https://<your-app>.vercel.app/api/health` shows `{"ok":true}`.
2. Sign in at `https://<your-app>.vercel.app/admin` with the admin email,
   password and an authenticator code.
3. In **Users**, use **Invite by email** to invite a test user (an address you can
   read). The usage meter should show the emails remaining today.
4. The invited user receives an email with a link to `/setup`. Follow it,
   enter the email, the 6-digit code from the next email, and a password.
5. Sign out and sign in again at `/` as that user: password, then the
   emailed code.
6. In the app, follow the **Get your printer ready** card: choose the
   cheque (Emirates NBD or **Measure my cheque**), the position on the
   page, then **Print a test** on **plain A4 paper**. Check that the
   "Measure me" line is exactly 10 cm, lay a real cheque on the outline and
   hold both to the light; answer "Does the text line up?" (or move the
   text with the arrows). Only then print on a real cheque. After deploying
   this version over an older one, pages that were already open ask to be
   reloaded once (`reload_required`, see Troubleshooting).
7. Back in the admin console, open **Audit** and check that the invite and
   the admin sign-in are listed.
8. In the admin console, open **My cheques**. The print page opens at
   `/admin/workspace` with the "Admin workspace" banner. Create a template,
   do a test print, then use **Back to admin console**. The test user's
   templates must not show your template, and the user list must not gain
   an entry.
9. Open **Analytics** in the console. Print counts are sent when the print
   page is left or five minutes after the last print, so after the test
   prints above press **Refresh** (a minute later if nothing shows yet).
   The prints chart then shows them: the test
   user's under "Test prints", yours only with **Include my own prints**
   ticked. A print is counted when the print dialog completes, also when it
   is cancelled. Counts are approximate and never include cheque details.
10. Optional: check the security headers at a header-checking site or in the
    browser's developer tools (Network → the page → Response headers):
    `Content-Security-Policy`, `Strict-Transport-Security`,
    `X-Frame-Options: DENY` and `Cache-Control: no-store` on `/api` answers.

---

## 10. Daily cron job

1. Open **Settings → Cron Jobs**. The job `/api/cron/daily` with schedule
   `0 5 * * *` (05:00 UTC, about 09:00 in the UAE) must be listed and
   enabled.
2. Vercel calls it with `Authorization: Bearer <CRON_SECRET>`
   automatically; nobody else can run it.
3. Each run: sends the admin a digest when access requests are waiting (at
   most once a day), deletes access requests older than 30 days, previous
   template versions past their 30-day revert window, stale codes and audit
   entries older than 400 days, and rebuilds the admin user list if it has
   drifted. It also sends the cheque reminder emails (10, 3 and 1 day
   before the date of each Scheduled cheque record, UAE days; at most 25 a
   run, the rest the next day). A day with no reminder due makes no
   storage write for them.
4. You can run it at once with **Run** next to the job. On Hobby, the run
   time within the hour is not guaranteed.
5. A run that stops early because of the 10-second time limit answers
   `partial: true`; the next day's run continues where it stopped.

---

## 11. Rotating keys and secrets

Rotate a key when you suspect it has leaked, or periodically if you wish.
Every change is made in **Settings → Environment Variables** (Production)
and needs a **redeploy** to take effect. Create new values with the command
in step 4.1.

| Key | How to rotate | Effect |
| --- | --- | --- |
| `DATA_KEY` | 1. Set `DATA_KEY_PREVIOUS` to `<old id>:<old key>`, for example `k1:<old DATA_KEY>`. 2. Set `DATA_KEY` to a new key and `DATA_KEY_ID` to a new id, for example `k2`. 3. Redeploy. 4. Run the re-seal to completion (below). 5. Only then remove `DATA_KEY_PREVIOUS` and redeploy. | Files written from now on use the new key; existing files stay readable with the previous key. While `DATA_KEY_PREVIOUS` is set, the daily job re-seals up to 300 files per run with the new key (files that are never saved again, such as the email index and audit events, included). Only one previous key is supported: never rotate `DATA_KEY` again before the re-seal reports `remaining: 0`. |
| `SESSION_KEY` | Replace and redeploy. | Everyone is signed out (users and admin) and half-finished sign-ins must start again. No data is lost. |
| `OTP_KEY` | Replace and redeploy. | Outstanding email codes stop working (users ask for a new one) and **all admin recovery codes stop working**. Sign in as admin with the authenticator straight away and create new recovery codes in the admin profile. |
| `INDEX_KEY` | **Do not rotate.** | Email addresses are found through file names made with this key. A new key makes every existing account unreachable. Changing it would need a re-indexing tool, which is not part of this version. |
| `PASSWORD_PEPPER` | **Do not rotate.** | Every stored password hash depends on it. A new pepper makes every password, including the admin's, fail. |
| `MAIL_RELAY_SECRET` | 1. Create a new value. 2. In Apps Script, Project Settings → Script Properties, set `RELAY_SECRET` to it. 3. In Vercel set `MAIL_RELAY_SECRET` to the same value and redeploy. | Emails fail between steps 2 and 3, so do both within a few minutes, at a quiet time. |
| `CRON_SECRET` | Replace and redeploy. | Vercel sends the new value automatically. |
| `ADMIN_SETUP_TOKEN` | Should not exist after setup. | See section 14 for re-running setup. |
| `BLOB_READ_WRITE_TOKEN` | Storage tab → the store → Settings: rotate or regenerate the token, then check the variable updated and redeploy. | No data change. |

Store every new value in your password manager and remove the old one only
when it is no longer needed (keep the old `DATA_KEY` while it is set as
`DATA_KEY_PREVIOUS`).

**Re-sealing after a `DATA_KEY` rotation.** While `DATA_KEY_PREVIOUS` is
set, every run of the daily job (`GET /api/cron/daily`) re-seals files
still sealed with the previous key and answers with
`reseal: { keys: { <id>: <files> }, resealed, remaining }`; the function
log has one `cron_reseal` line per key id. You do not have to wait for the
next day: call the job by hand with the cron secret, as in section 10, and
repeat until `remaining` is `0` (each run handles at most 300 files and
stops early when the month's write budget is past 80 %). After a
**suspected leak**, finish the re-seal before removing
`DATA_KEY_PREVIOUS`: until then files sealed with the leaked key can still
be read with it. Then remove `DATA_KEY_PREVIOUS`, redeploy, and delete the
old key from your password manager.

**Preview deployments.** The keys are set for **Production** only. If a
deployment on Vercel finds itself in a preview or development environment
(`VERCEL_ENV` other than `production`), it refuses to start
(`503 not_configured`, with `VERCEL_ENV` named in the log), so a preview
can never run with the production keys against the production store, even
if the variables were set for every environment by mistake. A preview with
its own keys and its own Blob store can be allowed on purpose with
`ALLOW_NON_PRODUCTION=1` set for the Preview environment only.

**Independent secrets.** `MAIL_RELAY_SECRET` and `CRON_SECRET` must not
equal any of the five keys or each other, neither as text nor as the same
32 bytes written in another encoding (base64, base64 without padding,
base64url or hex); the function refuses to start (`503 not_configured`)
and names the variable if they do. Create each of them fresh with the
commands in 4.1 rather than re-encoding a key.

**Support-mode allowance.** The admin's support changes have their own
monthly write share (`LIMITS.adminContentShare`, 40 % of the content share:
560 writes with the default budget), separate from the users' shares and
still inside the overall monthly budget. No environment variable is needed.

**HSTS preload.** Once the final domain is settled, you may add `preload`
to the `Strict-Transport-Security` header in `vercel.json` and submit the
domain at hstspreload.org. Do this only for a domain you will keep on
HTTPS for good: removal from the preload list takes months.

---

## 12. Free-plan limits and what happens when they are reached

| Limit | What you see | What to do |
| --- | --- | --- |
| Blob writes or storage for the month | Saving answers "Saving is paused until next month (free limit reached). Printing still works." Sign-in may also fail if writes are paused. | Wait for the next month or upgrade the Blob plan. The admin meter shows approximate writes this month. |
| Blob write budget near 70 % | Template and photo saving pauses earlier (users and the admin's own **My cheques** templates alike), so sign-in keeps working. | Same as above. |
| Analytics and print counts | Counters are kept in the monthly usage file and written with the meter's own writes; a print report adds at most one write a minute (6 an hour per instance). Above 70 % of the month's writes, reports wait for the next normal write, so analytics never use the budget kept for sign-in. | Nothing. The **Analytics** view shows storage writes and reads against the free limits, with the month's projected writes. |
| Gmail daily quota | Users see that the code could not be sent ("mail unavailable"). Security notices still go out from the reserve. | Wait until the quota resets (rolling 24 hours), or use a Google Workspace account with a higher quota. |
| Function time (10 s) | Rare; the cron job continues the next day. | Nothing. |

---

## 13. Backups

There are no automatic backups in this version.

* To keep a copy, open **Storage → your Blob store → Browser**, select the
  files and download them (or the folders `users`, `emails`, `templates`,
  `photos`, `admin`, `meta`, `activity`, `audit`). Keep the download in a
  safe place.
* Every file is encrypted with `DATA_KEY` and bound to its path, so a backup
  can be read only by this service with the same keys, and only when files
  are restored to the same paths. Keep the keys (section 4) safe as well,
  separately from the backup.
* The content of cheques (dates, names, amounts) is never stored on the
  server, so it is not part of any backup.

---

## 14. Troubleshooting

**Every page or API call says "not configured" (`503 not_configured`).** A
required variable is missing or invalid. Open the project's **Logs** and
look for the `not_configured` entry: it lists the variable names (never the
values). Typical causes: a key that is not exactly 32 bytes in base64, two
keys with the same value, `APP_ORIGIN` with a trailing slash or `http://`, a
variable added to Preview instead of Production, or no redeploy after the
change.

**Sign-in says the code could not be sent (`503 mail_unavailable`).** Check
in order: `MAIL_RELAY_URL` ends in `/exec` and is the current deployment;
`RELAY_SECRET` in Script Properties equals `MAIL_RELAY_SECRET` exactly (no
spaces); `APP_URL` is set; the script was authorised (step 5.7); the daily
quota is not used up (admin usage meter). In Apps Script, **Executions**
shows each call and any error. The Vercel logs show `mail_unavailable` with
a short reason (`network`, `http`, `bad_reply`, `auth`, `quota`, ...).

**A user with their own email sender gets no codes (`503 own_mail_failed`
at sign-in).** Their web app is broken (script deleted, authorisation
revoked, its daily quota used, or the deployment no longer "Anyone"). The
default sender is not used as a fallback. In the admin console open
**Users**, find the user (tagged **Own email**), choose **Email sender** and
**Switch back to the default sender** (needs a fresh authenticator code).
The next code goes through the default sender; the user can set up their
own sender again from the profile. The panel shows the last failure reason
noted (at most once a day); the Vercel logs show `own_mail_failed` with the
same short reason. If the admin's own sender breaks, the daily summary and
workspace reminders stop: switch it back on the admin profile.

**After a deploy, an open page says "This page is out of date. Reload the
page to continue." (`409 reload_required`).** Expected once after deploying
cheque setup (SPEC revision 1.6): a page loaded before the deploy does not
send the `X-Layout: 2` header, so the server refuses to open or save a
template with it (it would print with the old page offset). Reloading the
page fixes it. Pages loaded before the deploy show their generic error
instead; a reload fixes those too. Nothing is stored or lost; existing
templates keep printing on the same spot and are converted only when the
user next saves.

**The admin authenticator code is always refused.** The phone's clock is
probably off. Codes are accepted only within about 30 seconds of the server
time. Set the phone's date and time to automatic, then try a fresh code.
Each code can be used only once.

**Locked out of the admin account.**
* Lost or replaced phone: on `/admin`, after the password, choose **Phone not with you? Use a
  recovery code instead** and enter one of your recovery codes. Then, in the admin
  profile, replace the authenticator and create new recovery codes.
* Forgot the password: on `/admin` choose **Forgot password** and enter the
  admin email, a current authenticator code and one recovery code. You can
  then set a new password.
* Too many wrong attempts: wait for the pause (15 minutes) or lock (until
  the 24-hour window ends) to pass.

**Total loss (no phone, no recovery codes).** The admin account can be
created again; user accounts and templates are not affected.
1. In Vercel, open **Storage → the Blob store → Browser**, find
   `admin/account.enc` and delete it.
2. Create a new `ADMIN_SETUP_TOKEN` (step 4.1), add it (Production) and
   redeploy.
3. Run the first admin setup again (section 8), then delete the token and
   redeploy.

Anyone who can do this already controls your Vercel account, which is why
step 1.5 (strong sign-in on Vercel) matters.

**A user cannot sign in.** In the admin console, check the user's status
(pending, blocked). Paused or locked accounts unlock on their own (15
minutes, or at the end of the 24-hour window). A user who forgot the
password uses **Forgot password** on the sign-in page.

**Saving says "paused until next month".** The free Blob limit was reached;
see section 12.

**Template changes from two devices conflict.** The second save shows a
conflict dialog (keep editing, save as a copy, or load the other version).
This is intended; nothing is overwritten silently.

---

fillmycheque · Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
For collaboration or licensing: info@gawad.dev
