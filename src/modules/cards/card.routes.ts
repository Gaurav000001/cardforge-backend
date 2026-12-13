import { Router } from "express";

import { authenticate } from "../../shared/security/auth.middleware.js";
import {
  getCardController,
  issueCardController,
  listCardsController,
  printCardsController,
  renderCardPdfController,
  renderCardSvgController,
  replaceCardController,
  revokeCardController,
} from "./card.controller.js";

const router = Router();

router.use(authenticate);

router.get("/", listCardsController);
router.post("/", issueCardController);

// Must be defined before "/:id" so "print" is not read as a card id.
router.post("/print", printCardsController);

router.get("/:id", getCardController);
router.get("/:id/render.svg", renderCardSvgController);
router.get("/:id/render.pdf", renderCardPdfController);
router.post("/:id/revoke", revokeCardController);
router.post("/:id/replace", replaceCardController);

export default router;
