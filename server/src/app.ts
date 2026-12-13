import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cookieParser from "cookie-parser";
import express, { type ErrorRequestHandler, type Request, type Response } from "express";
import helmet from "helmet";
import multer from "multer";
import { cookieSecret, currentActor, isUuid, requireActor } from "./actor.js";
import { adminToken, requireAdmin } from "./admin.js";
import type { Db } from "./db/index.js";
import {
  addComment,
  COMMENT_MAX_LENGTH,
  getImageDetail,
  listApprovedImages,
  RateLimitedError,
  setLiked,
} from "./images.js";
import { InvalidImageError, MAX_UPLOAD_BYTES } from "./imageProcessing.js";
import { createStorage, imagesOrigin, uploadsDir, type Storage } from "./storage.js";
import {
  approveImage,
  createUpload,
  DESCRIPTION_MAX_LENGTH,
  listPending,
  rejectImage,
  UploadRateLimitedError,
} from "./uploads.js";

const here = path.dirname(fileURLToPath(import.meta.url));
// Works from both src/ (tsx in dev) and dist/ (compiled): both sit one level
// below server/.
const sampleImagesDir = path.resolve(here, "../sample-images");
// The built React app (client/dist), served by this server in production.
const clientDist = process.env.CLIENT_DIST ?? path.resolve(here, "../../client/dist");

interface AppOptions {
  secret?: string;
  storage?: Storage;
  /** null disables the admin endpoints. */
  adminToken?: string | null;
}

