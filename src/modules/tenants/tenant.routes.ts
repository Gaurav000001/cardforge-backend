import { Router } from "express";

import { authenticate } from "../../shared/security/auth.middleware.js";
import { requireRole } from "../../shared/security/rbac.js";
import {
  getCurrentTenant,
  updateCurrentTenant,
} from "./tenant.controller.js";

const router = Router();

router.use(authenticate);

router.get("/", getCurrentTenant);
router.patch("/", requireRole("owner", "admin"), updateCurrentTenant);

export default router;
