import { z } from "zod";

const dateOnlySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the YYYY-MM-DD format.");

export const createMembershipSchema = z
  .object({
    organizationId: z.number().int().positive(),
    personId: z.number().int().positive(),
    membershipTypeId: z.number().int().positive(),
    externalIdentifier: z.string().trim().max(100).optional(),
    status: z.enum(["active", "inactive"]).default("active"),
    validFrom: dateOnlySchema.optional(),
    validUntil: dateOnlySchema.optional(),
    customData: z.record(z.string(), z.unknown()).default({}),
  })
  .refine(
    (value) =>
      !value.validFrom ||
      !value.validUntil ||
      value.validFrom <= value.validUntil,
    {
      message: "validUntil must be on or after validFrom.",
      path: ["validUntil"],
    },
  );

export const updateMembershipSchema = z
  .object({
    externalIdentifier: z.string().trim().max(100).nullable().optional(),
    status: z.enum(["active", "inactive"]).optional(),
    validFrom: dateOnlySchema.nullable().optional(),
    validUntil: dateOnlySchema.nullable().optional(),
    customData: z.record(z.string(), z.unknown()).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update.",
  });

export const membershipListSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  organizationId: z.coerce.number().int().positive().optional(),
  personId: z.coerce.number().int().positive().optional(),
  membershipTypeId: z.coerce.number().int().positive().optional(),
  status: z.enum(["active", "inactive"]).optional(),
  search: z.string().trim().optional(),
  sortBy: z
    .enum(["createdAt", "validUntil", "status"])
    .default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export type CreateMembershipInput = z.infer<typeof createMembershipSchema>;
export type UpdateMembershipInput = z.infer<typeof updateMembershipSchema>;
export type MembershipListInput = z.infer<typeof membershipListSchema>;
