import { z } from "zod";
import { cardLayoutV1Schema } from "@gaurav-ganguly/cardforge-card-renderer";

export const createTemplateSchema = z.object({
  name: z.string().trim().min(1).max(150),
  description: z.string().trim().max(2000).optional(),
  organizationId: z.number().int().positive().optional(),
  membershipTypeId: z.number().int().positive().optional(),
});

export const updateTemplateSchema = z
  .object({
    name: z.string().trim().min(1).max(150).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    status: z.enum(["active", "inactive"]).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update.",
  });

export const templateListSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  organizationId: z.coerce.number().int().positive().optional(),
  membershipTypeId: z.coerce.number().int().positive().optional(),
  status: z.enum(["active", "inactive"]).optional(),
});

export const templatePreviewSchema = z.object({
  side: z.enum(["front", "back"]).default("front"),
  versionId: z.coerce.number().int().positive().optional(),
});

/** The renderer package owns the layout format. */
export const createTemplateVersionSchema = z
  .object({
    frontLayout: cardLayoutV1Schema,
    backLayout: cardLayoutV1Schema.optional(),
  })
  .refine(
    (value) =>
      !value.backLayout ||
      (value.backLayout.widthMm === value.frontLayout.widthMm &&
        value.backLayout.heightMm === value.frontLayout.heightMm),
    {
      message: "The front and back layouts must have the same size.",
      path: ["backLayout"],
    },
  );

export type CreateTemplateInput = z.infer<typeof createTemplateSchema>;
export type UpdateTemplateInput = z.infer<typeof updateTemplateSchema>;
export type TemplateListInput = z.infer<typeof templateListSchema>;
export type TemplatePreviewInput = z.infer<typeof templatePreviewSchema>;
export type CreateTemplateVersionInput = z.infer<
  typeof createTemplateVersionSchema
>;
