import { AppError } from "../../shared/errors/app-error.js";
import { asyncHandler } from "../../shared/http/async-handler.js";
import { parseId } from "../../shared/http/params.js";
import { sendData, sendPage } from "../../shared/http/response.js";
import { organizationListSchema } from "./organization-list.schema.js";
import {
  contactPersonSchema,
  createOrganizationSchema,
  updateContactPersonSchema,
  updateOrganizationSchema,
} from "./organization.schema.js";
import {
  createContactPerson,
  createOrganization,
  deleteContactPerson,
  deleteOrganization,
  getOrganization,
  listOrganizations,
  updateContactPerson,
  updateOrganization,
} from "./organization.service.js";

/**
 * Multipart forms send every field as a string, so this controller normalizes
 * the fields that are not plain strings before validation.
 */
function normalizeMultipartBody(rawBody: Record<string, unknown>) {
  const body = { ...rawBody };

  if (body.organizationTypeId !== undefined && body.organizationTypeId !== "") {
    body.organizationTypeId = Number(body.organizationTypeId);
  }

  if (body.isPrimary !== undefined) {
    body.isPrimary = body.isPrimary === true || body.isPrimary === "true";
  }

  if (typeof body.address === "string") {
    try {
      body.address = JSON.parse(body.address);
    } catch {
      throw new AppError(
        400,
        "INVALID_ADDRESS",
        "The address must contain valid JSON.",
      );
    }
  }

  return body;
}

export const listOrganizationsController = asyncHandler(async (req, res) => {
  const input = organizationListSchema.parse(req.query);
  const { items, total } = await listOrganizations(req.auth!.tenantId, input);

  return sendPage(res, items, {
    page: input.page,
    limit: input.limit,
    total,
  });
});

export const getOrganizationController = asyncHandler(async (req, res) => {
  const organization = await getOrganization(
    req.auth!.tenantId,
    parseId(req.params.id, "organization id"),
  );

  return sendData(res, organization);
});

export const createOrganizationController = asyncHandler(async (req, res) => {
  const body = normalizeMultipartBody(req.body);
  const input = createOrganizationSchema.parse(body);

  const organization = await createOrganization(
    req.auth!.tenantId,
    input,
    req.file,
  );

  return sendData(res, organization, 201);
});

export const updateOrganizationController = asyncHandler(async (req, res) => {
  const body = normalizeMultipartBody(req.body);
  const input = updateOrganizationSchema.parse(body);

  const organization = await updateOrganization(
    req.auth!.tenantId,
    parseId(req.params.id, "organization id"),
    input,
    req.file,
  );

  return sendData(res, organization);
});

export const deleteOrganizationController = asyncHandler(async (req, res) => {
  await deleteOrganization(
    req.auth!.tenantId,
    parseId(req.params.id, "organization id"),
  );

  return sendData(res, { deleted: true });
});

export const createContactPersonController = asyncHandler(async (req, res) => {
  const input = contactPersonSchema.parse(req.body);

  const contact = await createContactPerson(
    req.auth!.tenantId,
    parseId(req.params.id, "organization id"),
    input,
  );

  return sendData(res, contact, 201);
});

export const updateContactPersonController = asyncHandler(async (req, res) => {
  const input = updateContactPersonSchema.parse(req.body);

  const contact = await updateContactPerson(
    req.auth!.tenantId,
    parseId(req.params.id, "organization id"),
    parseId(req.params.contactId, "contact id"),
    input,
  );

  return sendData(res, contact);
});

export const deleteContactPersonController = asyncHandler(async (req, res) => {
  await deleteContactPerson(
    req.auth!.tenantId,
    parseId(req.params.id, "organization id"),
    parseId(req.params.contactId, "contact id"),
  );

  return sendData(res, { deleted: true });
});
