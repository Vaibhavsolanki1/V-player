import { createSign } from 'node:crypto';
import { Router } from 'express';
import { config } from '../config.js';

export const providersRouter = Router();

function toBase64Url(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64url');
}

export function createAppleDeveloperToken(
  teamId: string,
  keyId: string,
  privateKeyPem: string,
  ttlSeconds = 60 * 60 * 24,
): { token: string; expiresAt: number } {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const exp = nowSeconds + ttlSeconds;
  const header = toBase64Url(JSON.stringify({ alg: 'ES256', kid: keyId, typ: 'JWT' }));
  const payload = toBase64Url(JSON.stringify({ iss: teamId, iat: nowSeconds, exp }));
  const signingInput = `${header}.${payload}`;

  const normalizedKey = privateKeyPem.replace(/\\n/g, '\n');
  const signer = createSign('SHA256');
  signer.update(signingInput);
  signer.end();

  const signature = signer.sign({ key: normalizedKey, dsaEncoding: 'ieee-p1363' });
  return {
    token: `${signingInput}.${toBase64Url(signature)}`,
    expiresAt: exp * 1000,
  };
}

function getAppleSigningCredentials():
  | { mode: 'static'; token: string }
  | { mode: 'key'; teamId: string; keyId: string; privateKey: string }
  | null {
  if (config.APPLE_DEVELOPER_TOKEN) {
    return { mode: 'static', token: config.APPLE_DEVELOPER_TOKEN };
  }
  if (config.APPLE_TEAM_ID && config.APPLE_KEY_ID && config.APPLE_PRIVATE_KEY) {
    return {
      mode: 'key',
      teamId: config.APPLE_TEAM_ID,
      keyId: config.APPLE_KEY_ID,
      privateKey: config.APPLE_PRIVATE_KEY,
    };
  }
  return null;
}

providersRouter.get('/connections', (_request, response) => {
  const appleConfigured = Boolean(getAppleSigningCredentials());
  response.json([
    {
      provider: 'apple',
      connected: appleConfigured,
      ...(appleConfigured ? { accountLabel: 'MusicKit Ready' } : {}),
    },
    {
      provider: 'echo',
      connected: true,
      accountLabel: 'Device Library',
    },
  ]);
});

providersRouter.get('/apple/connect', (_request, response) => {
  const creds = getAppleSigningCredentials();
  if (!creds) {
    response.status(503).json({
      error: 'PROVIDER_NOT_CONFIGURED',
      message:
        'Apple Music developer token is not configured on the backend. Set APPLE_DEVELOPER_TOKEN or APPLE_TEAM_ID, APPLE_KEY_ID, and APPLE_PRIVATE_KEY in backend/.env.',
    });
    return;
  }

  try {
    if (creds.mode === 'static') {
      response.json({
        provider: 'apple',
        connected: true,
        developerToken: creds.token,
      });
      return;
    }

    const signed = createAppleDeveloperToken(creds.teamId, creds.keyId, creds.privateKey);
    response.json({
      provider: 'apple',
      connected: true,
      developerToken: signed.token,
      expiresAt: signed.expiresAt,
    });
  } catch (error) {
    response.status(500).json({
      error: 'APPLE_TOKEN_SIGN_FAILED',
      message:
        error instanceof Error
          ? `Failed to sign Apple Music developer token: ${error.message}`
          : 'Failed to sign Apple Music developer token.',
    });
  }
});

providersRouter.get('/echo/connect', (_request, response) => {
  response.json({
    provider: 'echo',
    connected: true,
    mode: 'local-import',
    message: 'Echo Music connected via device audio import.',
  });
});

providersRouter.delete('/:provider/disconnect', (request, response) => {
  const { provider } = request.params;
  if (provider !== 'apple' && provider !== 'echo') {
    response.status(404).json({ error: 'PROVIDER_NOT_FOUND', message: 'Unknown provider.' });
    return;
  }
  response.json({ provider, connected: false });
});
