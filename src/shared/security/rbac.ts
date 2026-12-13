import type { RequestHandler } from "express";

import { AppError } from "../errors/app-error.js";

export const ROLES = ["owner", "admin", "operator"] as const;

export type Role = (typeof ROLES)[number];

export function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value);
}

/**
 * Authorization happens after `authenticate`, which loads the role from the
 * database. Keeping the check here means every route uses the same rule.
 */
export function requireRole(...allowed: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) {
      next(
        new AppError(
          401,
          "AUTHENTICATION_REQUIRED",
          "You must be signed in to perform this action.",
        ),
      );
      return;
    }

    if (!isRole(req.auth.role) || !allowed.includes(req.auth.role)) {
      next(
        new AppError(
          403,
          "FORBIDDEN",
          "You do not have permission to perform this action.",
        ),
      );
      return;
    }

    next();
  };
}
