/*
 * fillmycheque - Blob store ETag handling (reads must yield ifMatch-usable ETags)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { strongEtag } from '../server/storage/blob-store.js';

test('strongEtag drops the weak-validator prefix and keeps strong ETags as they are', () => {
  assert.equal(strongEtag('W/"abc"'), '"abc"');
  assert.equal(strongEtag('"abc"'), '"abc"');
  assert.equal(strongEtag(undefined), undefined);
});
