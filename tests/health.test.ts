import request from "supertest";
import { describe, expect, it } from "vitest";

import app from "../src/app";

describe("health endpoints", () => {
  it("returns the service status", async () => {
    const response = await request(app).get("/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      data: {
        status: "ok",
        service: "cardforge-backend",
      },
    });
  });

  it("uses the standard error envelope for unknown routes", async () => {
    const response = await request(app).get("/api/does-not-exist");

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("ROUTE_NOT_FOUND");
    expect(typeof response.body.error.message).toBe("string");
  });

  it("rejects protected routes without an access token", async () => {
    const response = await request(app).get("/api/tenant");

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("ACCESS_TOKEN_MISSING");
  });
});
