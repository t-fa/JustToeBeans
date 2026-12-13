import { and, asc, count, desc, eq, gt, sql, type SQL } from "drizzle-orm";
import type { Actor } from "./actor.js";
import type { Db } from "./db/index.js";
import { comments, images, likes, users } from "./db/schema.js";

/** An approved image as the client sees it. */
export interface PublicImage {
  id: string;
  url: string;
  thumbnailUrl: string;
  alt: string;
  likes: number;
  commentCount: number;
  likedByMe: boolean;
}

export interface PublicComment {
  id: string;
  author: string;
  body: string;
  createdAt: string;
}

export interface ImageDetail extends PublicImage {
  comments: PublicComment[];
}

export class RateLimitedError extends Error {}

/** Public URL for an object in image storage. Local disk for now. */
export function storageUrl(key: string): string {
  return `/images/${key}`;
}

/** Restricts the likes table to rows belonging to this actor. */
function likesBy(actor: Actor): SQL {
  return eq(likes.visitorId, actor.visitorId);
}

// The outer query reads only from images, where Drizzle leaves column names
// unqualified; inside these subqueries a bare "id" would mean the inner
// table's id. So the outer image id is always spelled out in full.
const outerImageId = sql`${images}.${sql.identifier(images.id.name)}`;

const likeCount = sql<number>`(select count(*) from ${likes} where ${likes.imageId} = ${outerImageId})`.mapWith(Number);
const commentCount = sql<number>`(
  select count(*) from ${comments}
  where ${comments.imageId} = ${outerImageId} and ${comments.hidden} = false
)`.mapWith(Number);

function likedBy(actor: Actor | null) {
  if (!actor) return sql<boolean>`false`;
  return sql<boolean>`exists (
    select 1 from ${likes} where ${likes.imageId} = ${outerImageId} and ${likesBy(actor)}
  )`;
}

function imageColumns(actor: Actor | null) {
  return {
    id: images.id,
    storageKey: images.storageKey,
    thumbnailKey: images.thumbnailKey,
    altText: images.altText,
    likes: likeCount,
    commentCount,
    likedByMe: likedBy(actor),
  };
}

type ImageRow = Awaited<ReturnType<typeof selectImages>>[number];

function selectImages(db: Db, actor: Actor | null) {
  return db.select(imageColumns(actor)).from(images);
}

function toPublic(row: ImageRow): PublicImage {
  return {
    id: row.id,
    url: storageUrl(row.storageKey),
    thumbnailUrl: storageUrl(row.thumbnailKey),
    alt: row.altText,
    likes: row.likes,
    commentCount: row.commentCount,
    likedByMe: Boolean(row.likedByMe),
  };
}

const isApproved = eq(images.status, "approved");

/** Approved images, newest first. */
export async function listApprovedImages(db: Db, actor: Actor | null, limit = 60): Promise<PublicImage[]> {
  const rows = await selectImages(db, actor).where(isApproved).orderBy(desc(images.createdAt)).limit(limit);
  return rows.map(toPublic);
}

/** One approved image, or null if it doesn't exist or isn't public. */
export async function getApprovedImage(db: Db, id: string, actor: Actor | null): Promise<PublicImage | null> {
  const [row] = await selectImages(db, actor).where(and(eq(images.id, id), isApproved));
  return row ? toPublic(row) : null;
}

/** An approved image with its visible comments, oldest first. */
export async function getImageDetail(db: Db, id: string, actor: Actor | null): Promise<ImageDetail | null> {
  const image = await getApprovedImage(db, id, actor);
  if (!image) return null;
  return { ...image, comments: await listComments(db, id) };
}

async function listComments(db: Db, imageId: string, limit = 200): Promise<PublicComment[]> {
  const rows = await db
    .select({
      id: comments.id,
      username: users.username,
      body: comments.body,
      createdAt: comments.createdAt,
    })
    .from(comments)
    .leftJoin(users, eq(users.id, comments.userId))
    .where(and(eq(comments.imageId, imageId), eq(comments.hidden, false)))
    .orderBy(asc(comments.createdAt))
    .limit(limit);

  return rows.map((row) => ({
    id: row.id,
    author: row.username ?? "Anonymous",
    body: row.body,
    createdAt: row.createdAt.toISOString(),
  }));
}

/**
 * Likes or unlikes an approved image for this actor. Both are idempotent.
 * Returns the image's new state, or null if there is no such public image.
 */
export async function setLiked(db: Db, id: string, actor: Actor, liked: boolean): Promise<PublicImage | null> {
  const image = await getApprovedImage(db, id, actor);
  if (!image) return null;

  if (liked) {
    await db.insert(likes).values({ imageId: id, ...actor }).onConflictDoNothing();
  } else {
    await db.delete(likes).where(and(eq(likes.imageId, id), likesBy(actor)));
  }
  return getApprovedImage(db, id, actor);
}

export const COMMENT_MAX_LENGTH = 1000;
const COMMENTS_PER_MINUTE = 5;

/**
 * Adds a comment to an approved image. Returns null if there is no such
 * public image; throws RateLimitedError if this actor is posting too fast.
 */
export async function addComment(db: Db, id: string, actor: Actor, body: string): Promise<PublicComment | null> {
  const image = await getApprovedImage(db, id, null);
  if (!image) return null;

  const oneMinuteAgo = new Date(Date.now() - 60_000);
  const [{ recent }] = await db
    .select({ recent: count() })
    .from(comments)
    .where(and(eq(comments.visitorId, actor.visitorId), gt(comments.createdAt, oneMinuteAgo)));
  if (recent >= COMMENTS_PER_MINUTE) throw new RateLimitedError();

  const [row] = await db
    .insert(comments)
    .values({ imageId: id, ...actor, body })
    .returning({ id: comments.id, body: comments.body, createdAt: comments.createdAt });

  return { id: row.id, author: "Anonymous", body: row.body, createdAt: row.createdAt.toISOString() };
}
