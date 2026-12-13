import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import * as schema from "./schema.js";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

export interface Database {
  db: Db;
  close: () => Promise<void>;
}

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const migrationsFolder = path.join(serverRoot, "drizzle");
const defaultPgliteDir = path.join(serverRoot, ".data", "pglite");

/**
 * Opens the database and brings its schema up to date.
 *
 * With DATABASE_URL set (production), connects to that Postgres server.
 * Otherwise runs an embedded Postgres (PGlite) stored in server/.data, so
 * development needs nothing installed. PGLITE_DIR=memory:// keeps it in memory.
 */
export async function openDatabase(): Promise<Database> {
  const url = process.env.DATABASE_URL;

  if (url) {
    const pool = new pg.Pool({ connectionString: url });
    const db = drizzlePg(pool, { schema });
    await migratePg(db, { migrationsFolder });
    return { db: db as unknown as Db, close: () => pool.end() };
  }

  // Loaded only here, so production (DATABASE_URL) never pays for an
  // embedded Postgres in memory.
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle: drizzlePglite } = await import("drizzle-orm/pglite");
  const { migrate: migratePglite } = await import("drizzle-orm/pglite/migrator");

  const dataDir = process.env.PGLITE_DIR ?? defaultPgliteDir;
  // PGlite creates its own folder but not missing parents.
  if (!dataDir.includes("://")) mkdirSync(path.dirname(dataDir), { recursive: true });
  const client = new PGlite(dataDir);
  const db = drizzlePglite(client, { schema });
  await migratePglite(db, { migrationsFolder });
  return { db: db as unknown as Db, close: () => client.close() };
}

export { schema };
