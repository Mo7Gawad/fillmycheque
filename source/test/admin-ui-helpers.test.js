/*
 * fillmycheque - tests for the admin pages' helpers (no DOM) and static checks of the admin pages
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ACTION_LABELS, actionLabel, auditQuery, DAY_CHOICES, detailText, formatTime } from '../public/js/admin/audit.js';
import {
  formatRecoveryTyping, groupKey, normaliseRecoveryInput, RECOVERY_ALPHABET, recoveryFileText, recoveryLeftText
} from '../public/js/admin/codes.js';
import { adminErrorText, describeAdminError } from '../public/js/admin/messages.js';
import { formatCount, meterModels, meterState, meterValueText, WARN_AT } from '../public/js/admin/meters.js';
import { sessionLeftText } from '../public/js/admin/state.js';
import { STEP_UP_VERBS, stepUpText } from '../public/js/admin/stepup.js';
import {
  adminBadge, chequeLabel, chequeRangeText, chequeSizeFromCm, nextVersionName, noteCounter, readyText, saveLabel, supportEdits, supportModel, withBank
} from '../public/js/admin/support.js';
import { localDetail } from '../public/js/lib/detail-text.js';
import { useLang } from '../public/js/lib/i18n.js';
import { STANDARD_CHEQUE, enbdFields } from '../public/js/shared/cheque-geometry.js';
import { dayLabel, permsText, tabLabel, unblockedText } from '../public/js/admin/users.js';
import { qrMatrix } from '../public/js/lib/qr.js';
import { ACTION_CODES } from '../server/repo/audit.js';
import { newRecoveryCodes, normaliseRecoveryCode, RECOVERY_ALPHABET as SERVER_ALPHABET } from '../server/crypto/codes.js';
import { formatManualKey, generateSecret, otpauthUri } from '../server/crypto/totp.js';
import { nextVersionName as serverNextVersionName, supportDetail } from '../server/routes/admin-support.js';
import { describeChanges } from '../server/repo/templates.js';

const PUBLIC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');

describe('recovery codes and keys', () => {
  it('uses the same alphabet and normalisation as the server', () => {
    assert.equal(RECOVERY_ALPHABET, SERVER_ALPHABET);
    for (const code of newRecoveryCodes(10)) {
      for (const typed of [code, code.toLowerCase(), code.replace('-', ''), ' ' + code.slice(0, 4) + ' ' + code.slice(5) + ' ']) {
        assert.equal(normaliseRecoveryInput(typed), normaliseRecoveryCode(typed), typed);
        assert.equal(normaliseRecoveryInput(typed), code);
      }
    }
    for (const bad of ['', 'ABCD', 'ABCD-EFG', 'ABCD-EFGHJ', 'ABCD-EFG0', 'ABCI-EFGH', '1234-5678']) {
      assert.equal(normaliseRecoveryInput(bad), normaliseRecoveryCode(bad), bad);
    }
    assert.equal(normaliseRecoveryInput('abcd-efgh'), 'ABCD-EFGH');
    assert.equal(normaliseRecoveryInput('ABCD-EFG1'), null);
  });

  it('tidies a recovery code while it is typed', () => {
    assert.equal(formatRecoveryTyping('k7qp'), 'K7QP');
    assert.equal(formatRecoveryTyping('k7qp2'), 'K7QP-2');
    assert.equal(formatRecoveryTyping('K7QP-29XM'), 'K7QP-29XM');
    assert.equal(formatRecoveryTyping('k7 qp 29 xm extra'), 'K7QP-29XM');
    assert.equal(formatRecoveryTyping('--'), '');
  });

  it('groups the authenticator key by four like the server', () => {
    assert.equal(groupKey('ABCDEFGHIJKLMNOP'), 'ABCD EFGH IJKL MNOP');
    assert.equal(groupKey('abcdefghij'), 'ABCD EFGH IJ');
    const secret = generateSecret();
    assert.equal(groupKey(secret), formatManualKey(secret));
  });

  it('writes the download file with every code and no other secret', () => {
    const codes = newRecoveryCodes(10);
    const text = recoveryFileText(codes, new Date('2026-12-07T10:00:00Z'));
    assert.match(text, /^fillmycheque - admin recovery codes\r\nCreated 2026-12-07\r\n/);
    for (const c of codes) assert.ok(text.includes(c));
    assert.ok(text.includes('10. ' + codes[9]));
  });

  it('tells how many recovery codes are left', () => {
    assert.equal(recoveryLeftText(9), 'Recovery code used. You have 9 of 10 left.');
    assert.match(recoveryLeftText(2), /2 of 10 left\. Generate new codes/);
  });
});

describe('admin messages', () => {
  it('never mentions email codes or warning emails for authenticator errors', () => {
    const cases = [
      { error: 'bad_code' }, { error: 'bad_code', triesLeft: 3 }, { error: 'paused', retryAfter: 900 },
      { error: 'locked', retryAfter: 3600 }, { error: 'flow_expired' }, { error: 'stepup_required' }, { error: 'signed_out' },
      { error: 'invalid_input', field: 'code' }, { error: 'invalid_input', field: 'recoveryCode' }
    ];
    for (const ctx of [{}, { flow: 'signin' }, { flow: 'setup' }, { flow: 'forgot' }, { flow: 'stepup' }]) {
      for (const err of cases) assert.doesNotMatch(adminErrorText(err, ctx), /e-?mail/i, JSON.stringify([err, ctx]));
    }
  });

  it('uses the design wording for wrong codes and locks', () => {
    assert.equal(adminErrorText({ error: 'bad_code', triesLeft: 3 }),
      "That code didn't work. 3 tries left before a 15-minute lock. Tip: check the phone's clock is set automatically.");
    assert.equal(adminErrorText({ error: 'bad_code', triesLeft: 1 }).includes('1 try left'), true);
    assert.equal(adminErrorText({ error: 'bad_code' }, { flow: 'setup' }),
      "That code didn't work. Check the phone's time is set automatically.");
    assert.equal(adminErrorText({ error: 'paused', retryAfter: 900 }), 'Too many wrong attempts. Sign-in is paused for 15 minutes.');
    assert.match(adminErrorText({ error: 'locked', retryAfter: 3600 }), /^Sign-in is locked for 1 h/);
    assert.equal(adminErrorText('bad_credentials'), 'Email or password is wrong.');
    assert.match(adminErrorText('bad_credentials', { flow: 'setup' }), /setup token/);
    assert.equal(describeAdminError('bad_code').kind, 'error');
    assert.equal(describeAdminError('stepup_cancelled').kind, 'info');
  });

  it('words the console errors and falls back to the shared wording', () => {
    for (const code of ['confirm_mismatch', 'email_taken', 'user_limit', 'invalid_state', 'conflict', 'edit_not_allowed',
      'photo_not_allowed', 'photo_not_online', 'support_not_started', 'confirm_required', 'template_limit', 'too_large', 'invalid_photo']) {
      const text = adminErrorText(code);
      assert.ok(text.length > 10, code);
      assert.doesNotMatch(text, /Something went wrong/, code);
    }
    assert.match(adminErrorText('offline'), /offline/);
    assert.match(adminErrorText('totally_unknown'), /Something went wrong/);
  });
});

describe('step-up', () => {
  it('says why a fresh code is needed and how old the last one is', () => {
    assert.equal(stepUpText('approve', 23), 'Approving needs a fresh code from Microsoft Authenticator (last one was 23 min ago).');
    assert.equal(stepUpText('support', null), 'Opening support mode needs a fresh code from Microsoft Authenticator.');
    assert.match(stepUpText('block', 0), /less than a minute ago/);
    for (const key of ['approve', 'invite', 'block', 'unblock', 'remove', 'email', 'support']) assert.ok(STEP_UP_VERBS[key], key);
  });

  it('shows the session time left like the design', () => {
    assert.equal(sessionLeftText((3 * 60 + 12) * 60000 + 5000), '3 h 12 min');
    assert.equal(sessionLeftText(3 * 3600000), '3 h');
    assert.equal(sessionLeftText(8 * 60000), '8 min');
    assert.equal(sessionLeftText(20000), 'under a minute');
    assert.equal(sessionLeftText(-5), 'under a minute');
  });
});

describe('usage meters', () => {
  it('turns amber at 80 % and marks the limit', () => {
    assert.equal(WARN_AT, 0.8);
    assert.deepEqual(meterState(37, 100), { level: 'ok', ratio: 0.37 });
    assert.equal(meterState(79, 100).level, 'ok');
    assert.equal(meterState(80, 100).level, 'warn');
    assert.equal(meterState(1600, 2000).level, 'warn');
    assert.equal(meterState(2000, 2000).level, 'full');
    assert.equal(meterState(2400, 2000).ratio, 1);
    assert.equal(meterState(null, 100).level, 'unknown');
  });

  it('shows exact numbers and what happens at the limit', () => {
    assert.equal(formatCount(2000), '2,000');
    assert.equal(formatCount(412), '412');
    assert.equal(formatCount(1234567), '1,234,567');
    const [emails, writes] = meterModels({ emailsToday: 37, emailLimit: 100, blobWritesApprox: 412, blobWriteLimit: 2000 });
    assert.equal(emails.label, 'Emails today');
    assert.equal(emails.value, '37 / 100');
    assert.match(emails.note, /At 100, emails stop until tomorrow/);
    assert.equal(writes.label, 'Blob writes this month');
    assert.equal(writes.value, '412 / 2,000 (approx.)');
    assert.match(writes.note, /At 2,000, saving pauses until next month \(no bill\)/);
    const unknown = meterModels({ emailsToday: null, emailLimit: 100, blobWritesApprox: 1700, blobWriteLimit: 2000 });
    assert.equal(unknown[0].level, 'unknown');
    assert.equal(unknown[1].level, 'warn');
  });

  it('says in words when a limit is reached', () => {
    const full = meterValueText({ level: 'full', value: '2,000 / 2,000' });
    assert.equal(full.filter((p) => typeof p === 'string').join(''), '2,000 / 2,000 · Limit reached');
    assert.notDeepEqual(full[0], meterValueText({ level: 'warn', value: 'x' })[0]);
    assert.deepEqual(meterValueText({ level: 'ok', value: '1 / 2' }), ['1 / 2']);
  });
});

describe('users table helpers', () => {
  it('labels days, permissions and tabs', () => {
    const now = new Date(2026, 11, 7, 15, 0).getTime();
    assert.equal(dayLabel(new Date(2026, 11, 7, 9, 0).toISOString(), now), 'Today');
    assert.equal(dayLabel(new Date(2026, 11, 6, 23, 0).toISOString(), now), 'Yesterday');
    assert.equal(dayLabel(new Date(2026, 11, 2, 9, 0).toISOString(), now), '2 Dec');
    assert.equal(dayLabel(new Date(2025, 11, 2, 9, 0).toISOString(), now), '2 Dec 2025');
    assert.equal(dayLabel(null, now), '—');
    assert.equal(dayLabel('not a date', now), '—');
    assert.deepEqual([permsText({ editPositions: true, photo: false }).edit, permsText({ editPositions: true, photo: false }).photo],
      ['✓ edit', '✕ photo']);
    assert.equal(permsText({ editPositions: false, photo: true }).edit, '✕ edit');
    assert.equal(permsText({ editPositions: false, photo: true }).photo, '✓ photo');
    assert.equal(tabLabel('pending', 2), 'Pending (2)');
    assert.equal(tabLabel('blocked', undefined), 'Blocked (–)');
  });

  it('says where an unblocked user went', () => {
    assert.match(unblockedText('a@example.net', 'pending').at(-1), /back in Pending/);
    assert.match(unblockedText('a@example.net', 'active').at(-1), /can sign in again/);
    assert.deepEqual(unblockedText('a@example.net', 'active')[1], { strong: 'a@example.net' });
  });
});

describe('support mode helpers', () => {
  it('predicts the new version name exactly like the server', () => {
    const items = [{ name: 'Home – Epson' }, { name: 'Office HP' }, { name: 'Office HP V2' }, { name: 'X V3' }];
    for (const name of ['Home – Epson', 'Office HP', 'Office HP V2', 'X V2', 'A'.repeat(60), 'Name V9999']) {
      assert.equal(nextVersionName(name, items), serverNextVersionName(name, items), name);
    }
    assert.equal(nextVersionName('Home – Epson', items), 'Home – Epson V2');
    assert.equal(nextVersionName('Office HP', items), 'Office HP V3');
  });

  it('switches the save button text, badges and the note counter', () => {
    assert.equal(saveLabel('new'), 'Save as new version');
    assert.equal(saveLabel('overwrite'), 'Overwrite template');
    assert.equal(adminBadge({ origin: { kind: 'added' } }), 'Added by admin');
    assert.equal(adminBadge({ origin: { kind: 'edited' } }), 'Edited by admin');
    assert.equal(adminBadge({ origin: null }), '');
    assert.equal(noteCounter('Amount moved 2 mm left'), '22 / 200');
    assert.equal(noteCounter(''), '0 / 200');
  });
});

describe('audit log helpers', () => {
  it('labels every audit action the server records', () => {
    for (const action of Object.keys(ACTION_CODES)) {
      assert.ok(Object.prototype.hasOwnProperty.call(ACTION_LABELS, action), action);
    }
    assert.equal(actionLabel('support.saved_new').text, '● Support Saved new version');
    assert.equal(actionLabel('user.approved').text, '✓ Approved user');
    assert.equal(actionLabel('user.blocked').text, '✕ Blocked user');
    assert.equal(actionLabel('admin.signin').text, '→ Admin sign-in');
    assert.equal(actionLabel('support.viewed_template').kind, 'support');
    assert.equal(actionLabel('made.up').text, '• made.up');
  });

  it('formats times, details and the query', () => {
    const at = new Date(2026, 11, 7, 14, 32).toISOString();
    assert.equal(formatTime(at, new Date(2026, 11, 8)), '7 Dec 14:32');
    assert.equal(detailText({ detail: 'Amount X 136.5 → 134.5', note: 'Amount moved 2 mm left' }),
      'Amount X 136.5 → 134.5 · note “Amount moved 2 mm left”');
    assert.equal(detailText({ detail: null, note: null }), '—');
    assert.deepEqual(DAY_CHOICES, [7, 30, 90, 365]);
    assert.equal(auditQuery({}), '/api/admin/audit?days=30');
    assert.equal(auditQuery({ user: 'u1', action: 'user.approved', days: 7, cursor: 'c 1' }),
      '/api/admin/audit?user=u1&action=user.approved&days=7&cursor=c+1');
  });
});

describe('QR encoder', () => {
  function finderAt(m, r, c) {
    for (let i = 0; i < 7; i++) {
      for (let j = 0; j < 7; j++) {
        const ring = i === 0 || i === 6 || j === 0 || j === 6;
        const core = i >= 2 && i <= 4 && j >= 2 && j <= 4;
        if (m[r + i][c + j] !== (ring || core)) return false;
      }
    }
    return true;
  }

  it('builds a valid symbol for the authenticator URI', () => {
    const m = qrMatrix(otpauthUri(generateSecret()));
    const size = m.length;
    assert.ok(m.every((row) => row.length === size));
    assert.equal((size - 17) % 4, 0, 'size is 17 + 4 * version');
    assert.ok(size >= 21 && size <= 57, 'version 1-10');
    assert.ok(finderAt(m, 0, 0) && finderAt(m, 0, size - 7) && finderAt(m, size - 7, 0), 'finder patterns');
    for (let i = 8; i < size - 8; i++) {
      assert.equal(m[6][i], i % 2 === 0, 'horizontal timing');
      assert.equal(m[i][6], i % 2 === 0, 'vertical timing');
    }
    assert.equal(m[size - 8][8], true, 'dark module');
  });

  it('writes version 1 with level M format information in both places', () => {
    const m = qrMatrix('fillmycheque');
    assert.equal(m.length, 21);
    const rows = m.map((r) => r.map((d) => (d ? '1' : '0')).join(''));
    assert.deepEqual(rows, qrMatrix('fillmycheque').map((r) => r.map((d) => (d ? '1' : '0')).join('')), 'deterministic');
    // Format information (level M) is copied in both places.
    const formatA = [0, 1, 2, 3, 4, 5, 7, 8].map((c) => m[8][c]).concat([7, 5, 4, 3, 2, 1, 0].map((r) => m[r][8]));
    const formatB = [20, 19, 18, 17, 16, 15, 14].map((r) => m[r][8]).concat([13, 14, 15, 16, 17, 18, 19, 20].map((c) => m[8][c]));
    assert.deepEqual(formatA, formatB);
    // Level M is 00 in the first two format bits after the mask 101010000010010.
    const bits = formatA.map((b) => (b ? 1 : 0));
    const mask = [1, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0];
    const word = bits.map((b, i) => b ^ mask[i]);
    assert.deepEqual(word.slice(0, 2), [0, 0]);
    // The 15-bit word is a valid BCH(15,5) code word (generator 0x537).
    let rem = parseInt(word.join(''), 2);
    for (let bit = 14; bit >= 10; bit--) if (rem & (1 << bit)) rem ^= 0x537 << (bit - 10);
    assert.equal(rem, 0);
  });
});

describe('admin pages', () => {
  const pages = ['admin.html', 'admin-setup.html'].map((name) => [name, readFileSync(path.join(PUBLIC, name), 'utf8')]);

  it('declare language, viewport, title, icon, styles and one module script', () => {
    for (const [name, html] of pages) {
      assert.match(html, /^<!DOCTYPE html>/, name);
      assert.match(html, /<html lang="en">/, name);
      assert.match(html, /<meta name="viewport"/, name);
      assert.match(html, /<title data-i18n="title\.[a-zA-Z]+">[^<]+fillmycheque<\/title>/, name);
      assert.match(html, /<link rel="stylesheet" href="\/css\/admin\.css">/, name);
      assert.equal([...html.matchAll(/<script\b/g)].length, 1, name);
      assert.match(html, /<script type="module" src="\/js\/(admin|pages)\/[a-z-]+\.js"><\/script>/, name);
      assert.doesNotMatch(html, /https?:\/\/(?!www\.w3\.org)/, name + ': no external resources');
    }
  });

  it('label every input and never ask for an email code', () => {
    for (const [name, html] of pages) {
      for (const m of html.matchAll(/<(input|textarea|select)\b([^>]*)>/gi)) {
        const id = /\sid="([^"]+)"/.exec(m[2]);
        assert.ok(id, name + ': control without id');
        assert.match(html, new RegExp('<label[^>]*for="' + id[1] + '"'), name + ': no label for ' + id[1]);
      }
      assert.doesNotMatch(html, /code (from|in) (the|your) email|emailed (you )?a/i, name);
    }
  });

  it('use the product name and the copyright header', () => {
    for (const [name, html] of pages) {
      assert.match(html.slice(0, 400), /fillmycheque - /, name);
      assert.match(html.slice(0, 400), /Copyright \(c\) 2026 Mohamed Abdelgawwad\. All rights reserved\./, name);
      assert.doesNotMatch(html, /Cheque Printer/, name);
    }
    const css = readFileSync(path.join(PUBLIC, 'css', 'admin.css'), 'utf8');
    assert.match(css.slice(0, 300), /Copyright \(c\) 2026 Mohamed Abdelgawwad/);
  });

  it('vendor the QR encoder with its MIT licence and no network or HTML injection', () => {
    const code = readFileSync(path.join(PUBLIC, 'vendor', 'qrcode.js'), 'utf8');
    assert.match(code.slice(0, 2000), /MIT License/);
    assert.match(code.slice(0, 2000), /Copyright \(c\) 2009 Kazuhiko Arase/);
    assert.doesNotMatch(code, /\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML|document\.write|\beval\(|new Function\(|fetch\(|XMLHttpRequest/);
  });

  it('keep the vendored QR encoder byte for byte as the recorded upstream file', () => {
    const code = readFileSync(path.join(PUBLIC, 'vendor', 'qrcode.js'), 'utf8');
    const recorded = /SHA-256 of package\/dist\/qrcode\.mjs[\s\S]*?\* {3}([0-9a-f]{64})\n/.exec(code);
    assert.ok(recorded, 'header records the upstream SHA-256');
    const end = code.indexOf('*/\n\n');
    assert.ok(end > 0);
    const upstream = code.slice(end + 4);
    assert.equal(createHash('sha256').update(upstream, 'utf8').digest('hex'), recorded[1]);
  });

  it('show the copyright footer on the sign-in screens too', () => {
    const html = pages.find(([name]) => name === 'admin.html')[1];
    assert.match(html, /<\/main>\s*<footer class="auth-footer" id="signin-footer"[^>]*>© 2026 Mohamed Abdelgawwad/);
  });
});

