import { Router } from "express";
import rateLimit from "express-rate-limit";

import { env } from "../../config/env.js";
import { authenticate } from "../../shared/security/auth.middleware.js";
import {
  acceptInviteController,
  invitePreview,
  login,
  logout,
  me,
  refresh,
  resendSignup,
  signup,
  verifySignup,
} from "./auth.controller.js";

const router = Router();

function createAuthLimiter(limit: number) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    // Tests must not hit the limiter between cases.
    skip: () => env.NODE_ENV === "test",
    message: {
      error: {
        code: "RATE_LIMITED",
        message: "Too many attempts. Please try again later.",
      },
    },
  });
}

const signupLimiter = createAuthLimiter(20);
const loginLimiter = createAuthLimiter(10);
const resendLimiter = createAuthLimiter(5);
const inviteLimiter = createAuthLimiter(10);
const previewLimiter = createAuthLimiter(30);

router.post("/signup", signupLimiter, signup);
router.post("/signup/verify", signupLimiter, verifySignup);
router.post("/signup/resend", resendLimiter, resendSignup);

router.post("/login", loginLimiter, login);
router.post("/refresh", signupLimiter, refresh);
router.post("/logout", logout);

router.get("/me", authenticate, me);

router.get("/invites/:token", previewLimiter, invitePreview);
router.post("/invites/accept", inviteLimiter, acceptInviteController);

export default router;
