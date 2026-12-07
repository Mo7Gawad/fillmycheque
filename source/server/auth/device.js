/*
 * fillmycheque - short device labels for the "recent sign-ins" list
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

function platform(ua) {
  if (/iPhone|iPod/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua)) return 'iPad';
  if (/Android/.test(ua)) return 'Android';
  if (/CrOS/.test(ua)) return 'ChromeOS';
  if (/Windows/.test(ua)) return 'Windows';
  // iPadOS reports itself as a Mac; touch support cannot be seen here.
  if (/Macintosh|Mac OS X/.test(ua)) return 'Mac';
  if (/Linux/.test(ua)) return 'Linux';
  return null;
}

function browser(ua) {
  if (/Edg(e|A|iOS)?\//.test(ua)) return 'Edge';
  if (/OPR\/|Opera/.test(ua)) return 'Opera';
  if (/SamsungBrowser\//.test(ua)) return 'Samsung Internet';
  if (/Firefox\/|FxiOS\//.test(ua)) return 'Firefox';
  if (/Chrome\/|CriOS\/|Chromium\//.test(ua)) return 'Chrome';
  if (/Safari\//.test(ua) && /Version\//.test(ua)) return 'Safari';
  return null;
}

/**
 * Turns a User-Agent header into a short label such as "Windows · Edge" or
 * "iPhone · Safari". Only the label is stored, never the raw header.
 * @param {unknown} userAgent
 * @returns {string}
 */
export function deviceLabel(userAgent) {
  if (typeof userAgent !== 'string' || !userAgent) return 'Unknown device';
  const ua = userAgent.slice(0, 512);
  const os = platform(ua);
  const app = browser(ua);
  if (os && app) return os + ' · ' + app;
  if (os) return os;
  if (app) return app;
  return 'Unknown device';
}
