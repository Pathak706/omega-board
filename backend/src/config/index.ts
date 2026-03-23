import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.string().default('3001').transform(Number),
  HOST: z.string().default('localhost'),
  DATABASE_URL: z.string(),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ACCESS_EXPIRES_IN: z.string().default('4h'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  RATE_LIMIT_WINDOW_MS: z.string().default('60000').transform(Number), // 1 minute window
  RATE_LIMIT_MAX_REQUESTS: z.string().default('1000').transform(Number), // 1000 requests per minute (Railway env may override)
  MEILISEARCH_HOST: z.string().default('http://localhost:7700'),
  MEILISEARCH_API_KEY: z.string().default(''),
  // Azure AD (optional - for SSO)
  AZURE_AD_TENANT_ID: z.string().optional(),
  AZURE_AD_CLIENT_ID: z.string().optional(),
  AZURE_AD_CLIENT_SECRET: z.string().optional(),
  AZURE_AD_REDIRECT_URI: z.string().default('http://localhost:3001/api/v1/auth/azure/callback'),
  // MinIO / S3-compatible storage (optional — falls back to local disk)
  MINIO_ENDPOINT: z.string().optional(),
  MINIO_PORT: z.string().default('9000').transform(Number),
  MINIO_ACCESS_KEY: z.string().optional(),
  MINIO_SECRET_KEY: z.string().optional(),
  MINIO_BUCKET: z.string().default('omega-uploads'),
  MINIO_USE_SSL: z.string().default('false').transform((v) => v === 'true'),
  MINIO_PUBLIC_URL: z.string().optional(), // Public URL prefix for serving files (e.g., https://cdn.example.com)
  // Email (Resend)
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default('Omega Board <notifications@updates.omega-board.com>'),
  // Omega Sync API Key
  OMEGA_SYNC_API_KEY: z.string().optional(),
  // Anthropic API Key (for diary scan AI extraction)
  ANTHROPIC_API_KEY: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:', parsed.error.flatten().fieldErrors);
  throw new Error('Invalid environment variables');
}

const env = parsed.data;

export const config = {
  nodeEnv: env.NODE_ENV,
  port: env.PORT,
  host: env.HOST,
  databaseUrl: env.DATABASE_URL,
  jwt: {
    accessSecret: env.JWT_ACCESS_SECRET,
    refreshSecret: env.JWT_REFRESH_SECRET,
    accessExpiresIn: env.JWT_ACCESS_EXPIRES_IN,
    refreshExpiresIn: env.JWT_REFRESH_EXPIRES_IN,
  },
  corsOrigin: env.CORS_ORIGIN,
  rateLimitWindowMs: env.RATE_LIMIT_WINDOW_MS,
  rateLimitMaxRequests: env.RATE_LIMIT_MAX_REQUESTS,
  meilisearchHost: env.MEILISEARCH_HOST,
  meilisearchApiKey: env.MEILISEARCH_API_KEY,
  azureAd: {
    tenantId: env.AZURE_AD_TENANT_ID,
    clientId: env.AZURE_AD_CLIENT_ID,
    clientSecret: env.AZURE_AD_CLIENT_SECRET,
    redirectUri: env.AZURE_AD_REDIRECT_URI,
    enabled: !!(env.AZURE_AD_TENANT_ID && env.AZURE_AD_CLIENT_ID && env.AZURE_AD_CLIENT_SECRET),
  },
  minio: {
    endpoint: env.MINIO_ENDPOINT,
    port: env.MINIO_PORT,
    accessKey: env.MINIO_ACCESS_KEY,
    secretKey: env.MINIO_SECRET_KEY,
    bucket: env.MINIO_BUCKET,
    useSSL: env.MINIO_USE_SSL,
    publicUrl: env.MINIO_PUBLIC_URL,
    enabled: !!(env.MINIO_ENDPOINT && env.MINIO_ACCESS_KEY && env.MINIO_SECRET_KEY),
  },
  email: {
    resendApiKey: env.RESEND_API_KEY,
    from: env.EMAIL_FROM,
    enabled: !!env.RESEND_API_KEY,
  },
  omegaSyncApiKey: env.OMEGA_SYNC_API_KEY,
  anthropicApiKey: env.ANTHROPIC_API_KEY,
} as const;

export type Config = typeof config;
