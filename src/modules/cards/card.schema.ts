import { z } from "zod";

const dateOnlySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the YYYY-MM-DD format.");

export const issueCardSchema = z.object({
  membershipId: z.number().int().positive(),
  templateVersionId: z.number().int().positive(),
  expiresAt: dateOnlySchema.optional(),
});

export const replaceCardSchema = z.object({
  templateVersionId: z.number().int().positive().optional(),
});

export const cardListSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  organizationId: z.coerce.number().int().positive().optional(),
  membershipId: z.coerce.number().int().positive().optional(),
  personId: z.coerce.number().int().positive().optional(),
  templateVersionId: z.coerce.number().int().positive().optional(),
  status: z.enum(["active", "revoked", "replaced", "expired"]).optional(),
  search: z.string().trim().optional(),
});

export const printCardsSchema = z.object({
  cardIds: z.array(z.number().int().positive()).min(1).max(200),
  side: z.enum(["front", "back", "both"]).default("front"),
});

export const cardSideSchema = z.object({
  side: z.enum(["front", "back"]).default("front"),
});

export type IssueCardInput = z.infer<typeof issueCardSchema>;
export type ReplaceCardInput = z.infer<typeof replaceCardSchema>;
export type CardListInput = z.infer<typeof cardListSchema>;
export type PrintCardsInput = z.infer<typeof printCardsSchema>;
