import { defineConfig } from "drizzle-kit";

// Used by `npm run db:generate` to turn schema changes into SQL migrations
// in ./drizzle. The server applies pending migrations on startup.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
});
