import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../shared/errors/app-error.js";
import { toPrismaPagination } from "../../shared/http/pagination.js";
import { buildCardSnapshot } from "./card-snapshot.js";
import type {
  CardListInput,
  IssueCardInput,
  ReplaceCardInput,
} from "./card.schema.js";

const cardSelect = {
  id: true,
  cardNumber: true,
  status: true,
  issuedAt: true,
  expiresAt: true,
  snapshotVersion: true,
  replacesCardId: true,
  createdAt: true,
  templateVersion: {
    select: {
      id: true,
      versionNumber: true,
      template: { select: { id: true, name: true } },
    },
  },
  membership: {
    select: {
      id: true,
      person: {
        select: {
          id: true,
          firstName: true,
          middleName: true,
          lastName: true,
          displayName: true,
        },
      },
      organization: { select: { id: true, name: true, code: true } },
    },
  },
} as const;

const membershipForCardSelect = {
  id: true,
  status: true,
  externalIdentifier: true,
  membershipTypeId: true,
  validFrom: true,
  validUntil: true,
  customData: true,
  person: {
    select: {
      id: true,
      firstName: true,
      middleName: true,
      lastName: true,
      displayName: true,
      dateOfBirth: true,
      email: true,
      phone: true,
      photoAttachmentId: true,
      status: true,
      address: {
        select: {
          addressLine1: true,
          locality: true,
          city: true,
          postalCode: true,
          country: { select: { name: true } },
          state: { select: { name: true } },
        },
      },
    },
  },
  organization: {
    select: {
      id: true,
      name: true,
      code: true,
      email: true,
      phone: true,
      attachmentId: true,
      status: true,
      address: {
        select: {
          addressLine1: true,
          locality: true,
          city: true,
          postalCode: true,
          country: { select: { name: true } },
          state: { select: { name: true } },
        },
      },
    },
  },
  membershipType: { select: { code: true, name: true } },
} as const;

const CARD_NUMBER_RETRIES = 5;

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

