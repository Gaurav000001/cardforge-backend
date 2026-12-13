import { Router } from "express";

import { authenticate } from "../../shared/security/auth.middleware.js";
import { requireRole } from "../../shared/security/rbac.js";
import {
  createTemplateController,
  createTemplateVersionController,
  deleteTemplateController,
  deleteTemplateVersionController,
  getTemplateController,
  getTemplateVersionController,
  listTemplatesController,
  previewTemplateController,
  publishTemplateVersionController,
  updateTemplateController,
  updateTemplateVersionController,
} from "./template.controller.js";

const router = Router();

router.use(authenticate);

router.get("/", listTemplatesController);
router.get("/:id", getTemplateController);
router.get("/:id/preview.svg", previewTemplateController);
router.get("/:id/versions/:versionId", getTemplateVersionController);

// Designing and publishing templates is an owner/admin task.
const manage = requireRole("owner", "admin");

router.post("/", manage, createTemplateController);
router.patch("/:id", manage, updateTemplateController);
router.delete("/:id", manage, deleteTemplateController);

router.post("/:id/versions", manage, createTemplateVersionController);
router.patch("/:id/versions/:versionId", manage, updateTemplateVersionController);
router.post(
  "/:id/versions/:versionId/publish",
  manage,
  publishTemplateVersionController,
);
router.delete(
  "/:id/versions/:versionId",
  manage,
  deleteTemplateVersionController,
);

export default router;
