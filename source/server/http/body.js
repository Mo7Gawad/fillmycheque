/*
 * fillmycheque - JSON request body reader with size and type limits
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { HttpError } from './respond.js';

export const DEFAULT_BODY_LIMIT = 64 * 1024;

/**
 * Tells whether the request declares a JSON body.
 * @param {import('node:http').IncomingMessage} req
 * @returns {boolean}
 */
export function isJsonContentType(req) {
  const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  return type === 'application/json';
}

/**
 * Reads and parses a JSON object body from the raw request stream.
 * Errors: 415 unsupported_media_type, 413 too_large, 400 invalid_json.
 * @param {import('node:http').IncomingMessage} req
 * @param {{ limit?: number }} [options]
 * @returns {Promise<Record<string, unknown>>}
 */
export function readJson(req, options = {}) {
  const limit = options.limit || DEFAULT_BODY_LIMIT;
  if (!isJsonContentType(req)) return Promise.reject(new HttpError(415, 'unsupported_media_type'));
  const declared = Number(req.headers['content-length']);
  if (Number.isFinite(declared) && declared > limit) {
    req.resume();
    return Promise.reject(new HttpError(413, 'too_large'));
  }

  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let done = false;

    function finish(err, value) {
      if (done) return;
      done = true;
      req.removeListener('data', onData);
      req.removeListener('end', onEnd);
      req.removeListener('error', onError);
      if (err) reject(err);
      else resolve(value);
    }

    function onData(chunk) {
      size += chunk.length;
      if (size > limit) {
        // Keep draining (discarding) so the error response can still be sent.
        req.resume();
        finish(new HttpError(413, 'too_large'));
        return;
      }
      chunks.push(chunk);
    }

    function onEnd() {
      let value;
      try {
        value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch {
        finish(new HttpError(400, 'invalid_json'));
        return;
      }
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        finish(new HttpError(400, 'invalid_json'));
        return;
      }
      finish(null, value);
    }

    function onError() {
      finish(new HttpError(400, 'invalid_json'));
    }

    req.on('data', onData);
    req.on('end', onEnd);
    req.on('error', onError);
  });
}
