import { AUTH_CONFIG } from "../../config/auth.js";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../shared/errors/app-error.js";
import { mailer } from "../../shared/mail/index.js";
import { signupOtpEmail } from "../../shared/mail/templates.js";
import { createAccessToken } from "../../shared/security/jwt.js";
import {
  hashPassword,
  verifyPassword,
} from "../../shared/security/password.js";
import {
  generateOtp,
  generateToken,
  hashOtp,
  hashToken,
  otpMatches,
} from "../../shared/security/tokens.js";
import {
  SIGNUP_OTP_MAX_ATTEMPTS,
  SIGNUP_OTP_RESEND_COOLDOWN_MS,
  SIGNUP_OTP_TTL_MS,
} from "./auth.constants.js";
import type {
  AcceptInviteInput,
  LoginInput,
  SignupResendInput,
  SignupVerifyInput,
  TenantSignupInput,
} from "./auth.schema.js";

interface SessionUser {
  id: number;
  tenantId: number;
  firstName: string;
  lastName: string | null;
  email: string;
  role: string;
  createdAt: Date;
}

const publicUserSelect = {
  id: true,
  tenantId: true,
  firstName: true,
  lastName: true,
  email: true,
  role: true,
  createdAt: true,
} as const;

const tenantSelect = {
  id: true,
  name: true,
  status: true,
  createdAt: true,
} as const;

function toPublicUser(user: SessionUser) {
  return {
    id: user.id,
    tenantId: user.tenantId,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

async function issueSession(user: SessionUser) {
  const accessToken = createAccessToken(user.id, user.tenantId);
  const refreshToken = generateToken();
  const expiresAt = new Date(Date.now() + AUTH_CONFIG.refreshTokenMaxAgeMs);

  const session = await prisma.userSession.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      expiresAt,
    },
    select: {
      id: true,
      expiresAt: true,
    },
  });

  return { accessToken, refreshToken, session };
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

async function findPendingSignup(email: string) {
  return prisma.signupVerification.findFirst({
    where: {
      email,
      consumedAt: null,
    },
    orderBy: {
      createdAt: "desc",
    },
  });
}

export async function startTenantSignup(data: TenantSignupInput) {
  const existingUser = await prisma.user.findUnique({
    where: { email: data.email },
    select: { id: true },
  });

  if (existingUser) {
    throw new AppError(
      409,
      "EMAIL_ALREADY_REGISTERED",
      "An account with this email address already exists.",
    );
  }

  const passwordHash = await hashPassword(data.password);
  const code = generateOtp();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SIGNUP_OTP_TTL_MS);

  // Replace any previous unfinished signup for this email.
  await prisma.$transaction([
    prisma.signupVerification.updateMany({
      where: { email: data.email, consumedAt: null },
      data: { consumedAt: now },
    }),
    prisma.signupVerification.create({
      data: {
        email: data.email,
        tenantName: data.tenantName,
        firstName: data.firstName,
        lastName: data.lastName,
        passwordHash,
        codeHash: hashOtp(code),
        expiresAt,
      },
    }),
  ]);

  const content = signupOtpEmail({
    firstName: data.firstName,
    code,
    expiresMinutes: Math.round(SIGNUP_OTP_TTL_MS / 60_000),
  });

  await mailer.send({ to: data.email, ...content });

  return { email: data.email };
}

export async function resendSignupCode(data: SignupResendInput) {
  const verification = await findPendingSignup(data.email);

  if (!verification) {
    throw new AppError(
      404,
      "SIGNUP_NOT_FOUND",
      "No pending signup was found for this email address.",
    );
  }

  if (
    verification.updatedAt.getTime() + SIGNUP_OTP_RESEND_COOLDOWN_MS >
    Date.now()
  ) {
    throw new AppError(
      429,
      "RESEND_TOO_SOON",
      "Please wait a minute before requesting another code.",
    );
  }

  const code = generateOtp();

  await prisma.signupVerification.update({
    where: { id: verification.id },
    data: {
      codeHash: hashOtp(code),
      expiresAt: new Date(Date.now() + SIGNUP_OTP_TTL_MS),
      attempts: 0,
    },
  });

  const content = signupOtpEmail({
    firstName: verification.firstName,
    code,
    expiresMinutes: Math.round(SIGNUP_OTP_TTL_MS / 60_000),
  });

  await mailer.send({ to: verification.email, ...content });

  return { email: verification.email };
}

