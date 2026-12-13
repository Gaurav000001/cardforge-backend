import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../shared/errors/app-error.js";
import type {
  CreateMembershipTypeInput,
  MembershipTypeListInput,
  UpdateMembershipTypeInput,
} from "./membership-type.schema.js";

const membershipTypeSelect = {
  id: true,
  code: true,
  name: true,
  description: true,
  createdAt: true,
  _count: { select: { memberships: true } },
} as const;

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

function codeConflict(): AppError {
  return new AppError(
    409,
    "MEMBERSHIP_TYPE_CODE_EXISTS",
    "A membership type with this code already exists.",
  );
}

export async function listMembershipTypes(
  tenantId: number,
  input: MembershipTypeListInput,
) {
  return prisma.membershipType.findMany({
    where: {
      tenantId,
      ...(input.search
        ? {
            OR: [
              {
                name: { contains: input.search, mode: "insensitive" as const },
              },
              {
                code: { contains: input.search, mode: "insensitive" as const },
              },
            ],
          }
        : {}),
    },
    select: membershipTypeSelect,
    orderBy: { name: "asc" },
  });
}

export async function createMembershipType(
  tenantId: number,
  input: CreateMembershipTypeInput,
) {
  try {
    return await prisma.membershipType.create({
      data: {
        tenantId,
        code: input.code,
        name: input.name,
        description: input.description,
      },
      select: membershipTypeSelect,
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw codeConflict();
    }

    throw error;
  }
}

export async function updateMembershipType(
  tenantId: number,
  id: number,
  input: UpdateMembershipTypeInput,
) {
  const existing = await prisma.membershipType.findFirst({
    where: { id, tenantId },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError(
      404,
      "MEMBERSHIP_TYPE_NOT_FOUND",
      "The membership type could not be found.",
    );
  }

  try {
    return await prisma.membershipType.update({
      where: { id: existing.id },
      data: input,
      select: membershipTypeSelect,
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw codeConflict();
    }

    throw error;
  }
}

export async function deleteMembershipType(tenantId: number, id: number) {
  const existing = await prisma.membershipType.findFirst({
    where: { id, tenantId },
    select: { id: true, _count: { select: { memberships: true } } },
  });

  if (!existing) {
    throw new AppError(
      404,
      "MEMBERSHIP_TYPE_NOT_FOUND",
      "The membership type could not be found.",
    );
  }

  if (existing._count.memberships > 0) {
    throw new AppError(
      409,
      "MEMBERSHIP_TYPE_IN_USE",
      "This membership type still has memberships and cannot be deleted.",
    );
  }

  await prisma.membershipType.delete({ where: { id: existing.id } });
}