export function createApp(db: Db, options: AppOptions = {}) {
  const secret = options.secret ?? cookieSecret();
  const storage = options.storage ?? createStorage();
  const isProduction = process.env.NODE_ENV === "production";
  const admin = requireAdmin(options.adminToken === undefined ? adminToken() : options.adminToken);

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 5, fieldSize: 4096 },
  }).single("image");

  const app = express();

  // Behind Fly's proxy, believe its X-Forwarded-For so req.ip is the
  // visitor's address (used by the admin lockout), and req.secure works.
  if (process.env.TRUST_PROXY ?? isProduction) app.set("trust proxy", Number(process.env.TRUST_PROXY ?? 1));

  // Send www.justtoebeans.com (or any other host name) to the one real address.
  const canonicalHost = process.env.CANONICAL_HOST;
  if (canonicalHost) {
    app.use((req, res, next) => {
      if (req.hostname === canonicalHost || req.path === "/api/health") return next();
      res.redirect(301, `https://${canonicalHost}${req.originalUrl}`);
    });
  }

  const imageSources = ["'self'", "data:", "blob:", ...(imagesOrigin() ? [imagesOrigin()!] : [])];
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          // Everything comes from this site, except images, which may come
          // from the R2 image domain; blob: is the upload preview.
          "img-src": imageSources,
          "upgrade-insecure-requests": isProduction ? [] : null,
        },
      },
      // HSTS only once we're actually serving over HTTPS.
      strictTransportSecurity: isProduction,
    }),
  );

  app.use(express.json({ limit: "16kb" }));
  app.use(cookieParser(secret));

  app.use("/images/sample", express.static(sampleImagesDir, { maxAge: "1h" }));
  // Uploaded files have random, never-reused names, so they can be cached forever.
  app.use("/images/uploads", express.static(uploadsDir, { maxAge: "365d", immutable: true }));

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.get("/api/images", async (req, res) => {
    res.json({ images: await listApprovedImages(db, currentActor(req)) });
  });

  app.get("/api/images/:id", async (req, res) => {
    const id = imageId(req, res);
    if (!id) return;
    const image = await getImageDetail(db, id, currentActor(req));
    if (!image) return notFound(res);
    res.json({ image });
  });

  for (const [method, liked] of [
    ["post", true],
    ["delete", false],
  ] as const) {
    app[method]("/api/images/:id/like", async (req, res) => {
      const id = imageId(req, res);
      if (!id) return;
      const actor = await requireActor(db, req, res);
      const image = await setLiked(db, id, actor, liked);
      if (!image) return notFound(res);
      res.json({ likes: image.likes, likedByMe: image.likedByMe });
    });
  }

  app.post("/api/images/:id/comments", async (req, res) => {
    const id = imageId(req, res);
    if (!id) return;

    const raw: unknown = req.body?.body;
    const body = typeof raw === "string" ? raw.trim() : "";
    if (!body) return badRequest(res, "Comment can't be empty.");
    if (body.length > COMMENT_MAX_LENGTH) {
      return badRequest(res, `Comments are limited to ${COMMENT_MAX_LENGTH} characters.`);
    }

    const actor = await requireActor(db, req, res);
    try {
      const comment = await addComment(db, id, actor, body);
      if (!comment) return notFound(res);
      res.status(201).json({ comment });
    } catch (err) {
      if (err instanceof RateLimitedError) {
        return res.status(429).json({ error: "You're commenting too fast. Try again in a minute." });
      }
      throw err;
    }
  });

  app.post("/api/uploads", async (req, res) => {
    try {
      await new Promise<void>((resolve, reject) => upload(req, res, (err) => (err ? reject(err) : resolve())));
    } catch (err) {
      if (err instanceof multer.MulterError) {
        const message =
          err.code === "LIMIT_FILE_SIZE"
            ? `That file is too big. The limit is ${MAX_UPLOAD_BYTES / 1024 / 1024} MB.`
            : "Please upload one photo at a time.";
        return res.status(err.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({ error: message });
      }
      throw err;
    }

    if (!req.file) return badRequest(res, "Please choose a photo to upload.");
    const raw: unknown = req.body?.description;
    const description = typeof raw === "string" ? raw.trim() : "";
    if (description.length > DESCRIPTION_MAX_LENGTH) {
      return badRequest(res, `Descriptions are limited to ${DESCRIPTION_MAX_LENGTH} characters.`);
    }

    const actor = await requireActor(db, req, res);
    try {
      const { id } = await createUpload(db, storage, actor, req.file.buffer, description);
      res.status(201).json({ id, status: "pending" });
    } catch (err) {
      if (err instanceof InvalidImageError) return res.status(422).json({ error: err.message });
      if (err instanceof UploadRateLimitedError) {
        return res.status(429).json({ error: "You've uploaded a lot this hour. Please try again later." });
      }
      throw err;
    }
  });

  // ---- Review queue (admin only) ----

  app.use("/api/admin", admin);

  app.get("/api/admin/check", (_req, res) => {
    res.status(204).end();
  });

  app.get("/api/admin/pending", async (_req, res) => {
    res.json({ images: await listPending(db) });
  });

  app.post("/api/admin/images/:id/approve", async (req, res) => {
    const id = imageId(req, res);
    if (!id) return;
    if (!(await approveImage(db, id))) return notFound(res);
    res.status(204).end();
  });

  app.post("/api/admin/images/:id/reject", async (req, res) => {
    const id = imageId(req, res);
    if (!id) return;
    const raw: unknown = req.body?.reason;
    const reason = typeof raw === "string" && raw.trim() ? raw.trim().slice(0, 500) : null;
    if (!(await rejectImage(db, storage, id, reason))) return notFound(res);
    res.status(204).end();
  });

  app.use("/api", (_req, res) => notFound(res));

  // The React app. Every other page (/, /i/<id>, /privacy, /admin) is the
  // same index.html; the client decides what to show.
  if (existsSync(path.join(clientDist, "index.html"))) {
    // File names under assets/ contain a content hash, so they never change.
    app.use("/assets", express.static(path.join(clientDist, "assets"), { maxAge: "365d", immutable: true }));
    app.use(express.static(clientDist, { index: false, maxAge: "1h" }));
    app.get("/{*page}", (_req, res) => {
      res.set("Cache-Control", "no-cache");
      res.sendFile(path.join(clientDist, "index.html"));
    });
  }

  const handleError: ErrorRequestHandler = (err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: "Something went wrong." });
  };
  app.use(handleError);

  return app;
}

/** The :id route parameter if it's a valid id; otherwise responds 404. */
function imageId(req: Request, res: Response): string | null {
  const id = req.params.id;
  if (typeof id === "string" && isUuid(id)) return id;
  notFound(res);
  return null;
}

function notFound(res: Response) {
  res.status(404).json({ error: "Not found." });
}

function badRequest(res: Response, error: string) {
  res.status(400).json({ error });
}
