import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  MONGODB_URI: z
    .string()
    .trim()
    .min(1, 'MONGODB_URI is required. Copy .env.example to .env.')
    .refine(
      (v) => v.startsWith('mongodb://') || v.startsWith('mongodb+srv://'),
      'MONGODB_URI must start with mongodb:// or mongodb+srv://'
    ),
  JWT_SECRET: z
    .string()
    .min(32, 'JWT_SECRET must be at least 32 characters long.'),
  WEB_ORIGIN: z.string().trim().optional(),
  ALLOW_REGISTRATION: z
    .enum(['true', 'false', '1', '0'])
    .optional()
    .default('true'),
});

export type AppEnv = {
  nodeEnv: 'development' | 'production' | 'test';
  port: number;
  mongodbUri: string;
  jwtSecret: string;
  webOrigins: string[] | true;
  allowRegistration: boolean;
};

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  const { NODE_ENV, PORT, MONGODB_URI, JWT_SECRET, WEB_ORIGIN, ALLOW_REGISTRATION } =
    parsed.data;

  if (
    NODE_ENV === 'production' &&
    /replace-this|development-secret|changeme/i.test(JWT_SECRET)
  ) {
    throw new Error(
      'Invalid environment configuration: JWT_SECRET cannot be a placeholder value in production.'
    );
  }

  const origins = WEB_ORIGIN
    ? WEB_ORIGIN.split(',')
        .map((o) => o.trim())
        .filter(Boolean)
    : [];

  return {
    nodeEnv: NODE_ENV,
    port: PORT,
    mongodbUri: MONGODB_URI,
    jwtSecret: JWT_SECRET,
    webOrigins: origins.length > 0 ? origins : true,
    allowRegistration: ALLOW_REGISTRATION === 'true' || ALLOW_REGISTRATION === '1',
  };
}
