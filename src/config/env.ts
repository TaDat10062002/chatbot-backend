import { config } from 'dotenv';
import { z } from 'zod';

config({ quiet: true });

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  SUPABASE_URL: z.string().trim().min(1).refine((value) => {
    try {
      const url = new URL(value);
      return ['http:', 'https:'].includes(url.protocol) && Boolean(url.hostname)
        && !url.username && !url.password && !url.search && !url.hash;
    } catch {
      return false;
    }
  }, 'Must be an HTTP(S) Supabase project URL'),
  SUPABASE_SECRET_KEY: z.string().trim().regex(/^sb_secret_[A-Za-z0-9_-]+$/),
  // Reserved for future user authentication; not required by the admin client.
  SUPABASE_PUBLISHABLE_KEY: z.union([
    z.string().trim().regex(/^sb_publishable_[A-Za-z0-9_-]+$/), z.literal(''),
  ]).optional(),
  SUPABASE_JWKS_URL: z.union([
    z.url({ protocol: /^https$/ }), z.literal(''),
  ]).optional(),
  OPENAI_API_KEY: z.string().trim().min(1),
  OPENAI_MODEL: z.string().trim().min(1),
  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'debug']).default('info'),
  LOG_DIR: z.string().trim().min(1).default('logs'),
  CORS_ORIGIN: z.string().trim().refine((value) => {
    if (value === '*') return true;
    try {
      const url = new URL(value);
      return ['http:', 'https:'].includes(url.protocol) && url.origin === value;
    } catch {
      return false;
    }
  }, 'Must be one HTTP(S) origin or *'),
});

export type Env = z.infer<typeof envSchema>;

const result = envSchema.safeParse(process.env);

if (!result.success) {
  // Only names are reported: Zod issues can contain environment values.
  const fields = [...new Set(result.error.issues.map((issue) => issue.path.join('.')))];
  throw new Error(`Invalid environment variables: ${fields.join(', ')}`);
}

export const env = result.data;