function organizationCode(code: string | null): string {
  const cleaned = (code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

  return cleaned.length > 0 ? cleaned : "CARD";
}

async function nextCardNumber(
  tenantId: number,
  code: string | null,
  year: number,
): Promise<string> {
  const prefix = `${organizationCode(code)}-${year}-`;

  const last = await prisma.issuedCard.findFirst({
    where: {
      tenantId,
      cardNumber: { startsWith: prefix },
    },
    orderBy: { cardNumber: "desc" },
    select: { cardNumber: true },
  });

  const sequence = last
    ? Number.parseInt(last.cardNumber.slice(prefix.length), 10) + 1
    : 1;

  return `${prefix}${String(Number.isFinite(sequence) ? sequence : 1).padStart(6, "0")}`;
}

async function loadIssuableMembership(tenantId: number, membershipId: number) {
  const membership = await prisma.organizationMembership.findFirst({
    where: { id: membershipId, tenantId },
    select: membershipForCardSelect,
  });

  if (!membership) {
    throw new AppError(
      404,
      "MEMBERSHIP_NOT_FOUND",
      "The membership could not be found.",
    );
  }

  if (membership.status !== "active") {
    throw new AppError(
      409,
      "MEMBERSHIP_INACTIVE",
      "Cards can only be issued for an active membership.",
    );
  }

  if (membership.person.status !== "active") {
    throw new AppError(
      409,
      "PERSON_INACTIVE",
      "Cards can only be issued for an active person.",
    );
  }

  return membership;
}

async function loadTemplateVersion(
  tenantId: number,
  templateVersionId: number,
) {
  const version = await prisma.cardTemplateVersion.findFirst({
    where: {
      id: templateVersionId,
      template: { tenantId },
    },
    select: {
      id: true,
      versionNumber: true,
      status: true,
      template: {
        select: {
          id: true,
          name: true,
          organizationId: true,
          membershipTypeId: true,
        },
      },
    },
  });

  if (!version) {
    throw new AppError(
      404,
      "TEMPLATE_VERSION_NOT_FOUND",
      "The template version could not be found.",
    );
  }

  if (version.status !== "published") {
    throw new AppError(
      409,
      "TEMPLATE_VERSION_NOT_PUBLISHED",
      "Cards can only be issued from a published template version.",
    );
  }

  return version;
}

function assertTemplateScope(
  version: Awaited<ReturnType<typeof loadTemplateVersion>>,
  membership: Awaited<ReturnType<typeof loadIssuableMembership>>,
) {
  if (
    version.template.organizationId !== null &&
    version.template.organizationId !== membership.organization.id
  ) {
    throw new AppError(
      400,
      "TEMPLATE_ORGANIZATION_MISMATCH",
      "This template belongs to a different organization.",
    );
  }

  if (
    version.template.membershipTypeId !== null &&
    version.template.membershipTypeId !== membership.membershipTypeId
  ) {
    throw new AppError(
      400,
      "TEMPLATE_MEMBERSHIP_TYPE_MISMATCH",
      "This template belongs to a different membership type.",
    );
  }
}

async function createCardWithRetry(input: {
  tenantId: number;
  userId: number;
  membership: Awaited<ReturnType<typeof loadIssuableMembership>>;
  version: Awaited<ReturnType<typeof loadTemplateVersion>>;
  expiresAt: Date | null;
  replacesCardId?: number;
}) {
  const { tenantId, membership, version } = input;

  for (let attempt = 1; attempt <= CARD_NUMBER_RETRIES; attempt++) {
    const issuedAt = new Date();
    const cardNumber = await nextCardNumber(
      tenantId,
      membership.organization.code,
      issuedAt.getUTCFullYear(),
    );

    const snapshotData = buildCardSnapshot({
      cardNumber,
      issuedAt,
      membership,
      template: {
        name: version.template.name,
        versionNumber: version.versionNumber,
      },
    });

    try {
      return await prisma.issuedCard.create({
        data: {
          tenantId,
          organizationMembershipId: membership.id,
          templateVersionId: version.id,
          cardNumber,
          issuedAt,
          expiresAt: input.expiresAt,
          snapshotData: snapshotData as Prisma.InputJsonValue,
          issuedByUserId: input.userId,
          replacesCardId: input.replacesCardId,
        },
        select: { ...cardSelect, snapshotData: true },
      });
    } catch (error) {
      if (isUniqueConstraintError(error) && attempt < CARD_NUMBER_RETRIES) {
        continue;
      }

      throw error;
    }
  }

  throw new AppError(
    500,
    "CARD_NUMBER_GENERATION_FAILED",
    "A card number could not be generated. Please try again.",
  );
}

export async function issueCard(
  tenantId: number,
  userId: number,
  input: IssueCardInput,
) {
  const [membership, version] = await Promise.all([
    loadIssuableMembership(tenantId, input.membershipId),
    loadTemplateVersion(tenantId, input.templateVersionId),
  ]);

  assertTemplateScope(version, membership);

  const expiresAt = input.expiresAt
    ? new Date(`${input.expiresAt}T00:00:00.000Z`)
    : membership.validUntil;

  return createCardWithRetry({
    tenantId,
    userId,
    membership,
    version,
    expiresAt,
  });
}

export async function listCards(tenantId: number, input: CardListInput) {
  const search = input.search;

  const where: Prisma.IssuedCardWhereInput = {
    tenantId,
    ...(input.status ? { status: input.status } : {}),
    ...(input.membershipId
      ? { organizationMembershipId: input.membershipId }
      : {}),
    ...(input.templateVersionId
      ? { templateVersionId: input.templateVersionId }
      : {}),
    ...(input.organizationId
      ? { membership: { organizationId: input.organizationId } }
      : {}),
    ...(input.personId ? { membership: { personId: input.personId } } : {}),
    ...(search
      ? {
          OR: [
            { cardNumber: { contains: search, mode: "insensitive" } },
            {
              membership: {
                person: {
                  firstName: { contains: search, mode: "insensitive" },
                },
              },
            },
            {
              membership: {
                person: { lastName: { contains: search, mode: "insensitive" } },
              },
            },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.issuedCard.findMany({
      where,
      select: cardSelect,
      orderBy: { issuedAt: "desc" },
      ...toPrismaPagination(input),
    }),
    prisma.issuedCard.count({ where }),
  ]);

  return { items, total };
}

export async function getCard(tenantId: number, id: number) {
  const card = await prisma.issuedCard.findFirst({
    where: { id, tenantId },
    select: { ...cardSelect, snapshotData: true },
  });

  if (!card) {
    throw new AppError(404, "CARD_NOT_FOUND", "The card could not be found.");
  }

  return card;
}

export async function revokeCard(tenantId: number, id: number) {
  const card = await prisma.issuedCard.findFirst({
    where: { id, tenantId },
    select: { id: true, status: true },
  });

  if (!card) {
    throw new AppError(404, "CARD_NOT_FOUND", "The card could not be found.");
  }

  if (card.status !== "active") {
    throw new AppError(
      409,
      "CARD_NOT_ACTIVE",
      "Only an active card can be revoked.",
    );
  }

  return prisma.issuedCard.update({
    where: { id: card.id },
    data: { status: "revoked" },
    select: cardSelect,
  });
}

export async function replaceCard(
  tenantId: number,
  userId: number,
  id: number,
  input: ReplaceCardInput,
) {
  const oldCard = await prisma.issuedCard.findFirst({
    where: { id, tenantId },
    select: {
      id: true,
      status: true,
      expiresAt: true,
      templateVersionId: true,
      organizationMembershipId: true,
    },
  });

  if (!oldCard) {
    throw new AppError(404, "CARD_NOT_FOUND", "The card could not be found.");
  }

  if (oldCard.status !== "active") {
    throw new AppError(
      409,
      "CARD_NOT_ACTIVE",
      "Only an active card can be replaced.",
    );
  }

  const [membership, version] = await Promise.all([
    loadIssuableMembership(tenantId, oldCard.organizationMembershipId),
    loadTemplateVersion(
      tenantId,
      input.templateVersionId ?? oldCard.templateVersionId,
    ),
  ]);

  assertTemplateScope(version, membership);

  for (let attempt = 1; attempt <= CARD_NUMBER_RETRIES; attempt++) {
    try {
      return await prisma.$transaction(async (tx) => {
        await tx.issuedCard.update({
          where: { id: oldCard.id },
          data: { status: "replaced" },
        });

        // The transaction keeps both rows consistent. A unique card number
        // collision aborts it, so the caller can safely retry.
        const issuedAt = new Date();
        const cardNumber = await nextCardNumber(
          tenantId,
          membership.organization.code,
          issuedAt.getUTCFullYear(),
        );

        const snapshotData = buildCardSnapshot({
          cardNumber,
          issuedAt,
          membership,
          template: {
            name: version.template.name,
            versionNumber: version.versionNumber,
          },
        });

        return tx.issuedCard.create({
          data: {
            tenantId,
            organizationMembershipId: membership.id,
            templateVersionId: version.id,
            cardNumber,
            issuedAt,
            expiresAt: oldCard.expiresAt,
            snapshotData: snapshotData as Prisma.InputJsonValue,
            issuedByUserId: userId,
            replacesCardId: oldCard.id,
          },
          select: { ...cardSelect, snapshotData: true },
        });
      });
    } catch (error) {
      if (isUniqueConstraintError(error) && attempt < CARD_NUMBER_RETRIES) {
        continue;
      }

      throw error;
    }
  }

  throw new AppError(
    500,
    "CARD_NUMBER_GENERATION_FAILED",
    "A card number could not be generated. Please try again.",
  );
}

export async function findCardsForPrint(tenantId: number, ids: number[]) {
  const cards = await prisma.issuedCard.findMany({
    where: { tenantId, id: { in: ids } },
    select: {
      id: true,
      cardNumber: true,
      snapshotData: true,
      templateVersion: {
        select: { id: true, frontLayout: true, backLayout: true },
      },
    },
    orderBy: { id: "asc" },
  });

  if (cards.length !== new Set(ids).size) {
    throw new AppError(
      404,
      "CARD_NOT_FOUND",
      "One or more cards could not be found.",
    );
  }

  return cards;
}
