import { asyncHandler } from "../../shared/http/async-handler.js";
import { parseId } from "../../shared/http/params.js";
import { sendData, sendPage } from "../../shared/http/response.js";
import {
  cardListSchema,
  cardSideSchema,
  issueCardSchema,
  printCardsSchema,
  replaceCardSchema,
} from "./card.schema.js";
import {
  findCardsForPrint,
  getCard,
  issueCard,
  listCards,
  replaceCard,
  revokeCard,
} from "./card.service.js";
import {
  loadCardForRendering,
  renderCardSvgForCard,
} from "./card-render.service.js";
import { renderCardPdf, renderPrintSheetPdf } from "./card-pdf.service.js";

export const listCardsController = asyncHandler(async (req, res) => {
  const input = cardListSchema.parse(req.query);
  const { items, total } = await listCards(req.auth!.tenantId, input);

  return sendPage(res, items, {
    page: input.page,
    limit: input.limit,
    total,
  });
});

export const getCardController = asyncHandler(async (req, res) => {
  const card = await getCard(
    req.auth!.tenantId,
    parseId(req.params.id, "card id"),
  );

  return sendData(res, card);
});

export const issueCardController = asyncHandler(async (req, res) => {
  const input = issueCardSchema.parse(req.body);
  const card = await issueCard(req.auth!.tenantId, req.auth!.userId, input);

  return sendData(res, card, 201);
});

export const revokeCardController = asyncHandler(async (req, res) => {
  const card = await revokeCard(
    req.auth!.tenantId,
    parseId(req.params.id, "card id"),
  );

  return sendData(res, card);
});

export const replaceCardController = asyncHandler(async (req, res) => {
  const input = replaceCardSchema.parse(req.body);
  const card = await replaceCard(
    req.auth!.tenantId,
    req.auth!.userId,
    parseId(req.params.id, "card id"),
    input,
  );

  return sendData(res, card, 201);
});

export const renderCardSvgController = asyncHandler(async (req, res) => {
  const { side } = cardSideSchema.parse(req.query);
  const card = await loadCardForRendering(
    req.auth!.tenantId,
    parseId(req.params.id, "card id"),
  );

  const svg = await renderCardSvgForCard(req.auth!.tenantId, card, side);

  res.type("image/svg+xml");

  return res.send(svg);
});

export const renderCardPdfController = asyncHandler(async (req, res) => {
  const { side } = cardSideSchema.parse(req.query);
  const card = await loadCardForRendering(
    req.auth!.tenantId,
    parseId(req.params.id, "card id"),
  );

  const pdf = await renderCardPdf(req.auth!.tenantId, card, side);
  const filename = `${card.cardNumber}-${side}.pdf`;

  res.type("application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="${filename}"`);

  return res.send(pdf);
});

export const printCardsController = asyncHandler(async (req, res) => {
  const input = printCardsSchema.parse(req.body);
  const cards = await findCardsForPrint(req.auth!.tenantId, input.cardIds);

  const sides =
    input.side === "both" ? (["front", "back"] as const) : [input.side];

  const pdf = await renderPrintSheetPdf(req.auth!.tenantId, cards, [...sides]);

  res.type("application/pdf");
  res.setHeader(
    "Content-Disposition",
    'attachment; filename="cardforge-print-sheet.pdf"',
  );

  return res.send(pdf);
});
