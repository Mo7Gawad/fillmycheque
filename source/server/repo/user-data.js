/*
 * fillmycheque - removal of everything stored for one user
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import * as activity from './activity.js';
import { anonymiseAccount } from './analytics.js';
import * as chequeDue from './cheque-due.js';
import * as cheques from './cheques.js';
import * as directory from './directory.js';
import * as emailIndex from './email-index.js';
import { otpPath } from './otp.js';
import { deleteAllForUser } from './templates.js';
import { deleteUser, getUser, updateUser } from './users.js';
import { PreconditionFailedError } from '../storage/store.js';

// Extra attempts per step when a request that was already running changed
// the same file in between (each step is safe to repeat).
const STEP_ATTEMPTS = 4;

async function step(fn) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (!(err instanceof PreconditionFailedError) || attempt >= STEP_ATTEMPTS) throw err;
      await new Promise((resolve) => setTimeout(resolve, 20 * attempt + Math.floor(Math.random() * 30)));
    }
  }
}

/**
 * Deletes all data of a user (SPEC S20): templates, kept versions, photos,
 * activity, cheque records and their reminder index entries, email codes,
 * the user record, the email index entry and the directory entry.
 *
 * First every session is ended with a conditional write (new session
 * version, empty list), so no new request of the account gets past the
 * session check. Content goes next and the account last, so a failure
 * part-way leaves an account that can sign in again and retry. A second
 * pass over the content after the record is gone removes anything a request
 * that was already running managed to write; the daily job sweeps whatever
 * is still left without an account. Audit events are the admin's record and
 * are kept. The account's analytics entries are anonymised last (counts and
 * totals stay, the key no longer says whose; SPEC 9.10).
 * @param {{ secureStore: object, config: object, log: object }} ctx
 * @param {{ id: string, email: string }} user
 * @returns {Promise<void>}
 */
export async function deleteUserData(ctx, user) {
  await step(() => updateUser(ctx, user.id, (u) => ({ ...u, sessionVersion: u.sessionVersion + 1, sessions: [] })));
  await step(() => deleteAllForUser(ctx, user.id));
  await step(() => activity.remove(ctx, user.id));
  await step(() => cheques.removeAll(ctx, user.id));
  await ctx.secureStore.delete(otpPath(user.id));
  // Read again just before the record goes: the email may have been changed
  // by the admin since this request started.
  const fresh = await getUser(ctx, user.id);
  const emails = new Set([user.email]);
  if (fresh && fresh.user.email) emails.add(fresh.user.email);
  await deleteUser(ctx, user.id);
  // Each release only removes an entry that still points to this account.
  for (const email of emails) {
    if (email) await step(() => emailIndex.release(ctx, email, user.id));
  }
  await step(() => directory.removeEntry(ctx, user.id));
  // Second pass: writes of requests that were already running.
  await step(() => deleteAllForUser(ctx, user.id));
  await step(() => activity.remove(ctx, user.id));
  await step(() => cheques.removeAll(ctx, user.id));
  try {
    // Reminder index entries of the account (one write, only when it has any).
    await step(() => chequeDue.removeOwner(ctx, user.id));
  } catch (err) {
    // The daily job drops entries whose account is gone.
    ctx.log.warn('cheque_due_remove_failed', { uid: user.id, error: err && err.name ? err.name : 'Error' });
  }
  try {
    await anonymiseAccount(ctx, user.id, (fresh && fresh.user.createdAt) || user.createdAt || null);
  } catch (err) {
    // Best effort: the daily job's monthly sweep anonymises what is left.
    ctx.log.warn('analytics_anonymise_failed', { uid: user.id, error: err && err.name ? err.name : 'Error' });
  }
}
