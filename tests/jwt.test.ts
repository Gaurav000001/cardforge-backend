import { describe, expect, it } from "vitest";

import {
  createAccessToken,
  verifyAccessToken,
} from "../src/shared/security/jwt";

describe("access tokens", () => {
  it("round-trips the user and tenant ids", () => {
    const token = createAccessToken(42, 7);
    const payload = verifyAccessToken(token);

    expect(payload.userId).toBe(42);
    expect(payload.tenantId).toBe(7);
  });

  it("rejects a tampered token", () => {
    const token = createAccessToken(42, 7);

    expect(() => verifyAccessToken(`${token}x`)).toThrow();
  });
});
