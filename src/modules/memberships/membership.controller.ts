import { asyncHandler } from "../../shared/http/async-handler.js";
import { parseId } from "../../shared/http/params.js";
import { sendData, sendPage } from "../../shared/http/response.js";
import {
  createMembershipSchema,
  membershipListSchema,
  updateMembershipSchema,
} from "./membership.schema.js";
import {
  createMembership,
  deleteMembership,
  getMembership,
  listMemberships,
  updateMembership,
} from "./membership.service.js";

export const listMembershipsController = asyncHandler(async (req, res) => {
  const input = membershipListSchema.parse(req.query);
  const { items, total } = await listMemberships(req.auth!.tenantId, input);

  return sendPage(res, items, {
    page: input.page,
    limit: input.limit,
    total,
  });
});

export const getMembershipController = asyncHandler(async (req, res) => {
  const membership = await getMembership(
    req.auth!.tenantId,
    parseId(req.params.id, "membership id"),
  );

  return sendData(res, membership);
});

export const createMembershipController = asyncHandler(async (req, res) => {
  const input = createMembershipSchema.parse(req.body);
  const membership = await createMembership(req.auth!.tenantId, input);

  return sendData(res, membership, 201);
});

export const updateMembershipController = asyncHandler(async (req, res) => {
  const input = updateMembershipSchema.parse(req.body);
  const membership = await updateMembership(
    req.auth!.tenantId,
    parseId(req.params.id, "membership id"),
    input,
  );

  return sendData(res, membership);
});

export const deleteMembershipController = asyncHandler(async (req, res) => {
  await deleteMembership(
    req.auth!.tenantId,
    parseId(req.params.id, "membership id"),
  );

  return sendData(res, { deleted: true });
});
