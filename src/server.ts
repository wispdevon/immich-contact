import express from 'express';
import path from 'node:path';
import { z } from 'zod';
import { ImmichApiError, ImmichClient } from './immich.js';
import { clientForRequest, ConnectionError, validateUserUrl, type ConnectionConfig } from './connection.js';
import { createSheet } from './sheet.js';

const optionalEnvironmentString = (schema: z.ZodString) => z.preprocess(
  (value) => typeof value === 'string' && value.trim() === '' ? undefined : value,
  schema.optional()
);

const env = z.object({
  IMMICH_URL: optionalEnvironmentString(z.string().url()),
  IMMICH_API_KEY: optionalEnvironmentString(z.string().min(1)),
  PORT: z.coerce.number().int().positive().default(3000),
  MAX_ASSETS: z.coerce.number().int().positive().default(500),
  ALLOW_USER_CONNECTIONS: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  ALLOW_PRIVATE_IMMICH_URLS: z.enum(['true', 'false']).default('false').transform((value) => value === 'true')
}).refine((value) => Boolean(value.IMMICH_URL) === Boolean(value.IMMICH_API_KEY), {
  message: 'IMMICH_URL and IMMICH_API_KEY must be provided together'
}).parse(process.env);
const connectionConfig: ConnectionConfig = {
  defaultUrl: env.IMMICH_URL,
  defaultApiKey: env.IMMICH_API_KEY,
  allowUserConnections: env.ALLOW_USER_CONNECTIONS,
  allowPrivateUrls: env.ALLOW_PRIVATE_IMMICH_URLS
};
const app = express();
const publicDir = path.resolve(process.cwd(), 'public');

app.disable('x-powered-by');
app.use(express.json({ limit: '16kb' }));
app.use((req, res, next) => {
  const requestId = req.header('x-request-id') || crypto.randomUUID();
  const started = performance.now();
  res.locals.requestId = requestId;
  res.setHeader('x-request-id', requestId);
  res.on('finish', () => {
    if (!req.path.startsWith('/api/')) return;
    console.log(JSON.stringify({
      level: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
      event: 'http_request', requestId, method: req.method, path: req.path,
      status: res.statusCode, durationMs: Math.round(performance.now() - started)
    }));
  });
  next();
});
app.use(express.static(publicDir));

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.get('/api/connections/default', (_req, res) => res.json({
  configured: Boolean(env.IMMICH_URL && env.IMMICH_API_KEY),
  userConnections: env.ALLOW_USER_CONNECTIONS,
  privateUrls: env.ALLOW_PRIVATE_IMMICH_URLS
}));

const connectionSchema = z.object({ url: z.string().url(), apiKey: z.string().min(1).max(512) });
app.post('/api/connections/test', async (req, res, next) => {
  try {
    if (!env.ALLOW_USER_CONNECTIONS) throw new ConnectionError('User connection profiles are disabled on this deployment', 403);
    const input = connectionSchema.parse(req.body);
    const url = await validateUserUrl(input.url, env.ALLOW_PRIVATE_IMMICH_URLS);
    const profileClient = new ImmichClient(url, input.apiKey, false);
    const user = await profileClient.currentUser();
    const avatar = user.profileImagePath ? await profileClient.profileImage(user.id) : null;
    if (avatar && avatar.data.length > 2_000_000) throw new Error('Immich profile image is too large');
    res.json({
      url, user: { id: user.id, name: user.name, email: user.email, avatarColor: user.avatarColor },
      avatar: avatar ? `data:${avatar.contentType};base64,${avatar.data.toString('base64')}` : null
    });
  } catch (error) { next(error); }
});

app.get('/api/albums', async (req, res, next) => {
  try {
    const client = await clientForRequest(req, connectionConfig);
    const albums = await client.albums();
    const timestamp = (album: (typeof albums)[number]) =>
      Date.parse(album.endDate || album.updatedAt || album.createdAt || '') || 0;
    res.json(albums.sort((a, b) => timestamp(b) - timestamp(a) || a.albumName.localeCompare(b.albumName)));
  } catch (error) { next(error); }
});

