import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import app from "../src/app";
import { prisma } from "../src/config/prisma";
import { hashPassword } from "../src/shared/security/password";
import { hashOtp, hashToken } from "../src/shared/security/tokens";

const suffix = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
const ownerEmail = `owner-${suffix}@example.com`;
const teammateEmail = `teammate-${suffix}@example.com`;
const password = "Correct-Horse-1";
const verificationCode = "123456";
const inviteToken = `invite-token-${suffix}`;

let tenantId: number | undefined;
let accessToken = "";

beforeAll(async () => {
  await prisma.signupVerification.create({
    data: {
      email: ownerEmail,
      tenantName: "Riverside Academy",
      firstName: "Asha",
      lastName: "Kumar",
      passwordHash: await hashPassword(password),
      codeHash: hashOtp(verificationCode),
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    },
  });
});

afterAll(async () => {
  await prisma.userInvite.deleteMany({
    where: { email: { in: [ownerEmail, teammateEmail] } },
  });
  await prisma.user.deleteMany({
    where: { email: { in: [ownerEmail, teammateEmail] } },
  });
  await prisma.signupVerification.deleteMany({
    where: { email: ownerEmail },
  });

  if (tenantId) {
    await prisma.tenant.deleteMany({ where: { id: tenantId } });
  }

  await prisma.$disconnect();
});

describe("signup verification", () => {
  it("rejects an incorrect code and counts the attempt", async () => {
    const response = await request(app)
      .post("/api/auth/signup/verify")
      .send({ email: ownerEmail, code: "000000" });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("INVALID_SIGNUP_CODE");

    const verification = await prisma.signupVerification.findFirst({
      where: { email: ownerEmail },
    });

    expect(verification?.attempts).toBe(1);
  });

  it("creates the tenant and the owner account", async () => {
    const response = await request(app)
      .post("/api/auth/signup/verify")
      .send({ email: ownerEmail, code: verificationCode });

    expect(response.status).toBe(200);
    expect(response.body.data.user.role).toBe("owner");
    expect(response.body.data.tenant.name).toBe("Riverside Academy");
    expect(typeof response.body.data.accessToken).toBe("string");
    expect(response.headers["set-cookie"]?.join(";")).toContain("refreshToken=");

    accessToken = response.body.data.accessToken;
    tenantId = response.body.data.tenant.id;
  });

  it("does not allow the same code to be used twice", async () => {
    const response = await request(app)
      .post("/api/auth/signup/verify")
      .send({ email: ownerEmail, code: verificationCode });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("SIGNUP_NOT_FOUND");
  });
});

describe("login", () => {
  it("accepts the password set during signup", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .send({ email: ownerEmail, password });

    expect(response.status).toBe(200);
    expect(response.body.data.user.email).toBe(ownerEmail);
    expect(typeof response.body.data.accessToken).toBe("string");
  });

  it("rejects an incorrect password", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .send({ email: ownerEmail, password: "definitely-wrong" });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("INVALID_CREDENTIALS");
  });
});

describe("team invites", () => {
  it("creates an invite for a new teammate", async () => {
    const response = await request(app)
      .post("/api/users/invites")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ email: teammateEmail, role: "operator" });

    expect(response.status).toBe(201);
    expect(response.body.data.email).toBe(teammateEmail);
    expect(response.body.data.role).toBe("operator");
  });

  it("rejects a second invite for the same address", async () => {
    const response = await request(app)
      .post("/api/users/invites")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ email: teammateEmail });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("INVITE_ALREADY_PENDING");
  });

  it("previews and accepts the invite", async () => {
    // The real token only exists in the email. Swapping the hash lets us test
    // the public invite endpoints with a token we know.
    await prisma.userInvite.updateMany({
      where: { email: teammateEmail },
      data: { tokenHash: hashToken(inviteToken) },
    });

    const preview = await request(app).get(
      `/api/auth/invites/${inviteToken}`,
    );

    expect(preview.status).toBe(200);
    expect(preview.body.data.tenantName).toBe("Riverside Academy");
    expect(preview.body.data.email).toBe(teammateEmail);

    const accepted = await request(app)
      .post("/api/auth/invites/accept")
      .send({
        token: inviteToken,
        firstName: "Ravi",
        lastName: "Shah",
        password,
      });

    expect(accepted.status).toBe(200);
    expect(accepted.body.data.user.role).toBe("operator");
    expect(typeof accepted.body.data.accessToken).toBe("string");
  });

  it("does not allow the invite to be accepted twice", async () => {
    const response = await request(app)
      .post("/api/auth/invites/accept")
      .send({
        token: inviteToken,
        firstName: "Ravi",
        password,
      });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("INVITE_NOT_FOUND");
  });

  it("lists the owner and the new teammate", async () => {
    const response = await request(app)
      .get("/api/users")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(2);
  });
});

describe("team permissions", () => {
  it("prevents an operator from inviting users", async () => {
    const login = await request(app)
      .post("/api/auth/login")
      .send({ email: teammateEmail, password });

    const operatorToken = login.body.data.accessToken;

    const response = await request(app)
      .post("/api/users/invites")
      .set("Authorization", `Bearer ${operatorToken}`)
      .send({ email: `blocked-${suffix}@example.com` });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  });
});
