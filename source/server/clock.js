/*
 * fillmycheque - injectable clock
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

/**
 * Creates a clock. Everything time-dependent reads the time from the clock in
 * its dependencies so tests can control it.
 *
 * - no argument: real time (Date.now)
 * - a function: called for every reading
 * - a number: a fixed time that tests can move with set() and advance()
 *
 * @param {number|(() => number)} [fixedOrFn]
 * @returns {{ now(): number, set(ms: number): void, advance(ms: number): void }}
 */
export function createClock(fixedOrFn) {
  if (typeof fixedOrFn === 'number') {
    let current = fixedOrFn;
    return {
      now: () => current,
      set(ms) {
        current = ms;
      },
      advance(ms) {
        current += ms;
      }
    };
  }
  const fn = typeof fixedOrFn === 'function' ? fixedOrFn : Date.now;
  return {
    now: () => fn(),
    set() {
      throw new Error('This clock cannot be set');
    },
    advance() {
      throw new Error('This clock cannot be moved');
    }
  };
}
