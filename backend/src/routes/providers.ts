import { Router } from 'express';

export const providersRouter = Router();

providersRouter.get('/connections', (_request, response) => {
  response.json([
    { provider: 'spotify', connected: false },
    { provider: 'apple', connected: false },
  ]);
});

providersRouter.get('/spotify/connect', (_request, response) => {
  response.status(503).json({
    error: 'PROVIDER_NOT_CONFIGURED',
    message: 'Spotify OAuth is not configured on the backend.',
  });
});

providersRouter.get('/apple/connect', (_request, response) => {
  response.status(503).json({
    error: 'PROVIDER_NOT_CONFIGURED',
    message: 'Apple Music developer token is not configured on the backend.',
  });
});
