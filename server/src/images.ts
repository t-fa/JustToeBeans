import { count, desc, eq, getTableColumns } from "drizzle-orm";
import type { Db } from "./db/index.js";
import { comments, images, likes } from "./db/schema.js";

/** An approved image as the client sees it. */
export interface PublicImage {
  id: string;
  url: string;
  thumbnailUrl: string;
  alt: string;
  likes: number;
  commentCount: number;
}

/** Public URL for an object in image storage. Local disk for now. */
export function storageUrl(key: string): string {
  return `/images/${key}`;
}

/** Approved images, newest first, with like and visible-comment counts. */
export async function listApprovedImages(db: Db, limit = 60): Promise<PublicImage[]> {
  const likeCounts = db
    .select({ imageId: likes.imageId, n: count().as("like_count") })
    .from(likes)
    .groupBy(likes.imageId)
    .as("like_counts");

  const commentCounts = db
    .select({ imageId: comments.imageId, n: count().as("comment_count") })
    .from(comments)
    .where(eq(comments.hidden, false))
    .groupBy(comments.imageId)
    .as("comment_counts");

  const { id, storageKey, thumbnailKey, altText } = getTableColumns(images);
  const rows = await db
    .select({
      id,
      storageKey,
      thumbnailKey,
      altText,
      likes: likeCounts.n,
      commentCount: commentCounts.n,
    })
    .from(images)
    .leftJoin(likeCounts, eq(likeCounts.imageId, images.id))
    .leftJoin(commentCounts, eq(commentCounts.imageId, images.id))
    .where(eq(images.status, "approved"))
    .orderBy(desc(images.createdAt))
    .limit(limit);

  return rows.map((row) => ({
    id: row.id,
    url: storageUrl(row.storageKey),
    thumbnailUrl: storageUrl(row.thumbnailKey),
    alt: row.altText,
    likes: Number(row.likes ?? 0),
    commentCount: Number(row.commentCount ?? 0),
  }));
}
