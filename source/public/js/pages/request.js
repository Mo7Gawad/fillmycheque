/*
 * fillmycheque - request access page
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { api } from '../lib/api.js';
import { holdButton } from '../lib/countdown.js';
import { qs } from '../lib/dom.js';
import { initPageLanguage } from '../lib/lang-switch.js';
import { clearFieldError, markFieldError, showError } from '../lib/status.js';
import { charCount, looksLikeEmail, looksLikeName } from '../lib/validate.js';
import { LIMITS } from '../shared/limits.js';

await initPageLanguage();

const form = qs('#request-form');
const statusEl = qs('#request-status');
const submitBtn = qs('#request-submit');
const emailInput = qs('#email');
const nameInput = qs('#name');
const noteInput = qs('#note');
const counter = qs('#note-count');

let busy = false;

function updateCounter() {
  const n = charCount(noteInput.value);
  counter.textContent = n + ' / ' + LIMITS.requestNoteMax;
  counter.classList.toggle('is-near', n >= LIMITS.requestNoteMax - 10);
}

function invalid(input, field) {
  markFieldError(input, showError(statusEl, { error: 'invalid_input', field }));
  input.focus();
  return null;
}

function validate() {
  for (const input of [emailInput, nameInput, noteInput]) clearFieldError(input);
  const email = emailInput.value.trim();
  if (!looksLikeEmail(email)) return invalid(emailInput, 'email');
  if (!looksLikeName(nameInput.value)) return invalid(nameInput, 'name');
  if (charCount(noteInput.value.trim()) > LIMITS.requestNoteMax) return invalid(noteInput, 'note');
  const body = { email, name: nameInput.value.trim() };
  const note = noteInput.value.trim();
  if (note) body.note = note;
  return body;
}

function showDone(email) {
  qs('#done-email').textContent = email;
  qs('#request-step').hidden = true;
  qs('#request-done').hidden = false;
  qs('#done-title').focus();
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (busy || submitBtn.disabled) return;
  const body = validate();
  if (!body) return;
  busy = true;
  submitBtn.disabled = true;
  submitBtn.setAttribute('aria-busy', 'true');
  try {
    await api('POST', '/api/auth/request-access', body);
    // The same confirmation for every request: it never says whether the
    // email is already known.
    showDone(body.email);
  } catch (err) {
    submitBtn.disabled = false;
    const msg = showError(statusEl, err);
    if (err.error === 'invalid_input') {
      const input = { email: emailInput, name: nameInput, note: noteInput }[err.field];
      if (input) {
        markFieldError(input, msg);
        input.focus();
      }
    } else if (err.error === 'rate_limited') {
      holdButton(submitBtn, err.retryAfter || 60);
    }
  } finally {
    busy = false;
    submitBtn.removeAttribute('aria-busy');
  }
});

noteInput.addEventListener('input', updateCounter);
for (const input of [emailInput, nameInput, noteInput]) {
  input.addEventListener('input', () => clearFieldError(input));
}
updateCounter();
