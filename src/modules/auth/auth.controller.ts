import type { CookieOptions } from "express";

import { AUTH_CONFIG } from "../../config/auth.js";
import { isProduction } from "../../config/env.js";
import { AppError } from "../../shared/errors/app-error.js";
import { asyncHandler } from "../../shared/http/async-handler.js";
import { sendData } from "../../shared/http/response.js";
import {
  acceptInviteSchema,
  loginSchema,
  signupResendSchema,
  signupVerifySchema,
  tenantSignupSchema,
} from "./auth.schema.js";
import {
  acceptInvite,
  getInvitePreview,
  getSessionUser,
  loginUser,
  logoutUser,
  refreshUserSession,
  resendSignupCode,
  startTenantSignup,
  verifyTenantSignup,
} from "./auth.service.js";

function refreshCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/api/auth",
    maxAge: AUTH_CONFIG.refreshTokenMaxAgeMs,
  };
}

export const signup = asyncHandler(async (req, res) => {
  const input = tenantSignupSchema.parse(req.body);
  const result = await startTenantSignup(input);

  return sendData(res, result, 202);
});

export const verifySignup = asyncHandler(async (req, res) => {
  const input = signupVerifySchema.parse(req.body);
  const result = await verifyTenantSignup(input);

  const { refreshToken, ...data } = result;

  res.cookie("refreshToken", refreshToken, refreshCookieOptions());

  return sendData(res, data);
});

export const resendSignup = asyncHandler(async (req, res) => {
  const input = signupResendSchema.parse(req.body);
  const result = await resendSignupCode(input);

  return sendData(res, result, 202);
});

export const login = asyncHandler(async (req, res) => {
  const input = loginSchema.parse(req.body);
  const result = await loginUser(input);

  const { refreshToken, ...responseData } = result;

  res.cookie("refreshToken", refreshToken, refreshCookieOptions());

  return sendData(res, responseData);
});

export const refresh = asyncHandler(async (req, res) => {
  const refreshToken: unknown = req.cookies?.refreshToken;

  if (typeof refreshToken !== "string" || !refreshToken) {
    throw new AppError(
      401,
      "REFRESH_TOKEN_MISSING",
      "A refresh token is required. Please log in again.",
    );
  }

  const result = await refreshUserSession(refreshToken);

  res.cookie("refreshToken", result.refreshToken, refreshCookieOptions());

  return sendData(res, {
    accessToken: result.accessToken,
    expiresAt: result.expiresAt,
  });
});

export const logout = asyncHandler(async (req, res) => {
  const refreshToken: unknown = req.cookies?.refreshToken;

  if (typeof refreshToken === "string" && refreshToken.length > 0) {
    await logoutUser(refreshToken);
  }

  res.clearCookie("refreshToken", {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/api/auth",
  });

  return sendData(res, { loggedOut: true });
});

export const me = asyncHandler(async (req, res) => {
  const user = await getSessionUser(req.auth!.userId, req.auth!.tenantId);

  return sendData(res, user);
});

export const invitePreview = asyncHandler(async (req, res) => {
  const token = req.params.token;

  if (typeof token !== "string" || token.length < 20) {
    throw new AppError(
      400,
      "INVALID_INVITE_TOKEN",
      "The invitation token is invalid.",
    );
  }

  const invite = await getInvitePreview(token);

  return sendData(res, invite);
});

export const acceptInviteController = asyncHandler(async (req, res) => {
  const input = acceptInviteSchema.parse(req.body);
  const result = await acceptInvite(input);

  const { refreshToken, ...data } = result;

  res.cookie("refreshToken", refreshToken, refreshCookieOptions());

  return sendData(res, data);
});
