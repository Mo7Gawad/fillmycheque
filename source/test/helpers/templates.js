/*
 * fillmycheque - test helper: template bodies and a signed-in user
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { addUser, api, makeAuthApp, signIn } from './auth.js';

/**
 * Standard field positions (V1 layout, mm from the scan's top-left) with
 * the V1 widths.
 * @returns {Record<string, { x: number, y: number, w: number, pt: number|null }>}
 */
export function sampleFields() {
  return {
    date: { x: 120.0, y: 26.1, w: 52, pt: null },
    payee: { x: 18.5, y: 35.6, w: 144, pt: null },
    words1: { x: 14.5, y: 45.6, w: 96, pt: null },
    words2: { x: 3.5, y: 55.6, w: 113, pt: null },
    figures: { x: 136.5, y: 54.4, w: 37, pt: null }
  };
}

/**
 * The same positions as stored before widths existed (template version 1).
 * @returns {Record<string, { x: number, y: number, pt: number|null }>}
 */
export function legacyFields() {
  const out = {};
  for (const [k, f] of Object.entries(sampleFields())) out[k] = { x: f.x, y: f.y, pt: f.pt };
  return out;
}

/** The standard cheque: Emirates NBD, 195 x 95 mm, Middle. */
export function standardCheque() {
  return { bank: 'enbd', w: 195, h: 95, place: 'middle' };
}

/**
 * A valid create body.
 * @param {string} [name]
 * @returns {{ name: string, fields: object, nudge: { x: number, y: number }, cheque: object }}
 */
export function newTemplateBody(name = 'Home – Epson') {
  return { name, fields: sampleFields(), nudge: { x: 0, y: 0 }, cheque: standardCheque() };
}

/**
 * Builds an app with one signed-in user (Layla) on a counting store.
 * @param {object} [options] passed to makeAuthApp
 */
export async function setupUser(options) {
  const t = makeAuthApp(options);
  const user = await addUser(t.ctx, { email: 'layla@example.net' });
  const jar = await signIn(t, 'layla@example.net');
  return { ...t, user, jar };
}

/**
 * Adds and signs in a second user (Omar) on the same app.
 * @param {object} t result of setupUser
 */
export async function addSecondUser(t) {
  const user = await addUser(t.ctx, { email: 'omar@example.org', name: 'Omar Haddad' });
  const jar = await signIn(t, 'omar@example.org');
  return { user, jar };
}

/**
 * Creates a template through the API and returns it.
 * @param {object} t
 * @param {string} [name]
 * @param {object} [jar]
 */
export async function createViaApi(t, name, jar = t.jar) {
  const res = await api(t.app, 'POST', '/api/templates', newTemplateBody(name), jar);
  if (res.status !== 201) throw new Error('create failed: ' + res.status + ' ' + res.text);
  return res.json.template;
}

/**
 * Builds a tiny byte sequence that passes the JPEG checks
 * (FF D8 FF E0 ... FF D9), padded to `size` bytes.
 * @param {number} [size]
 * @returns {Buffer}
 */
export function fakeJpeg(size = 64) {
  // SOI, an empty APP0, a 1x1 frame header, a scan header, filler as the
  // scan data, then EOI: the smallest structure the server accepts.
  const head = Buffer.from([
    0xff, 0xd8,
    0xff, 0xe0, 0x00, 0x02,
    0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01, 0x11, 0x00,
    0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00
  ]);
  const fill = Buffer.alloc(Math.max(size - head.length - 2, 1), 0x20);
  return Buffer.concat([head, fill, Buffer.from([0xff, 0xd9])]);
}
