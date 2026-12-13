import { Router } from "express";

import { authenticate } from "../../shared/security/auth.middleware.js";
import { downloadAttachment } from "./attachment.controller.js";

const router = Router();

router.use(authenticate);

router.get("/:id", downloadAttachment);

export default router;
