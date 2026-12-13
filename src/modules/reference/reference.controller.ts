import { z } from "zod";

import { asyncHandler } from "../../shared/http/async-handler.js";
import { sendData } from "../../shared/http/response.js";
import {
  listCountries,
  listOrganizationTypes,
  listStates,
} from "./reference.service.js";

const stateQuerySchema = z.object({
  countryId: z.coerce.number().int().positive().optional(),
});

export const listOrganizationTypesController = asyncHandler(
  async (_req, res) => {
    return sendData(res, await listOrganizationTypes());
  },
);

export const listCountriesController = asyncHandler(async (_req, res) => {
  return sendData(res, await listCountries());
});

export const listStatesController = asyncHandler(async (req, res) => {
  const { countryId } = stateQuerySchema.parse(req.query);

  return sendData(res, await listStates(countryId));
});
