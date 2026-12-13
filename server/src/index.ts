import { createApp } from "./app.js";
import { openDatabase } from "./db/index.js";

// In production the host tells us where to listen via PORT. In development
// PORT often belongs to something else (Vite, a launcher), so the API uses
// API_PORT instead, defaulting to 3000 to match the Vite proxy.
const isProduction = process.env.NODE_ENV === "production";
const PORT = Number(isProduction ? process.env.PORT : process.env.API_PORT) || 3000;

const { db, close } = await openDatabase();
const app = createApp(db);

const server = app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});

// Close the database cleanly so embedded Postgres doesn't leave its data
// directory locked (tsx watch sends SIGTERM on every reload).
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    server.close();
    void close().finally(() => process.exit(0));
  });
}
