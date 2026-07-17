import sharp from 'sharp';
import { calculateGrid } from './grid.js';
import type { Asset } from './immich.js';

export type SheetOptions = {
  columns?: number;
  rows?: number;
  mode: 'color' | 'grayscale';
  format: 'jpeg' | 'png';
  width: number;
  gap: number;
  background: 'white' | 'black';
};

export async function createSheet(
  assets: Asset[],
  getThumbnail: (id: string) => Promise<Buffer>,
  options: SheetOptions
): Promise<{ data: Buffer; columns: number; rows: number }> {
  const { columns, rows } = calculateGrid(assets.length, options.columns, options.rows);
  const cellWidth = Math.floor((options.width - options.gap * (columns + 1)) / columns);
  if (cellWidth < 48) throw new Error('The grid is too dense for the selected output width');
  const cellHeight = Math.round(cellWidth * 0.75);
  const height = options.gap * (rows + 1) + cellHeight * rows;
  const background = options.background === 'black' ? '#090909' : '#f5f3ee';

  // A modest worker pool avoids flooding Immich on large albums.
  const processed = new Array<Buffer>(assets.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(6, assets.length) }, async () => {
    while (next < assets.length) {
      const index = next++;
      let image = sharp(await getThumbnail(assets[index].id)).rotate().resize(cellWidth, cellHeight, { fit: 'cover' });
      if (options.mode === 'grayscale') image = image.grayscale();
      processed[index] = await image.jpeg({ quality: 88 }).toBuffer();
    }
  }));

  const composites = processed.map((input, index) => ({
    input,
    left: options.gap + (index % columns) * (cellWidth + options.gap),
    top: options.gap + Math.floor(index / columns) * (cellHeight + options.gap)
  }));
  let output = sharp({ create: { width: options.width, height, channels: 3, background } }).composite(composites);
  output = options.format === 'png' ? output.png({ compressionLevel: 8 }) : output.jpeg({ quality: 92, chromaSubsampling: '4:4:4' });
  return { data: await output.toBuffer(), columns, rows };
}
