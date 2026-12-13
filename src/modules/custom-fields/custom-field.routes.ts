import { Router } from "express";

import { authenticate } from "../../shared/security/auth.middleware.js";
import { requireRole } from "../../shared/security/rbac.js";
import {
  createCustomFieldController,
  deleteCustomFieldController,
  listCustomFieldsController,
  updateCustomFieldController,
} from "./custom-field.controller.js";

/** Mounted at /api/organizations/:id/fields, so :id is the organization. */
const router = Router({ mergeParams: true });

router.use(authenticate);

router.get("/", listCustomFieldsController);

const manage = requireRole("owner", "admin");

router.post("/", manage, createCustomFieldController);
router.patch("/:fieldId", manage, updateCustomFieldController);
router.delete("/:fieldId", manage, deleteCustomFieldController);

export default router;
