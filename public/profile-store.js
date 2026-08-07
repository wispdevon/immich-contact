const DB_NAME = 'immich-contact-profiles';
const DB_VERSION = 1;
const unlocked = new Map();

export class PasskeyRequiredError extends Error {
  constructor() { super('Unlock this profile with its passkey'); this.name = 'PasskeyRequiredError'; }
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

async function database() {
  const request = indexedDB.open(DB_NAME, DB_VERSION);
  request.onupgradeneeded = () => {
    const db = request.result;
    if (!db.objectStoreNames.contains('profiles')) db.createObjectStore('profiles', { keyPath: 'id' });
    if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings');
    if (!db.objectStoreNames.contains('keys')) db.createObjectStore('keys');
  };
  return requestResult(request);
}

async function get(store, key) {
  const db = await database();
  const transaction = db.transaction(store, 'readonly');
  return requestResult(transaction.objectStore(store).get(key));
}

async function put(store, value, key) {
  const db = await database();
  const transaction = db.transaction(store, 'readwrite');
  if (key === undefined) transaction.objectStore(store).put(value);
  else transaction.objectStore(store).put(value, key);
  await transactionDone(transaction);
}

async function remove(store, key) {
  const db = await database();
  const transaction = db.transaction(store, 'readwrite');
  transaction.objectStore(store).delete(key);
  await transactionDone(transaction);
}

function bytesToBase64Url(bytes) {
  let binary = '';
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function base64UrlToBytes(value) {
  const base64 = value.replaceAll('-', '+').replaceAll('_', '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
}

async function localKey() {
  let key = await get('keys', 'device');
  if (!key) {
    key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    await put('keys', key, 'device');
  }
  return key;
}

async function encrypt(value, key) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = new TextEncoder().encode(JSON.stringify(value));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);
  return { iv: bytesToBase64Url(iv), ciphertext: bytesToBase64Url(ciphertext) };
}

async function decrypt(record, key) {
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64UrlToBytes(record.iv) }, key, base64UrlToBytes(record.ciphertext)
  );
  return JSON.parse(new TextDecoder().decode(plaintext));
}

async function allProfiles() {
  const db = await database();
  const transaction = db.transaction('profiles', 'readonly');
  return requestResult(transaction.objectStore('profiles').getAll());
}

async function prfKey(output) {
  return crypto.subtle.importKey('raw', output, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

async function passkeyOutput(credentialId, salt) {
  const credential = await navigator.credentials.get({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      allowCredentials: [{ type: 'public-key', id: base64UrlToBytes(credentialId) }],
      userVerification: 'required',
      extensions: { prf: { eval: { first: base64UrlToBytes(salt) } } },
      timeout: 60_000
    }
  });
  const output = credential?.getClientExtensionResults?.().prf?.results?.first;
  return output || null;
}

async function verifyPasskey(credentialId) {
  const credential = await navigator.credentials.get({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      allowCredentials: [{ type: 'public-key', id: base64UrlToBytes(credentialId) }],
      userVerification: 'required', timeout: 60_000
    }
  });
  if (!credential) throw new Error('Passkey verification was cancelled');
}

export const profileStore = {
  async init() {
    await database();
    navigator.storage?.persist?.().catch(() => false);
  },

  async list() {
    return (await allProfiles()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  async activeId() { return get('settings', 'activeProfileId'); },

  async setActive(id) { await put('settings', id, 'activeProfileId'); },

  async active() {
    const id = await this.activeId();
    return id ? get('profiles', id) : null;
  },

  async save(metadata, credentials) {
    const id = metadata.id || crypto.randomUUID();
    const sealed = await encrypt(credentials, await localKey());
    const record = { ...metadata, ...sealed, id, protection: 'device', updatedAt: new Date().toISOString() };
    await put('profiles', record);
    await this.setActive(id);
    return record;
  },

  async credentials(record) {
    if (!record) return null;
    if (record.protection === 'passkey' || record.protection === 'passkey-device') {
      if (!unlocked.has(record.id)) throw new PasskeyRequiredError();
      return unlocked.get(record.id);
    }
    return decrypt(record, await localKey());
  },

  async unlock(record) {
    if (record.protection !== 'passkey' && record.protection !== 'passkey-device') return this.credentials(record);
    let credentials;
    if (record.protection === 'passkey') {
      const output = await passkeyOutput(record.credentialId, record.prfSalt);
      if (!output) throw new Error('This passkey no longer provides the WebAuthn PRF value used to encrypt this profile');
      credentials = await decrypt(record, await prfKey(output));
    } else {
      await verifyPasskey(record.credentialId);
      credentials = await decrypt(record, await localKey());
    }
    unlocked.set(record.id, credentials);
    return credentials;
  },

  async enablePasskey(record) {
    if (!window.PublicKeyCredential || !navigator.credentials) throw new Error('Passkeys are not supported in this browser');
    const credentials = await this.credentials(record);
    const salt = crypto.getRandomValues(new Uint8Array(32));
    const created = await navigator.credentials.create({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rp: { name: 'Immich Contact Sheet' },
        user: {
          id: crypto.getRandomValues(new Uint8Array(32)),
          name: record.email || record.name,
          displayName: record.name
        },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
        attestation: 'none', timeout: 60_000,
        extensions: { prf: { eval: { first: salt } } }
      }
    });
    if (!created) throw new Error('Passkey creation was cancelled');
    const credentialId = bytesToBase64Url(created.rawId);
    let output = created.getClientExtensionResults?.().prf?.results?.first || null;
    if (!output && created.getClientExtensionResults?.().prf?.enabled !== false) {
      output = await passkeyOutput(credentialId, bytesToBase64Url(salt));
    }
    const updated = output ? {
      ...record, ...(await encrypt(credentials, await prfKey(output))), protection: 'passkey', credentialId,
      prfSalt: bytesToBase64Url(salt), updatedAt: new Date().toISOString()
    } : {
      ...record, protection: 'passkey-device', credentialId, updatedAt: new Date().toISOString()
    };
    await put('profiles', updated);
    unlocked.set(record.id, credentials);
    return updated;
  },

  async delete(id) {
    unlocked.delete(id);
    await remove('profiles', id);
    if (await this.activeId() === id) await remove('settings', 'activeProfileId');
  }
};
