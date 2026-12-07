/*
 * fillmycheque - health check route
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

/**
 * Registers GET /api/health. It reads no data and reveals nothing about the
 * configuration.
 * @param {{ add: Function }} router
 */
export function registerRoutes(router) {
  router.add('GET', '/health', async () => ({ ok: true }));
}
