import { z } from 'zod';

const nodeEnvSchema = z.enum(['development', 'production', 'test', 'staging']);

export const envSchema = z
  .object({
    NODE_ENV: nodeEnvSchema.default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    REDIS_URL: z.string().min(1).optional(),
    REDIS_HOST: z.string().min(1).optional(),
    JWT_ACCESS_SECRET: z
      .string()
      .min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
    JWT_REFRESH_SECRET: z
      .string()
      .min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  })
  .superRefine((data, ctx) => {
    if (!data.REDIS_URL && !data.REDIS_HOST) {
      ctx.addIssue({
        code: 'custom',
        path: ['REDIS_URL'],
        message: 'Either REDIS_URL or REDIS_HOST is required',
      });
    }
  });

export type EnvConfig = z.infer<typeof envSchema>;

/**
 * Nest ConfigModule validate hook.
 * Throws at bootstrap if required environment variables are missing/invalid.
 */
export function validate(config: Record<string, unknown>): EnvConfig {
  const result = envSchema.safeParse(config);

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => {
        const path = issue.path.length ? issue.path.join('.') : '(root)';
        return `  - ${path}: ${issue.message}`;
      })
      .join('\n');

    throw new Error(`Environment validation failed:\n${details}`);
  }

  return result.data;
}
