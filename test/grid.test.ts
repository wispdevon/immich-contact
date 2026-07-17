import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateGrid } from '../src/grid.js';

test('auto layout produces a compact grid', () => assert.deepEqual(calculateGrid(17), { columns: 5, rows: 4 }));
test('columns determine required rows', () => assert.deepEqual(calculateGrid(13, 4), { columns: 4, rows: 4 }));
test('rows determine required columns', () => assert.deepEqual(calculateGrid(13, undefined, 3), { columns: 5, rows: 3 }));
test('rejects a fixed grid that is too small', () => assert.throws(() => calculateGrid(13, 3, 4), /cannot fit/));
