# fillmycheque - Build Plan

Version 1.0 - 7 December 2026

This plan breaks the build described in [SPEC.md](SPEC.md) into modules that
are built one at a time in the same folder. Each module ends with passing
tests, a review (security, UI and UX where relevant) and fixes before the next
module starts. A security assessment (vulnerability scan and penetration test)
and remediation follow the last module, then the production deployment.

## 1. Ground rules for every module

* Work only inside `source/` (plus `README.md` and `LICENSE` at the repository
  root in the documentation module). Never touch V1 (`cheque-printer.html`),
  the original scans or PDFs.
* Every source file starts with the standard header:

  ```js
  /*
   * fillmycheque - <file purpose>
   * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
   */
  ```

  (HTML: `<!-- ... -->`, CSS: `/* ... */`, Apps Script: `/* ... */`.)
* JSDoc on every exported function; short comments that explain why, not
  what. ES modules, `const`/`let`, semicolons, two-space indentation, single
  quotes in JS.
* No secrets in code, tests or docs. Tests use fixed fake keys built in the
  test helpers. Never create files named `.env`, `config.json`,
  `secrets.*` or `credentials.*`.
* No new runtime dependencies. Dev tooling uses only Node built-ins.
* `npm test` and `npm run check` must pass at the end of each module.

## 2. Modules and order

| # | Module | Depends on | UI |
| --- | --- | --- | --- |
| 1 | Foundation: package, vercel.json, router, config, crypto, storage, sessions, guards, rate limits, mail client, logging, dev server, test harness | - | no |
| 2 | User authentication API and current-user API | 1 | no |
| 3 | Admin authentication API (setup, TOTP, recovery codes, step-up, profile) | 1 | no |
| 4 | Templates and photos API, activity, revert, account deletion | 1, 2 | no |
| 5 | Admin console API: users, approvals, invites, block/remove, change email, usage, support mode, audit | 1-4 | no |
| 6 | Apps Script mail relay and daily cron (digest, purges, reconcile) | 1-5 | no |
| 7 | Front-end foundation and user auth pages (sign in, request access, set up, reset) | 2 | yes |
| 8 | Main app (port of V1, templates, device photos, opt-in upload, banners, conflicts) | 4, 7 | yes |
| 9 | Admin pages (sign-in, setup with QR, users, support mode, audit, step-up) | 3, 5, 7 | yes |
| 10 | Profile pages (user and admin) | 2, 3, 8, 9 | yes |
| 11 | Documentation (README, LICENSE, DEPLOYMENT, SECURITY) | all | no |
| 12 | Admin workspace ("My cheques"): the admin's own templates and photos on the print page under the admin sign-in (SPEC 9.8) | 4, 8, 9 | yes |
| 13 | Analytics: print reports from the print page, counters in the monthly usage files, anonymising on removal, the monthly sweep and the console's Analytics view with accessible SVG charts (SPEC 9.9, 9.10) | 5, 6, 8, 9, 12 | yes |

## 3. Review gates

After each module:

1. **Security review**: checks the module against SPEC section 14, looks for
   injection, authorisation gaps, information leaks, unsafe logging, missing
   validation, timing differences and quota abuse.
2. **UI review** (UI modules): faithful to the design mockups and the V1
   visual language; responsive at 375 px, 768 px and 1280 px; screenshots with
   headless Chrome.
3. **UX review** (UI modules): flows, wording, error and empty states,
   accessibility (labels, focus, contrast, screen-reader announcements, 44 px
   targets).
4. Findings are fixed and re-tested before the next module.

## 4. Final stages

1. **Vulnerability assessment and penetration test** of the complete service
   running locally (dev server with the file store): OWASP ASVS level 2 style
   checks, authentication and session attacks, access control between users,
   CSRF, XSS, header review, rate-limit and quota abuse, relay signing, cron
   protection, dependency review (`npm audit`).
2. **Remediation** of every finding, with tests.
3. **Deployment** to Vercel following `docs/DEPLOYMENT.md`: Blob store
   (private), environment variables (Production only), Apps Script relay,
   Firewall rule (mandatory before go-live), admin first setup, then removal
   of `ADMIN_SETUP_TOKEN`.

## 5. Definition of done

* All SPEC routes implemented with tests for success and failure paths.
* Printing matches V1 to 0.01 mm for the same inputs.
* No inline script or style; CSP produces no violations in Chrome.
* `npm test` passes; `npm audit --omit=dev` shows no high or critical issues.
* No secrets, personal data or original cheque scans anywhere in `source/`.
* Documentation lets a developer deploy from scratch without help.

---

fillmycheque · Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
For collaboration or licensing: info@gawad.dev
