import type { Request } from "express";

import { asyncHandler } from "../../shared/http/async-handler.js";
import { cleanFormBody, parseJsonField } from "../../shared/http/form-body.js";
import { parseId } from "../../shared/http/params.js";
import { sendData, sendPage } from "../../shared/http/response.js";
import {
  createPersonSchema,
  personListSchema,
  updatePersonSchema,
} from "./people.schema.js";
import {
  createPerson,
  deletePerson,
  getPerson,
  listPeople,
  updatePerson,
} from "./people.service.js";

function normalizeBody(req: Request): Record<string, unknown> {
  if (!req.is("multipart/form-data")) {
    return req.body;
  }

  const body = cleanFormBody(req.body);
  parseJsonField(body, "address");

  return body;
}

export const listPeopleController = asyncHandler(async (req, res) => {
  const input = personListSchema.parse(req.query);
  const { items, total } = await listPeople(req.auth!.tenantId, input);

  return sendPage(res, items, {
    page: input.page,
    limit: input.limit,
    total,
  });
});

export const getPersonController = asyncHandler(async (req, res) => {
  const person = await getPerson(
    req.auth!.tenantId,
    parseId(req.params.id, "person id"),
  );

  return sendData(res, person);
});

export const createPersonController = asyncHandler(async (req, res) => {
  const input = createPersonSchema.parse(normalizeBody(req));
  const person = await createPerson(req.auth!.tenantId, input, req.file);

  return sendData(res, person, 201);
});

export const updatePersonController = asyncHandler(async (req, res) => {
  const input = updatePersonSchema.parse(normalizeBody(req));
  const person = await updatePerson(
    req.auth!.tenantId,
    parseId(req.params.id, "person id"),
    input,
    req.file,
  );

  return sendData(res, person);
});

export const deletePersonController = asyncHandler(async (req, res) => {
  await deletePerson(
    req.auth!.tenantId,
    parseId(req.params.id, "person id"),
  );

  return sendData(res, { deleted: true });
});
