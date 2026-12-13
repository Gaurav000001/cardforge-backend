import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../shared/errors/app-error.js";
import { toPrismaPagination } from "../../shared/http/pagination.js";
import type {
  ContactPersonInput,
  CreateOrganizationInput,
  UpdateContactPersonInput,
  UpdateOrganizationInput,
} from "./organization.schema.js";
import type { OrganizationListInput } from "./organization-list.schema.js";
import { findOrCreateAddress } from "../../shared/address/address.service.js";
import {
  deleteAttachment,
  uploadAttachment,
} from "../../shared/attachments/attachment.service.js";
import { processOrganizationLogo } from "../../shared/images/image-processor.js";
import { validateOrganizationType } from "../reference/organization-type.service.js";

const addressSelect = {
  id: true,
  addressLine1: true,
  locality: true,
  city: true,
  postalCode: true,
  countryId: true,
  stateId: true,
  country: { select: { id: true, name: true } },
  state: { select: { id: true, name: true } },
} as const;

const organizationSelect = {
  id: true,
  name: true,
  code: true,
  email: true,
  phone: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  organizationType: { select: { id: true, name: true } },
  attachment: { select: { id: true } },
  address: { select: addressSelect },
} as const;

const contactPersonSelect = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  jobTitle: true,
  isPrimary: true,
  createdAt: true,
  updatedAt: true,
  address: { select: addressSelect },
} as const;

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

function organizationCodeError(): AppError {
  return new AppError(
    409,
    "ORGANIZATION_CODE_EXISTS",
    "An organization with this code already exists.",
  );
}

async function findOrganization(tenantId: number, id: number) {
  const organization = await prisma.organization.findFirst({
    where: { id, tenantId },
    select: organizationSelect,
  });

  if (!organization) {
    throw new AppError(
      404,
      "ORGANIZATION_NOT_FOUND",
      "The organization could not be found.",
    );
  }

  return organization;
}

async function saveLogo(tenantId: number, logo?: Express.Multer.File) {
  if (!logo) {
    return undefined;
  }

  const processedBuffer = await processOrganizationLogo(logo.buffer);

  const attachment = await uploadAttachment(tenantId, {
    buffer: processedBuffer,
    originalFilename: logo.originalname,
    mimeType: "image/webp",
    fileExtension: ".webp",
  });

  return attachment.id;
}

