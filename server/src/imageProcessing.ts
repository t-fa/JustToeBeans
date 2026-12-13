import sharp, { type Metadata } from "sharp";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MIN_DIMENSION = 300;
const MAX_DIMENSION = 2048;
const THUMB_SIZE = 600;
/** Refuse "decompression bombs": tiny files that expand to huge images. */
const MAX_INPUT_PIXELS = 50_000_000;
const ACCEPTED_FORMATS = new Set(["jpeg", "png", "webp"]);

/** A problem with the uploaded file that the uploader should be told about. */
export class InvalidImageError extends Error {}

export interface ProcessedImage {
  full: Buffer;
  thumbnail: Buffer;
  width: number;
  height: number;
}

/**
 * Checks an upload by its actual contents (not its name or claimed type)
 * and re-encodes it.
 *
 * Re-encoding drops all metadata, including EXIF GPS location, applies the
 * camera's rotation, caps the size, and means we never serve the bytes the
 * uploader sent. Returns a full-size WebP and a square WebP thumbnail.
 */
export async function processUpload(input: Buffer): Promise<ProcessedImage> {
  let meta: Metadata;
  try {
    meta = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, animated: true }).metadata();
  } catch {
    throw new InvalidImageError("That file isn't an image we can read. Please upload a JPEG, PNG or WebP photo.");
  }

  if (!meta.format || !ACCEPTED_FORMATS.has(meta.format)) {
    throw new InvalidImageError("Please upload a JPEG, PNG or WebP photo.");
  }
  if ((meta.pages ?? 1) > 1) {
    throw new InvalidImageError("Animated images aren't supported. Please upload a still photo.");
  }
  const width = meta.autoOrient?.width ?? meta.width;
  const height = meta.autoOrient?.height ?? meta.height;
  if (!width || !height || Math.min(width, height) < MIN_DIMENSION) {
    throw new InvalidImageError(`That photo is too small. It needs to be at least ${MIN_DIMENSION} pixels on each side.`);
  }

  const base = () => sharp(input, { limitInputPixels: MAX_INPUT_PIXELS }).rotate();

  try {
    const full = await base()
      .resize({ width: MAX_DIMENSION, height: MAX_DIMENSION, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer({ resolveWithObject: true });

    const thumbnail = await base()
      .resize(THUMB_SIZE, THUMB_SIZE, { fit: "cover", position: sharp.strategy.attention })
      .webp({ quality: 80 })
      .toBuffer();

    return { full: full.data, thumbnail, width: full.info.width, height: full.info.height };
  } catch {
    throw new InvalidImageError("That image couldn't be processed. It may be damaged; please try another photo.");
  }
}
