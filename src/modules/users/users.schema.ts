import { z } from "zod";

import { emailSchema } from "../auth/auth.schema.js";

export const createInviteSchema = z.object({
  email: emailSchema,
  firstName: z.string().trim().min(1).max(100).optional(),
  lastName: z.string().trim().max(100).optional(),
  role: z.enum(["admin", "operator"]).default("operator"),
});

export const updateUserRoleSchema = z.object({
  role: z.enum(["admin", "operator"]),
});

export const updateUserStatusSchema = z.object({
  status: z.enum(["active", "inactive"]),
});

export type CreateInviteInput = z.infer<typeof createInviteSchema>;
export type UpdateUserRoleInput = z.infer<typeof updateUserRoleSchema>;
export type UpdateUserStatusInput = z.infer<typeof updateUserStatusSchema>;
