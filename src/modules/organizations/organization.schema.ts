import { z } from "zod";
import { addressSchema } from "../../shared/address/address.schema.js";

export const createOrganizationSchema = z.object({
  name: z.string().trim().min(1).max(200),
  organizationTypeId: z.number().int().positive(),
  address: addressSchema.optional(),
  email: z.string().trim().email().max(255).optional(),
  phone: z.string().trim().max(30).optional(),
  code: z.string().trim().max(60).optional(),
});

export const updateOrganizationSchema = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    organizationTypeId: z.number().int().positive().optional(),
    address: addressSchema.optional(),
    email: z.string().trim().email().max(255).nullable().optional(),
    phone: z.string().trim().max(30).nullable().optional(),
    code: z.string().trim().max(60).nullable().optional(),
    status: z.enum(["active", "inactive"]).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update.",
  });

export const contactPersonSchema = z.object({
  fullName: z.string().trim().min(1).max(200),
  email: z.string().trim().email().max(255).optional(),
  phone: z.string().trim().max(30).optional(),
  jobTitle: z.string().trim().max(100).optional(),
  isPrimary: z.boolean().default(false),
  address: addressSchema.optional(),
});

export const updateContactPersonSchema = z
  .object({
    fullName: z.string().trim().min(1).max(200).optional(),
    email: z.string().trim().email().max(255).nullable().optional(),
    phone: z.string().trim().max(30).nullable().optional(),
    jobTitle: z.string().trim().max(100).nullable().optional(),
    isPrimary: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update.",
  });

export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;
export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;
export type ContactPersonInput = z.infer<typeof contactPersonSchema>;
export type UpdateContactPersonInput = z.infer<
  typeof updateContactPersonSchema
>;
