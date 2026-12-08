/*
 * fillmycheque - forgot password page (email, code, new password, done)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { qs } from '../lib/dom.js';
import { initPageLanguage } from '../lib/lang-switch.js';
import { runPasswordFlow } from './password-flow.js';

await initPageLanguage();

runPasswordFlow({
  flow: 'reset',
  startPath: '/api/auth/reset/start',
  verifyPath: '/api/auth/reset/verify',
  completePath: '/api/auth/reset/complete',
  // The server signed this device in and every other device out.
  onDone: () => {
    for (const id of ['#step-email', '#step-code', '#step-password']) qs(id).hidden = true;
    qs('#step-done').hidden = false;
    qs('#done-title').focus();
  }
});
