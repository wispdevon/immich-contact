import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { createSheet, filmStockSvg, type SheetOptions } from '../src/sheet.js';

const thumbnail = await sharp({ create: { width: 200, height: 300, channels: 3, background: '#cc4422' } })
  .jpeg()
  .toBuffer();
const base: SheetOptions = {
  method: 'true-ratio', mode: 'color', format: 'jpeg', width: 600, gap: 12, background: 'white',
  base: 'plain', filmSize: '135-perf'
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

test('filmic mode rotates using thumbnail dimensions when EXIF orientation is missing', async () => {
  const result = await createSheet(
    [{ id: 'asset', type: 'IMAGE', width: 200, height: 300 }],
    async () => thumbnail,
    { ...base, method: 'filmic' }
  );
  assert.equal(result.metadataWarnings, 1);
  assert.equal((await sharp(result.data).metadata()).width, 600);
});

test('film stock PNG uses a transparent canvas and stock sizing', async () => {
  const result = await createSheet(
    [{ id: 'asset', type: 'IMAGE', width: 200, height: 300, exifInfo: { orientation: '1' } }],
    async () => thumbnail,
    { ...base, base: 'film-stock', filmSize: '135-no-perf', filmDate: '2026-07-17', format: 'png' }
  );
  const metadata = await sharp(result.data).metadata();
  assert.equal(metadata.hasAlpha, true);
  assert.equal(metadata.format, 'png');
});

test('perforated 135 stock stays continuous between columns', async () => {
  const result = await createSheet(
    [
      { id: 'one', type: 'IMAGE', width: 200, height: 300, exifInfo: { orientation: '1' } },
      { id: 'two', type: 'IMAGE', width: 200, height: 300, exifInfo: { orientation: '1' } }
    ],
    async () => thumbnail,
    { ...base, base: 'film-stock', filmSize: '135-perf', format: 'png', columns: 2, gap: 12 }
  );
  const { data, info } = await sharp(result.data).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const cellWidth = Math.floor((base.width - 12 * 3) / 2);
  const columnGapX = 12 + cellWidth + 6;
  const middleY = Math.floor(info.height / 2);
  assert.ok(data[(middleY * info.width + columnGapX) * 4 + 3] > 0, 'film should span the column gap');
});

test('135 perforation cadence stays fixed when export resolution changes', () => {
  const small = filmStockSvg(600, 216, '135-perf', undefined, 2).toString();
  const large = filmStockSvg(1200, 432, '135-perf', undefined, 2).toString();
  const positions = (svg: string) => [...svg.matchAll(/<rect x="(\d+)" y="\d+" width="\d+" height="\d+" rx="\d+" fill="#eee9da"/g)]
    .map((match) => Number(match[1]));
  const smallPositions = positions(small);
  const largePositions = positions(large);

  assert.equal(smallPositions.length, 32, 'two rows of eight perforations per frame');
  assert.equal(largePositions.length, smallPositions.length, 'resolution must not change perforation count');
  for (let index = 0; index < smallPositions.length; index++) {
    assert.ok(Math.abs(largePositions[index] - smallPositions[index] * 2) <= 1, 'perforations should scale proportionally');
  }
});
