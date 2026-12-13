import { asyncHandler } from "../../shared/http/async-handler.js";
import { parseId } from "../../shared/http/params.js";
import { sendData } from "../../shared/http/response.js";
import {
  createCustomFieldSchema,
  customFieldListSchema,
  updateCustomFieldSchema,
} from "./custom-field.schema.js";
import {
  createCustomField,
  deleteCustomField,
  listCustomFields,
  updateCustomField,
} from "./custom-field.service.js";

export const listCustomFieldsController = asyncHandler(async (req, res) => {
  const input = customFieldListSchema.parse(req.query);
  const fields = await listCustomFields(
    req.auth!.tenantId,
    parseId(req.params.id, "organization id"),
    input,
  );

  return sendData(res, fields);
});

export const createCustomFieldController = asyncHandler(async (req, res) => {
  const input = createCustomFieldSchema.parse(req.body);
  const field = await createCustomField(
    req.auth!.tenantId,
    parseId(req.params.id, "organization id"),
    input,
  );

  return sendData(res, field, 201);
});

export const updateCustomFieldController = asyncHandler(async (req, res) => {
  const input = updateCustomFieldSchema.parse(req.body);
  const field = await updateCustomField(
    req.auth!.tenantId,
    parseId(req.params.id, "organization id"),
    parseId(req.params.fieldId, "field id"),
    input,
  );

  return sendData(res, field);
});

export const deleteCustomFieldController = asyncHandler(async (req, res) => {
  await deleteCustomField(
    req.auth!.tenantId,
    parseId(req.params.id, "organization id"),
    parseId(req.params.fieldId, "field id"),
  );

  return sendData(res, { deleted: true });
});
