import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { test } from 'node:test';
import request from 'supertest';
import { app } from './app.js';
import { createAppleDeveloperToken } from './routes/providers.js';
import { selectPreferredSession, type WindowsMediaSession } from './services/windowsMedia.js';

test('health endpoint reports the API as healthy', async () => {
  const response = await request(app).get('/api/v1/health');

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, { status: 'ok' });
});

test('CORS allows Capacitor https://localhost origin', async () => {
  const response = await request(app)
    .get('/api/v1/health')
    .set('Origin', 'https://localhost');

  assert.equal(response.status, 200);
  assert.equal(response.headers['access-control-allow-origin'], 'https://localhost');
  assert.equal(response.headers['access-control-allow-credentials'], 'true');
});

test('provider connection endpoint reports Apple Music and Echo Music statuses', async () => {
  const response = await request(app).get('/api/v1/providers/connections');

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, [
    { provider: 'apple', connected: false },
    { provider: 'echo', connected: true, accountLabel: 'Device Library' },
  ]);
});

test('Echo Music connect endpoint returns ready status', async () => {
  const response = await request(app).get('/api/v1/providers/echo/connect');

  assert.equal(response.status, 200);
  assert.equal(response.body.provider, 'echo');
  assert.equal(response.body.connected, true);
  assert.equal(response.body.mode, 'local-import');
});

test('Apple Music connect endpoint explains missing configuration when env vars unset', async () => {
  const response = await request(app).get('/api/v1/providers/apple/connect');

  assert.equal(response.status, 503);
  assert.equal(response.body.error, 'PROVIDER_NOT_CONFIGURED');
  assert.match(response.body.message, /Apple Music developer token is not configured/);
});

test('createAppleDeveloperToken generates a valid 3-part ES256 JWT', () => {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

  const { token, expiresAt } = createAppleDeveloperToken('TEAM123456', 'KEY1234567', pem);
  const parts = token.split('.');

  assert.equal(parts.length, 3);
  const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
  const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  assert.equal(header.alg, 'ES256');
  assert.equal(header.kid, 'KEY1234567');
  assert.equal(payload.iss, 'TEAM123456');
  assert.ok(expiresAt > Date.now());
});

test('unknown API routes return a JSON 404', async () => {
  const response = await request(app).get('/api/v1/unknown');

  assert.equal(response.status, 404);
  assert.deepEqual(response.body, { error: 'Not Found' });
});

test('OpenAPI spec is available as JSON', async () => {
  const response = await request(app).get('/api/v1/openapi.json');

  assert.equal(response.status, 200);
  assert.equal(response.body.openapi, '3.1.0');
  assert.ok(response.body.paths['/health']);
});

test('Swagger UI is served at /docs', async () => {
  const response = await request(app).get('/docs/');

  assert.equal(response.status, 200);
  assert.match(response.text, /Swagger UI/);
});

test('selectPreferredSession switches between multiple active players by selected tab', () => {
  const sessions: WindowsMediaSession[] = [
    {
      id: 'AppleInc.AppleMusicWin!App',
      source: 'apple',
      appName: 'Apple Music',
      title: 'Apple Song',
      artist: 'Artist A',
      album: 'Album A',
      durationSeconds: 200,
      positionSeconds: 15,
      isPlaying: true,
      artworkUrl: null,
      canPlay: true,
      canPause: true,
      canSkipNext: true,
      canSkipPrevious: true,
      canSeek: true,
    },
    {
      id: 'echo.music.desktop',
      source: 'echo',
      appName: 'Echo Music',
      title: 'Echo Song',
      artist: 'Artist E',
      album: 'Album E',
      durationSeconds: 180,
      positionSeconds: 40,
      isPlaying: true,
      artworkUrl: null,
      canPlay: true,
      canPause: true,
      canSkipNext: true,
      canSkipPrevious: true,
      canSeek: true,
    },
  ];

  assert.equal(selectPreferredSession(sessions, 'apple')?.title, 'Apple Song');
  assert.equal(selectPreferredSession(sessions, 'echo')?.title, 'Echo Song');
});

test('media command endpoint validates command payloads', async () => {
  const response = await request(app)
    .post('/api/v1/media/command')
    .send({ command: 'invalid_cmd' });

  assert.equal(response.status, 400);
  assert.equal(response.body.error, 'INVALID_COMMAND');
});
