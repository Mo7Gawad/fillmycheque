/*
 * fillmycheque - QR code matrix and canvas drawing (encoder vendored, runs fully in the browser)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import qrcode from '../../vendor/qrcode.js';

/**
 * Encodes text (byte mode, error correction level M, smallest version that
 * fits) and returns the modules as rows of booleans (true = dark).
 * @param {string} text ASCII text such as an otpauth:// URI
 * @returns {boolean[][]}
 */
export function qrMatrix(text) {
  const qr = qrcode(0, 'M');
  qr.addData(String(text), 'Byte');
  qr.make();
  const size = qr.getModuleCount();
  const rows = [];
  for (let r = 0; r < size; r++) {
    const row = [];
    for (let c = 0; c < size; c++) row.push(qr.isDark(r, c));
    rows.push(row);
  }
  return rows;
}

/**
 * Draws a QR matrix on a canvas with a white quiet zone of four modules.
 * The canvas is sized in device pixels for a sharp picture; its CSS size
 * comes from the stylesheet.
 * @param {HTMLCanvasElement} canvas
 * @param {boolean[][]} matrix
 * @param {{ cell?: number, quiet?: number }} [options] cell size in pixels, quiet zone in modules
 */
export function drawQr(canvas, matrix, options = {}) {
  const cell = options.cell || 6;
  const quiet = options.quiet === undefined ? 4 : options.quiet;
  const count = matrix.length;
  const size = (count + quiet * 2) * cell;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#000';
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (matrix[r][c]) ctx.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
    }
  }
}
