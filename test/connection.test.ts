import assert from 'node:assert/strict';
import test from 'node:test';
import { validateUserUrl } from '../src/connection.js';

test('public user connections require HTTPS', async () => {
  await assert.rejects(validateUserUrl('http://photos.example.com', false), /must use HTTPS/);
});

test('public user connections reject local and private IP addresses', async () => {
  await assert.rejects(validateUserUrl('https://localhost:2283', false), /Private Immich addresses/);
  await assert.rejects(validateUserUrl('https://192.168.1.20:2283', false), /Private Immich addresses/);
  await assert.rejects(validateUserUrl('https://[::1]:2283', false), /Private Immich addresses/);
});

test('self-hosted deployments can explicitly allow private HTTP servers', async () => {
  assert.equal(await validateUserUrl('http://192.168.1.20:2283/', true), 'http://192.168.1.20:2283');
});

test('connection URLs preserve a reverse-proxy base path', async () => {
  assert.equal(await validateUserUrl('https://203.0.113.1/immich/', false), 'https://203.0.113.1/immich');
});
