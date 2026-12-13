import { createApp } from "./app.js";

// In production the host tells us where to listen via PORT. In development
// PORT often belongs to something else (Vite, a launcher), so the API uses
// API_PORT instead, defaulting to 3000 to match the Vite proxy.
const isProduction = process.env.NODE_ENV === "production";
const PORT = Number(isProduction ? process.env.PORT : process.env.API_PORT) || 3000;

const app = createApp();

app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});
