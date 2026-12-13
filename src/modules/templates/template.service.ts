import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../shared/errors/app-error.js";
import { toPrismaPagination } from "../../shared/http/pagination.js";
import type {
  CreateTemplateInput,
  CreateTemplateVersionInput,
  TemplateListInput,
  UpdateTemplateInput,
} from "./template.schema.js";

const templateSelect = {
  id: true,
  name: true,
  description: true,
  status: true,
  organizationId: true,
  membershipTypeId: true,
  createdAt: true,
  updatedAt: true,
  organization: { select: { id: true, name: true } },
  membershipType: { select: { id: true, name: true, code: true } },
  _count: { select: { versions: true } },
} as const;

const versionSummarySelect = {
  id: true,
  versionNumber: true,
  widthMm: true,
  heightMm: true,
  layoutSchemaVersion: true,
  status: true,
  publishedAt: true,
  createdAt: true,
} as const;

function toVersionJson<T extends { widthMm: unknown; heightMm: unknown }>(
  version: T,
) {
  return {
    ...version,
    widthMm: Number(version.widthMm),
    heightMm: Number(version.heightMm),
  };
}

async function findTemplate(tenantId: number, id: number) {
  const template = await prisma.cardTemplate.findFirst({
    where: { id, tenantId },
    select: templateSelect,
  });

  if (!template) {
    throw new AppError(
      404,
      "TEMPLATE_NOT_FOUND",
      "The card template could not be found.",
    );
  }

  return template;
}

async function findVersion(tenantId: number, templateId: number, versionId: number) {
  const version = await prisma.cardTemplateVersion.findFirst({
    where: {
      id: versionId,
      templateId,
      template: { tenantId },
    },
    select: {
      ...versionSummarySelect,
      frontLayout: true,
      backLayout: true,
    },
  });

  if (!version) {
    throw new AppError(
      404,
      "TEMPLATE_VERSION_NOT_FOUND",
      "The template version could not be found.",
    );
  }

  return toVersionJson(version);
}

async function validateTemplateScope(
  tenantId: number,
  input: { organizationId?: number; membershipTypeId?: number },
) {
  if (input.organizationId !== undefined) {
    const organization = await prisma.organization.findFirst({
      where: { id: input.organizationId, tenantId },
      select: { id: true },
    });

    if (!organization) {
      throw new AppError(
        404,
        "ORGANIZATION_NOT_FOUND",
        "The organization could not be found.",
      );
    }
  }

  if (input.membershipTypeId !== undefined) {
    const membershipType = await prisma.membershipType.findFirst({
      where: { id: input.membershipTypeId, tenantId },
      select: { id: true },
    });

    if (!membershipType) {
      throw new AppError(
        404,
        "MEMBERSHIP_TYPE_NOT_FOUND",
        "The membership type could not be found.",
      );
    }
  }
}