export async function listOrganizations(
  tenantId: number,
  input: OrganizationListInput,
) {
  const where: Prisma.OrganizationWhereInput = {
    tenantId,
    ...(input.status ? { status: input.status } : {}),
    ...(input.organizationTypeId
      ? { organizationTypeId: input.organizationTypeId }
      : {}),
    ...(input.search
      ? {
          OR: [
            { name: { contains: input.search, mode: "insensitive" } },
            { code: { contains: input.search, mode: "insensitive" } },
            { email: { contains: input.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.organization.findMany({
      where,
      select: organizationSelect,
      orderBy: { [input.sortBy]: input.sortOrder },
      ...toPrismaPagination(input),
    }),
    prisma.organization.count({ where }),
  ]);

  return { items, total };
}

export async function getOrganization(tenantId: number, id: number) {
  const organization = await prisma.organization.findFirst({
    where: { id, tenantId },
    select: {
      ...organizationSelect,
      contactPersons: {
        select: contactPersonSelect,
        orderBy: [{ isPrimary: "desc" }, { fullName: "asc" }],
      },
      _count: {
        select: {
          memberships: true,
          customFieldDefinitions: true,
          cardTemplates: true,
        },
      },
    },
  });

  if (!organization) {
    throw new AppError(
      404,
      "ORGANIZATION_NOT_FOUND",
      "The organization could not be found.",
    );
  }

  return organization;
}

export async function createOrganization(
  tenantId: number,
  input: CreateOrganizationInput,
  logo?: Express.Multer.File,
) {
  await validateOrganizationType(input.organizationTypeId);

  const attachmentId = await saveLogo(tenantId, logo);

  try {
    return await prisma.$transaction(async (tx) => {
      const address = input.address
        ? await findOrCreateAddress(input.address, tx)
        : null;

      return tx.organization.create({
        data: {
          name: input.name,
          organizationTypeId: input.organizationTypeId,
          attachmentId,
          addressId: address?.id,
          email: input.email,
          phone: input.phone,
          code: input.code,
          tenantId,
        },
        select: organizationSelect,
      });
    });
  } catch (error) {
    if (attachmentId !== undefined) {
      await deleteAttachment(tenantId, attachmentId);
    }

    if (isUniqueConstraintError(error)) {
      throw organizationCodeError();
    }

    throw error;
  }
}

export async function updateOrganization(
  tenantId: number,
  id: number,
  input: UpdateOrganizationInput,
  logo?: Express.Multer.File,
) {
  const existing = await prisma.organization.findFirst({
    where: { id, tenantId },
    select: { id: true, attachmentId: true },
  });

  if (!existing) {
    throw new AppError(
      404,
      "ORGANIZATION_NOT_FOUND",
      "The organization could not be found.",
    );
  }

  if (input.organizationTypeId !== undefined) {
    await validateOrganizationType(input.organizationTypeId);
  }

  const newAttachmentId = await saveLogo(tenantId, logo);

  try {
    const organization = await prisma.$transaction(async (tx) => {
      const address = input.address
        ? await findOrCreateAddress(input.address, tx)
        : null;

      return tx.organization.update({
        where: { id: existing.id },
        data: {
          name: input.name,
          organizationTypeId: input.organizationTypeId,
          email: input.email,
          phone: input.phone,
          code: input.code,
          status: input.status,
          ...(address ? { addressId: address.id } : {}),
          ...(newAttachmentId !== undefined
            ? { attachmentId: newAttachmentId }
            : {}),
        },
        select: organizationSelect,
      });
    });

    if (newAttachmentId !== undefined && existing.attachmentId !== null) {
      await deleteAttachment(tenantId, existing.attachmentId);
    }

    return organization;
  } catch (error) {
    if (newAttachmentId !== undefined) {
      await deleteAttachment(tenantId, newAttachmentId);
    }

    if (isUniqueConstraintError(error)) {
      throw organizationCodeError();
    }

    throw error;
  }
}

export async function deleteOrganization(tenantId: number, id: number) {
  const existing = await prisma.organization.findFirst({
    where: { id, tenantId },
    select: {
      id: true,
      attachmentId: true,
      _count: { select: { memberships: true, contactPersons: true } },
    },
  });

  if (!existing) {
    throw new AppError(
      404,
      "ORGANIZATION_NOT_FOUND",
      "The organization could not be found.",
    );
  }

  if (existing._count.memberships > 0) {
    throw new AppError(
      409,
      "ORGANIZATION_HAS_MEMBERSHIPS",
      "Deactivate the organization instead. It still has memberships.",
    );
  }

  await prisma.$transaction([
    prisma.contactPerson.deleteMany({ where: { organizationId: existing.id } }),
    prisma.organization.delete({ where: { id: existing.id } }),
  ]);

  if (existing.attachmentId !== null) {
    await deleteAttachment(tenantId, existing.attachmentId);
  }
}

async function requireOrganization(tenantId: number, id: number) {
  const organization = await prisma.organization.findFirst({
    where: { id, tenantId },
    select: { id: true },
  });

  if (!organization) {
    throw new AppError(
      404,
      "ORGANIZATION_NOT_FOUND",
      "The organization could not be found.",
    );
  }

  return organization;
}

async function clearOtherPrimaryContacts(
  db: Prisma.TransactionClient,
  organizationId: number,
  keepId?: number,
) {
  await db.contactPerson.updateMany({
    where: {
      organizationId,
      isPrimary: true,
      ...(keepId ? { id: { not: keepId } } : {}),
    },
    data: { isPrimary: false },
  });
}

export async function createContactPerson(
  tenantId: number,
  organizationId: number,
  input: ContactPersonInput,
) {
  await requireOrganization(tenantId, organizationId);

  return prisma.$transaction(async (tx) => {
    const address = input.address
      ? await findOrCreateAddress(input.address, tx)
      : null;

    if (input.isPrimary) {
      await clearOtherPrimaryContacts(tx, organizationId);
    }

    return tx.contactPerson.create({
      data: {
        organizationId,
        fullName: input.fullName,
        email: input.email,
        phone: input.phone,
        jobTitle: input.jobTitle,
        isPrimary: input.isPrimary,
        addressId: address?.id,
      },
      select: contactPersonSelect,
    });
  });
}

export async function updateContactPerson(
  tenantId: number,
  organizationId: number,
  contactId: number,
  input: UpdateContactPersonInput,
) {
  await requireOrganization(tenantId, organizationId);

  const contact = await prisma.contactPerson.findFirst({
    where: { id: contactId, organizationId },
    select: { id: true },
  });

  if (!contact) {
    throw new AppError(
      404,
      "CONTACT_PERSON_NOT_FOUND",
      "The contact person could not be found.",
    );
  }

  return prisma.$transaction(async (tx) => {
    if (input.isPrimary === true) {
      await clearOtherPrimaryContacts(tx, organizationId, contact.id);
    }

    return tx.contactPerson.update({
      where: { id: contact.id },
      data: {
        fullName: input.fullName,
        email: input.email,
        phone: input.phone,
        jobTitle: input.jobTitle,
        isPrimary: input.isPrimary,
      },
      select: contactPersonSelect,
    });
  });
}

export async function deleteContactPerson(
  tenantId: number,
  organizationId: number,
  contactId: number,
) {
  await requireOrganization(tenantId, organizationId);

  const deleted = await prisma.contactPerson.deleteMany({
    where: { id: contactId, organizationId },
  });

  if (deleted.count !== 1) {
    throw new AppError(
      404,
      "CONTACT_PERSON_NOT_FOUND",
      "The contact person could not be found.",
    );
  }
}
