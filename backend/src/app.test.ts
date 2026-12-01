import assert from 'node:assert/strict';
import { test } from 'node:test';
import request from 'supertest';
import { app } from './app.js';

test('health endpoint reports the API as healthy', async () => {
  const response = await request(app).get('/api/v1/health');

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, { status: 'ok' });
});

test('provider connection endpoint reports providers as disconnected', async () => {
  const response = await request(app).get('/api/v1/providers/connections');

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, [
    { provider: 'spotify', connected: false },
    { provider: 'apple', connected: false },
  ]);
});

test('provider connect endpoint explains missing configuration', async () => {
  const response = await request(app).get('/api/v1/providers/spotify/connect');

  assert.equal(response.status, 503);
  assert.equal(response.body.error, 'PROVIDER_NOT_CONFIGURED');
  assert.match(response.body.message, /OAuth is not configured/);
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
