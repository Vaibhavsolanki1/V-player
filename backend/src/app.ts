import express from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { openApiSpec } from './docs/openapi.js';
import { healthRouter } from './routes/health.js';
import { providersRouter } from './routes/providers.js';

export const app = express();

app.use('/docs', helmet({ contentSecurityPolicy: false }), swaggerUi.serve, swaggerUi.setup(openApiSpec));
app.use(helmet());
app.use(express.json({ limit: '1mb' }));

app.get('/api/v1/openapi.json', (_request, response) => {
  response.json(openApiSpec);
});
app.use('/api/v1/providers', providersRouter);
app.use('/api/v1/health', healthRouter);

app.use((_request, response) => {
  response.status(404).json({ error: 'Not Found' });
});
