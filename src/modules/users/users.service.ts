import { env } from "../../config/env.js";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../shared/errors/app-error.js";
import { mailer } from "../../shared/mail/index.js";
import { inviteEmail } from "../../shared/mail/templates.js";
import { generateToken, hashToken } from "../../shared/security/tokens.js";
import { INVITE_TTL_MS } from "../auth/auth.constants.js";
import type { CreateInviteInput } from "./users.schema.js";

const userSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  role: true,
  status: true,
  emailVerifiedAt: true,
  createdAt: true,
} as const;

const inviteSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
  expiresAt: true,
  acceptedAt: true,
  revokedAt: true,
  createdAt: true,
} as const;

function inviteLink(token: string): string {
  const base = env.FRONTEND_URL.replace(/\/$/, "");

  return `${base}/accept-invite?token=${encodeURIComponent(token)}`;
}

function roleLabel(role: string): string {
  return role.charAt(0).toUpperCase() + role.slice(1);
}

async function sendInviteEmail(input: {
  to: string;
  token: string;
  tenantName: string;
  inviterName: string;
  role: string;
  expiresAt: Date;
}) {
  const content = inviteEmail({
    tenantName: input.tenantName,
    inviterName: input.inviterName,
    roleLabel: roleLabel(input.role),
    link: inviteLink(input.token),
    expiresHours: Math.max(
      1,
      Math.round((input.expiresAt.getTime() - Date.now()) / 3_600_000),
    ),
  });

  await mailer.send({ to: input.to, ...content });
}

export async function listTenantUsers(tenantId: number) {
  return prisma.user.findMany({
    where: { tenantId },
    select: userSelect,
    orderBy: [{ role: "asc" }, { firstName: "asc" }],
  });
}

export async function listPendingInvites(tenantId: number) {
  return prisma.userInvite.findMany({
    where: {
      tenantId,
      acceptedAt: null,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    select: inviteSelect,
    orderBy: { createdAt: "desc" },
  });
}

export async function createTenantInvite(
  tenantId: number,
  inviterUserId: number,
  input: CreateInviteInput,
) {
  const [tenant, inviter, existingUser, pendingInvite] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true },
    }),
    prisma.user.findFirst({
      where: { id: inviterUserId, tenantId },
      select: { firstName: true, lastName: true },
    }),
    prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true },
    }),
    prisma.userInvite.findFirst({
      where: {
        tenantId,
        email: input.email,
        acceptedAt: null,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    }),
  ]);

  if (!tenant || !inviter) {
    throw new AppError(
      404,
      "TENANT_OR_INVITER_NOT_FOUND",
      "The account could not be found.",
    );
  }

  if (existingUser) {
    throw new AppError(
      409,
      "EMAIL_ALREADY_REGISTERED",
      "A user with this email address already exists.",
    );
  }

  if (pendingInvite) {
    throw new AppError(
      409,
      "INVITE_ALREADY_PENDING",
      "An invitation has already been sent to this email address.",
    );
  }

  // Clear out expired invites for the same address so the partial unique index
  // does not block a fresh one.
  await prisma.userInvite.updateMany({
    where: {
      tenantId,
      email: input.email,
      acceptedAt: null,
      revokedAt: null,
    },
    data: { revokedAt: new Date() },
  });

  const token = generateToken();
  const expiresAt = new Date(Date.now() + INVITE_TTL_MS);

  const invite = await prisma.userInvite.create({
    data: {
      tenantId,
      email: input.email,
      firstName: input.firstName,
      lastName: input.lastName,
      role: input.role,
      tokenHash: hashToken(token),
      invitedByUserId: inviterUserId,
      expiresAt,
    },
    select: inviteSelect,
  });

  await sendInviteEmail({
    to: invite.email,
    token,
    tenantName: tenant.name,
    inviterName: [inviter.firstName, inviter.lastName]
      .filter(Boolean)
      .join(" "),
    role: invite.role,
    expiresAt: invite.expiresAt,
  });

  return invite;
}

export async function resendTenantInvite(
  tenantId: number,
  inviteId: number,
  inviterUserId: number,
) {
  const invite = await prisma.userInvite.findFirst({
    where: {
      id: inviteId,
      tenantId,
      acceptedAt: null,
      revokedAt: null,
    },
    select: {
      ...inviteSelect,
      invitedBy: {
        select: { firstName: true, lastName: true },
      },
      tenant: {
        select: { name: true },
      },
    },
  });

  if (!invite) {
    throw new AppError(
      404,
      "INVITE_NOT_FOUND",
      "The invitation could not be found.",
    );
  }

  const token = generateToken();
  const expiresAt = new Date(Date.now() + INVITE_TTL_MS);

  const updated = await prisma.userInvite.update({
    where: { id: invite.id },
    data: {
      tokenHash: hashToken(token),
      expiresAt,
      invitedByUserId: inviterUserId,
    },
    select: inviteSelect,
  });

  await sendInviteEmail({
    to: updated.email,
    token,
    tenantName: invite.tenant.name,
    inviterName: [invite.invitedBy?.firstName, invite.invitedBy?.lastName]
      .filter(Boolean)
      .join(" "),
    role: updated.role,
    expiresAt: updated.expiresAt,
  });

  return updated;
}

export async function revokeTenantInvite(tenantId: number, inviteId: number) {
  const revoked = await prisma.userInvite.updateMany({
    where: {
      id: inviteId,
      tenantId,
      acceptedAt: null,
      revokedAt: null,
    },
    data: { revokedAt: new Date() },
  });

  if (revoked.count !== 1) {
    throw new AppError(
      404,
      "INVITE_NOT_FOUND",
      "The invitation could not be found.",
    );
  }
}

export async function updateTenantUserRole(
  tenantId: number,
  targetUserId: number,
  role: "admin" | "operator",
) {
  const target = await prisma.user.findFirst({
    where: { id: targetUserId, tenantId },
    select: { id: true, role: true },
  });

  if (!target) {
    throw new AppError(404, "USER_NOT_FOUND", "The user could not be found.");
  }

  if (target.role === "owner") {
    throw new AppError(
      403,
      "OWNER_ROLE_LOCKED",
      "The account owner's role cannot be changed.",
    );
  }

  return prisma.user.update({
    where: { id: target.id },
    data: { role },
    select: userSelect,
  });
}

export async function updateTenantUserStatus(
  tenantId: number,
  targetUserId: number,
  status: "active" | "inactive",
) {
  const target = await prisma.user.findFirst({
    where: { id: targetUserId, tenantId },
    select: { id: true, role: true },
  });

  if (!target) {
    throw new AppError(404, "USER_NOT_FOUND", "The user could not be found.");
  }

  if (target.role === "owner") {
    throw new AppError(
      403,
      "OWNER_CANNOT_BE_DEACTIVATED",
      "The account owner cannot be deactivated.",
    );
  }

  const user = await prisma.user.update({
    where: { id: target.id },
    data: { status },
    select: userSelect,
  });

  if (status === "inactive") {
    // Signing out every device immediately is safer than waiting for expiry.
    await prisma.userSession.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  return user;
}