export async function verifyTenantSignup(data: SignupVerifyInput) {
  const verification = await findPendingSignup(data.email);

  if (!verification) {
    throw new AppError(
      400,
      "SIGNUP_NOT_FOUND",
      "No pending signup was found for this email address.",
    );
  }

  if (verification.expiresAt <= new Date()) {
    throw new AppError(
      400,
      "SIGNUP_CODE_EXPIRED",
      "The verification code has expired. Please request a new one.",
    );
  }

  if (verification.attempts >= SIGNUP_OTP_MAX_ATTEMPTS) {
    throw new AppError(
      429,
      "TOO_MANY_ATTEMPTS",
      "Too many incorrect codes. Please request a new one.",
    );
  }

  if (!otpMatches(data.code, verification.codeHash)) {
    await prisma.signupVerification.update({
      where: { id: verification.id },
      data: {
        attempts: { increment: 1 },
      },
    });

    throw new AppError(
      400,
      "INVALID_SIGNUP_CODE",
      "The verification code is incorrect.",
    );
  }

  const now = new Date();

  const result = await prisma.$transaction(async (tx) => {
    const consumed = await tx.signupVerification.updateMany({
      where: {
        id: verification.id,
        consumedAt: null,
      },
      data: {
        consumedAt: now,
      },
    });

    if (consumed.count !== 1) {
      throw new AppError(
        409,
        "SIGNUP_ALREADY_VERIFIED",
        "This signup has already been verified.",
      );
    }

    const tenant = await tx.tenant.create({
      data: {
        name: verification.tenantName,
      },
      select: tenantSelect,
    });

    try {
      const user = await tx.user.create({
        data: {
          tenantId: tenant.id,
          firstName: verification.firstName,
          lastName: verification.lastName,
          email: verification.email,
          password: verification.passwordHash,
          role: "owner",
          emailVerifiedAt: now,
        },
        select: publicUserSelect,
      });

      return { tenant, user };
    } catch (error: unknown) {
      if (isUniqueConstraintError(error)) {
        throw new AppError(
          409,
          "EMAIL_ALREADY_REGISTERED",
          "An account with this email address already exists.",
        );
      }

      throw error;
    }
  });

  const session = await issueSession(result.user);

  return {
    tenant: result.tenant,
    user: toPublicUser(result.user),
    ...session,
  };
}

export async function loginUser(data: LoginInput) {
  const user = await prisma.user.findUnique({
    where: { email: data.email },
    include: {
      tenant: {
        select: {
          id: true,
          status: true,
        },
      },
    },
  });

  // Use the same error for an unknown email and an incorrect password.
  if (!user || !(await verifyPassword(user.password, data.password))) {
    throw new AppError(
      401,
      "INVALID_CREDENTIALS",
      "Invalid email or password.",
    );
  }

  if (user.status !== "active") {
    throw new AppError(403, "ACCOUNT_INACTIVE", "This account is not active.");
  }

  if (!user.emailVerifiedAt) {
    throw new AppError(
      403,
      "EMAIL_NOT_VERIFIED",
      "Please verify your email address before signing in.",
    );
  }

  if (user.tenant.status !== "active") {
    throw new AppError(
      403,
      "TENANT_INACTIVE",
      "This organization's account is not active.",
    );
  }

  const session = await issueSession(user);

  return {
    ...session,
    user: toPublicUser(user),
  };
}

export async function getInvitePreview(token: string) {
  const invite = await prisma.userInvite.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      email: true,
      firstName: true,
      lastName: true,
      role: true,
      expiresAt: true,
      acceptedAt: true,
      revokedAt: true,
      tenant: {
        select: {
          name: true,
        },
      },
    },
  });

  if (
    !invite ||
    invite.acceptedAt !== null ||
    invite.revokedAt !== null ||
    invite.expiresAt <= new Date()
  ) {
    throw new AppError(
      404,
      "INVITE_NOT_FOUND",
      "This invitation is invalid or has expired.",
    );
  }

  return {
    email: invite.email,
    firstName: invite.firstName,
    lastName: invite.lastName,
    role: invite.role,
    tenantName: invite.tenant.name,
    expiresAt: invite.expiresAt,
  };
}

