/*
 * fillmycheque - structured logger with an allow-list of fields
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

// Only these fields are ever written. Emails, names, notes, codes, passwords,
// hashes, cookies, tokens, IP addresses, user agents, bodies and cheque
// content are never logged (SPEC section 15).
export const LOG_FIELDS = Object.freeze(['event', 'route', 'method', 'status', 'ms', 'error', 'uid', 'tid', 'path', 'count', 'kid']);
const ALLOWED = new Set(LOG_FIELDS);
const MAX_STRING = 200;

function cleanValue(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    // Strip control characters so a value cannot forge extra log lines.
    return value.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, MAX_STRING);
  }
  return undefined;
}

/**
 * Reduces an error to its class name and stack frames. The message is
 * dropped because it may contain user data.
 * @param {unknown} err
 * @returns {{ name: string, stack: string }}
 */
export function describeError(err) {
  const rawName = err && typeof err === 'object' && typeof err.name === 'string' ? err.name : '';
  const name = rawName.replace(/[^A-Za-z0-9_]/g, '').slice(0, 60) || 'Error';
  const frames = err && typeof err.stack === 'string'
    ? err.stack.split('\n').filter((line) => /^\s+at\s/.test(line)).slice(0, 15).map((line) => line.trim())
    : [];
  return { name, stack: [name, ...frames].join('\n') };
}

/**
 * Creates a logger that writes one JSON line per event.
 * @param {{ write?: (line: string, level: string) => void, silent?: boolean, capture?: boolean }} [options]
 * @returns {{ info: Function, warn: Function, error: Function, lines: string[]|null }}
 */
export function createLogger(options = {}) {
  const lines = options.capture ? [] : null;
  const write = options.write || ((line, level) => {
    if (level === 'error') process.stderr.write(line + '\n');
    else process.stdout.write(line + '\n');
  });

  function emit(level, event, fields, err) {
    const entry = { level, time: new Date().toISOString(), event: cleanValue(String(event)) };
    if (fields && typeof fields === 'object') {
      for (const key of Object.keys(fields)) {
        if (!ALLOWED.has(key) || key === 'event') continue;
        const value = cleanValue(fields[key]);
        if (value !== undefined) entry[key] = value;
      }
    }
    if (err !== undefined) entry.err = describeError(err);
    const line = JSON.stringify(entry);
    if (lines) lines.push(line);
    if (!options.silent) write(line, level);
  }

  return {
    lines,
    /**
     * Logs an informational event.
     * @param {string} event
     * @param {object} [fields]
     */
    info: (event, fields) => emit('info', event, fields),
    /**
     * Logs a warning.
     * @param {string} event
     * @param {object} [fields]
     */
    warn: (event, fields) => emit('warn', event, fields),
    /**
     * Logs an error; an Error object is reduced to its class and stack.
     * @param {string} event
     * @param {object} [fields]
     * @param {unknown} [err]
     */
    error: (event, fields, err) => emit('error', event, fields, err)
  };
}

/** Default process-wide logger. */
export const log = createLogger();
