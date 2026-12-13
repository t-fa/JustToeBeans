import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import type { Db } from "./db/index.js";
import { listApprovedImages } from "./images.js";

const here = path.dirname(fileURLToPath(import.meta.url));
// Works from both src/ (tsx in dev) and dist/ (compiled): both sit one level
// below server/.
const sampleImagesDir = path.resolve(here, "../sample-images");

export function createApp(db: Db) {
  const app = express();

  app.use(express.json());

  app.use("/images/sample", express.static(sampleImagesDir, { maxAge: "1h" }));

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.get("/api/images", async (_req, res) => {
    res.json({ images: await listApprovedImages(db) });
  });

  return app;
}
