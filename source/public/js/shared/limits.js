/*
 * fillmycheque - shared limits and timings (used by the browser and the server)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * Every numeric cap and timing in one place, so the pages and the API always
 * agree. Times are in milliseconds unless the name says otherwise.
 */
export const LIMITS = Object.freeze({
  // Accounts and input sizes
  maxPendingRequests: 20,
  defaultMaxUsers: 50,
  maxTemplatesPerUser: 20,
  photoMaxBytes: 409600,
  photoBodyLimit: 600 * 1024,
  jsonBodyLimit: 64 * 1024,
  nameMax: 60,
  templateNameMax: 60,
  requestNoteMax: 140,
  supportNoteMax: 200,
  emailMin: 3,
  emailMax: 254,
  passwordMin: 10,
  passwordMax: 128,
  gmailReserve: 10,
  blobWriteLimit: 2000,

  // Template geometry (mm, pt). Stored positions are measured from the
  // scan's top-left; the editor shows them plus the scan's offset on the
  // 195 x 95 mm cheque (V1 SCAN_DX / SCAN_DY).
  scanDx: 3.45,
  scanDy: 0.15,
  fieldXMin: -20,
  fieldXMax: 215,
  fieldYMin: -20,
  // A 120 mm cheque has lines near 119 mm, stored minus the scan offset.
  fieldYMax: 125,
  ptMin: 6,
  ptMax: 16,
  // A legacy shift of 20 mm becomes 23.05 mm once the old page offset is
  // moved into it (SPEC 6.3.5), so every stored value must still pass.
  nudgeMax: 25,
  // Room each text may use (mm), per template.
  fieldWMin: 5,
  fieldWMax: 210,
  // Cheque size (mm) and placement on A4.
  chequeWMin: 100,
  chequeWMax: 210,
  chequeHMin: 50,
  chequeHMax: 120,
  // Most printers cannot print this close to the paper's edge (mm).
  edgeWarnMm: 5,

  // Email codes
  codeLength: 6,
  codeTtl: 5 * MINUTE,
  codeTtlSeconds: 300,
  codeMaxTries: 5,
  resendWait: MINUTE,
  resendWaitSeconds: 60,
  codesPer15Min: 3,
  codesPerDay: 10,
  // Setup and reset codes can be asked for with only an email address, so
  // they have their own small budget per account and a shared daily cap
  // that keeps most of the mail quota for sign-in codes.
  unauthCodesPerDay: 3,
  unauthCodesGlobalPerDay: 30,

  // Lockout
  lockWindow: 15 * MINUTE,
  lockWindowFails: 5,
  pauseFor: 15 * MINUTE,
  lockDay: DAY,
  lockDayFails: 15,
  lockFor: HOUR,
  lockWarnEvery: DAY,
  lockWriteBudgetShare: 0.8,

  // Sessions and cookies
  userSessionTtl: 7 * DAY,
  flowTtl: 10 * MINUTE,
  adminSessionTtl: 4 * HOUR,
  adminIdleTtl: 30 * MINUTE,
  adminStepTtl: 5 * MINUTE,
  adminSetupStepTtl: 15 * MINUTE,
  adminResetStepTtl: 10 * MINUTE,
  totpPendingTtl: 15 * MINUTE,
  stepUpFreshFor: 10 * MINUTE,
  maxSessions: 10,
  recentSessionsShown: 5,

  // Recovery codes, retention
  recoveryCodeCount: 10,
  activityMax: 100,
  prevKeptFor: 30 * DAY,
  pendingPurgeAfter: 30 * DAY,
  auditKeptFor: 400 * DAY,
  auditPageSize: 20,

  // Per-IP limiter (requests per minute)
  ipAuthPerMinute: 20,
  ipDefaultPerMinute: 120,

  // Template and photo writes: per-user limiter, and the share of the
  // monthly write budget they may use (the rest is kept for sign-in and
  // session writes).
  userWritesPerMinute: 20,
  userWritesPerDay: 300,
  contentWriteBudgetShare: 0.7,
  // One account may use at most the content share divided by this many
  // accounts in a month (storage writes, not requests), so a single
  // account can never pause saving for everyone.
  contentShareAccounts: 5,
  // The admin's support-mode writes have their own monthly share (this part
  // of the content share), separate from the users' shares, so support work
  // never uses up one user's allowance or the other way round.
  adminContentShare: 0.4,
  // The page warns when an account has used this part of its monthly
  // allowance.
  allowanceWarnAt: 0.8,
  // Signed-in reads per account (per instance).
  userReadsPerMinute: 60,
  userReadsPerDay: 3000,

  // Analytics (SPEC 9.9, 9.10). Monthly free storage reads, for the meter.
  blobReadLimit: 10000,
  // Print reports: most prints in one report entry, reports per account,
  // and the most prints one account adds to the counts in a UTC day.
  printReportMax: 20,
  printReportDays: 7,
  printReportsPerHour: 6,
  printReportsPerDay: 10,
  printsCountedPerDay: 50,
  // A report is flushed to storage at once only this long after the
  // instance's last flush, at most this many times an hour, and at most
  // printInstantFlushesPerDay times a UTC day per account (each one is
  // charged to the account's monthly write allowance). Other reports wait
  // for the next normal flush.
  printFlushGap: MINUTE,
  printFlushesPerHour: 6,
  printInstantFlushesPerDay: 2,
  // The analytics page reads at most this many monthly files.
  analyticsMaxMonths: 36,
  // Users without a sign-in for this many days are listed as inactive.
  inactiveDays: 30,

  // Cheque records (SPEC 9.11) and their reminder emails (SPEC 11).
  // Records per account (one file), and how many may be Scheduled at once.
  chequeRecordsMax: 300,
  chequeScheduledMax: 100,
  // Same as the beneficiary input and the amount-in-words field.
  beneficiaryMax: 200,
  chequeWordsMax: 300,
  // Optional cheque number (letters, digits and dashes) and note.
  chequeNoMax: 20,
  chequeNoteMax: 140,
  // Reminder emails go this many days before the cheque date (UAE days).
  reminderStages: Object.freeze([10, 3, 1]),
  // Emails per daily run for every sender together; the rest waits.
  remindersPerRun: 25,
  // Parallel sends per batch, the relay timeout of one send, and no new
  // batch once the run has used this much time.
  reminderBatch: 5,
  reminderSendTimeoutMs: 4000,
  reminderStepBudgetMs: 5000,
  // UAE time is UTC+4 all year (no daylight saving).
  uaeOffsetMs: 4 * HOUR,

  // The user's own email sender (SPEC 9.12): a test code lasts this long,
  // allows this many tries, and at most this many are sent a day. The web
  // app URL is at most senderUrlMax characters. A failure of the own sender
  // is noted on the account at most once per senderFailNoteEvery.
  senderTestTtl: 10 * MINUTE,
  senderTestTtlSeconds: 600,
  senderTestTries: 5,
  senderTestsPerDay: 5,
  senderUrlMax: 300,
  senderFailNoteEvery: DAY,
  // Set-up steps per account (per instance): per hour and per day.
  senderStepsPerHour: 10,
  senderStepsPerDay: 30
});
