import { z } from "zod";

const codeSchema = z
  .string()
  .trim()
  .min(2)
  .max(40)
  .regex(
    /^[A-Z0-9_-]+$/,
    "Use uppercase letters, digits, hyphens or underscores.",
  );

export const createMembershipTypeSchema = z.object({
  code: codeSchema,
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(2000).optional(),
});

export const updateMembershipTypeSchema = z
  .object({
    code: codeSchema.optional(),
    name: z.string().trim().min(1).max(100).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update.",
  });

export const membershipTypeListSchema = z.object({
  search: z.string().trim().optional(),
});

export type CreateMembershipTypeInput = z.infer<
  typeof createMembershipTypeSchema
>;
export type UpdateMembershipTypeInput = z.infer<
  typeof updateMembershipTypeSchema
>;
export type MembershipTypeListInput = z.infer<typeof membershipTypeListSchema>;
