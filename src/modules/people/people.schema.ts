import { z } from "zod";
import { addressSchema } from "../../shared/address/address.schema.js";

/** Dates are sent as YYYY-MM-DD so they mean the same day in every timezone. */
const dateOnlySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the YYYY-MM-DD format.")
  .transform((value) => new Date(`${value}T00:00:00.000Z`));

const personBaseSchema = z.object({
  firstName: z.string().trim().min(1).max(100),
  middleName: z.string().trim().max(100).optional(),
  lastName: z.string().trim().max(100).optional(),
  displayName: z.string().trim().max(200).optional(),
  dateOfBirth: dateOnlySchema.optional(),
  email: z.string().trim().email().max(255).optional(),
  phone: z.string().trim().max(30).optional(),
  address: addressSchema.optional(),
});

export const createPersonSchema = personBaseSchema;

export const updatePersonSchema = z
  .object({
    firstName: z.string().trim().min(1).max(100).optional(),
    middleName: z.string().trim().max(100).nullable().optional(),
    lastName: z.string().trim().max(100).nullable().optional(),
    displayName: z.string().trim().max(200).nullable().optional(),
    dateOfBirth: dateOnlySchema.nullable().optional(),
    email: z.string().trim().email().max(255).nullable().optional(),
    phone: z.string().trim().max(30).nullable().optional(),
    address: addressSchema.optional(),
    status: z.enum(["active", "inactive"]).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update.",
  });

export const personListSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  status: z.enum(["active", "inactive"]).optional(),
  organizationId: z.coerce.number().int().positive().optional(),
  sortBy: z
    .enum(["firstName", "lastName", "createdAt", "updatedAt"])
    .default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export type CreatePersonInput = z.infer<typeof createPersonSchema>;
export type UpdatePersonInput = z.infer<typeof updatePersonSchema>;
export type PersonListInput = z.infer<typeof personListSchema>;
