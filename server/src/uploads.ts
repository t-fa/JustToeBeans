import { randomUUID } from "node:crypto";
import { and, asc, count, eq, gt } from "drizzle-orm";
import type { Actor } from "./actor.js";
import type { Db } from "./db/index.js";
import { images } from "./db/schema.js";
import { storageUrl } from "./images.js";
import { processUpload } from "./imageProcessing.js";
import type { Storage } from "./storage.js";

export const DESCRIPTION_MAX_LENGTH = 200;
const DEFAULT_ALT = "Cat toe beans";
const UPLOADS_PER_HOUR = 10;

export class UploadRateLimitedError extends Error {}

/**
 * Validates, processes and stores an upload as a pending image. Nothing is
 * public until an admin approves it.
 */
export async function createUpload(
  db: Db,
  storage: Storage,
  actor: Actor,
  file: Buffer,
  description: string,
): Promise<{ id: string }> {
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const [{ recent }] = await db
    .select({ recent: count() })
    .from(images)
    .where(and(eq(images.visitorId, actor.visitorId), gt(images.createdAt, oneHourAgo)));
  if (recent >= UPLOADS_PER_HOUR) throw new UploadRateLimitedError();

  const processed = await processUpload(file);

  // Random file names, unrelated to the image's id, so a pending image's
  // files can't be found from anything public.
  const name = randomUUID();
  const storageKey = `uploads/${name}.webp`;
  const thumbnailKey = `uploads/${name}-thumb.webp`;
  await storage.put(storageKey, processed.full, "image/webp");
  await storage.put(thumbnailKey, processed.thumbnail, "image/webp");

  try {
    const [row] = await db
      .insert(images)
      .values({
        ...actor,
        storageKey,
        thumbnailKey,
        mimeType: "image/webp",
        width: processed.width,
        height: processed.height,
        altText: description || DEFAULT_ALT,
        status: "pending",
      })
      .returning({ id: images.id });
    return row;
  } catch (err) {
    await Promise.all([storage.delete(storageKey), storage.delete(thumbnailKey)]);
    throw err;
  }
}

export interface PendingImage {
  id: string;
  url: string;
  thumbnailUrl: string;
  alt: string;
  width: number;
  height: number;
  createdAt: string;
}

/** Images waiting for review, oldest first. */
export async function listPending(db: Db, limit = 100): Promise<PendingImage[]> {
  const rows = await db
    .select()
    .from(images)
    .where(eq(images.status, "pending"))
    .orderBy(asc(images.createdAt))
    .limit(limit);
  return rows.map((row) => ({
    id: row.id,
    url: storageUrl(row.storageKey),
    thumbnailUrl: storageUrl(row.thumbnailKey),
    alt: row.altText,
    width: row.width,
    height: row.height,
    createdAt: row.createdAt.toISOString(),
  }));
}

/** Approves a pending image. Returns false if it isn't pending. */
export async function approveImage(db: Db, id: string): Promise<boolean> {
  const rows = await db
    .update(images)
    .set({ status: "approved", reviewedAt: new Date(), rejectionReason: null })
    .where(and(eq(images.id, id), eq(images.status, "pending")))
    .returning({ id: images.id });
  return rows.length > 0;
}

/**
 * Rejects a pending image and deletes its files; only the record (with the
 * reason) is kept. Returns false if it isn't pending.
 */
export async function rejectImage(db: Db, storage: Storage, id: string, reason: string | null): Promise<boolean> {
  const [row] = await db
    .update(images)
    .set({ status: "rejected", reviewedAt: new Date(), rejectionReason: reason })
    .where(and(eq(images.id, id), eq(images.status, "pending")))
    .returning({ storageKey: images.storageKey, thumbnailKey: images.thumbnailKey });
  if (!row) return false;
  await Promise.all([storage.delete(row.storageKey), storage.delete(row.thumbnailKey)]);
  return true;
}
