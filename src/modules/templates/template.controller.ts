import { asyncHandler } from "../../shared/http/async-handler.js";
import { parseId } from "../../shared/http/params.js";
import { sendData, sendPage } from "../../shared/http/response.js";
import {
  createTemplateSchema,
  createTemplateVersionSchema,
  templateListSchema,
  templatePreviewSchema,
  updateTemplateSchema,
} from "./template.schema.js";
import {
  createTemplate,
  createTemplateVersion,
  deleteTemplate,
  deleteTemplateVersion,
  getTemplate,
  getTemplatePreviewVersion,
  getTemplateVersion,
  listTemplates,
  publishTemplateVersion,
  updateTemplate,
  updateTemplateVersion,
} from "./template.service.js";
import { renderTemplatePreview } from "./template-preview.js";

export const listTemplatesController = asyncHandler(async (req, res) => {
  const input = templateListSchema.parse(req.query);
  const { items, total } = await listTemplates(req.auth!.tenantId, input);

  return sendPage(res, items, {
    page: input.page,
    limit: input.limit,
    total,
  });
});

export const getTemplateController = asyncHandler(async (req, res) => {
  const template = await getTemplate(
    req.auth!.tenantId,
    parseId(req.params.id, "template id"),
  );

  return sendData(res, template);
});

export const createTemplateController = asyncHandler(async (req, res) => {
  const input = createTemplateSchema.parse(req.body);
  const template = await createTemplate(
    req.auth!.tenantId,
    req.auth!.userId,
    input,
  );

  return sendData(res, template, 201);
});

export const updateTemplateController = asyncHandler(async (req, res) => {
  const input = updateTemplateSchema.parse(req.body);
  const template = await updateTemplate(
    req.auth!.tenantId,
    parseId(req.params.id, "template id"),
    input,
  );

  return sendData(res, template);
});

export const deleteTemplateController = asyncHandler(async (req, res) => {
  await deleteTemplate(
    req.auth!.tenantId,
    parseId(req.params.id, "template id"),
  );

  return sendData(res, { deleted: true });
});

export const getTemplateVersionController = asyncHandler(async (req, res) => {
  const version = await getTemplateVersion(
    req.auth!.tenantId,
    parseId(req.params.id, "template id"),
    parseId(req.params.versionId, "version id"),
  );

  return sendData(res, version);
});

export const previewTemplateController = asyncHandler(async (req, res) => {
  const { side, versionId } = templatePreviewSchema.parse(req.query);
  const version = await getTemplatePreviewVersion(
    req.auth!.tenantId,
    parseId(req.params.id, "template id"),
    versionId,
  );

  const svg = renderTemplatePreview(version, side);

  res.type("image/svg+xml");

  return res.send(svg);
});

export const createTemplateVersionController = asyncHandler(async (req, res) => {
  const input = createTemplateVersionSchema.parse(req.body);
  const version = await createTemplateVersion(
    req.auth!.tenantId,
    parseId(req.params.id, "template id"),
    req.auth!.userId,
    input,
  );

  return sendData(res, version, 201);
});

export const updateTemplateVersionController = asyncHandler(async (req, res) => {
  const input = createTemplateVersionSchema.parse(req.body);
  const version = await updateTemplateVersion(
    req.auth!.tenantId,
    parseId(req.params.id, "template id"),
    parseId(req.params.versionId, "version id"),
    input,
  );

  return sendData(res, version);
});

export const publishTemplateVersionController = asyncHandler(
  async (req, res) => {
    const version = await publishTemplateVersion(
      req.auth!.tenantId,
      parseId(req.params.id, "template id"),
      parseId(req.params.versionId, "version id"),
    );

    return sendData(res, version);
  },
);

export const deleteTemplateVersionController = asyncHandler(async (req, res) => {
  await deleteTemplateVersion(
    req.auth!.tenantId,
    parseId(req.params.id, "template id"),
    parseId(req.params.versionId, "version id"),
  );

  return sendData(res, { deleted: true });
});
