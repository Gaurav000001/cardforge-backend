import { z } from "zod";

import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "./auth.constants.js";

export interface PasswordRule {
  id: string;
  message: string;
  test: (value: string) => boolean;
}

/**
 * The password policy for the whole API. Every endpoint that accepts a new
 * password (tenant signup and invite acceptance) validates through
 * `passwordSchema`, so the rules only ever need to change here.
 *
 * Keep this list in sync with `cardforge-frontend/src/lib/password.ts`, which
 * renders the same rules as a live checklist in the signup forms.
 */
export const PASSWORD_RULES: readonly PasswordRule[] = [
  {
    id: "length",
    message: `Use at least ${PASSWORD_MIN_LENGTH} characters.`,
    test: (value) => value.length >= PASSWORD_MIN_LENGTH,
  },
  {
    id: "lowercase",
    message: "Include at least one lowercase letter.",
    test: (value) => /[a-z]/.test(value),
  },
  {
    id: "uppercase",
    message: "Include at least one uppercase letter.",
    test: (value) => /[A-Z]/.test(value),
  },
  {
    id: "number",
    message: "Include at least one number.",
    test: (value) => /[0-9]/.test(value),
  },
  {
    id: "special",
    message: "Include at least one special character.",
    test: (value) => /[^A-Za-z0-9\s]/.test(value),
  },
];

function unmetRules(value: string): PasswordRule[] {
  return PASSWORD_RULES.filter((rule) => !rule.test(value));
}

export const passwordSchema = z
  .string()
  .max(
    PASSWORD_MAX_LENGTH,
    `Use at most ${PASSWORD_MAX_LENGTH} characters.`,
  )
  .superRefine((value, ctx) => {
    const unmet = unmetRules(value);

    if (unmet.length === 0) {
      return;
    }

    // When the value is too short, report only that: listing every character
    // class as well just buries the message the user needs to act on.
    const reported =
      value.length < PASSWORD_MIN_LENGTH ? unmet.slice(0, 1) : unmet;

    for (const rule of reported) {
      ctx.addIssue({ code: "custom", message: rule.message });
    }
  });
