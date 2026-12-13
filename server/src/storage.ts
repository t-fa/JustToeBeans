import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Where uploaded image files live. Local disk for now; object storage
 * (Cloudflare R2 / S3) can implement the same interface for production.
 *
 * Keys look like "uploads/<random>.webp" and are served at /images/<key>.
 */
export interface Storage {
  put(key: string, data: Buffer, contentType: string): Promise<void>;
  delete(key: string): Promise<void>;
}

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Directory for uploaded files: UPLOADS_DIR, or server/.data/uploads. */
export const uploadsDir = process.env.UPLOADS_DIR ?? path.join(serverRoot, ".data", "uploads");

const UPLOAD_KEY = /^uploads\/[0-9a-f-]{36}(-thumb)?\.webp$/;

/** Stores files under `uploadsDir`, for development and single-server hosting. */
export class LocalStorage implements Storage {
  constructor(private readonly dir = uploadsDir) {}

  /** Maps a key to a path inside `dir`, refusing anything else. */
  private pathFor(key: string): string {
    if (!UPLOAD_KEY.test(key)) throw new Error(`Invalid storage key: ${key}`);
    return path.join(this.dir, path.basename(key));
  }

  async put(key: string, data: Buffer): Promise<void> {
    await mkdir(this.dir, { recursive: true });
    await writeFile(this.pathFor(key), data);
  }

  async delete(key: string): Promise<void> {
    await rm(this.pathFor(key), { force: true });
  }
}
