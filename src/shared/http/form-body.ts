import { AppError } from "../errors/app-error.js";

/**
 * Multipart forms send every value as a string, and empty inputs arrive as "".
 * These helpers turn a raw body into something Zod can validate.
 */
export function cleanFormBody(
  raw: Record<string, unknown>,
): Record<string, unknown> {
  const body: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(raw)) {
    if (value === "" || value === undefined || value === null) {
      continue;
    }

    body[key] = value;
  }

  return body;
}

export function parseJsonField(
  body: Record<string, unknown>,
  key: string,
): void {
  const value = body[key];

  if (typeof value !== "string") {
    return;
  }

  try {
    body[key] = JSON.parse(value);
  } catch {
    throw new AppError(
      400,
      "INVALID_JSON_FIELD",
      `The "${key}" field must contain valid JSON.`,
    );
  }
}

export function parseNumberField(
  body: Record<string, unknown>,
  key: string,
): void {
  const value = body[key];

  if (typeof value === "string") {
    body[key] = Number(value);
  }
}

export function parseBooleanField(
  body: Record<string, unknown>,
  key: string,
): void {
  const value = body[key];

  if (value === "true" || value === "1") {
    body[key] = true;
  } else if (value === "false" || value === "0") {
    body[key] = false;
  }
}
