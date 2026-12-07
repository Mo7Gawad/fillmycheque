/*
 * fillmycheque - minimum response time for answers that must look the same
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { performance } from 'node:perf_hooks';

/** Default floor for neutral answers (request access, failed sign-in). */
export const DEFAULT_AUTH_FLOOR_MS = 400;

/**
 * Starts a timer for a neutral answer.
 * @returns {number} start time (monotonic, ms)
 */
export function startTimer() {
  return performance.now();
}

/**
 * Waits until at least `factor * ctx.authFloorMs` has passed since `started`,
 * so answers that do more work (writes, emails) and answers that do none
 * take about the same time. Uses real time, never the injectable clock.
 * Tests set authFloorMs to 0.
 * @param {{ authFloorMs?: number }} ctx
 * @param {number} started value from startTimer()
 * @param {number} [factor]
 * @returns {Promise<void>}
 */
export async function holdFloor(ctx, started, factor = 1) {
  const floor = (Number.isFinite(ctx.authFloorMs) ? ctx.authFloorMs : DEFAULT_AUTH_FLOOR_MS) * factor;
  const wait = floor - (performance.now() - started);
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
}
