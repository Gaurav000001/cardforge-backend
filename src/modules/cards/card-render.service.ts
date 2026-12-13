import {
  cardLayoutV1Schema,
  renderCardSvg,
  type CardLayoutV1,
  type RenderData,
} from "@gaurav-ganguly/cardforge-card-renderer";

import { prisma } from "../../config/prisma.js";
import { AppError } from "../../shared/errors/app-error.js";
import { storage } from "../../shared/storage/index.js";

const ATTACHMENT_URL_PATTERN = /^\/api\/attachments\/(\d+)$/;

async function attachmentDataUrl(
  tenantId: number,
  attachmentId: number,
): Promise<string | null> {
  const attachment = await prisma.attachment.findFirst({
    where: { id: attachmentId, tenantId },
    select: { path: true, mimeType: true },
  });

  if (!attachment) {
    return null;
  }

  const mimeType = attachment.mimeType ?? "application/octet-stream";

  if (!mimeType.startsWith("image/")) {
    return null;
  }

  const buffer = await storage.read(attachment.path);

  return `data:${mimeType};base64,${buffer.toString("base64")}`;
}

/**
 * Turns snapshot image URLs such as `/api/attachments/12` into inline data
 * URLs, because the SVG is rasterised on the server where no cookies are sent.
 */
async function createImageResolver(tenantId: number) {
  const cache = new Map<string, string>();

  return async (value: string): Promise<string> => {
    const match = ATTACHMENT_URL_PATTERN.exec(value);

    if (!match?.[1]) {
      return value;
    }

    const cached = cache.get(value);

    if (cached !== undefined) {
      return cached;
    }

    const dataUrl = await attachmentDataUrl(tenantId, Number(match[1]));

    if (!dataUrl) {
      return "";
    }

    cache.set(value, dataUrl);

    return dataUrl;
  };
}

async function resolveImages(
  tenantId: number,
  svgFactory: (resolver: (value: string) => string) => string,
): Promise<string> {
  const resolver = await createImageResolver(tenantId);

  // The renderer's imageResolver is synchronous, so resolve every URL first,
  // then render with a plain lookup function.
  const urls = new Set<string>();
  svgFactory((value) => {
    urls.add(value);
    return value;
  });

  const resolved = new Map<string, string>();

  for (const url of urls) {
    resolved.set(url, await resolver(url));
  }

  return svgFactory((value) => resolved.get(value) ?? value);
}

export interface CardForRendering {
  id: number;
  cardNumber: string;
  snapshotData: unknown;
  templateVersion: {
    id: number;
    frontLayout: unknown;
    backLayout: unknown;
  };
}

export async function loadCardForRendering(
  tenantId: number,
  cardId: number,
): Promise<CardForRendering> {
  const card = await prisma.issuedCard.findFirst({
    where: { id: cardId, tenantId },
    select: {
      id: true,
      cardNumber: true,
      snapshotData: true,
      templateVersion: {
        select: { id: true, frontLayout: true, backLayout: true },
      },
    },
  });

  if (!card) {
    throw new AppError(404, "CARD_NOT_FOUND", "The card could not be found.");
  }

  return card;
}

export function parseLayout(value: unknown, side: string): CardLayoutV1 {
  const result = cardLayoutV1Schema.safeParse(value);

  if (!result.success) {
    throw new AppError(
      500,
      "TEMPLATE_LAYOUT_INVALID",
      `The ${side} layout of this template is invalid.`,
    );
  }

  return result.data;
}

export async function renderCardSvgForCard(
  tenantId: number,
  card: CardForRendering,
  side: "front" | "back",
): Promise<string> {
  const rawLayout =
    side === "front" ? card.templateVersion.frontLayout : card.templateVersion.backLayout;

  if (rawLayout === null || rawLayout === undefined) {
    throw new AppError(
      400,
      "CARD_SIDE_NOT_DESIGNED",
      `This template has no ${side} design.`,
    );
  }

  const layout = parseLayout(rawLayout, side);
  const data = (card.snapshotData ?? {}) as RenderData;

  return resolveImages(tenantId, (imageResolver) =>
    renderCardSvg(layout, data, { imageResolver }),
  );
}
