import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import app from "../src/app";
import { prisma } from "../src/config/prisma";
import { createAccessToken } from "../src/shared/security/jwt";
import { hashPassword } from "../src/shared/security/password";
import { storage } from "../src/shared/storage/index.js";

const suffix = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
const email = `cards-owner-${suffix}@example.com`;
const password = "correct horse battery staple";

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

let tenantId = 0;
let token = "";
let organizationTypeId = 0;

let organizationId = 0;
let personId = 0;
let membershipTypeId = 0;
let membershipId = 0;
let templateId = 0;
let versionId = 0;
let cardId = 0;
let cardNumber = "";

function asUser(method: "get" | "post" | "patch" | "delete", path: string) {
  return request(app)[method](path).set("Authorization", `Bearer ${token}`);
}

beforeAll(async () => {
  const tenant = await prisma.tenant.create({
    data: { name: `Cards Vendor ${suffix}` },
    select: { id: true },
  });

  tenantId = tenant.id;

  const user = await prisma.user.create({
    data: {
      tenantId,
      firstName: "Owner",
      email,
      password: await hashPassword(password),
      role: "owner",
      emailVerifiedAt: new Date(),
    },
    select: { id: true },
  });

  token = createAccessToken(user.id, tenantId);

  const type = await prisma.organizationType.findFirstOrThrow({
    select: { id: true },
  });

  organizationTypeId = type.id;
});

afterAll(async () => {
  await prisma.issuedCard.deleteMany({ where: { tenantId } });
  await prisma.cardTemplateVersion.deleteMany({
    where: { template: { tenantId } },
  });
  await prisma.cardTemplate.deleteMany({ where: { tenantId } });
  await prisma.organizationMembership.deleteMany({ where: { tenantId } });
  await prisma.customFieldDefinition.deleteMany({ where: { tenantId } });
  await prisma.membershipType.deleteMany({ where: { tenantId } });
  await prisma.person.deleteMany({ where: { tenantId } });
  await prisma.organization.deleteMany({ where: { tenantId } });

  const attachments = await prisma.attachment.findMany({
    where: { tenantId },
    select: { id: true, path: true },
  });

  for (const attachment of attachments) {
    await storage.delete(attachment.path).catch(() => undefined);
  }

  await prisma.attachment.deleteMany({ where: { tenantId } });
  await prisma.user.deleteMany({ where: { tenantId } });
  await prisma.tenant.deleteMany({ where: { id: tenantId } });
  await prisma.$disconnect();
});

const frontLayout = {
  schemaVersion: 1,
  widthMm: 85.6,
  heightMm: 54,
  background: "#ffffff",
  elements: [
    {
      id: "photo",
      type: "image",
      xMm: 4,
      yMm: 4,
      widthMm: 20,
      heightMm: 24,
      source: "binding",
      value: "person.photoUrl",
      fit: "cover",
    },
    {
      id: "name",
      type: "text",
      xMm: 28,
      yMm: 6,
      widthMm: 50,
      heightMm: 8,
      text: "{{person.firstName}} {{person.lastName}}",
      fontSizePt: 12,
    },
    {
      id: "organization",
      type: "text",
      xMm: 4,
      yMm: 34,
      widthMm: 60,
      heightMm: 8,
      text: "{{organization.name}}",
      fontSizePt: 9,
    },
    {
      id: "qr",
      type: "qr",
      xMm: 64,
      yMm: 30,
      widthMm: 16,
      heightMm: 16,
      value: "{{cardNumber}}",
    },
  ],
};

const backLayout = {
  schemaVersion: 1,
  widthMm: 85.6,
  heightMm: 54,
  background: "#f8fafc",
  elements: [
    {
      id: "note",
      type: "text",
      xMm: 4,
      yMm: 4,
      widthMm: 70,
      heightMm: 10,
      text: "If found, return to {{organization.name}}",
      fontSizePt: 8,
    },
  ],
};

describe("people", () => {
  it("creates a person with a photo", async () => {
    const response = await asUser("post", "/api/people")
      .field("firstName", "Asha")
      .field("lastName", "Kumar")
      .attach("photo", PNG_1X1, "asha.png");

    expect(response.status).toBe(201);
    expect(response.body.data.firstName).toBe("Asha");
    expect(response.body.data.photoAttachment).not.toBeNull();

    personId = response.body.data.id;
  });
});

