import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { createSheet, type SheetOptions } from '../src/sheet.js';

const thumbnail = await sharp({ create: { width: 200, height: 300, channels: 3, background: '#cc4422' } })
  .jpeg()
  .toBuffer();
const base: SheetOptions = {
  method: 'true-ratio', mode: 'color', format: 'jpeg', width: 600, gap: 12, background: 'white'
};

test('true-ratio mode reports missing metadata and still renders', async () => {
  const result = await createSheet([{ id: 'asset', type: 'IMAGE', width: 200, height: 300 }], async () => thumbnail, base);
  assert.equal(result.metadataWarnings, 1);
  assert.deepEqual(await sharp(result.data).metadata().then(({ width, format }) => ({ width, format })), { width: 600, format: 'jpeg' });
});

test('filmic mode accepts complete orientation metadata', async () => {
  const result = await createSheet(
    [{ id: 'asset', type: 'IMAGE', width: 200, height: 300, exifInfo: { orientation: '1' } }],
    async () => thumbnail,
    { ...base, method: 'filmic' }
  );
  assert.equal(result.metadataWarnings, 0);
});