describe('support mode: cheque block helpers', () => {
  after(() => useLang('en'));
  const layout = () => ({ fields: enbdFields(), nudge: { x: 0, y: 0 }, cheque: { ...STANDARD_CHEQUE } });
  const OTHER = { bank: 'other', w: 180, h: 85, place: 'right' };

  it('Emirates NBD fills its size and keeps the placement; Other bank keeps the size', () => {
    assert.deepEqual(withBank(OTHER, 'enbd'), { bank: 'enbd', w: 195, h: 95, place: 'right' });
    assert.deepEqual(withBank({ ...STANDARD_CHEQUE, place: 'left' }, 'other'), { bank: 'other', w: 195, h: 95, place: 'left' });
  });

  it('reads the cheque size in cm within the limits (Arabic digits too)', () => {
    assert.equal(chequeSizeFromCm('w', '18'), 180);
    assert.equal(chequeSizeFromCm('w', '10'), 100);
    assert.equal(chequeSizeFromCm('w', '21'), 210);
    assert.equal(chequeSizeFromCm('w', '9.9'), null);
    assert.equal(chequeSizeFromCm('w', '21.1'), null);
    assert.equal(chequeSizeFromCm('h', '٨٫٥'), 85);
    assert.equal(chequeSizeFromCm('h', '5'), 50);
    assert.equal(chequeSizeFromCm('h', '12'), 120);
    assert.equal(chequeSizeFromCm('h', '4.9'), null);
    assert.equal(chequeSizeFromCm('h', '12.1'), null);
    assert.equal(chequeSizeFromCm('h', 'abc'), null);
    assert.equal(chequeSizeFromCm('h', ''), null);
    assert.equal(chequeRangeText(), 'Width 10-21 cm, height 5-12 cm.');
  });

  it('describes cheque, width and shift edits in cm', () => {
    const from = layout();
    assert.equal(supportEdits(from, layout()), '');
    const to = layout();
    to.fields.date.w = 49;
    to.nudge.x = 1;
    to.cheque = OTHER;
    assert.equal(supportEdits(from, to),
      'Date Width 5.20 cm → 4.90 cm; Shift X 0.00 cm → 0.10 cm; Cheque Emirates NBD, 19.5 × 9.5 cm, Middle → Other bank, 18 × 8.5 cm, Right side');
    assert.equal(chequeLabel({ bank: 'other', w: 182.5, h: 80, place: 'left' }), 'Other bank, 18.25 × 8 cm, Left side');
  });

  it('shows the ready flag read-only and fills a missing cheque with the standard one', () => {
    assert.equal(readyText(true), 'Printer ready: Yes');
    assert.equal(readyText(false), 'Printer ready: Not yet');
    const model = supportModel({ fields: enbdFields(), nudge: { x: 3.05, y: 0.35 } });
    assert.deepEqual(model.cheque, STANDARD_CHEQUE);
    assert.equal(model.nudge.x, 3.05);
    // Each call gives its own copy: editing the model leaves the base alone.
    const tpl = layout();
    const a = supportModel(tpl);
    a.cheque.place = 'left';
    assert.equal(supportModel(tpl).cheque.place, 'middle');
  });

  it('words the cm audit details in Arabic and keeps the English stored text', async () => {
    const from = layout();
    const to = layout();
    to.fields.figures.x -= 2;
    to.fields.date.w = 49;
    to.fields.payee.pt = 12;
    to.nudge.y = 0.5;
    to.cheque = OTHER;
    const support = supportDetail(from, to);
    const user = describeChanges(from, to);
    assert.equal(localDetail(support), support);
    assert.equal(localDetail(user), user);
    await useLang('ar');
    const ar = localDetail(support);
    assert.notEqual(ar, support);
    assert.match(ar, /سم/);
    assert.match(ar, /الشيك/);
    assert.match(ar, /بنك آخر/);
    assert.match(ar, /يمين/);
    assert.doesNotMatch(ar, /Amount|Shift|Cheque|width| cm/);
    assert.doesNotMatch(localDetail(user), /Amount|Whole print|Cheque|width| cm/);
    // Older entries in mm are still worded.
    assert.doesNotMatch(localDetail('Amount X 139.95 → 137.95'), /Amount/);
    await useLang('en');
  });
});
