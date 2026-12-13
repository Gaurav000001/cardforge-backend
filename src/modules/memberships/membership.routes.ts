import { Router } from "express";

import { authenticate } from "../../shared/security/auth.middleware.js";
import {
  createMembershipController,
  deleteMembershipController,
  getMembershipController,
  listMembershipsController,
  updateMembershipController,
} from "./membership.controller.js";

const router = Router();

router.use(authenticate);

router.get("/", listMembershipsController);
router.get("/:id", getMembershipController);
router.post("/", createMembershipController);
router.patch("/:id", updateMembershipController);
router.delete("/:id", deleteMembershipController);

export default router;