app.get('/api/assets/:id/thumbnail', async (req, res, next) => {
  try {
    const client = await clientForRequest(req, connectionConfig);
    const id = z.string().uuid().parse(req.params.id);
    const data = await client.thumbnail(id);
    res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400' }).send(data);
  } catch (error) { next(error); }
});

const sheetSchema = z.object({
  albumId: z.string().uuid(),
  layout: z.enum(['auto', 'fixed']).default('auto'),
  columns: z.number().int().min(1).max(50).optional(),
  rows: z.number().int().min(1).max(100).optional(),
  mode: z.enum(['color', 'grayscale']).default('color'),
  format: z.enum(['jpeg', 'png']).default('jpeg'),
  width: z.number().int().min(600).max(8000).default(2400),
  gap: z.number().int().min(0).max(100).default(16),
  background: z.enum(['white', 'gray', 'black']).default('white'),
  method: z.enum(['default', 'true-ratio', 'filmic']).default('default'),
  base: z.enum(['plain', 'film-stock']).default('plain'),
  filmSize: z.enum(['135-perf', '135-no-perf', '120']).default('135-perf'),
  filmDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()
});

app.post('/api/sheets', async (req, res, next) => {
  try {
    const client = await clientForRequest(req, connectionConfig);
    const input = sheetSchema.parse(req.body);
    const album = await client.album(input.albumId);
    const assets = album.assets.filter((asset) => asset.type === 'IMAGE');
    if (!assets.length) throw new Error('This album contains no images');
    if (assets.length > env.MAX_ASSETS) throw new Error(`This album exceeds the ${env.MAX_ASSETS}-image limit`);
    console.log(JSON.stringify({ level: 'info', event: 'sheet_started', requestId: res.locals.requestId,
      albumId: input.albumId, assetCount: assets.length, layout: input.layout, mode: input.mode, format: input.format }));
    const result = await createSheet(assets, (id) => client.thumbnail(id), {
      ...input,
      columns: input.layout === 'fixed' ? input.columns : undefined,
      rows: input.layout === 'fixed' ? input.rows : undefined
    });
    const safeName = album.albumName.replace(/[^a-z0-9-_]+/gi, '-').replace(/^-|-$/g, '') || 'album';
    const extension = input.format === 'jpeg' ? 'jpg' : 'png';
    res.set({
      'Content-Type': input.format === 'jpeg' ? 'image/jpeg' : 'image/png',
      'Content-Disposition': `attachment; filename="${safeName}-contact-sheet.${extension}"`,
      'X-Contact-Sheet-Grid': `${result.columns}x${result.rows}`,
      'X-Contact-Sheet-Metadata-Warnings': String(result.metadataWarnings),
      'Cache-Control': 'no-store'
    });
    console.log(JSON.stringify({ level: 'info', event: 'sheet_completed', requestId: res.locals.requestId,
      albumId: input.albumId, assetCount: assets.length, grid: `${result.columns}x${result.rows}`,
      method: input.method, metadataWarnings: result.metadataWarnings, bytes: result.data.length }));
    res.send(result.data);
  } catch (error) { next(error); }
});

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const message = error instanceof z.ZodError ? error.issues[0]?.message : error instanceof Error ? error.message : 'Unexpected error';
  const status = error instanceof z.ZodError ? 400 : error instanceof ConnectionError ? error.status : error instanceof ImmichApiError ? 502 : 500;
  console.error(JSON.stringify({
    level: 'error', event: 'request_error', requestId: res.locals.requestId,
    method: _req.method, path: _req.path, status, errorType: error instanceof Error ? error.name : typeof error,
    message, upstreamStatus: error instanceof ImmichApiError ? error.status : undefined,
    upstreamCorrelationId: error instanceof ImmichApiError ? error.correlationId : undefined,
    stack: process.env.NODE_ENV === 'development' && error instanceof Error ? error.stack : undefined
  }));
  res.status(status).json({ error: message, requestId: res.locals.requestId });
});

app.listen(env.PORT, '0.0.0.0', () => console.log(`Immich Contact Sheet listening on http://0.0.0.0:${env.PORT}`));
