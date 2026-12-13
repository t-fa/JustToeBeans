import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

// Anything a person does (upload, like, comment) is attributed to exactly one
// of a signed-in user or an anonymous visitor (browser). This check enforces it.
const exactlyOneActor = (table: string) =>
  check(`${table}_one_actor`, sql`num_nonnulls(user_id, visitor_id) = 1`);

/** An anonymous browser, identified by a random id kept in a signed cookie. */
export const visitors = pgTable("visitors", {
  id: id(),
  createdAt: createdAt(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
});

/** A signed-in account. How people sign in is not decided yet. */
export const users = pgTable("users", {
  id: id(),
  username: text("username").notNull().unique(),
  isAdmin: boolean("is_admin").notNull().default(false),
  createdAt: createdAt(),
});

export const imageStatus = pgEnum("image_status", ["pending", "approved", "rejected"]);

export const images = pgTable(
  "images",
  {
    id: id(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    visitorId: uuid("visitor_id").references(() => visitors.id, { onDelete: "set null" }),

    // Keys in image storage (local disk in dev, object storage in production).
    storageKey: text("storage_key").notNull(),
    thumbnailKey: text("thumbnail_key").notNull(),
    mimeType: text("mime_type").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    altText: text("alt_text").notNull().default("Cat toe beans"),

    // Only approved images are shown publicly.
    status: imageStatus("status").notNull().default("pending"),
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    rejectionReason: text("rejection_reason"),

    // Reserved for an automated "is this toe beans?" check: its verdict,
    // confidence and model, so it can pre-screen the approval queue.
    autoCheck: jsonb("auto_check"),

    createdAt: createdAt(),
  },
  (t) => [
    // Uploads may outlive the account or visitor that made them, so unlike
    // likes and comments, both actor columns may end up null.
    check("images_at_most_one_actor", sql`num_nonnulls(user_id, visitor_id) <= 1`),
    index("images_status_created_idx").on(t.status, t.createdAt),
  ],
);

export const likes = pgTable(
  "likes",
  {
    id: id(),
    imageId: uuid("image_id")
      .notNull()
      .references(() => images.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    visitorId: uuid("visitor_id").references(() => visitors.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    exactlyOneActor("likes"),
    // One like per account, and one per anonymous browser. Postgres treats
    // NULLs as distinct, so each index only constrains rows where it applies.
    uniqueIndex("likes_image_user_uq").on(t.imageId, t.userId),
    uniqueIndex("likes_image_visitor_uq").on(t.imageId, t.visitorId),
  ],
);

export const comments = pgTable(
  "comments",
  {
    id: id(),
    imageId: uuid("image_id")
      .notNull()
      .references(() => images.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    visitorId: uuid("visitor_id").references(() => visitors.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    // Comments show immediately; an admin can hide spam.
    hidden: boolean("hidden").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    exactlyOneActor("comments"),
    check("comments_body_length", sql`char_length(body) between 1 and 1000`),
    index("comments_image_created_idx").on(t.imageId, t.createdAt),
  ],
);
