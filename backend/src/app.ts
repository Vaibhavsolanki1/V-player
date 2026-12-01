import express from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { config } from './config.js';
import { openApiSpec } from './docs/openapi.js';
import { healthRouter } from './routes/health.js';
import { mediaRouter } from './routes/media.js';
import { providersRouter } from './routes/providers.js';

export const app = express();

const defaultAllowedOrigins = new Set([
  'http://localhost',
  'https://localhost',
  'capacitor://localhost',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
]);

if (config.CORS_ORIGINS) {
  for (const origin of config.CORS_ORIGINS.split(',')) {
    const trimmed = origin.trim();
    if (trimmed) defaultAllowedOrigins.add(trimmed);
  }
}

app.use((request, response, next) => {
  const origin = request.headers.origin;
  if (
    origin &&
    (defaultAllowedOrigins.has(origin) ||
      /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/.test(
        origin,
      ))
  ) {
    response.setHeader('Access-Control-Allow-Origin', origin);
    response.setHeader('Vary', 'Origin');
    response.setHeader('Access-Control-Allow-Credentials', 'true');
    response.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
    response.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  }

  if (request.method === 'OPTIONS') {
    response.status(204).end();
    return;
  }
  next();
});

app.use('/docs', helmet({ contentSecurityPolicy: false }), swaggerUiServe(), swaggerUiSetup());
app.use(helmet());
app.use(express.json({ limit: '1mb' }));

app.get('/api/v1/openapi.json', (_request, response) => {
  response.json(openApiSpec);
});
app.use('/api/v1/providers', providersRouter);
app.use('/api/v1/media', mediaRouter);
app.use('/api/v1/health', healthRouter);

app.use((_request, response) => {
  response.status(404).json({ error: 'Not Found' });
});

function swaggerUiServe() {
  return swaggerUi.serve;
}

function swaggerUiSetup() {
  return swaggerUi.setup(openApiSpec);
}
