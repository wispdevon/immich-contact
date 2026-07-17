export type Album = {
  id: string;
  albumName: string;
  assetCount: number;
  albumThumbnailAssetId?: string | null;
  createdAt?: string;
  updatedAt?: string;
  endDate?: string | null;
};
export type Asset = {
  id: string;
  type: string;
  originalFileName?: string;
  width?: number | null;
  height?: number | null;
  exifInfo?: { orientation?: string | null } | null;
};
export type AlbumDetail = Album & { assets: Asset[] };
export type ImmichUser = {
  id: string;
  name: string;
  email: string;
  avatarColor?: string;
  profileImagePath?: string;
};

export class ImmichApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly correlationId?: string
  ) { super(message); this.name = 'ImmichApiError'; }
}

export class ImmichClient {
  private readonly apiRoot: string;
  constructor(url: string, private readonly apiKey: string, private readonly allowRedirects = true) {
    this.apiRoot = `${url.replace(/\/$/, '').replace(/\/api$/, '')}/api`;
  }

  private async request(path: string, init: RequestInit = {}): Promise<Response> {
    const response = await fetch(`${this.apiRoot}${path}`, {
      ...init,
      headers: { 'x-api-key': this.apiKey, accept: 'application/json', ...init.headers },
      redirect: this.allowRedirects ? 'follow' : 'error',
      signal: AbortSignal.timeout(30_000)
    });
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 500);
      throw new ImmichApiError(
        `Immich returned ${response.status} ${response.statusText}${detail ? `: ${detail}` : ''}`,
        response.status,
        response.headers.get('x-correlation-id') ?? undefined
      );
    }
    return response;
  }

  async albums(): Promise<Album[]> {
    return (await (await this.request('/albums')).json()) as Album[];
  }

  async currentUser(): Promise<ImmichUser> {
    return (await (await this.request('/users/me')).json()) as ImmichUser;
  }

  async profileImage(userId: string): Promise<{ data: Buffer; contentType: string } | null> {
    try {
      const response = await this.request(`/users/${encodeURIComponent(userId)}/profile-image`);
      return {
        data: Buffer.from(await response.arrayBuffer()),
        contentType: response.headers.get('content-type') || 'image/jpeg'
      };
    } catch (error) {
      if (error instanceof ImmichApiError && error.status === 404) return null;
      throw error;
    }
  }

  async album(id: string): Promise<AlbumDetail> {
    const album = (await (await this.request(`/albums/${encodeURIComponent(id)}`)).json()) as Album;
    const assets: Asset[] = [];
    let page = 1;
    do {
      const response = await this.request('/search/metadata', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ albumIds: [id], page, size: 500, withExif: true })
      });
      const result = (await response.json()) as {
        assets?: { items?: Asset[]; nextPage?: string | number | null };
      };
      const items = result.assets?.items;
      if (!Array.isArray(items)) throw new Error('Immich returned an invalid asset search response');
      assets.push(...items);
      if (!result.assets?.nextPage) break;
      page = Number(result.assets.nextPage);
      if (!Number.isSafeInteger(page) || page < 1) throw new Error('Immich returned an invalid asset search page');
    } while (true);
    return { ...album, assets };
  }

  async thumbnail(id: string): Promise<Buffer> {
    const response = await this.request(`/assets/${encodeURIComponent(id)}/thumbnail?size=preview`);
    return Buffer.from(await response.arrayBuffer());
  }
}
