import PDFDocument from "pdfkit";
import sharp from "sharp";

import type { CardForRendering } from "./card-render.service.js";
import { renderCardSvgForCard } from "./card-render.service.js";

const MM_TO_PT = 72 / 25.4;

const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;
const CARD_WIDTH_MM = 85.6;
const CARD_HEIGHT_MM = 54;

const SHEET_COLUMNS = 2;
const SHEET_ROWS = 5;
const SHEET_LEFT_MM = 12;
const SHEET_TOP_MM = 12;
const SHEET_GAP_X_MM =
  (A4_WIDTH_MM - SHEET_LEFT_MM * 2 - SHEET_COLUMNS * CARD_WIDTH_MM) /
  (SHEET_COLUMNS - 1);
const SHEET_GAP_Y_MM = 1;

/** 300 DPI keeps small card text readable when printed. */
const RASTER_DENSITY = 300;

function mm(value: number): number {
  return value * MM_TO_PT;
}

function toPng(svg: string): Promise<Buffer> {
  return sharp(Buffer.from(svg), { density: RASTER_DENSITY })
    .png()
    .toBuffer();
}

function collectPdf(doc: PDFKit.PDFDocument): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];

    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.end();
  });
}

function drawCropMarks(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const length = mm(2.5);
  const offset = mm(1.5);

  doc.save();
  doc.lineWidth(0.3).strokeColor("#9ca3af");

  const corners = [
    { x, y, dx: -1, dy: -1 },
    { x: x + width, y, dx: 1, dy: -1 },
    { x, y: y + height, dx: -1, dy: 1 },
    { x: x + width, y: y + height, dx: 1, dy: 1 },
  ];

  for (const corner of corners) {
    const startX = corner.x + corner.dx * offset;
    const startY = corner.y + corner.dy * offset;

    doc
      .moveTo(startX, startY)
      .lineTo(startX + corner.dx * length, startY)
      .stroke();

    doc
      .moveTo(startX, startY)
      .lineTo(startX, startY + corner.dy * length)
      .stroke();
  }

  doc.restore();
}

export async function renderCardPdf(
  tenantId: number,
  card: CardForRendering,
  side: "front" | "back",
): Promise<Buffer> {
  const svg = await renderCardSvgForCard(tenantId, card, side);
  const png = await toPng(svg);

  const width = mm(CARD_WIDTH_MM);
  const height = mm(CARD_HEIGHT_MM);
  const doc = new PDFDocument({
    size: [width, height],
    margin: 0,
    autoFirstPage: false,
    info: {
      Title: `Card ${card.cardNumber}`,
      Creator: "CardForge",
    },
  });

  doc.addPage({ size: [width, height], margin: 0 });
  doc.image(png, 0, 0, { width, height });

  return collectPdf(doc);
}

export async function renderPrintSheetPdf(
  tenantId: number,
  cards: CardForRendering[],
  sides: Array<"front" | "back">,
): Promise<Buffer> {
  const doc = new PDFDocument({
    size: "A4",
    margin: 0,
    autoFirstPage: false,
    info: {
      Title: "CardForge print sheet",
      Creator: "CardForge",
    },
  });

  const perPage = SHEET_COLUMNS * SHEET_ROWS;

  for (const side of sides) {
    for (let start = 0; start < cards.length; start += perPage) {
      const pageCards = cards.slice(start, start + perPage);

      doc.addPage({ size: "A4", margin: 0 });

      for (const [index, card] of pageCards.entries()) {
        const column = index % SHEET_COLUMNS;
        const row = Math.floor(index / SHEET_COLUMNS);

        const x = mm(SHEET_LEFT_MM + column * (CARD_WIDTH_MM + SHEET_GAP_X_MM));
        const y = mm(SHEET_TOP_MM + row * (CARD_HEIGHT_MM + SHEET_GAP_Y_MM));
        const width = mm(CARD_WIDTH_MM);
        const height = mm(CARD_HEIGHT_MM);

        const svg = await renderCardSvgForCard(tenantId, card, side);
        const png = await toPng(svg);

        doc.image(png, x, y, { width, height });
        drawCropMarks(doc, x, y, width, height);
      }
    }
  }

  return collectPdf(doc);
}
