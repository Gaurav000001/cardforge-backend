import { Router } from "express";

import { authenticate } from "../../shared/security/auth.middleware.js";
import { requireRole } from "../../shared/security/rbac.js";
import {
  createInvite,
  listInvites,
  listUsers,
  resendInvite,
  revokeInvite,
  updateUserRole,
  updateUserStatus,
} from "./users.controller.js";

const router = Router();

router.use(authenticate);

router.get("/", listUsers);

// Managing the team is limited to owners and admins.
const manageTeam = requireRole("owner", "admin");

router.get("/invites", manageTeam, listInvites);
router.post("/invites", manageTeam, createInvite);
router.post("/invites/:id/resend", manageTeam, resendInvite);
router.delete("/invites/:id", manageTeam, revokeInvite);

router.patch("/:id/role", manageTeam, updateUserRole);
router.patch("/:id/status", manageTeam, updateUserStatus);

export default router;
