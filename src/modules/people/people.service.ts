import { prisma } from "../../config/prisma.js";
import { AppError } from "../../shared/errors/app-error.js";
import { toPrismaPagination } from "../../shared/http/pagination.js";
import { findOrCreateAddress } from "../../shared/address/address.service.js";
import { addressSelect } from "../../shared/address/address.select.js";
import {
  deleteAttachment,
  uploadAttachment,
} from "../../shared/attachments/attachment.service.js";
import { processPersonPhoto } from "../../shared/images/image-processor.js";
import type {
  CreatePersonInput,
  PersonListInput,
  UpdatePersonInput,
} from "./people.schema.js";

const personSelect = {
  id: true,
  firstName: true,
  middleName: true,
  lastName: true,
  displayName: true,
  dateOfBirth: true,
  email: true,
  phone: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  photoAttachment: {
    select: { id: true, mimeType: true, originalFilename: true },
  },
  address: { select: addressSelect },
} as const;

async function savePhoto(tenantId: number, photo?: Express.Multer.File) {
  if (!photo) {
    return undefined;
  }

  const processedBuffer = await processPersonPhoto(photo.buffer);

  const attachment = await uploadAttachment(tenantId, {
    buffer: processedBuffer,
    originalFilename: photo.originalname,
    mimeType: "image/webp",
    fileExtension: ".webp",
  });

  return attachment.id;
}

async function findPerson(tenantId: number, id: number) {
  const person = await prisma.person.findFirst({
    where: { id, tenantId },
    select: personSelect,
  });

  if (!person) {
    throw new AppError(404, "PERSON_NOT_FOUND", "The person could not be found.");
  }

  return person;
}

export async function listPeople(tenantId: number, input: PersonListInput) {
  const where = {
    tenantId,
    ...(input.status ? { status: input.status } : {}),
    ...(input.organizationId
      ? {
          memberships: {
            some: { organizationId: input.organizationId },
          },
        }
      : {}),
    ...(input.search
      ? {
          OR: [
            { firstName: { contains: input.search, mode: "insensitive" as const } },
            { lastName: { contains: input.search, mode: "insensitive" as const } },
            { email: { contains: input.search, mode: "insensitive" as const } },
            { phone: { contains: input.search } },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.person.findMany({
      where,
      select: personSelect,
      orderBy: { [input.sortBy]: input.sortOrder },
      ...toPrismaPagination(input),
    }),
    prisma.person.count({ where }),
  ]);

  return { items, total };
}

export async function getPerson(tenantId: number, id: number) {
  const person = await prisma.person.findFirst({
    where: { id, tenantId },
    select: {
      ...personSelect,
      memberships: {
        orderBy: { status: "asc" },
        select: {
          id: true,
          status: true,
          externalIdentifier: true,
          validFrom: true,
          validUntil: true,
          customData: true,
          organization: { select: { id: true, name: true } },
          membershipType: { select: { id: true, name: true, code: true } },
          _count: { select: { issuedCards: true } },
        },
      },
    },
  });

  if (!person) {
    throw new AppError(404, "PERSON_NOT_FOUND", "The person could not be found.");
  }

  return person;
}

export async function createPerson(
  tenantId: number,
  input: CreatePersonInput,
  photo?: Express.Multer.File,
) {
  const photoAttachmentId = await savePhoto(tenantId, photo);

  try {
    return await prisma.$transaction(async (tx) => {
      const address = input.address
        ? await findOrCreateAddress(input.address, tx)
        : null;

      return tx.person.create({
        data: {
          tenantId,
          firstName: input.firstName,
          middleName: input.middleName,
          lastName: input.lastName,
          displayName: input.displayName,
          dateOfBirth: input.dateOfBirth,
          email: input.email,
          phone: input.phone,
          photoAttachmentId,
          addressId: address?.id,
        },
        select: personSelect,
      });
    });
  } catch (error) {
    if (photoAttachmentId !== undefined) {
      await deleteAttachment(tenantId, photoAttachmentId);
    }

    throw error;
  }
}

export async function updatePerson(
  tenantId: number,
  id: number,
  input: UpdatePersonInput,
  photo?: Express.Multer.File,
) {
  const existing = await findPerson(tenantId, id);
  const newPhotoId = await savePhoto(tenantId, photo);

  try {
    const person = await prisma.$transaction(async (tx) => {
      const address = input.address
        ? await findOrCreateAddress(input.address, tx)
        : null;

      return tx.person.update({
        where: { id: existing.id },
        data: {
          firstName: input.firstName,
          middleName: input.middleName,
          lastName: input.lastName,
          displayName: input.displayName,
          dateOfBirth: input.dateOfBirth,
          email: input.email,
          phone: input.phone,
          status: input.status,
          ...(address ? { addressId: address.id } : {}),
          ...(newPhotoId !== undefined
            ? { photoAttachmentId: newPhotoId }
            : {}),
        },
        select: personSelect,
      });
    });

    if (newPhotoId !== undefined && existing.photoAttachment !== null) {
      await deleteAttachment(tenantId, existing.photoAttachment.id);
    }

    return person;
  } catch (error) {
    if (newPhotoId !== undefined) {
      await deleteAttachment(tenantId, newPhotoId);
    }

    throw error;
  }
}

export async function deletePerson(tenantId: number, id: number) {
  const existing = await prisma.person.findFirst({
    where: { id, tenantId },
    select: {
      id: true,
      photoAttachmentId: true,
      _count: { select: { memberships: true } },
    },
  });

  if (!existing) {
    throw new AppError(404, "PERSON_NOT_FOUND", "The person could not be found.");
  }

  if (existing._count.memberships > 0) {
    throw new AppError(
      409,
      "PERSON_HAS_MEMBERSHIPS",
      "Remove this person's memberships before deleting them.",
    );
  }

  await prisma.person.delete({ where: { id: existing.id } });

  if (existing.photoAttachmentId !== null) {
    await deleteAttachment(tenantId, existing.photoAttachmentId);
  }
}
