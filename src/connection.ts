import dns from 'node:dns/promises';
import net from 'node:net';
import type { Request } from 'express';
import { ImmichClient } from './immich.js';

export type ConnectionConfig = {
  defaultUrl?: string;
  defaultApiKey?: string;
  allowUserConnections: boolean;
  allowPrivateUrls: boolean;
};

export class ConnectionError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = 'ConnectionError';
    this.status = status;
  }
}

function isPrivateIp(address: string): boolean {
  if (net.isIPv4(address)) {
    const [a, b] = address.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
  }
  const value = address.toLowerCase();
  return value === '::1' || value === '::' || value.startsWith('fc') || value.startsWith('fd') || value.startsWith('fe80:') || value.startsWith('::ffff:127.');
}

export async function validateUserUrl(value: string, allowPrivateUrls: boolean): Promise<string> {
  let url: URL;
  try { url = new URL(value); } catch { throw new ConnectionError('Enter a valid Immich URL'); }
  if (url.protocol !== 'https:' && !(allowPrivateUrls && url.protocol === 'http:')) {
    throw new ConnectionError('User-provided Immich servers must use HTTPS');
  }
  if (url.username || url.password || url.search || url.hash) throw new ConnectionError('Immich URL must not include credentials, a query, or a fragment');
  if (!allowPrivateUrls) {
    if (url.hostname === 'localhost' || url.hostname.endsWith('.localhost')) throw new ConnectionError('Private Immich addresses are disabled', 403);
    let addresses: { address: string }[];
    const hostname = url.hostname.replace(/^\[|\]$/g, '');
    try {
      addresses = net.isIP(hostname) ? [{ address: hostname }] : await dns.lookup(hostname, { all: true, verbatim: true });
    } catch { throw new ConnectionError('Immich server hostname could not be resolved'); }
    if (!addresses.length || addresses.some(({ address }) => isPrivateIp(address))) throw new ConnectionError('Private Immich addresses are disabled', 403);
  }
  return `${url.origin}${url.pathname.replace(/\/$/, '')}`;
}

export async function clientForRequest(req: Request, config: ConnectionConfig): Promise<ImmichClient> {
  const url = req.header('x-immich-url');
  const apiKey = req.header('x-immich-api-key');
  if (url || apiKey) {
    if (!config.allowUserConnections) throw new ConnectionError('User connection profiles are disabled on this deployment', 403);
    if (!url || !apiKey) throw new ConnectionError('Both Immich URL and API key are required');
    if (apiKey.length > 512) throw new ConnectionError('API key is too long');
    return new ImmichClient(await validateUserUrl(url, config.allowPrivateUrls), apiKey, false);
  }
  if (!config.defaultUrl || !config.defaultApiKey) throw new ConnectionError('Add an Immich connection profile to continue', 503);
  return new ImmichClient(config.defaultUrl, config.defaultApiKey);
}
