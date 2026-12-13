import { AppError } from "../../shared/errors/app-error.js";
import { asyncHandler } from "../../shared/http/async-handler.js";
import { parseId } from "../../shared/http/params.js";
import { sendData } from "../../shared/http/response.js";
import {
  createInviteSchema,
  updateUserRoleSchema,
  updateUserStatusSchema,
} from "./users.schema.js";
import {
  createTenantInvite,
  listPendingInvites,
  listTenantUsers,
  resendTenantInvite,
  revokeTenantInvite,
  updateTenantUserRole,
  updateTenantUserStatus,
} from "./users.service.js";

export const listUsers = asyncHandler(async (req, res) => {
  const users = await listTenantUsers(req.auth!.tenantId);

  return sendData(res, users);
});

export const listInvites = asyncHandler(async (req, res) => {
  const invites = await listPendingInvites(req.auth!.tenantId);

  return sendData(res, invites);
});

export const createInvite = asyncHandler(async (req, res) => {
  const input = createInviteSchema.parse(req.body);
  const invite = await createTenantInvite(
    req.auth!.tenantId,
    req.auth!.userId,
    input,
  );

  return sendData(res, invite, 201);
});

export const resendInvite = asyncHandler(async (req, res) => {
  const inviteId = parseId(req.params.id, "invitation id");
  const invite = await resendTenantInvite(
    req.auth!.tenantId,
    inviteId,
    req.auth!.userId,
  );

  return sendData(res, invite);
});

export const revokeInvite = asyncHandler(async (req, res) => {
  const inviteId = parseId(req.params.id, "invitation id");
  await revokeTenantInvite(req.auth!.tenantId, inviteId);

  return sendData(res, { revoked: true });
});

export const updateUserRole = asyncHandler(async (req, res) => {
  const userId = parseId(req.params.id, "user id");
  const input = updateUserRoleSchema.parse(req.body);

  if (userId === req.auth!.userId) {
    throw new AppError(
      400,
      "CANNOT_CHANGE_OWN_ROLE",
      "You cannot change your own role.",
    );
  }

  const user = await updateTenantUserRole(
    req.auth!.tenantId,
    userId,
    input.role,
  );

  return sendData(res, user);
});

export const updateUserStatus = asyncHandler(async (req, res) => {
  const userId = parseId(req.params.id, "user id");
  const input = updateUserStatusSchema.parse(req.body);

  if (userId === req.auth!.userId) {
    throw new AppError(
      400,
      "CANNOT_CHANGE_OWN_STATUS",
      "You cannot change your own account status.",
    );
  }

  const user = await updateTenantUserStatus(
    req.auth!.tenantId,
    userId,
    input.status,
  );

  return sendData(res, user);
});
