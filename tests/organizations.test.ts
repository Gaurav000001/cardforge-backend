import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import app from "../src/app";
import { prisma } from "../src/config/prisma";
import { createAccessToken } from "../src/shared/security/jwt";
import { hashPassword } from "../src/shared/security/password";

const suffix = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
const ownerEmail = `org-owner-${suffix}@example.com`;
const operatorEmail = `org-operator-${suffix}@example.com`;
const password = "correct horse battery staple";

let tenantId = 0;
let ownerToken = "";
let operatorToken = "";
let organizationTypeId = 0;
let organizationId = 0;

beforeAll(async () => {
  const tenant = await prisma.tenant.create({
    data: { name: `Test Vendor ${suffix}` },
    select: { id: true },
  });

  tenantId = tenant.id;

  await prisma.user.createMany({
    data: [
      {
        tenantId,
        firstName: "Owner",
        email: ownerEmail,
        password: await hashPassword(password),
        role: "owner",
        emailVerifiedAt: new Date(),
      },
      {
        tenantId,
        firstName: "Operator",
        email: operatorEmail,
        password: await hashPassword(password),
        role: "operator",
        emailVerifiedAt: new Date(),
      },
    ],
  });

  const [owner, operator] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { email: ownerEmail } }),
    prisma.user.findUniqueOrThrow({ where: { email: operatorEmail } }),
  ]);

  ownerToken = createAccessToken(owner.id, tenantId);
  operatorToken = createAccessToken(operator.id, tenantId);

  const type = await prisma.organizationType.findFirstOrThrow({
    select: { id: true },
  });

  organizationTypeId = type.id;
});

afterAll(async () => {
  await prisma.contactPerson.deleteMany({
    where: { organization: { tenantId } },
  });
  await prisma.organization.deleteMany({ where: { tenantId } });
  await prisma.user.deleteMany({ where: { tenantId } });
  await prisma.tenant.deleteMany({ where: { id: tenantId } });
  await prisma.$disconnect();
});

function asOwner(method: "get" | "post" | "patch" | "delete", path: string) {
  return request(app)[method](path).set("Authorization", `Bearer ${ownerToken}`);
}

describe("organizations", () => {
  it("validates the create payload", async () => {
    const response = await asOwner("post", "/api/organizations").send({
      name: "",
      organizationTypeId: -1,
    });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(Array.isArray(response.body.error.details)).toBe(true);
  });

  it("creates an organization", async () => {
    const response = await asOwner("post", "/api/organizations").send({
      name: "Springfield High School",
      organizationTypeId,
      email: "office@springfield.example",
      code: `SPR-${suffix}`,
      address: {
        addressLine1: "12 Elm Street",
        city: "Springfield",
        postalCode: "49001",
      },
    });

    expect(response.status).toBe(201);
    expect(response.body.data.name).toBe("Springfield High School");
    expect(response.body.data.address.city).toBe("Springfield");
    expect(response.body.data.organizationType.id).toBe(organizationTypeId);

    organizationId = response.body.data.id;
  });

  it("lists organizations and searches by code", async () => {
    const response = await asOwner(
      "get",
      `/api/organizations?search=${suffix}`,
    );

    expect(response.status).toBe(200);
    expect(response.body.meta.total).toBe(1);
    expect(response.body.data[0].id).toBe(organizationId);
  });

  it("returns the organization detail with contacts", async () => {
    const response = await asOwner(
      "get",
      `/api/organizations/${organizationId}`,
    );

    expect(response.status).toBe(200);
    expect(response.body.data.contactPersons).toEqual([]);
    expect(response.body.data._count.memberships).toBe(0);
  });

  it("updates the organization", async () => {
    const response = await asOwner(
      "patch",
      `/api/organizations/${organizationId}`,
    ).send({ name: "Springfield Academy" });

    expect(response.status).toBe(200);
    expect(response.body.data.name).toBe("Springfield Academy");
  });

  it("rejects a duplicate organization code", async () => {
    const first = await asOwner("post", "/api/organizations").send({
      name: "Duplicate A",
      organizationTypeId,
      code: `DUP-${suffix}`,
    });

    const second = await asOwner("post", "/api/organizations").send({
      name: "Duplicate B",
      organizationTypeId,
      code: `DUP-${suffix}`,
    });

    expect(first.status).toBe(201);
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe("ORGANIZATION_CODE_EXISTS");

    await asOwner("delete", `/api/organizations/${first.body.data.id}`);
  });
});

describe("contact persons", () => {
  it("keeps only one primary contact", async () => {
    const first = await asOwner(
      "post",
      `/api/organizations/${organizationId}/contacts`,
    ).send({ fullName: "Jane Principal", isPrimary: true });

    const second = await asOwner(
      "post",
      `/api/organizations/${organizationId}/contacts`,
    ).send({ fullName: "John Vice Principal", isPrimary: true });

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);

    const detail = await asOwner(
      "get",
      `/api/organizations/${organizationId}`,
    );

    const primaries = detail.body.data.contactPersons.filter(
      (contact: { isPrimary: boolean }) => contact.isPrimary,
    );

    expect(primaries).toHaveLength(1);
    expect(primaries[0].fullName).toBe("John Vice Principal");
  });

  it("deletes a contact person", async () => {
    const detail = await asOwner(
      "get",
      `/api/organizations/${organizationId}`,
    );

    const contactId = detail.body.data.contactPersons[0].id;

    const response = await asOwner(
      "delete",
      `/api/organizations/${organizationId}/contacts/${contactId}`,
    );

    expect(response.status).toBe(200);
    expect(response.body.data.deleted).toBe(true);
  });
});

describe("organization permissions", () => {
  it("prevents an operator from deleting an organization", async () => {
    const response = await request(app)
      .delete(`/api/organizations/${organizationId}`)
      .set("Authorization", `Bearer ${operatorToken}`);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  });

  it("allows an operator to view organizations", async () => {
    const response = await request(app)
      .get("/api/organizations")
      .set("Authorization", `Bearer ${operatorToken}`);

    expect(response.status).toBe(200);
  });

  it("deletes an organization without memberships", async () => {
    const response = await asOwner(
      "delete",
      `/api/organizations/${organizationId}`,
    );

    expect(response.status).toBe(200);

    const detail = await asOwner(
      "get",
      `/api/organizations/${organizationId}`,
    );

    expect(detail.status).toBe(404);
  });
});
