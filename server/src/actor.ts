import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Request, Response } from "express";
import type { Db } from "./db/index.js";
import { visitors } from "./db/schema.js";

/**
 * Whoever is making a request. Today that is always an anonymous visitor
 * (one per browser); signed-in users will add a `{ userId }` variant.
 */
export type Actor = { visitorId: string };

const COOKIE = "jtb_visitor";
const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID.test(value);
}

/**
 * Key that signs the visitor cookie, so nobody can forge one to like as
 * another browser. Must be set in production. Development falls back to a
 * random key per run, which just means visitors reset when the server restarts.
 */
export function cookieSecret(): string {
  const secret = process.env.COOKIE_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("COOKIE_SECRET must be set in production");
  }
  console.warn("COOKIE_SECRET not set; using a random development key (visitors reset on restart).");
  return randomBytes(32).toString("hex");
}

/** The visitor id from a valid signed cookie, or null. Does not touch the database. */
function visitorIdFromCookie(req: Request): string | null {
  const value: unknown = req.signedCookies?.[COOKIE];
  return typeof value === "string" && isUuid(value) ? value : null;
}

/** The current actor if this browser has been here before; for read-only requests. */
export function currentActor(req: Request): Actor | null {
  const visitorId = visitorIdFromCookie(req);
  return visitorId ? { visitorId } : null;
}

/**
 * The current actor, creating an anonymous visitor (and setting its cookie)
 * if this browser has none yet. Used before liking or commenting, so merely
 * looking at the site never creates database rows.
 */
export async function requireActor(db: Db, req: Request, res: Response): Promise<Actor> {
  const existing = visitorIdFromCookie(req);
  if (existing) {
    // The cookie may outlive the row (e.g. a wiped dev database).
    const [row] = await db
      .update(visitors)
      .set({ lastSeenAt: new Date() })
      .where(eq(visitors.id, existing))
      .returning({ id: visitors.id });
    if (row) return { visitorId: row.id };
  }

  const [created] = await db.insert(visitors).values({}).returning({ id: visitors.id });
  res.cookie(COOKIE, created.id, {
    signed: true,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: ONE_YEAR_MS,
  });
  return { visitorId: created.id };
}
