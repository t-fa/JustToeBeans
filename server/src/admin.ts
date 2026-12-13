import { createHash, timingSafeEqual } from "node:crypto";
import type { RequestHandler } from "express";

const MIN_TOKEN_LENGTH = 24;
const MAX_FAILURES = 10;
const FAILURE_WINDOW_MS = 15 * 60 * 1000;

/**
 * The admin password, from ADMIN_TOKEN. Until there are user accounts, this
 * is what protects the review queue. Returns null when admin is disabled.
 */
export function adminToken(): string | null {
  const token = process.env.ADMIN_TOKEN?.trim();
  if (!token) return null;
  if (token.length < MIN_TOKEN_LENGTH) {
    throw new Error(`ADMIN_TOKEN must be at least ${MIN_TOKEN_LENGTH} characters.`);
  }
  return token;
}

/** Constant-time comparison, so response timing doesn't leak the token. */
function matches(given: string, expected: string): boolean {
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

/**
 * Requires `Authorization: Bearer <ADMIN_TOKEN>`. After too many wrong
 * tokens from one IP address, refuses that address for a while.
 */
export function requireAdmin(token: string | null): RequestHandler {
  const failures = new Map<string, { count: number; since: number }>();

  return (req, res, next) => {
    if (!token) {
      res.status(503).json({ error: "Admin access isn't set up on this server (ADMIN_TOKEN is not set)." });
      return;
    }

    const ip = req.ip ?? "unknown";
    const now = Date.now();
    const record = failures.get(ip);
    if (record && now - record.since > FAILURE_WINDOW_MS) failures.delete(ip);
    if ((failures.get(ip)?.count ?? 0) >= MAX_FAILURES) {
      res.status(429).json({ error: "Too many wrong attempts. Try again later." });
      return;
    }

    const header = req.get("authorization") ?? "";
    const given = header.startsWith("Bearer ") ? header.slice(7) : "";
    if (given && matches(given, token)) {
      failures.delete(ip);
      next();
      return;
    }

    const current = failures.get(ip);
    failures.set(ip, { count: (current?.count ?? 0) + 1, since: current?.since ?? now });
    res.status(401).json({ error: "Wrong admin password." });
  };
}
