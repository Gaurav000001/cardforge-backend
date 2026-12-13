import { z } from "zod";

export const updateTenantSchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update.",
  });

export type UpdateTenantInput = z.infer<typeof updateTenantSchema>;