export async function acceptInvite(data: AcceptInviteInput) {
  const invite = await prisma.userInvite.findUnique({
    where: { tokenHash: hashToken(data.token) },
    select: {
      id: true,
      tenantId: true,
      email: true,
      firstName: true,
      lastName: true,
      role: true,
      expiresAt: true,
      acceptedAt: true,
      revokedAt: true,
    },
  });

  if (
    !invite ||
    invite.acceptedAt !== null ||
    invite.revokedAt !== null ||
    invite.expiresAt <= new Date()
  ) {
    throw new AppError(
      404,
      "INVITE_NOT_FOUND",
      "This invitation is invalid or has expired.",
    );
  }

  const existingUser = await prisma.user.findUnique({
    where: { email: invite.email },
    select: { id: true },
  });

  if (existingUser) {
    throw new AppError(
      409,
      "EMAIL_ALREADY_REGISTERED",
      "An account with this email address already exists.",
    );
  }

  const passwordHash = await hashPassword(data.password);
  const now = new Date();

  const user = await prisma.$transaction(async (tx) => {
    const accepted = await tx.userInvite.updateMany({
      where: {
        id: invite.id,
        acceptedAt: null,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: {
        acceptedAt: now,
      },
    });

    if (accepted.count !== 1) {
      throw new AppError(
        404,
        "INVITE_NOT_FOUND",
        "This invitation is invalid or has expired.",
      );
    }

    try {
      return await tx.user.create({
        data: {
          tenantId: invite.tenantId,
          firstName: data.firstName,
          lastName: data.lastName ?? invite.lastName,
          email: invite.email,
          password: passwordHash,
          role: invite.role,
          emailVerifiedAt: now,
        },
        select: publicUserSelect,
      });
    } catch (error: unknown) {
      if (isUniqueConstraintError(error)) {
        throw new AppError(
          409,
          "EMAIL_ALREADY_REGISTERED",
          "An account with this email address already exists.",
        );
      }

      throw error;
    }
  });

  const session = await issueSession(user);

  return {
    user: toPublicUser(user),
    ...session,
  };
}

export async function refreshUserSession(refreshToken: string) {
  const tokenHash = hashToken(refreshToken);

  return prisma.$transaction(async (tx) => {
    const session = await tx.userSession.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            tenant: {
              select: {
                id: true,
                status: true,
              },
            },
          },
        },
      },
    });

    const now = new Date();

    if (!session || session.revokedAt !== null || session.expiresAt <= now) {
      throw new AppError(
        401,
        "INVALID_REFRESH_TOKEN",
        "The refresh token is invalid or expired. Please log in again.",
      );
    }

    if (
      session.user.status !== "active" ||
      session.user.tenant.status !== "active"
    ) {
      throw new AppError(
        403,
        "ACCOUNT_INACTIVE",
        "This account or organization is not active.",
      );
    }

    const revoked = await tx.userSession.updateMany({
      where: {
        id: session.id,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: {
        revokedAt: now,
      },
    });

    if (revoked.count !== 1) {
      throw new AppError(
        401,
        "INVALID_REFRESH_TOKEN",
        "The refresh token is invalid or expired. Please log in again.",
      );
    }

    const newRefreshToken = generateToken();
    const expiresAt = new Date(Date.now() + AUTH_CONFIG.refreshTokenMaxAgeMs);

    await tx.userSession.create({
      data: {
        userId: session.user.id,
        tokenHash: hashToken(newRefreshToken),
        expiresAt,
      },
    });

    const accessToken = createAccessToken(
      session.user.id,
      session.user.tenantId,
    );

    return {
      accessToken,
      refreshToken: newRefreshToken,
      expiresAt,
    };
  });
}

export async function getSessionUser(userId: number, tenantId: number) {
  const user = await prisma.user.findFirst({
    where: { id: userId, tenantId },
    select: {
      ...publicUserSelect,
      status: true,
      emailVerifiedAt: true,
      tenant: {
        select: {
          id: true,
          name: true,
          status: true,
        },
      },
    },
  });

  if (!user) {
    throw new AppError(404, "USER_NOT_FOUND", "The user could not be found.");
  }

  return user;
}

export async function logoutUser(refreshToken: string) {
  const tokenHash = hashToken(refreshToken);

  await prisma.userSession.updateMany({
    where: {
      tokenHash,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });
}