export async function listTemplates(
  tenantId: number,
  input: TemplateListInput,
) {
  const where: Prisma.CardTemplateWhereInput = {
    tenantId,
    ...(input.status ? { status: input.status } : {}),
    ...(input.organizationId ? { organizationId: input.organizationId } : {}),
    ...(input.membershipTypeId
      ? { membershipTypeId: input.membershipTypeId }
      : {}),
    ...(input.search
      ? {
          OR: [
            { name: { contains: input.search, mode: "insensitive" } },
            {
              description: { contains: input.search, mode: "insensitive" },
            },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.cardTemplate.findMany({
      where,
      select: templateSelect,
      orderBy: { updatedAt: "desc" },
      ...toPrismaPagination(input),
    }),
    prisma.cardTemplate.count({ where }),
  ]);

  return { items, total };
}

export async function getTemplate(tenantId: number, id: number) {
  const template = await prisma.cardTemplate.findFirst({
    where: { id, tenantId },
    select: {
      ...templateSelect,
      versions: {
        select: versionSummarySelect,
        orderBy: { versionNumber: "desc" },
      },
    },
  });

  if (!template) {
    throw new AppError(
      404,
      "TEMPLATE_NOT_FOUND",
      "The card template could not be found.",
    );
  }

  return {
    ...template,
    versions: template.versions.map(toVersionJson),
  };
}

export async function createTemplate(
  tenantId: number,
  userId: number,
  input: CreateTemplateInput,
) {
  await validateTemplateScope(tenantId, input);

  return prisma.cardTemplate.create({
    data: {
      tenantId,
      name: input.name,
      description: input.description,
      organizationId: input.organizationId,
      membershipTypeId: input.membershipTypeId,
      createdByUserId: userId,
    },
    select: templateSelect,
  });
}

export async function updateTemplate(
  tenantId: number,
  id: number,
  input: UpdateTemplateInput,
) {
  const template = await findTemplate(tenantId, id);

  return prisma.cardTemplate.update({
    where: { id: template.id },
    data: input,
    select: templateSelect,
  });
}

export async function deleteTemplate(tenantId: number, id: number) {
  const template = await prisma.cardTemplate.findFirst({
    where: { id, tenantId },
    select: {
      id: true,
      versions: { select: { _count: { select: { issuedCards: true } } } },
    },
  });

  if (!template) {
    throw new AppError(
      404,
      "TEMPLATE_NOT_FOUND",
      "The card template could not be found.",
    );
  }

  const issuedCount = template.versions.reduce(
    (total, version) => total + version._count.issuedCards,
    0,
  );

  if (issuedCount > 0) {
    throw new AppError(
      409,
      "TEMPLATE_HAS_CARDS",
      "This template has issued cards and cannot be deleted.",
    );
  }

  await prisma.$transaction([
    prisma.cardTemplateVersion.deleteMany({ where: { templateId: template.id } }),
    prisma.cardTemplate.delete({ where: { id: template.id } }),
  ]);
}

export async function createTemplateVersion(
  tenantId: number,
  templateId: number,
  userId: number,
  input: CreateTemplateVersionInput,
) {
  const template = await findTemplate(tenantId, templateId);

  const latest = await prisma.cardTemplateVersion.findFirst({
    where: { templateId: template.id },
    select: { versionNumber: true },
    orderBy: { versionNumber: "desc" },
  });

  const versionNumber = (latest?.versionNumber ?? 0) + 1;

  const version = await prisma.cardTemplateVersion.create({
    data: {
      templateId: template.id,
      versionNumber,
      widthMm: input.frontLayout.widthMm,
      heightMm: input.frontLayout.heightMm,
      layoutSchemaVersion: input.frontLayout.schemaVersion,
      frontLayout: input.frontLayout as Prisma.InputJsonValue,
      backLayout: input.backLayout as Prisma.InputJsonValue | undefined,
      createdByUserId: userId,
    },
    select: {
      ...versionSummarySelect,
      frontLayout: true,
      backLayout: true,
    },
  });

  return toVersionJson(version);
}

export async function getTemplateVersion(
  tenantId: number,
  templateId: number,
  versionId: number,
) {
  return findVersion(tenantId, templateId, versionId);
}

/**
 * Picks the design used for template thumbnails: the newest published version
 * when there is one, otherwise the newest draft.
 */
export async function getTemplatePreviewVersion(
  tenantId: number,
  templateId: number,
  versionId?: number,
) {
  if (versionId) {
    return findVersion(tenantId, templateId, versionId);
  }

  const select = { frontLayout: true, backLayout: true } as const;

  const published = await prisma.cardTemplateVersion.findFirst({
    where: { templateId, status: "published", template: { tenantId } },
    select,
    orderBy: { versionNumber: "desc" },
  });

  if (published) {
    return published;
  }

  const draft = await prisma.cardTemplateVersion.findFirst({
    where: { templateId, template: { tenantId } },
    select,
    orderBy: { versionNumber: "desc" },
  });

  if (!draft) {
    throw new AppError(
      404,
      "TEMPLATE_HAS_NO_VERSIONS",
      "This template has no design to preview yet.",
    );
  }

  return draft;
}

export async function updateTemplateVersion(
  tenantId: number,
  templateId: number,
  versionId: number,
  input: CreateTemplateVersionInput,
) {
  const version = await findVersion(tenantId, templateId, versionId);

  if (version.status === "published") {
    throw new AppError(
      409,
      "VERSION_IS_PUBLISHED",
      "Published versions are immutable. Create a new version instead.",
    );
  }

  const updated = await prisma.cardTemplateVersion.update({
    where: { id: version.id },
    data: {
      widthMm: input.frontLayout.widthMm,
      heightMm: input.frontLayout.heightMm,
      layoutSchemaVersion: input.frontLayout.schemaVersion,
      frontLayout: input.frontLayout as Prisma.InputJsonValue,
      backLayout: input.backLayout as Prisma.InputJsonValue | undefined,
    },
    select: {
      ...versionSummarySelect,
      frontLayout: true,
      backLayout: true,
    },
  });

  return toVersionJson(updated);
}

export async function publishTemplateVersion(
  tenantId: number,
  templateId: number,
  versionId: number,
) {
  const version = await findVersion(tenantId, templateId, versionId);

  const published = await prisma.$transaction(async (tx) => {
    await tx.cardTemplateVersion.updateMany({
      where: {
        templateId,
        status: "published",
        id: { not: version.id },
      },
      data: { status: "draft", publishedAt: null },
    });

    return tx.cardTemplateVersion.update({
      where: { id: version.id },
      data: { status: "published", publishedAt: new Date() },
      select: versionSummarySelect,
    });
  });

  return toVersionJson(published);
}

export async function deleteTemplateVersion(
  tenantId: number,
  templateId: number,
  versionId: number,
) {
  const version = await findVersion(tenantId, templateId, versionId);

  if (version.status === "published") {
    throw new AppError(
      409,
      "VERSION_IS_PUBLISHED",
      "Unpublish the version before deleting it.",
    );
  }

  const issued = await prisma.issuedCard.count({
    where: { templateVersionId: version.id },
  });

  if (issued > 0) {
    throw new AppError(
      409,
      "VERSION_HAS_CARDS",
      "This version has issued cards and cannot be deleted.",
    );
  }

  await prisma.cardTemplateVersion.delete({ where: { id: version.id } });
}
