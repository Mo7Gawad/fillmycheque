/*
 * fillmycheque - tests for the profile pages' helpers (no DOM) and static checks of their code
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { RECOVERY_WARN_AT, recoveryCountState, totpSinceText } from '../public/js/admin/profile.js';
import { clearAccountKeys } from '../public/js/app/device-data.js';
import {
  activityParts, canRevertItem, DELETE_WORD, deleteErrorParts, deleteGateOk, newItemIndexes, NOTICE_KEY, passwordErrorParts, PERMISSIONS,
  PHONE_SECTIONS, subViewFor, unreadText
} from '../public/js/app/profile.js';
import { activityTimeLabel, clockTime, passwordChangedText, signinTimeLabel } from '../public/js/lib/profile-common.js';

const PUBLIC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const read = (...parts) => readFileSync(path.join(PUBLIC, ...parts), 'utf8');

// Local times, so the labels do not depend on the machine's time zone.
const NOW = new Date(2026, 11, 7, 14, 40).getTime();
const local = (month, day, hour, minute) => new Date(2026, month, day, hour, minute).toISOString();

function textOf(parts) {
  return parts.map((p) => (typeof p === 'string' ? p : p.strong)).join('');
}

describe('sign-in and activity time labels', () => {
  it('shows "now", "today 08:10", "yesterday" and short dates as the design does', () => {
    assert.equal(signinTimeLabel(local(11, 1, 0, 0), { now: NOW, current: true }), 'now');
    assert.equal(signinTimeLabel(new Date(NOW - 60 * 1000).toISOString(), { now: NOW }), 'now');
    assert.equal(signinTimeLabel(local(11, 7, 8, 10), { now: NOW }), 'today 08:10');
    assert.equal(signinTimeLabel(local(11, 6, 18, 5), { now: NOW }), 'yesterday 18:05');
    assert.equal(signinTimeLabel(local(11, 5, 9, 12), { now: NOW }), '5 Dec');
    assert.equal(signinTimeLabel(local(11, 5, 9, 12), { now: NOW, withTime: true }), '5 Dec 09:12');
    assert.equal(signinTimeLabel(new Date(2025, 10, 30, 9, 0).toISOString(), { now: NOW }), '30 Nov 2025');
    assert.equal(signinTimeLabel('not a date', { now: NOW }), '');
  });

  it('formats activity times as "7 Dec, 14:32" and the password change date', () => {
    assert.equal(activityTimeLabel(local(11, 7, 14, 32), NOW), '7 Dec, 14:32');
    assert.equal(activityTimeLabel(local(11, 3, 10, 2), NOW), '3 Dec, 10:02');
    assert.equal(activityTimeLabel('', NOW), '');
    assert.equal(clockTime(local(0, 2, 7, 5)), '07:05');
    assert.equal(passwordChangedText(local(11, 2, 9, 0), NOW), 'last changed 2 Dec');
    assert.equal(passwordChangedText(null, NOW), '');
  });
});

describe('admin activity wording', () => {
  it('describes each kind of item with the template name and note', () => {
    const added = activityParts({ action: 'support.saved_new', templateName: 'Home – Epson V2', note: 'Amount moved 2 mm left',
      detail: 'Added as a new template from "Home – Epson": Amount X 136.5 → 134.5' });
    assert.equal(textOf(added.parts), 'Added template “Home – Epson V2”');
    assert.equal(added.note, ' · note: “Amount moved 2 mm left”');
    assert.match(added.detail, /^Added as a new template from/);
    assert.deepEqual(added.parts[1], { strong: '“Home – Epson V2”' });

    const changed = activityParts({ action: 'support.overwrote', templateName: 'Office HP', detail: 'Date Y 12 → 13' });
    assert.equal(textOf(changed.parts), 'Changed “Office HP” (Date Y 12 → 13)');
    assert.equal(changed.note, '');

    assert.equal(textOf(activityParts({ action: 'support.viewed_template', templateName: 'Home – Epson' }).parts), 'Viewed template “Home – Epson”');
    assert.equal(textOf(activityParts({ action: 'support.viewed_photo', templateName: 'A' }).parts), 'Viewed the cheque photo of “A”');
    assert.equal(textOf(activityParts({ action: 'support.replaced_photo', templateName: 'A' }).parts), 'Replaced the cheque photo of “A”');
    assert.equal(textOf(activityParts({ action: 'support.started' }).parts), 'Opened your templates to help you');
    assert.equal(textOf(activityParts({ action: 'support.ended' }).parts), 'Finished helping with your templates');
    const reverted = activityParts({ action: 'user.reverted_admin_change', templateName: 'B' });
    assert.equal(textOf(reverted.parts), "You reverted the admin's change to “B”");
    assert.equal(reverted.byUser, true);
    assert.equal(textOf(activityParts({ action: 'support.overwrote', templateName: null }).parts), 'Changed “a template”');
    assert.equal(textOf(activityParts({ action: 'something.else', detail: 'X' }).parts), 'X');
    assert.equal(textOf(activityParts(null).parts), 'Admin action on your account');
  });

  it('never returns HTML: names with markup stay plain text parts', () => {
    const parts = activityParts({ action: 'support.saved_new', templateName: '<img src=x onerror=alert(1)>' }).parts;
    for (const p of parts) assert.ok(typeof p === 'string' || typeof p.strong === 'string');
  });

  it('marks the newest admin items as new, skipping the user\'s own actions', () => {
    const items = [
      { action: 'user.reverted_admin_change' },
      { action: 'support.overwrote' },
      { action: 'support.viewed_template' },
      { action: 'support.started' }
    ];
    assert.deepEqual([...newItemIndexes(items, 2)], [1, 2]);
    assert.deepEqual([...newItemIndexes(items, 0)], []);
    assert.deepEqual([...newItemIndexes(items, 10)], [1, 2, 3]);
    assert.equal(unreadText(2), '2 new');
    assert.equal(unreadText(0), '');
    assert.equal(unreadText(-1), '');
  });

  it('offers Revert only while the template still keeps the previous version', () => {
    const later = new Date(NOW + 86400000).toISOString();
    const earlier = new Date(NOW - 1000).toISOString();
    const item = { revertable: true, templateId: 't_1' };
    assert.equal(canRevertItem(item, [{ id: 't_1', prevUntil: later }], NOW), true);
    assert.equal(canRevertItem(item, [{ id: 't_1', prevUntil: earlier }], NOW), false);
    assert.equal(canRevertItem(item, [{ id: 't_1', prevUntil: null }], NOW), false);
    assert.equal(canRevertItem(item, [{ id: 't_2', prevUntil: later }], NOW), false);
    assert.equal(canRevertItem({ ...item, revertable: false }, [{ id: 't_1', prevUntil: later }], NOW), false);
    assert.equal(canRevertItem({ revertable: true, templateId: null }, [], NOW), false);
  });
});

describe('account deletion gate and device data', () => {
  it('enables "Delete everything" only for exactly DELETE', () => {
    assert.equal(DELETE_WORD, 'DELETE');
    assert.equal(deleteGateOk('DELETE'), true);
    for (const bad of ['', 'DELE', 'delete', 'Delete', ' DELETE', 'DELETE ', 'DELETED', null, undefined, 0]) {
      assert.equal(deleteGateOk(bad), false, String(bad));
    }
  });

  it('removes only the entries of the deleted account from local storage', () => {
    const map = new Map([
      ['fmc.lastInput.v1', '{}'], ['fmc.printToggles.v1', '{}'], ['fmc.customWords.v1', '{}'],
      ['fmc.0123456789abcdef.activeTemplate.v1', 't_1'], ['fmc.0123456789abcdef.draft.t_1', '{}'],
      ['fmc.fedcba9876543210.draft.t_9', '{}'], ['fmc.fedcba9876543210.activeTemplate.v1', 't_9'],
      ['other.app', 'keep'], ['fmcx', 'keep']
    ]);
    const storage = {
      get length() {
        return map.size;
      },
      key: (i) => [...map.keys()][i] ?? null,
      removeItem: (k) => map.delete(k)
    };
    assert.equal(clearAccountKeys(storage, '0123456789abcdef'), 2);
    assert.deepEqual([...map.keys()].sort(), [
      'fmc.fedcba9876543210.activeTemplate.v1', 'fmc.fedcba9876543210.draft.t_9', 'fmc.printToggles.v1', 'fmcx', 'other.app'
    ]);
    // An unknown account removes the cheque details only.
    map.set('fmc.lastInput.v1', '{}');
    assert.equal(clearAccountKeys(storage, 'x'), 0);
    assert.ok(!map.has('fmc.lastInput.v1'));
    assert.ok(map.has('fmc.fedcba9876543210.draft.t_9'));
    assert.equal(NOTICE_KEY, 'fmc.notice');
  });
});

describe('profile settings', () => {
  it('names the phone sub-screens and the two permissions as designed', () => {
    assert.deepEqual([...PHONE_SECTIONS], ['password', 'signins', 'sender', 'activity']);
    assert.equal(subViewFor('activity'), 'activity');
    assert.equal(subViewFor('Password'), 'password');
    assert.equal(subViewFor('templates'), '');
    assert.equal(subViewFor(''), '');
    assert.deepEqual(PERMISSIONS.map((p) => p.key), ['editPositions', 'photo']);
    assert.equal(PERMISSIONS[0].label, 'Admin may edit my positions/sizes');
    assert.equal(PERMISSIONS[1].label, 'Admin may view/replace my cheque photo');
  });

  it('words password change errors for a signed-in account', () => {
    assert.match(textOf(passwordErrorParts({ error: 'bad_password' }).parts), /current password is wrong/);
    // Account deletion: a wrong password says plainly that nothing was deleted.
    assert.match(textOf(deleteErrorParts({ error: 'bad_password' }).parts), /nothing was deleted/);
    assert.equal(deleteErrorParts({ error: 'bad_password' }).kind, 'error');
    assert.match(textOf(deleteErrorParts({ error: 'paused', retryAfter: 900 }).parts), /Try again in 15 minutes/);
    assert.match(textOf(deleteErrorParts({ error: 'invalid_input', field: 'password' }).parts), /password/);
    assert.match(textOf(passwordErrorParts({ error: 'flow_expired' }).parts), /Click Continue to get a new code/);
    assert.match(textOf(passwordErrorParts({ error: 'bad_code', triesLeft: 2 }).parts), /2 tries left/);
    assert.match(textOf(passwordErrorParts({ error: 'paused', retryAfter: 900 }).parts), /Try again in 15 minutes/);
    assert.doesNotMatch(textOf(passwordErrorParts({ error: 'paused', retryAfter: 900 }).parts), /Sign-in/);
  });

  it('warns about recovery codes at three or fewer left', () => {
    assert.equal(RECOVERY_WARN_AT, 3);
    assert.deepEqual(recoveryCountState(9), { left: 9, text: '9 of 10 left', warn: false });
    assert.deepEqual(recoveryCountState(4), { left: 4, text: '4 of 10 left', warn: false });
    assert.deepEqual(recoveryCountState(3), { left: 3, text: '3 of 10 left', warn: true });
    assert.deepEqual(recoveryCountState(0), { left: 0, text: '0 of 10 left', warn: true });
    assert.deepEqual(recoveryCountState(undefined), { left: 0, text: '0 of 10 left', warn: true });
    assert.equal(totpSinceText(local(11, 7, 9, 0), NOW), ' · set up 7 Dec');
    assert.equal(totpSinceText(null, NOW), '');
  });
});

describe('profile page code', () => {
  const files = {
    'js/app/profile.js': read('js', 'app', 'profile.js'),
    'js/admin/profile.js': read('js', 'admin', 'profile.js'),
    'js/admin/recovery-codes.js': read('js', 'admin', 'recovery-codes.js'),
    'js/lib/profile-common.js': read('js', 'lib', 'profile-common.js'),
    'js/lib/form-dialog.js': read('js', 'lib', 'form-dialog.js')
  };

  it('starts with the copyright header and builds DOM safely', () => {
    for (const [name, code] of Object.entries(files)) {
      assert.match(code.slice(0, 300), /fillmycheque - /, name);
      assert.match(code.slice(0, 300), /Copyright \(c\) 2026 Mohamed Abdelgawwad\. All rights reserved\./, name);
      assert.doesNotMatch(code, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\.style\.|setAttribute\('style'|\beval\(/, name);
    }
  });

  it('keeps the user profile away from the admin pages', () => {
    const code = files['js/app/profile.js'];
    assert.doesNotMatch(code, /from '\.\.\/admin\//);
    assert.doesNotMatch(code, /\/admin\b/);
  });

  it('loads the password and code styles on the app page and the profile module on demand', () => {
    const app = read('app.html');
    assert.match(app, /<link rel="stylesheet" href="\/css\/auth\.css">/);
    assert.match(app, /id="profile-root"/);
    assert.match(read('js', 'app', 'main.js'), /import\('\.\/profile\.js'\)/);
    assert.match(read('js', 'admin', 'main.js'), /import\('\.\/profile\.js'\)/);
  });

  it('shares one recovery codes panel between setup and the profile', () => {
    assert.match(read('js', 'pages', 'admin-setup.js'), /createRecoveryCodes/);
    assert.match(files['js/admin/profile.js'], /createRecoveryCodes/);
    assert.match(read('admin-setup.html'), /id="codes-slot"/);
  });
});

describe('profile review fixes', () => {
  const app = read('js', 'app', 'profile.js');
  const admin = read('js', 'admin', 'profile.js');
  const dialog = read('js', 'lib', 'form-dialog.js');
  const common = read('js', 'lib', 'profile-common.js');
  const appCss = read('css', 'app.css');
  const adminCss = read('css', 'admin.css');

  it('clears typed passwords whenever the code dialog ends without a change', () => {
    assert.match(app, /if \(result !== true\) \{\s*\/\/[^\n]*\n\s*current\.reset\(\);\s*next\.reset\(\);\s*confirm\.reset\(\);/);
  });

  it('forgets cheque details on this device when deletion finds the session already ended', () => {
    assert.match(app, /if \(deleted === 'signed_out'\) \{[^}]*forgetChequeDetails\(storageOf\(\)\);/);
  });

  it('refuses a repeated Esc on a dialog that must stay open', () => {
    assert.match(dialog, /event\.key === 'Escape' && refusesCancel\(\)\) \{\s*event\.preventDefault\(\);/);
    assert.match(dialog, /!explicit && result === null && refusesCancel\(\)\) \{\s*dialog\.showModal\(\);/);
  });

  it('reports new recovery codes as ready only once they were confirmed as saved', () => {
    assert.match(admin, /const saved = await showNewCodes\(codes\);\s*if \(saved\) showStatus\(status, 'ok'/);
    assert.match(admin, /The authenticator was not replaced\. /);
  });

  it('keeps keyboard focus on switches and the name Save button while saving', () => {
    assert.doesNotMatch(app, /button\.disabled = true/);
    assert.match(app, /setAttribute\('aria-disabled', 'true'\)/);
    assert.doesNotMatch(common, /button\.disabled = true/);
  });

  it('marks admin activity seen only on purpose or after a dwell', () => {
    assert.match(app, /if \(view\.sub === 'activity'\) \{\s*markSeen\(\);/);
    assert.match(app, /setTimeout\([^]*SEEN_DWELL_MS\)/);
  });

  it('keeps the phone and tablet layout fixes', () => {
    assert.match(appCss, /#pa-signins \.pf-actions \.btn,/);
    assert.doesNotMatch(appCss, /\.pf-swrow__text \{\s*display: none;/);
    assert.match(appCss, /\.pf-activity \.pf-revert \{\s*display: flex;/);
    assert.match(adminCss, /\.pa-count \{\s*white-space: nowrap;/);
    assert.match(adminCss, /@media \(max-width: 820px\) \{\s*\.admin-topbar \.topbar__inner/);
  });

  it('keeps a long template name from widening the app on phones', () => {
    // "Save to <name>" used to push the positions card past a 375 px screen.
    assert.match(appCss, /\.app-grid \{[^}]*grid-template-columns: minmax\(0, 1\.35fr\) minmax\(0, 1fr\);/);
    assert.match(appCss, /\.app-grid \{\s*grid-template-columns: minmax\(0, 1fr\);/);
    assert.match(appCss, /\.posFoot \.btn \{\s*max-width: 100%;\s*white-space: normal;\s*overflow-wrap: anywhere;/);
  });

  it('lets audit action names wrap on phones', () => {
    const phone = adminCss.slice(adminCss.indexOf('@media (max-width: 639.98px)'));
    assert.match(phone, /\.audit-action \{\s*white-space: normal;/);
  });

  it('keeps the banner icon beside its words on phones', () => {
    assert.match(appCss, /\.banners \.banner \.status__text \{\s*flex: 1 1 0;/);
    assert.match(appCss, /\.banners \.banner \.banner__actions \{\s*flex-basis: 100%;/);
  });
});
