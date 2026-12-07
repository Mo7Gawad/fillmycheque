/*
 * fillmycheque - best-effort per-IP rate limiter (per function instance)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

export const DEFAULT_IP_LIMITS = Object.freeze({ auth: 20, default: 120 });
const WINDOW_MS = 60_000;
const MAX_KEYS = 5000;

function firstValue(header) {
  return typeof header === 'string' ? header.split(',')[0].trim().slice(0, 64) : '';
}

/**
 * Returns the client IP. Forwarding headers are trusted only on Vercel,
 * whose edge sets them (x-vercel-forwarded-for, then x-real-ip, then
 * x-forwarded-for, all overwritten by the platform). Anywhere else (the dev
 * server, any other host) a client could send them itself, so the socket
 * address is used. IPs are used in memory only and never logged.
 * @param {import('node:http').IncomingMessage} req
 * @param {{ trustProxy?: boolean }} [opts] trustProxy: running on Vercel
 * @returns {string}
 */
export function clientIp(req, opts = {}) {
  if (opts.trustProxy) {
    for (const name of ['x-vercel-forwarded-for', 'x-real-ip', 'x-forwarded-for']) {
      const value = firstValue(req.headers[name]);
      if (value) return value;
    }
  }
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}

/**
 * Creates a sliding-window limiter keyed by IP and group.
 * @param {{ clock: { now(): number }, limits?: Record<string, number>, windowMs?: number, maxKeys?: number }} options
 * @returns {{ check(ip: string, group?: string): { ok: true } | { ok: false, retryAfter: number }, size(): number }}
 */
export function createIpLimiter({ clock, limits = DEFAULT_IP_LIMITS, windowMs = WINDOW_MS, maxKeys = MAX_KEYS }) {
  const hits = new Map();

  function prune(now) {
    for (const [key, list] of hits) {
      if (!list.length || now - list[list.length - 1] >= windowMs) hits.delete(key);
    }
    // Still too many active keys: drop the oldest entries (Map keeps insertion order).
    while (hits.size >= maxKeys) hits.delete(hits.keys().next().value);
  }

  return {
    check(ip, group = 'default') {
      const limit = limits[group] || limits.default;
      const now = clock.now();
      const key = group + '|' + ip;
      let list = hits.get(key);
      if (!list) {
        if (hits.size >= maxKeys) prune(now);
        list = [];
        hits.set(key, list);
      }
      while (list.length && now - list[0] >= windowMs) list.shift();
      if (list.length >= limit) {
        return { ok: false, retryAfter: Math.max(1, Math.ceil((list[0] + windowMs - now) / 1000)) };
      }
      list.push(now);
      return { ok: true };
    },
    size: () => hits.size
  };
}