describe("memberships", () => {
  it("creates an organization and a membership type", async () => {
    const organization = await asUser("post", "/api/organizations").send({
      name: "Riverside School",
      organizationTypeId,
      code: `RVS-${suffix}`,
    });

    expect(organization.status).toBe(201);
    organizationId = organization.body.data.id;

    const type = await asUser("post", "/api/membership-types").send({
      code: `STAFF-${suffix}`.slice(0, 40),
      name: "Staff",
    });

    expect(type.status).toBe(201);
    membershipTypeId = type.body.data.id;
  });

  it("creates and updates a membership with custom fields", async () => {
    const membership = await asUser("post", "/api/memberships").send({
      organizationId,
      personId,
      membershipTypeId,
      externalIdentifier: `EMP-${suffix}`,
      validUntil: "2030-12-31",
    });

    expect(membership.status).toBe(201);
    membershipId = membership.body.data.id;

    const field = await asUser(
      "post",
      `/api/organizations/${organizationId}/fields`,
    ).send({
      membershipTypeId,
      fieldKey: "shirt_size",
      label: "Shirt size",
      dataType: "select",
      options: ["S", "M", "L"],
    });

    expect(field.status).toBe(201);

    const invalid = await asUser(
      "patch",
      `/api/memberships/${membershipId}`,
    ).send({ customData: { shirt_size: "XXL" } });

    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe("INVALID_CUSTOM_FIELD_VALUE");

    const valid = await asUser("patch", `/api/memberships/${membershipId}`).send(
      { customData: { shirt_size: "M" } },
    );

    expect(valid.status).toBe(200);
    expect(valid.body.data.customData.shirt_size).toBe("M");
  });

  it("rejects duplicate active memberships", async () => {
    const response = await asUser("post", "/api/memberships").send({
      organizationId,
      personId,
      membershipTypeId,
    });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("MEMBERSHIP_EXISTS");
  });
});

describe("templates", () => {
  it("creates a template, a version and publishes it", async () => {
    const template = await asUser("post", "/api/templates").send({
      name: `Staff card ${suffix}`,
      organizationId,
      membershipTypeId,
    });

    expect(template.status).toBe(201);
    templateId = template.body.data.id;

    const version = await asUser(
      "post",
      `/api/templates/${templateId}/versions`,
    ).send({ frontLayout, backLayout });

    expect(version.status).toBe(201);
    expect(version.body.data.widthMm).toBe(85.6);

    versionId = version.body.data.id;

    const published = await asUser(
      "post",
      `/api/templates/${templateId}/versions/${versionId}/publish`,
    );

    expect(published.status).toBe(200);
    expect(published.body.data.status).toBe("published");
  });

  it("rejects an invalid layout", async () => {
    const response = await asUser(
      "post",
      `/api/templates/${templateId}/versions`,
    ).send({
      frontLayout: { schemaVersion: 2, widthMm: 85.6, heightMm: 54, elements: [] },
    });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("cards", () => {
  it("issues a card with an org-based number", async () => {
    const response = await asUser("post", "/api/cards").send({
      membershipId,
      templateVersionId: versionId,
    });

    expect(response.status).toBe(201);

    const code = `RVS${suffix.replace(/-/g, "")}`;

    expect(response.body.data.cardNumber).toMatch(
      new RegExp(`^${code}-\\d{4}-000001$`),
    );

    cardId = response.body.data.id;
    cardNumber = response.body.data.cardNumber;

    expect(response.body.data.snapshotData.person.firstName).toBe("Asha");
    expect(response.body.data.snapshotData.membership.customData.shirt_size).toBe(
      "M",
    );
  });

  it("renders the front SVG with resolved images and a QR code", async () => {
    const response = await asUser(
      "get",
      `/api/cards/${cardId}/render.svg?side=front`,
    );

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("image/svg+xml");

    const svg = response.body.toString("utf8");

    expect(svg).toContain("Asha Kumar");
    expect(svg).toContain("data:image/webp;base64,");
    expect(svg).toContain("<svg");
  });

  it("renders the back SVG", async () => {
    const response = await asUser(
      "get",
      `/api/cards/${cardId}/render.svg?side=back`,
    );

    expect(response.status).toBe(200);

    expect(response.body.toString("utf8")).toContain("Riverside School");
  });

  it("renders a single-card PDF", async () => {
    const response = await asUser(
      "get",
      `/api/cards/${cardId}/render.pdf`,
    );

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("application/pdf");
    expect(response.body.subarray(0, 4).toString()).toBe("%PDF");
  }, 30_000);

  it("renders an A4 print sheet for both sides", async () => {
    const response = await asUser("post", "/api/cards/print").send({
      cardIds: [cardId],
      side: "both",
    });

    expect(response.status).toBe(200);
    expect(response.body.subarray(0, 4).toString()).toBe("%PDF");
  }, 30_000);

  it("revokes the card", async () => {
    const response = await asUser("post", `/api/cards/${cardId}/revoke`);

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe("revoked");
  });

  it("lists cards for the tenant", async () => {
    const response = await asUser("get", `/api/cards?search=${cardNumber}`);

    expect(response.status).toBe(200);
    expect(response.body.meta.total).toBe(1);
  });
});
