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
  background: 'white' | 'gray' | 'black';
  method: 'default' | 'true-ratio' | 'filmic';
  base: 'plain' | 'film-stock';
  filmSize: '135-perf' | '135-no-perf' | '120';
  filmDate?: string;
};

const PERFORATIONS_PER_135_FRAME = 8;

export function filmStockSvg(
  width: number,
  height: number,
  size: '135-perf' | '135-no-perf' | '120',
  date?: string,
  frameCount = 1
): Buffer {
  const is135 = size !== '120';
  const edge = is135 ? Math.round(height * 0.14) : Math.round(height * 0.09);
  const holeCount = Math.max(PERFORATIONS_PER_135_FRAME, frameCount * PERFORATIONS_PER_135_FRAME);
  const holePitch = width / holeCount;
  const holeWidth = Math.max(4, Math.round(height * 0.08));
  const holeHeight = Math.max(3, Math.round(height * 0.055));
  const holeY = Math.round((edge - holeHeight) / 2);
  const registrationMarks = size === '135-perf'
    ? Array.from({ length: holeCount }, (_, index) => {
        const x = Math.round((index + 0.5) * holePitch - holeWidth / 2);
        const radius = Math.max(1, Math.round(holeHeight * 0.18));
        return `<rect x="${x}" y="${holeY}" width="${holeWidth}" height="${holeHeight}" rx="${radius}" fill="#eee9da" fill-opacity=".92"/><rect x="${x}" y="${height - edge + holeY}" width="${holeWidth}" height="${holeHeight}" rx="${radius}" fill="#eee9da" fill-opacity=".92"/>`;
      }).join('')
    : size === '120'
      ? `<circle cx="13" cy="13" r="4" fill="#eee9da"/><circle cx="${width - 13}" cy="13" r="4" fill="#eee9da"/><circle cx="13" cy="${height - 13}" r="4" fill="#eee9da"/><circle cx="${width - 13}" cy="${height - 13}" r="4" fill="#eee9da"/>`
      : '';
  const stockLabel = is135 ? '135' : '120';
  const label = date ? `${stockLabel}  ${date}` : stockLabel;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <rect width="100%" height="100%" rx="3" fill="#201b14" fill-opacity=".82"/>
    ${registrationMarks}
    <text x="${width - 10}" y="${Math.max(11, edge - 5)}" text-anchor="end" font-family="DejaVu Sans Mono" font-size="10" letter-spacing="1.4" fill="#e8b342">${label}</text>
  </svg>`);
}

export async function createSheet(
  assets: Asset[],
  getThumbnail: (id: string) => Promise<Buffer>,
  options: SheetOptions
): Promise<{ data: Buffer; columns: number; rows: number; metadataWarnings: number }> {
  const { columns, rows } = calculateGrid(assets.length, options.columns, options.rows);
  const cellWidth = Math.floor((options.width - options.gap * (columns + 1)) / columns);
  if (cellWidth < 48) throw new Error('The grid is too dense for the selected output width');
  const cellHeight = options.base === 'film-stock'
    ? Math.round(cellWidth * (options.filmSize !== '120' ? 0.72 : 1.04))
    : Math.round(cellWidth * 0.75);
  const height = options.gap * (rows + 1) + cellHeight * rows;
  const background = options.background === 'black' ? '#090909' : options.background === 'gray' ? '#777777' : '#f5f3ee';
  let metadataWarnings = 0;

  // A modest worker pool avoids flooding Immich on large albums.
  const processed = new Array<Buffer>(assets.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(6, assets.length) }, async () => {
    while (next < assets.length) {
      const index = next++;
      const asset = assets[index];
      const hasDimensions = Number(asset.width) > 0 && Number(asset.height) > 0;
      const hasOrientation = Boolean(asset.exifInfo?.orientation);
      if (options.method !== 'default' && (!hasDimensions || !hasOrientation)) metadataWarnings++;

      const thumbnail = await getThumbnail(asset.id);
      let image = sharp(thumbnail).rotate();
      if (options.method === 'filmic') {
        const thumbnailMetadata = await sharp(thumbnail).metadata();
        const orientation = Number(asset.exifInfo?.orientation);
        const swapsAxes = [5, 6, 7, 8].includes(orientation);
        // Immich previews are normally already oriented. Their actual pixel dimensions are
        // the safest fallback when the source asset has no EXIF orientation tag.
        const displayWidth = hasOrientation && hasDimensions
          ? (swapsAxes ? Number(asset.height) : Number(asset.width))
          : Number(thumbnailMetadata.width);
        const displayHeight = hasOrientation && hasDimensions
          ? (swapsAxes ? Number(asset.width) : Number(asset.height))
          : Number(thumbnailMetadata.height);
        if (displayHeight > displayWidth) {
          // Auto-orient first, then turn the upright portrait frame sideways like a film strip.
          image = sharp(await image.toBuffer()).rotate(90);
        }
      }
      const filmEdge = options.base === 'film-stock'
        ? Math.round(cellHeight * (options.filmSize !== '120' ? 0.14 : 0.09))
        : 0;
      const imageInset = options.base === 'film-stock' ? Math.max(4, Math.round(cellWidth * 0.018)) : 0;
      image = image.resize(cellWidth - imageInset * 2, cellHeight - filmEdge * 2, {
        fit: options.method === 'default' ? 'cover' : 'contain',
        background: options.base === 'film-stock' ? { r: 0, g: 0, b: 0, alpha: 0 } : background
      });
      if (options.mode === 'grayscale') image = image.grayscale();
      processed[index] = await (options.base === 'film-stock'
        ? image.png({ compressionLevel: 6 })
        : image.jpeg({ quality: 88 })).toBuffer();
    }
  }));

  const continuousStock = options.base === 'film-stock' && options.filmSize === '135-perf'
    ? Array.from({ length: rows }, (_, row) => {
        const framesInRow = Math.min(columns, assets.length - row * columns);
        if (framesInRow < 1) return undefined;
        const stripWidth = framesInRow * cellWidth + (framesInRow - 1) * options.gap;
        return {
          input: filmStockSvg(stripWidth, cellHeight, options.filmSize, options.filmDate, framesInRow),
          left: options.gap,
          top: options.gap + row * (cellHeight + options.gap)
        };
      }).filter((item): item is NonNullable<typeof item> => Boolean(item))
    : [];
  const frameComposites = processed.flatMap((input, index) => {
    const left = options.gap + (index % columns) * (cellWidth + options.gap);
    const top = options.gap + Math.floor(index / columns) * (cellHeight + options.gap);
    if (options.base !== 'film-stock') return [{ input, left, top }];
    const filmEdge = Math.round(cellHeight * (options.filmSize !== '120' ? 0.14 : 0.09));
    const imageInset = Math.max(4, Math.round(cellWidth * 0.018));
    if (options.filmSize === '135-perf') {
      return [{ input, left: left + imageInset, top: top + filmEdge }];
    }
    return [
      { input: filmStockSvg(cellWidth, cellHeight, options.filmSize, options.filmDate), left, top },
      { input, left: left + imageInset, top: top + filmEdge }
    ];
  });
  const composites = [...continuousStock, ...frameComposites];
  const transparent = options.base === 'film-stock' && options.format === 'png';
  let output = sharp({ create: transparent
    ? { width: options.width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }
    : { width: options.width, height, channels: 3, background }
  }).composite(composites);
  output = options.format === 'png' ? output.png({ compressionLevel: 8 }) : output.jpeg({ quality: 92, chromaSubsampling: '4:4:4' });
  return { data: await output.toBuffer(), columns, rows, metadataWarnings };
}
