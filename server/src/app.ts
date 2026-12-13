import path from "node:path";
import { fileURLToPath } from "node:url";
import cookieParser from "cookie-parser";
import express, { type ErrorRequestHandler, type Request, type Response } from "express";
import { cookieSecret, currentActor, isUuid, requireActor } from "./actor.js";
import type { Db } from "./db/index.js";
import {
  addComment,
  COMMENT_MAX_LENGTH,
  getImageDetail,
  listApprovedImages,
  RateLimitedError,
  setLiked,
} from "./images.js";

const here = path.dirname(fileURLToPath(import.meta.url));
// Works from both src/ (tsx in dev) and dist/ (compiled): both sit one level
// below server/.
const sampleImagesDir = path.resolve(here, "../sample-images");

export function createApp(db: Db, secret = cookieSecret()) {
  const app = express();

  app.use(express.json({ limit: "16kb" }));
  app.use(cookieParser(secret));

  app.use("/images/sample", express.static(sampleImagesDir, { maxAge: "1h" }));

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

  app.use("/api", (_req, res) => notFound(res));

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
