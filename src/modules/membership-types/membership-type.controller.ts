import { asyncHandler } from "../../shared/http/async-handler.js";
import { parseId } from "../../shared/http/params.js";
import { sendData } from "../../shared/http/response.js";
import {
  createMembershipTypeSchema,
  membershipTypeListSchema,
  updateMembershipTypeSchema,
} from "./membership-type.schema.js";
import {
  createMembershipType,
  deleteMembershipType,
  listMembershipTypes,
  updateMembershipType,
} from "./membership-type.service.js";

export const listMembershipTypesController = asyncHandler(async (req, res) => {
  const input = membershipTypeListSchema.parse(req.query);
  const types = await listMembershipTypes(req.auth!.tenantId, input);

  return sendData(res, types);
});

export const createMembershipTypeController = asyncHandler(async (req, res) => {
  const input = createMembershipTypeSchema.parse(req.body);
  const type = await createMembershipType(req.auth!.tenantId, input);

  return sendData(res, type, 201);
});

export const updateMembershipTypeController = asyncHandler(async (req, res) => {
  const input = updateMembershipTypeSchema.parse(req.body);
  const type = await updateMembershipType(
    req.auth!.tenantId,
    parseId(req.params.id, "membership type id"),
    input,
  );

  return sendData(res, type);
});

export const deleteMembershipTypeController = asyncHandler(async (req, res) => {
  await deleteMembershipType(
    req.auth!.tenantId,
    parseId(req.params.id, "membership type id"),
  );

  return sendData(res, { deleted: true });
});
