import { asyncHandler } from "../../shared/http/async-handler.js";
import { sendData } from "../../shared/http/response.js";
import { updateTenantSchema } from "./tenant.schema.js";
import { getTenantById, updateTenant } from "./tenant.service.js";

export const getCurrentTenant = asyncHandler(async (req, res) => {
  const tenant = await getTenantById(req.auth!.tenantId);

  return sendData(res, tenant);
});

export const updateCurrentTenant = asyncHandler(async (req, res) => {
  const input = updateTenantSchema.parse(req.body);
  const tenant = await updateTenant(req.auth!.tenantId, input);

  return sendData(res, tenant);
});
