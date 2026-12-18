import test from 'node:test';
import assert from 'node:assert/strict';
import { sample, validBarcode } from './index.mjs';

test('validates all supported GTIN lengths, leading zeros and checksum', () => {
  for (const valid of ['96385074', '036000291452', sample.barcode, '00012345600012']) {
    assert.equal(validBarcode(valid), true, valid);
  }
  for (const invalid of ['96385075', '36000291452', '00012345600013', ' 96385074']) {
    assert.equal(validBarcode(invalid), false, invalid);
  }
});
