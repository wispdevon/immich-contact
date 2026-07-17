const form = document.querySelector('#sheet-form');
const albumSelect = document.querySelector('#album');
const albumMeta = document.querySelector('#album-meta');
const albumCover = document.querySelector('#album-cover');
const albumThumbnail = document.querySelector('#album-thumbnail');
const status = document.querySelector('#status');
const button = document.querySelector('#generate');
const download = document.querySelector('#download');
const previewPanel = document.querySelector('#preview-panel');
const previewImage = document.querySelector('#preview-image');
const previewMeta = document.querySelector('#preview-meta');
const dimensions = document.querySelector('#dimensions');
const width = form.elements.width;
const widthValue = document.querySelector('#width-value');
const filmControls = document.querySelector('#film-controls');
let albums = [];
let previewUrl;

async function loadAlbums() {
  try {
    const response = await fetch('/api/albums');
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || 'Could not load albums');
    albums = body;
    albumSelect.innerHTML = '<option value="">Select an album</option>' + albums.map((a) =>
      `<option value="${a.id}">${escapeHtml(a.albumName || 'Untitled album')} — ${formatDate(a.endDate || a.updatedAt || a.createdAt)} — ${a.assetCount} items</option>`).join('');
    albumMeta.textContent = `${albums.length} album${albums.length === 1 ? '' : 's'} available`;
  } catch (error) {
    albumSelect.innerHTML = '<option value="">Connection failed</option>';
    albumMeta.textContent = error.message;
    status.textContent = 'Check the Immich URL and API key.';
  }
}

function escapeHtml(text) { const el = document.createElement('span'); el.textContent = text; return el.innerHTML; }
function formatDate(value) {
  if (!value) return 'Date unknown';
  return new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' }).format(new Date(value));
}
form.elements.layout.forEach((input) => input.addEventListener('change', () => {
  const fixed = form.elements.layout.value === 'fixed';
  dimensions.classList.toggle('active', fixed);
  dimensions.setAttribute('aria-hidden', String(!fixed));
}));
form.elements.base.forEach((input) => input.addEventListener('change', () => {
  filmControls.hidden = form.elements.base.value !== 'film-stock';
}));
form.elements.filmDate.value = new Date().toISOString().slice(0, 10);
width.addEventListener('input', () => { widthValue.textContent = `${width.value} px`; });
albumSelect.addEventListener('change', () => {
  const album = albums.find((item) => item.id === albumSelect.value);
  albumMeta.textContent = album
    ? `${album.assetCount} items · newest image ${formatDate(album.endDate || album.updatedAt || album.createdAt)}`
    : `${albums.length} albums available · newest first`;
  if (album?.albumThumbnailAssetId) {
    albumThumbnail.src = `/api/assets/${album.albumThumbnailAssetId}/thumbnail`;
    albumThumbnail.alt = `${album.albumName || 'Untitled album'} cover`;
    albumCover.hidden = false;
  } else {
    albumThumbnail.removeAttribute('src');
    albumCover.hidden = true;
  }
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  button.disabled = true;
  status.textContent = 'Fetching thumbnails and composing…';
  const data = new FormData(form);
  const payload = Object.fromEntries(data);
  payload.width = Number(payload.width); payload.gap = Number(payload.gap);
  if (payload.layout === 'fixed') {
    payload.columns = payload.columns ? Number(payload.columns) : undefined;
    payload.rows = payload.rows ? Number(payload.rows) : undefined;
  } else { delete payload.columns; delete payload.rows; }
  if (payload.base !== 'film-stock') { delete payload.filmSize; delete payload.filmDate; }
  try {
    const response = await fetch('/api/sheets', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
    if (!response.ok) { const body = await response.json(); throw new Error(body.error || 'Generation failed'); }
    const blob = await response.blob();
    const disposition = response.headers.get('content-disposition') || '';
    const filename = disposition.match(/filename="([^"]+)"/)?.[1] || `contact-sheet.${payload.format === 'jpeg' ? 'jpg' : 'png'}`;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(blob);
    previewImage.src = previewUrl;
    download.href = previewUrl;
    download.download = filename;
    const grid = response.headers.get('x-contact-sheet-grid') || '';
    const warningCount = Number(response.headers.get('x-contact-sheet-metadata-warnings') || 0);
    const warning = warningCount
      ? ` · ⚠ ${warningCount} image${warningCount === 1 ? '' : 's'} missing dimensions or orientation metadata; fallback used`
      : '';
    previewMeta.textContent = `${grid} grid · ${(blob.size / 1024 / 1024).toFixed(1)} MB · ${payload.format.toUpperCase()} · ${payload.method}${warning}`;
    previewPanel.hidden = false;
    status.textContent = 'Preview generated successfully.';
    previewPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (error) { status.textContent = error.message; }
  finally { button.disabled = false; }
});

loadAlbums();
