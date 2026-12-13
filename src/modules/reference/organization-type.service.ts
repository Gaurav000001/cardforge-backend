import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../shared/errors/app-error.js";

export async function validateOrganizationType(
  organizationTypeId: number,
  db: Prisma.TransactionClient | typeof prisma = prisma,
) {
  const organizationType = await db.organizationType.findUnique({
    where: {
      id: organizationTypeId,
    },
    select: {
      id: true,
      name: true,
      code: true,
    },
  });

  if (!organizationType) {
    throw new AppError(
      400,
      "INVALID_ORGANIZATION_TYPE",
      "The selected organization type does not exist.",
    );
  }

  return organizationType;
}
