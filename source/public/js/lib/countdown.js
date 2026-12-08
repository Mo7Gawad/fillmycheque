/*
 * fillmycheque - countdown timers and buttons held for a waiting time
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { formatCountdown, formatDuration } from './format.js';
import { t } from './i18n.js';

// Buttons currently held, with the function that releases each.
const held = new WeakMap();

/**
 * Text for a wait shown on a button: "in 14:32" under an hour, otherwise
 * "in 2 h 5 min".
 * @param {number} seconds
 * @returns {string}
 */
export function waitLabel(seconds) {
  return t('fmt.in', { time: seconds >= 3600 ? formatDuration(seconds) : formatCountdown(seconds) });
}

/**
 * Counts down to a deadline. `onTick` runs at once and then every time the
 * whole number of seconds left changes; `onDone` runs once at zero. Uses the
 * clock rather than counting ticks, so a sleeping tab stays correct.
 * @param {number} seconds
 * @param {(left: number) => void} onTick
 * @param {() => void} [onDone]
 * @returns {{ stop: () => void, left: () => number }}
 */
export function startCountdown(seconds, onTick, onDone) {
  const deadline = Date.now() + Math.max(0, Number(seconds) || 0) * 1000;
  const left = () => Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  let last = -1;
  let timer = null;
  const tick = () => {
    const now = left();
    if (now !== last) {
      last = now;
      onTick(now);
    }
    if (now <= 0) {
      stop();
      if (onDone) onDone();
    }
  };
  function stop() {
    if (timer !== null) clearInterval(timer);
    timer = null;
  }
  timer = setInterval(tick, 250);
  tick();
  return { stop, left };
}

/**
 * Disables a button for a number of seconds and shows the wait on it
 * (e.g. "Sign in (in 14:32)"). The original text and state come back at the
 * end or when the returned function is called.
 * @param {HTMLButtonElement} button
 * @param {number} seconds
 * @param {(left: number) => string} [labelFor] text while waiting
 * @returns {() => void} cancels the hold early
 */
export function holdButton(button, seconds, labelFor) {
  releaseButton(button);
  if (!(Number(seconds) > 0)) return () => {};
  const original = button.textContent;
  const format = labelFor || ((left) => t('common.heldButton', { label: original, wait: waitLabel(left) }));
  button.disabled = true;
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    timer.stop();
    button.textContent = original;
    button.disabled = false;
    if (held.get(button) === release) held.delete(button);
  };
  const timer = startCountdown(seconds, (left) => {
    if (left > 0) button.textContent = format(left);
  }, release);
  if (!released) held.set(button, release);
  return release;
}

/**
 * Ends any hold on a button started with holdButton.
 * @param {HTMLButtonElement} button
 */
export function releaseButton(button) {
  const release = button ? held.get(button) : undefined;
  if (release) release();
}

/**
 * Tells whether a button is currently held by holdButton.
 * @param {HTMLButtonElement} button
 * @returns {boolean}
 */
export function isHeld(button) {
  return held.has(button);
}
