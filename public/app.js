import { PasskeyRequiredError, profileStore } from './profile-store.js';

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
const profileButton = document.querySelector('#profile-button');
const profileDialog = document.querySelector('#profile-dialog');
const profileList = document.querySelector('#profile-list');
const profileForm = document.querySelector('#profile-form');
const profileStatus = document.querySelector('#profile-status');
const dialogStatus = document.querySelector('#dialog-status');
const connectionLabel = document.querySelector('#connection-label');
const profileAvatar = document.querySelector('#profile-avatar');
let albums = [];
let previewUrl;
let albumCoverUrl;
let activeProfile;
let defaultConnection;

async function connectionHeaders() {
  if (!activeProfile) return {};
  const credentials = await profileStore.credentials(activeProfile);
  return { 'x-immich-url': credentials.url, 'x-immich-api-key': credentials.apiKey };
}

async function authenticatedFetch(url, options = {}) {
  return fetch(url, { ...options, headers: { ...(options.headers || {}), ...(await connectionHeaders()) } });
}

async function loadAlbums() {
  try {
    const response = await authenticatedFetch('/api/albums');
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || 'Could not load albums');
    albums = body;
    albumSelect.innerHTML = '<option value="">Select an album</option>' + albums.map((a) =>
      `<option value="${a.id}">${escapeHtml(a.albumName || 'Untitled album')} — ${formatDate(a.endDate || a.updatedAt || a.createdAt)} — ${a.assetCount} items</option>`).join('');
    albumMeta.textContent = `${albums.length} album${albums.length === 1 ? '' : 's'} available`;
  } catch (error) {
    if (error instanceof PasskeyRequiredError) {
      status.textContent = 'Unlock your Immich profile to continue.';
      profileDialog.showModal();
      return;
    }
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
albumSelect.addEventListener('change', async () => {
  const album = albums.find((item) => item.id === albumSelect.value);
  albumMeta.textContent = album
    ? `${album.assetCount} items · newest image ${formatDate(album.endDate || album.updatedAt || album.createdAt)}`
    : `${albums.length} albums available · newest first`;
  if (album?.albumThumbnailAssetId) {
    try {
      const response = await authenticatedFetch(`/api/assets/${album.albumThumbnailAssetId}/thumbnail`);
      if (!response.ok) throw new Error('Could not load album cover');
      if (albumCoverUrl) URL.revokeObjectURL(albumCoverUrl);
      albumCoverUrl = URL.createObjectURL(await response.blob());
      albumThumbnail.src = albumCoverUrl;
      albumThumbnail.alt = `${album.albumName || 'Untitled album'} cover`;
      albumCover.hidden = false;
    } catch { albumCover.hidden = true; }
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
    const response = await authenticatedFetch('/api/sheets', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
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

function avatarMarkup(profile) {
  return profile.avatar ? `<img src="${profile.avatar}" alt="">` : escapeHtml((profile.name || '?').slice(0, 1).toUpperCase());
}

async function renderProfiles() {
  const profiles = await profileStore.list();
  profileList.innerHTML = `${defaultConnection?.configured ? `<div class="profile-row ${activeProfile ? '' : 'active'}"><span class="avatar-fallback">S</span><div class="profile-copy"><b>Server default</b><small>Configured by this deployment</small></div><div class="profile-actions"><button type="button" data-action="default">Use</button></div></div>` : ''}${profiles.map((profile) => `
    <div class="profile-row ${activeProfile?.id === profile.id ? 'active' : ''}" data-profile="${profile.id}">
      <span class="avatar-fallback">${avatarMarkup(profile)}</span><div class="profile-copy"><b>${escapeHtml(profile.name)}</b><small>${escapeHtml(profile.url)}${profile.protection === 'passkey' ? ' · passkey encrypted' : profile.protection === 'passkey-device' ? ' · passkey verified' : ''}</small></div>
      <div class="profile-actions"><button type="button" data-action="use" data-id="${profile.id}">${profile.protection !== 'device' ? 'Unlock' : 'Use'}</button>${profile.protection === 'device' ? `<button type="button" data-action="passkey" data-id="${profile.id}">Add passkey</button>` : ''}<button type="button" data-action="delete" data-id="${profile.id}">Delete</button></div>
    </div>`).join('')}`;
}

function updateActiveProfileUi() {
  connectionLabel.textContent = activeProfile ? activeProfile.name : defaultConnection?.configured ? 'Server default' : 'Choose Immich profile';
  profileAvatar.innerHTML = activeProfile ? avatarMarkup(activeProfile) : defaultConnection?.configured ? 'S' : '+';
}

profileButton.addEventListener('click', async () => { dialogStatus.textContent = ''; await renderProfiles(); profileDialog.showModal(); });
document.querySelector('#close-profiles').addEventListener('click', () => profileDialog.close());
document.querySelector('#show-profile-form').addEventListener('click', () => { profileForm.hidden = false; profileForm.elements.url.focus(); });
document.querySelector('#cancel-profile').addEventListener('click', () => { profileForm.hidden = true; profileForm.reset(); });

profileForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const submit = profileForm.querySelector('[type=submit]'); submit.disabled = true;
  profileStatus.textContent = 'Verifying server and retrieving your profile…';
  try {
    const input = Object.fromEntries(new FormData(profileForm));
    const response = await fetch('/api/connections/test', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Connection failed');
    activeProfile = await profileStore.save({
      name: result.user.name || result.user.email, email: result.user.email, url: result.url,
      userId: result.user.id, avatar: result.avatar, avatarColor: result.user.avatarColor
    }, { url: result.url, apiKey: input.apiKey });
    profileForm.reset(); profileForm.hidden = true; profileDialog.close(); updateActiveProfileUi();
    await loadAlbums();
  } catch (error) { profileStatus.textContent = error.message; }
  finally { submit.disabled = false; }
});

profileList.addEventListener('click', async (event) => {
  const target = event.target.closest('[data-action]'); if (!target) return;
  try {
    if (target.dataset.action === 'default') { activeProfile = null; await profileStore.setActive(''); }
    else {
      const profile = (await profileStore.list()).find((item) => item.id === target.dataset.id);
      if (!profile) return;
      if (target.dataset.action === 'delete') { await profileStore.delete(profile.id); if (activeProfile?.id === profile.id) activeProfile = null; await renderProfiles(); updateActiveProfileUi(); return; }
      if (target.dataset.action === 'passkey') { activeProfile = await profileStore.enablePasskey(profile); }
      else { if (profile.protection !== 'device') await profileStore.unlock(profile); activeProfile = profile; }
      await profileStore.setActive(profile.id);
    }
    updateActiveProfileUi(); profileDialog.close(); await loadAlbums();
  } catch (error) { dialogStatus.textContent = error.message; }
});

async function initialize() {
  await profileStore.init();
  defaultConnection = await fetch('/api/connections/default').then((response) => response.json());
  document.querySelector('#show-profile-form').hidden = !defaultConnection.userConnections;
  if (!defaultConnection.userConnections && !defaultConnection.configured) dialogStatus.textContent = 'This deployment has not enabled Immich connection profiles.';
  activeProfile = await profileStore.active();
  updateActiveProfileUi();
  if (!activeProfile && !defaultConnection.configured) { await renderProfiles(); profileDialog.showModal(); }
  else await loadAlbums();
}

initialize().catch((error) => { status.textContent = error.message; });
