import { z } from "zod";

import { passwordSchema } from "./password-policy.js";

export const emailSchema = z
  .string()
  .trim()
  .email()
  .max(255)
  .transform((value) => value.toLowerCase());

export const tenantSignupSchema = z.object({
  tenantName: z.string().trim().min(2).max(150),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().max(100).optional(),
  email: emailSchema,
  password: passwordSchema,
});

export const signupVerifySchema = z.object({
  email: emailSchema,
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "The verification code must be 6 digits."),
});

export const signupResendSchema = z.object({
  email: emailSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});

export const acceptInviteSchema = z.object({
  token: z.string().trim().min(20),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().max(100).optional(),
  password: passwordSchema,
});

export const createInviteSchema = z.object({
  email: emailSchema,
  firstName: z.string().trim().min(1).max(100).optional(),
  lastName: z.string().trim().max(100).optional(),
  role: z.enum(["admin", "operator"]).default("operator"),
});

export type TenantSignupInput = z.infer<typeof tenantSignupSchema>;
export type SignupVerifyInput = z.infer<typeof signupVerifySchema>;
export type SignupResendInput = z.infer<typeof signupResendSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type AcceptInviteInput = z.infer<typeof acceptInviteSchema>;
