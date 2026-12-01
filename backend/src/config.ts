import 'dotenv/config';
import { z } from 'zod';

const optionalNonEmpty = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
  z.string().optional(),
);

const configSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z
      .string()
      .url()
      .refine((value) => {
        const protocol = new URL(value).protocol;
        return protocol === 'postgres:' || protocol === 'postgresql:';
      }, 'DATABASE_URL must use the PostgreSQL protocol')
      .optional(),
  ),
  CORS_ORIGINS: optionalNonEmpty,
  APPLE_DEVELOPER_TOKEN: optionalNonEmpty,
  APPLE_TEAM_ID: optionalNonEmpty,
  APPLE_KEY_ID: optionalNonEmpty,
  APPLE_PRIVATE_KEY: optionalNonEmpty,
});

const result = configSchema.safeParse(process.env);

if (!result.success) {
  throw new Error(`Invalid environment configuration: ${result.error.message}`);
}

export const config = result.data;
