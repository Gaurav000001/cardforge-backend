import { env } from "./env.js";

export const AUTH_CONFIG = {
  accessTokenMaxAge: env.ACCESS_TOKEN_MAX_AGE,
  refreshTokenMaxAgeSeconds: env.REFRESH_TOKEN_MAX_AGE_SECONDS,
  refreshTokenMaxAgeMs: env.REFRESH_TOKEN_MAX_AGE_SECONDS * 1000,
} as const;
