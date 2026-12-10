/*
 * fillmycheque - API paths of the print page: a user's account or the admin's own workspace
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

/** Page path of the admin's own workspace (served with the same page). */
export const WORKSPACE_PAGE = '/admin/workspace';

/**
 * Builds the API paths for a page path. The admin's workspace page uses
 * /api/admin/workspace/*, every other page the user's own routes. `home`
 * is where a signed-out or logged-out page goes.
 * @param {string} pathname location.pathname
 * @returns {{ isWorkspace: boolean, me: string, logout: string, home: string, prints: string,
 *   templates: (id?: string, sub?: string) => string, cheques: (id?: string) => string }}
 */
export function endpointsFor(pathname) {
  const isWorkspace = pathname === WORKSPACE_PAGE;
  const base = isWorkspace ? '/api/admin/workspace/templates' : '/api/templates';
  const records = isWorkspace ? '/api/admin/workspace/cheques' : '/api/cheques';
  return {
    isWorkspace,
    me: isWorkspace ? '/api/admin/workspace/me' : '/api/me',
    logout: isWorkspace ? '/api/admin/logout' : '/api/auth/logout',
    home: isWorkspace ? '/admin' : '/',
    prints: isWorkspace ? '/api/admin/workspace/prints' : '/api/prints',
    templates(id, sub) {
      let out = base;
      if (id) out += '/' + encodeURIComponent(id);
      if (id && sub) out += '/' + sub;
      return out;
    },
    cheques(id) {
      return id ? records + '/' + encodeURIComponent(id) : records;
    }
  };
}

/** The paths of the current page. */
export const paths = endpointsFor(typeof location === 'undefined' ? '/' : location.pathname);

/** True on the admin's own workspace page. */
export const isWorkspace = paths.isWorkspace;
