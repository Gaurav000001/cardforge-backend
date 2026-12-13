import { Router } from "express";

import { authenticate } from "../../shared/security/auth.middleware.js";
import { requireRole } from "../../shared/security/rbac.js";
import { uploadOrganizationLogo } from "../../shared/http/upload.middleware.js";
import {
  createContactPersonController,
  createOrganizationController,
  deleteContactPersonController,
  deleteOrganizationController,
  getOrganizationController,
  listOrganizationsController,
  updateContactPersonController,
  updateOrganizationController,
} from "./organization.controller.js";

const router = Router();

router.use(authenticate);

router.get("/", listOrganizationsController);
router.get("/:id", getOrganizationController);

router.post("/", uploadOrganizationLogo, createOrganizationController);
router.patch("/:id", uploadOrganizationLogo, updateOrganizationController);
router.delete("/:id", requireRole("owner", "admin"), deleteOrganizationController);

router.post("/:id/contacts", createContactPersonController);
router.patch("/:id/contacts/:contactId", updateContactPersonController);
router.delete("/:id/contacts/:contactId", deleteContactPersonController);

export default router;
