import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../shared/errors/app-error.js";
import { toPrismaPagination } from "../../shared/http/pagination.js";
import { validateCustomData } from "./custom-data.js";
import type {
  CreateMembershipInput,
  MembershipListInput,
  UpdateMembershipInput,
} from "./membership.schema.js";

const membershipSelect = {
  id: true,
  organizationId: true,
  personId: true,
  membershipTypeId: true,
  externalIdentifier: true,
  status: true,
  validFrom: true,
  validUntil: true,
  customData: true,
  createdAt: true,
  updatedAt: true,
  person: {
    select: {
      id: true,
      firstName: true,
      middleName: true,
      lastName: true,
      displayName: true,
      email: true,
      photoAttachment: { select: { id: true } },
    },
  },
  organization: { select: { id: true, name: true, code: true } },
  membershipType: { select: { id: true, code: true, name: true } },
  _count: { select: { issuedCards: true } },
} as const;

function toDate(value: string | null | undefined): Date | null | undefined {
  if (value === null) {
    return null;
  }

  if (value === undefined) {
    return undefined;
  }

  return new Date(`${value}T00:00:00.000Z`);
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

function assertDateRange(
  validFrom: Date | null | undefined,
  validUntil: Date | null | undefined,
) {
  if (validFrom && validUntil && validFrom > validUntil) {
    throw new AppError(
      400,
      "INVALID_VALIDITY_RANGE",
      "The end date must be on or after the start date.",
    );
  }
}

async function loadDefinitions(organizationId: number, membershipTypeId: number) {
  return prisma.customFieldDefinition.findMany({
    where: { organizationId, membershipTypeId },
    select: {
      fieldKey: true,
      label: true,
      dataType: true,
      isRequired: true,
      options: true,
      isActive: true,
    },
    orderBy: { sortOrder: "asc" },
  });
}

async function requireReferences(
  tenantId: number,
  input: {
    organizationId: number;
    personId: number;
    membershipTypeId: number;
  },
) {
  const [organization, person, membershipType] = await Promise.all([
    prisma.organization.findFirst({
      where: { id: input.organizationId, tenantId },
      select: { id: true },
    }),
    prisma.person.findFirst({
      where: { id: input.personId, tenantId },
      select: { id: true },
    }),
    prisma.membershipType.findFirst({
      where: { id: input.membershipTypeId, tenantId },
      select: { id: true },
    }),
  ]);

  if (!organization) {
    throw new AppError(
      404,
      "ORGANIZATION_NOT_FOUND",
      "The organization could not be found.",
    );
  }

  if (!person) {
    throw new AppError(404, "PERSON_NOT_FOUND", "The person could not be found.");
  }

  if (!membershipType) {
    throw new AppError(
      404,
      "MEMBERSHIP_TYPE_NOT_FOUND",
      "The membership type could not be found.",
    );
  }
}

export async function listMemberships(
  tenantId: number,
  input: MembershipListInput,
) {
  const where: Prisma.OrganizationMembershipWhereInput = {
    tenantId,
    ...(input.organizationId ? { organizationId: input.organizationId } : {}),
    ...(input.personId ? { personId: input.personId } : {}),
    ...(input.membershipTypeId
      ? { membershipTypeId: input.membershipTypeId }
      : {}),
    ...(input.status ? { status: input.status } : {}),
    ...(input.search
      ? {
          OR: [
            {
              externalIdentifier: {
                contains: input.search,
                mode: "insensitive",
              },
            },
            {
              person: {
                firstName: { contains: input.search, mode: "insensitive" },
              },
            },
            {
              person: {
                lastName: { contains: input.search, mode: "insensitive" },
              },
            },
            {
              person: {
                email: { contains: input.search, mode: "insensitive" },
              },
            },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.organizationMembership.findMany({
      where,
      select: membershipSelect,
      orderBy: { [input.sortBy]: input.sortOrder },
      ...toPrismaPagination(input),
    }),
    prisma.organizationMembership.count({ where }),
  ]);

  return { items, total };
}

export async function getMembership(tenantId: number, id: number) {
  const membership = await prisma.organizationMembership.findFirst({
    where: { id, tenantId },
    select: membershipSelect,
  });

  if (!membership) {
    throw new AppError(
      404,
      "MEMBERSHIP_NOT_FOUND",
      "The membership could not be found.",
    );
  }

  return membership;
}

export async function createMembership(
  tenantId: number,
  input: CreateMembershipInput,
) {
  await requireReferences(tenantId, input);

  const duplicate = await prisma.organizationMembership.findFirst({
    where: {
      tenantId,
      organizationId: input.organizationId,
      personId: input.personId,
      membershipTypeId: input.membershipTypeId,
      status: "active",
    },
    select: { id: true },
  });

  if (duplicate) {
    throw new AppError(
      409,
      "MEMBERSHIP_EXISTS",
      "This person already has an active membership of this type here.",
    );
  }

  const definitions = await loadDefinitions(
    input.organizationId,
    input.membershipTypeId,
  );
  const customData = validateCustomData(definitions, input.customData);

  const validFrom = toDate(input.validFrom);
  const validUntil = toDate(input.validUntil);
  assertDateRange(validFrom, validUntil);

  try {
    return await prisma.organizationMembership.create({
      data: {
        tenantId,
        organizationId: input.organizationId,
        personId: input.personId,
        membershipTypeId: input.membershipTypeId,
        externalIdentifier: input.externalIdentifier,
        status: input.status,
        validFrom,
        validUntil,
        customData: customData as Prisma.InputJsonValue,
      },
      select: membershipSelect,
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError(
        409,
        "EXTERNAL_IDENTIFIER_EXISTS",
        "Another membership already uses this external identifier.",
      );
    }

    throw error;
  }
}

export async function updateMembership(
  tenantId: number,
  id: number,
  input: UpdateMembershipInput,
) {
  const existing = await prisma.organizationMembership.findFirst({
    where: { id, tenantId },
    select: {
      id: true,
      organizationId: true,
      membershipTypeId: true,
      customData: true,
      validFrom: true,
      validUntil: true,
    },
  });

  if (!existing) {
    throw new AppError(
      404,
      "MEMBERSHIP_NOT_FOUND",
      "The membership could not be found.",
    );
  }

  let customData: Record<string, unknown> | undefined;

  if (input.customData) {
    const definitions = await loadDefinitions(
      existing.organizationId,
      existing.membershipTypeId,
    );

    const current =
      typeof existing.customData === "object" &&
      existing.customData !== null &&
      !Array.isArray(existing.customData)
        ? (existing.customData as Record<string, unknown>)
        : {};

    customData = validateCustomData(definitions, {
      ...current,
      ...input.customData,
    });
  }

  const validFrom =
    input.validFrom === undefined ? existing.validFrom : toDate(input.validFrom);
  const validUntil =
    input.validUntil === undefined
      ? existing.validUntil
      : toDate(input.validUntil);

  assertDateRange(validFrom, validUntil);

  try {
    return await prisma.organizationMembership.update({
      where: { id: existing.id },
      data: {
        externalIdentifier: input.externalIdentifier,
        status: input.status,
        validFrom,
        validUntil,
        ...(customData
          ? { customData: customData as Prisma.InputJsonValue }
          : {}),
      },
      select: membershipSelect,
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError(
        409,
        "EXTERNAL_IDENTIFIER_EXISTS",
        "Another membership already uses this external identifier.",
      );
    }

    throw error;
  }
}

export async function deleteMembership(tenantId: number, id: number) {
  const existing = await prisma.organizationMembership.findFirst({
    where: { id, tenantId },
    select: { id: true, _count: { select: { issuedCards: true } } },
  });

  if (!existing) {
    throw new AppError(
      404,
      "MEMBERSHIP_NOT_FOUND",
      "The membership could not be found.",
    );
  }

  if (existing._count.issuedCards > 0) {
    throw new AppError(
      409,
      "MEMBERSHIP_HAS_CARDS",
      "This membership has issued cards and cannot be deleted.",
    );
  }

  await prisma.organizationMembership.delete({ where: { id: existing.id } });
}
