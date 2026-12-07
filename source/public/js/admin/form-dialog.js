/*
 * fillmycheque - admin pages: modal form dialog (shared implementation in lib/form-dialog.js)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

// The dialog is shared with the user profile page, which must not load
// anything from the admin folder, so it lives in lib/.
export { openFormDialog } from '../lib/form-dialog.js';
