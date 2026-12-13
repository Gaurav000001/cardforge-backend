import { Prisma } from "../../generated/prisma/client.js";

import { AppError } from "./app-error.js";

/**
 * Converts the Prisma errors we can explain to the client into AppErrors.
 * Anything unexpected is left alone and becomes a 500.
 */
export function mapPrismaError(error: unknown): AppError | null {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
    return null;
  }

  switch (error.code) {
    case "P2002":
      return new AppError(
        409,
        "DUPLICATE_RESOURCE",
        "A record with the same unique value already exists.",
      );

    case "P2025":
      return new AppError(
        404,
        "RESOURCE_NOT_FOUND",
        "The requested record could not be found.",
      );

    case "P2003":
    case "P2014":
      return new AppError(
        400,
        "INVALID_RELATION",
        "A referenced record does not exist.",
      );

    default:
      return null;
  }
}
