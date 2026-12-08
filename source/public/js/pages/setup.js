/*
 * fillmycheque - set up your password page (email, code, password)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { initPageLanguage } from '../lib/lang-switch.js';
import { runPasswordFlow } from './password-flow.js';

await initPageLanguage();

runPasswordFlow({
  flow: 'setup',
  startPath: '/api/auth/setup/start',
  verifyPath: '/api/auth/setup/verify',
  completePath: '/api/auth/setup/complete',
  // The emailed code already counted as the second factor: the person is
  // now signed in on this device.
  onDone: () => window.location.assign('/app')
});
