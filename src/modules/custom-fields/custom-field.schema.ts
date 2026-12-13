import { z } from "zod";

const fieldKeySchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(
    /^[a-z][a-zA-Z0-9_]*$/,
    "Use letters, digits and underscores, starting with a letter.",
  );

export const DATA_TYPES = [
  "text",
  "number",
  "date",
  "boolean",
  "select",
] as const;

export type DataType = (typeof DATA_TYPES)[number];

const optionsSchema = z
  .array(z.string().trim().min(1).max(100))
  .min(1)
  .max(50);

export const createCustomFieldSchema = z
  .object({
    membershipTypeId: z.number().int().positive(),
    fieldKey: fieldKeySchema,
    label: z.string().trim().min(1).max(100),
    dataType: z.enum(DATA_TYPES),
    isRequired: z.boolean().default(false),
    isSearchable: z.boolean().default(false),
    options: optionsSchema.optional(),
    sortOrder: z.number().int().min(0).max(10_000).default(0),
  })
  .refine(
    (value) => value.dataType !== "select" || value.options !== undefined,
    {
      message: "A select field needs at least one option.",
      path: ["options"],
    },
  );

export const updateCustomFieldSchema = z
  .object({
    label: z.string().trim().min(1).max(100).optional(),
    isRequired: z.boolean().optional(),
    isSearchable: z.boolean().optional(),
    options: optionsSchema.optional(),
    sortOrder: z.number().int().min(0).max(10_000).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update.",
  });

export const customFieldListSchema = z.object({
  membershipTypeId: z.coerce.number().int().positive().optional(),
  includeInactive: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .default(false),
});

export type CreateCustomFieldInput = z.infer<typeof createCustomFieldSchema>;
export type UpdateCustomFieldInput = z.infer<typeof updateCustomFieldSchema>;
export type CustomFieldListInput = z.infer<typeof customFieldListSchema>;
