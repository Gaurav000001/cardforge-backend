import { Router } from "express";

import { authenticate } from "../../shared/security/auth.middleware.js";
import {
  listCountriesController,
  listOrganizationTypesController,
  listStatesController,
} from "./reference.controller.js";

const router = Router();

router.use(authenticate);

router.get("/organization-types", listOrganizationTypesController);
router.get("/countries", listCountriesController);
router.get("/states", listStatesController);

export default router;
