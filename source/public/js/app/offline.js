/*
 * fillmycheque - online / offline tracking for the app page
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

/**
 * Tracks whether the server can be reached: the browser's online state plus
 * failed requests (which mark the page offline until the browser reports a
 * connection again or a request succeeds).
 * @param {{ onChange: (offline: boolean) => void, win?: Window }} options
 * @returns {{ isOffline: () => boolean, markOffline: () => void, markOnline: () => void }}
 */
export function createOfflineWatch(options) {
  const win = options.win || window;
  let offline = win.navigator.onLine === false;

  function set(next) {
    if (next === offline) return;
    offline = next;
    options.onChange(offline);
  }

  win.addEventListener('offline', () => set(true));
  win.addEventListener('online', () => set(false));
  if (offline) options.onChange(true);

  return {
    isOffline: () => offline,
    /** Call when a request failed because the network was unreachable. */
    markOffline: () => set(true),
    /** Call when a request reached the server. */
    markOnline: () => set(false)
  };
}
