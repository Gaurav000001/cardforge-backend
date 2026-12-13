import { describe, expect, it } from "vitest";

import {
  PASSWORD_RULES,
  passwordSchema,
} from "../src/modules/auth/password-policy";

function messages(value: string): string[] {
  const result = passwordSchema.safeParse(value);

  return result.success
    ? []
    : result.error.issues.map((issue) => issue.message);
}

describe("password policy", () => {
  it("accepts a password that meets every rule", () => {
    expect(passwordSchema.safeParse("Str0ng!Pass").success).toBe(true);
  });

  it("rejects a password shorter than eight characters", () => {
    expect(messages("Ab1!")).toEqual(["Use at least 8 characters."]);
  });

  it("reports every missing character class", () => {
    expect(messages("alllowercase")).toEqual([
      "Include at least one uppercase letter.",
      "Include at least one number.",
      "Include at least one special character.",
    ]);
  });

  it("does not treat whitespace as a special character", () => {
    expect(messages("Abcdefg1 ")).toContain(
      "Include at least one special character.",
    );
  });

  it("exposes the rules in display order for clients", () => {
    expect(PASSWORD_RULES.map((rule) => rule.id)).toEqual([
      "length",
      "lowercase",
      "uppercase",
      "number",
      "special",
    ]);
  });
});
