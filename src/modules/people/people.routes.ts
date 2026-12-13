import { Router } from "express";

import { authenticate } from "../../shared/security/auth.middleware.js";
import { uploadPersonPhoto } from "../../shared/http/upload.middleware.js";
import {
  createPersonController,
  deletePersonController,
  getPersonController,
  listPeopleController,
  updatePersonController,
} from "./people.controller.js";

const router = Router();

router.use(authenticate);

router.get("/", listPeopleController);
router.get("/:id", getPersonController);
router.post("/", uploadPersonPhoto, createPersonController);
router.patch("/:id", uploadPersonPhoto, updatePersonController);
router.delete("/:id", deletePersonController);

export default router;
