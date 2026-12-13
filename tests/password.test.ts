import { describe, expect, it } from "vitest";

import { hashPassword, verifyPassword } from "../src/shared/security/password";

describe("password hashing", () => {
  it("verifies the original password", async () => {
    const hash = await hashPassword("correct horse battery staple");

    await expect(
      verifyPassword(hash, "correct horse battery staple"),
    ).resolves.toBe(true);
  });

  it("rejects a different password", async () => {
    const hash = await hashPassword("correct horse battery staple");

    await expect(verifyPassword(hash, "wrong password")).resolves.toBe(false);
  });
});
