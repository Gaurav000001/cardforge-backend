import { Router } from "express";

import { authenticate } from "../../shared/security/auth.middleware.js";
import { requireRole } from "../../shared/security/rbac.js";
import {
  createMembershipTypeController,
  deleteMembershipTypeController,
  listMembershipTypesController,
  updateMembershipTypeController,
} from "./membership-type.controller.js";

const router = Router();

router.use(authenticate);

router.get("/", listMembershipTypesController);

const manage = requireRole("owner", "admin");

router.post("/", manage, createMembershipTypeController);
router.patch("/:id", manage, updateMembershipTypeController);
router.delete("/:id", manage, deleteMembershipTypeController);

export default router;
