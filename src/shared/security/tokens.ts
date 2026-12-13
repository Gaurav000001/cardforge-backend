import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";

import { env } from "../../config/env.js";

/** A six-digit numeric one-time password. */
export function generateOtp(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function hashOtp(code: string): string {
  // HMAC keeps the stored hash useless without the server secret.
  return createHmac("sha256", env.SECRET_KEY).update(code).digest("hex");
}

export function otpMatches(code: string, storedHash: string): boolean {
  const candidate = Buffer.from(hashOtp(code), "hex");
  const expected = Buffer.from(storedHash, "hex");

  return (
    candidate.length === expected.length && timingSafeEqual(candidate, expected)
  );
}

/** A high-entropy token used in invite links. */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
