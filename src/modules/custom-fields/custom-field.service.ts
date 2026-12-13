import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../shared/errors/app-error.js";
import type {
  CreateCustomFieldInput,
  CustomFieldListInput,
  UpdateCustomFieldInput,
} from "./custom-field.schema.js";

const customFieldSelect = {
  id: true,
  organizationId: true,
  membershipTypeId: true,
  fieldKey: true,
  label: true,
  dataType: true,
  isRequired: true,
  isSearchable: true,
  options: true,
  sortOrder: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

function keyConflict(): AppError {
  return new AppError(
    409,
    "CUSTOM_FIELD_KEY_EXISTS",
    "A field with this key already exists for this membership type.",
  );
}

async function requireOrganizationAndType(
  tenantId: number,
  organizationId: number,
  membershipTypeId: number,
) {
  const [organization, membershipType] = await Promise.all([
    prisma.organization.findFirst({
      where: { id: organizationId, tenantId },
      select: { id: true },
    }),
    prisma.membershipType.findFirst({
      where: { id: membershipTypeId, tenantId },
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

  if (!membershipType) {
    throw new AppError(
      404,
      "MEMBERSHIP_TYPE_NOT_FOUND",
      "The membership type could not be found.",
    );
  }
}

export async function listCustomFields(
  tenantId: number,
  organizationId: number,
  input: CustomFieldListInput,
) {
  const organization = await prisma.organization.findFirst({
    where: { id: organizationId, tenantId },
    select: { id: true },
  });

  if (!organization) {
    throw new AppError(
      404,
      "ORGANIZATION_NOT_FOUND",
      "The organization could not be found.",
    );
  }

  return prisma.customFieldDefinition.findMany({
    where: {
      organizationId,
      ...(input.membershipTypeId
        ? { membershipTypeId: input.membershipTypeId }
        : {}),
      ...(input.includeInactive ? {} : { isActive: true }),
    },
    select: customFieldSelect,
    orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
  });
}

export async function createCustomField(
  tenantId: number,
  organizationId: number,
  input: CreateCustomFieldInput,
) {
  await requireOrganizationAndType(
    tenantId,
    organizationId,
    input.membershipTypeId,
  );

  try {
    return await prisma.customFieldDefinition.create({
      data: {
        tenantId,
        organizationId,
        membershipTypeId: input.membershipTypeId,
        fieldKey: input.fieldKey,
        label: input.label,
        dataType: input.dataType,
        isRequired: input.isRequired,
        isSearchable: input.isSearchable,
        options: input.options ?? undefined,
        sortOrder: input.sortOrder,
      },
      select: customFieldSelect,
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw keyConflict();
    }

    throw error;
  }
}

export async function updateCustomField(
  tenantId: number,
  organizationId: number,
  fieldId: number,
  input: UpdateCustomFieldInput,
) {
  const field = await prisma.customFieldDefinition.findFirst({
    where: { id: fieldId, organizationId, tenantId },
    select: { id: true },
  });

  if (!field) {
    throw new AppError(
      404,
      "CUSTOM_FIELD_NOT_FOUND",
      "The custom field could not be found.",
    );
  }

  return prisma.customFieldDefinition.update({
    where: { id: field.id },
    data: input,
    select: customFieldSelect,
  });
}

export async function deleteCustomField(
  tenantId: number,
  organizationId: number,
  fieldId: number,
) {
  const deleted = await prisma.customFieldDefinition.deleteMany({
    where: { id: fieldId, organizationId, tenantId },
  });

  if (deleted.count !== 1) {
    throw new AppError(
      404,
      "CUSTOM_FIELD_NOT_FOUND",
      "The custom field could not be found.",
    );
  }
}
