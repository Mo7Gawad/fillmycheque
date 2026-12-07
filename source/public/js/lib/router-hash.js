/*
 * fillmycheque - tiny hash-based view switcher (#templates, #profile, ...)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

/**
 * Reads the view name from a hash such as "#profile" or "#support/u_123".
 * @param {string} hash
 * @returns {{ name: string, param: string }}
 */
export function parseHash(hash) {
  const text = String(hash || '').replace(/^#\/?/, '');
  const slash = text.indexOf('/');
  const name = (slash === -1 ? text : text.slice(0, slash)).toLowerCase();
  let param = '';
  if (slash !== -1) {
    // A malformed escape (e.g. "%E0%A4%A") must not break view switching.
    try {
      param = decodeURIComponent(text.slice(slash + 1));
    } catch {
      param = '';
    }
  }
  return { name, param };
}

/**
 * Shows one view element at a time based on location.hash. Unknown or empty
 * hashes show the default view. `onChange` runs after each switch.
 * @param {{ views: Record<string, HTMLElement>, defaultView: string, onChange?: (name: string, param: string) => void,
 *   win?: Window }} options
 * @returns {{ current: () => string, go: (name: string, param?: string) => void, refresh: () => void, destroy: () => void }}
 */
export function createHashRouter(options) {
  const win = options.win || window;
  const { views, defaultView } = options;
  let currentName = '';

  function refresh() {
    const { name, param } = parseHash(win.location.hash);
    const target = Object.prototype.hasOwnProperty.call(views, name) ? name : defaultView;
    currentName = target;
    for (const [key, el] of Object.entries(views)) el.hidden = key !== target;
    if (options.onChange) options.onChange(target, target === name ? param : '');
  }

  win.addEventListener('hashchange', refresh);
  refresh();

  return {
    current: () => currentName,
    go(name, param) {
      const next = '#' + name + (param ? '/' + encodeURIComponent(param) : '');
      if (win.location.hash === next) refresh();
      else win.location.hash = next;
    },
    refresh,
    destroy() {
      win.removeEventListener('hashchange', refresh);
    }
  };
}
