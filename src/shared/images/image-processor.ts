import sharp from "sharp";
import { AppError } from "../errors/app-error.js";

const ALLOWED_FORMATS = ["jpeg", "png", "webp"];

const WEBP_QUALITY = 85;
const WEBP_EFFORT = 4;

interface ProcessImageOptions {
  /** Longest side is scaled down to this value; smaller images are kept. */
  maxDimension?: number;
}

async function processImage(
  buffer: Buffer,
  options: ProcessImageOptions = {},
): Promise<Buffer> {
  try {
    const image = sharp(buffer, {
      limitInputPixels: 25_000_000,
      failOn: "error",
    });

    const metadata = await image.metadata();

    if (!metadata.format || !ALLOWED_FORMATS.includes(metadata.format)) {
      throw new AppError(
        400,
        "INVALID_IMAGE_FORMAT",
        "Only JPEG, PNG, and WebP images are allowed.",
      );
    }

    if (!metadata.width || !metadata.height) {
      throw new AppError(
        400,
        "INVALID_IMAGE",
        "The uploaded image is invalid.",
      );
    }

    const maxDimension = options.maxDimension;

    if (maxDimension && Math.max(metadata.width, metadata.height) > maxDimension) {
      image.resize({
        width: maxDimension,
        height: maxDimension,
        fit: "inside",
        withoutEnlargement: true,
      });
    }

    return await image
      .rotate()
      .webp({
        quality: WEBP_QUALITY,
        effort: WEBP_EFFORT,
      })
      .toBuffer();
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(
      400,
      "INVALID_IMAGE",
      "The uploaded file could not be processed as an image.",
    );
  }
}

/** Logos keep their aspect ratio; 1200px is plenty for print headers. */
export function processOrganizationLogo(buffer: Buffer): Promise<Buffer> {
  return processImage(buffer, { maxDimension: 1200 });
}

/**
 * Person photos are used on cards, so they are resized once at upload time to
 * keep PDF generation predictable.
 */
export function processPersonPhoto(buffer: Buffer): Promise<Buffer> {
  return processImage(buffer, { maxDimension: 1600 });
}
