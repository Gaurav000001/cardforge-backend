import "dotenv/config";

import { z } from "zod";

/**
 * Every environment variable the application reads must be declared here.
 * This keeps configuration mistakes (missing secrets, wrong durations) from
 * turning into confusing runtime errors later.
 */
const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),

  PORT: z.coerce.number().int().positive().default(3000),

  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),

  FRONTEND_URL: z.string().url().default("http://localhost:5173"),

  PUBLIC_BASE_URL: z.string().url().default("http://localhost:3000"),

  SECRET_KEY: z.string().min(32, "SECRET_KEY must be at least 32 characters"),

  // jsonwebtoken accepts values such as "15m", "1h" or "7d".
  ACCESS_TOKEN_MAX_AGE: z
    .string()
    .regex(/^\d+\s*(ms|s|m|h|d)$/, "ACCESS_TOKEN_MAX_AGE must look like 15m or 1h")
    .default("15m"),

  REFRESH_TOKEN_MAX_AGE_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .default(2592000),

  MAIL_TRANSPORT: z.enum(["console", "smtp"]).default("console"),
  MAIL_FROM: z.string().min(1).default("CardForge <no-reply@cardforge.local>"),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment configuration:");

  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
  }

  process.exit(1);
}

export const env = parsed.data;

export const isProduction = env.NODE_ENV === "production";
