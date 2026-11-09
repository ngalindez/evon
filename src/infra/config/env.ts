import { z } from 'zod'

/**
 * Environment schema for Evon. Validated lazily via getEnv() — NEVER at import time — so that
 * `next build` (and the client bundle analysis) don't require real secrets to be present.
 */
const envSchema = z.object({
  // Neon: pooled URL for queries, direct URL for migrations.
  DATABASE_URL: z.string().url(),
  DIRECT_URL: z.string().url(),

  // Auth.js session secret.
  AUTH_SECRET: z.string().min(1),

  // Shared secret the Vercel Cron request must carry (Authorization: Bearer <CRON_SECRET>).
  CRON_SECRET: z.string().min(1),

  // Resend (email). Optional until notifications are wired.
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
  // Evon team address(es), comma-separated, for cron and device alerts. Optional: alerts are
  // only logged without it.
  OPS_ALERT_EMAIL: z.string().optional(),

  // Cloudflare R2 (S3-compatible). Optional until storage is wired.
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_BUCKET: z.string().optional(),

  TUYA_ACCESS_KEY: z.string().min(1),
  TUYA_SECRET_KEY: z.string().min(1),
  TUYA_API_BASE: z.string().url(),

  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
})

export type Env = z.infer<typeof envSchema>

let cached: Env | null = null

/** Parse and validate process.env once, on first use. Throws if required vars are missing. */
export function getEnv(): Env {
  if (cached) return cached
  const parsed = envSchema.safeParse(process.env)
  if (!parsed.success) {
    throw new Error(`Invalid environment variables:\n${parsed.error.toString()}`)
  }
  cached = parsed.data
  return cached
}
