/*
 * fillmycheque - English text that may stay in page code and markup (used by i18n-static.test.js)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

// Every entry says why the text is not translated. Anything else that reads
// like English must come from the dictionaries in public/js/i18n/.

/** Files skipped as a whole (paths from public/js, with forward slashes). */
export const SKIP_FILES = Object.freeze([
  // Dictionaries themselves.
  /^i18n\//,
  // Word list for the password check, never shown.
  /^shared\/common-passwords\.js$/,
  // Matches the English details the server stores and maps them to keys.
  /^lib\/detail-text\.js$/
]);

// The amount in words is printed on the cheque in English, in every language.
const NUMBER_WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven',
  'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen', 'Twenty', 'Thirty',
  'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety', ' Hundred', 'Thousand', 'Million', 'Billion',
  ' Dirham', ' Dirhams', ' Fils', ' Only'];

/** Literals allowed in one file: { 'path/from/public/js': [values] }. */
export const LITERALS = Object.freeze({
  'app/words.js': NUMBER_WORDS,
  // Sample text printed on a test print: the print stays the same in every language.
  'app/cheque.js': ['Twelve Thousand Three Hundred Dirhams Only', '(line 2, used only for long amounts)'],
  // Internal strength names; the page shows auth.password.* texts.
  'shared/password-policy.js': ['Weak', 'Fair', 'Good', 'Strong'],
  // Each language is named in its own language.
  'shared/langs.js': ['English'],
  // The server's device label, mapped to device.unknown.
  'lib/profile-common.js': ['Unknown device'],
  // QR code encoding mode.
  'lib/qr.js': ['Byte'],
  // Cookie attribute.
  'lib/i18n.js': ['; Secure'],
  // Programming error, never shown.
  'lib/dom.js': [' must be a function'],
  // SVG attribute value.
  'admin/charts.js': ['xMinYMin meet'],
  // Account name shown by authenticator apps, and a product name.
  'admin/profile.js': ['fillmycheque · admin', 'Microsoft Authenticator']
});

/** Markup text allowed on every page: the brand, the copyright line and a code pattern. */
export const HTML_TEXT = Object.freeze([
  'fillmycheque',
  '© 2026 Mohamed Abdelgawwad · fillmycheque',
  'fillmycheque · admin',
  'XXXX-XXXX'
]);
