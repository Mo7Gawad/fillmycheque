/*
 * fillmycheque - daily job state (meta/cron.enc)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

export const CRON_PATH = 'meta/cron.enc';

function isoOrNull(value) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : null;
}

function cleanState(value) {
  return {
    v: 1,
    lastRunAt: isoOrNull(value && value.lastRunAt),
    lastDigestAt: isoOrNull(value && value.lastDigestAt),
    // Month (yyyy-mm) of the last analytics sweep (SPEC 11, step 'stats').
    statsMonth: value && typeof value.statsMonth === 'string' && /^\d{4}-\d{2}$/.test(value.statsMonth) ? value.statsMonth : null
  };
}

/**
 * Reads the daily job state.
 * @param {{ secureStore: object }} ctx
 * @returns {Promise<{ v: 1, lastRunAt: string|null, lastDigestAt: string|null, statsMonth: string|null }>}
 */
export async function getCronState(ctx) {
  const record = await ctx.secureStore.getJson(CRON_PATH);
  return cleanState(record ? record.value : null);
}

/**
 * Updates the daily job state. Only the given times change; the write is
 * conditional on the version just read, so two runs cannot lose a time.
 * @param {{ secureStore: object }} ctx
 * @param {{ lastRunAt?: string, lastDigestAt?: string, statsMonth?: string }} patch
 * @returns {Promise<void>}
 */
export async function updateCronState(ctx, patch) {
  await ctx.secureStore.updateJson(CRON_PATH, (current) => {
    const state = cleanState(current);
    if (patch.lastRunAt !== undefined) state.lastRunAt = isoOrNull(patch.lastRunAt);
    if (patch.lastDigestAt !== undefined) state.lastDigestAt = isoOrNull(patch.lastDigestAt);
    if (patch.statsMonth !== undefined) state.statsMonth = patch.statsMonth;
    return state;
  });
}

/**
 * Claims today's digest before it is sent: sets lastDigestAt to `nowIso`
 * only when it is not already on the same UTC day. The write is conditional,
 * so of two overlapping runs only one gets the claim.
 * @param {{ secureStore: object }} ctx
 * @param {string} nowIso
 * @returns {Promise<{ claimed: boolean, previous: string|null }>} previous is
 *   the lastDigestAt the claim replaced
 */
export async function claimDigestDay(ctx, nowIso) {
  let previous = null;
  const result = await ctx.secureStore.updateJson(CRON_PATH, (current) => {
    const state = cleanState(current);
    previous = state.lastDigestAt;
    if (previous !== null && previous.slice(0, 10) === nowIso.slice(0, 10)) return undefined;
    state.lastDigestAt = nowIso;
    return state;
  });
  return { claimed: result.changed, previous };
}

/**
 * Gives back a digest claim after the send failed, so the next run tries
 * again. Changes nothing when another run has replaced the claim since.
 * @param {{ secureStore: object }} ctx
 * @param {string} claimedIso the value claimDigestDay wrote
 * @param {string|null} previous the value it replaced
 * @returns {Promise<void>}
 */
export async function releaseDigestDay(ctx, claimedIso, previous) {
  await ctx.secureStore.updateJson(CRON_PATH, (current) => {
    const state = cleanState(current);
    if (state.lastDigestAt !== claimedIso) return undefined;
    state.lastDigestAt = previous;
    return state;
  });
}
