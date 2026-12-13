import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

/**
 * Where uploaded image files live: local disk in development, Cloudflare R2
 * in production.
 *
 * Keys look like "uploads/<random>.webp". Development serves them at
 * /images/<key>; production serves them from IMAGES_BASE_URL/<key>.
 */
export interface Storage {
  put(key: string, data: Buffer, contentType: string): Promise<void>;
  delete(key: string): Promise<void>;
}

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Directory for uploaded files: UPLOADS_DIR, or server/.data/uploads. */
export const uploadsDir = process.env.UPLOADS_DIR ?? path.join(serverRoot, ".data", "uploads");

const UPLOAD_KEY = /^uploads\/[0-9a-f-]{36}(-thumb)?\.webp$/;

function checkKey(key: string): void {
  if (!UPLOAD_KEY.test(key)) throw new Error(`Invalid storage key: ${key}`);
}

/** Stores files under `uploadsDir`, for development. */
export class LocalStorage implements Storage {
  constructor(private readonly dir = uploadsDir) {}

  private pathFor(key: string): string {
    checkKey(key);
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

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}

/** Stores files in a Cloudflare R2 bucket through its S3-compatible API. */
export class R2Storage implements Storage {
  private readonly client: S3Client;

  constructor(private readonly config: R2Config) {
    this.client = new S3Client({
      region: "auto",
      endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
    });
  }

  async put(key: string, data: Buffer, contentType: string): Promise<void> {
    checkKey(key);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.config.bucket,
        Key: key,
        Body: data,
        ContentType: contentType,
        // Random, never-reused names, so browsers and Cloudflare can cache forever.
        CacheControl: "public, max-age=31536000, immutable",
      }),
    );
  }

  async delete(key: string): Promise<void> {
    checkKey(key);
    await this.client.send(new DeleteObjectCommand({ Bucket: this.config.bucket, Key: key }));
  }
}

/**
 * R2 when R2_BUCKET is set (all four R2_* variables are then required),
 * otherwise local disk. Production refuses to fall back to local disk, since
 * a deploy would wipe the files.
 */
export function createStorage(): Storage {
  const bucket = process.env.R2_BUCKET;
  if (bucket) {
    const required = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "IMAGES_BASE_URL"] as const;
    const missing = required.filter((name) => !process.env[name]);
    if (missing.length) throw new Error(`R2_BUCKET is set but these are missing: ${missing.join(", ")}`);
    return new R2Storage({
      accountId: process.env.R2_ACCOUNT_ID!,
      accessKeyId: process.env.R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
      bucket,
    });
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("R2_BUCKET must be set in production; uploads can't be stored on the server's disk.");
  }
  return new LocalStorage();
}

/** Where browsers fetch stored files from: IMAGES_BASE_URL, or this server. */
const imagesBaseUrl = (process.env.IMAGES_BASE_URL ?? "/images").replace(/\/$/, "");

/** Public URL for a stored file. Sample images always come from this server. */
export function storageUrl(key: string): string {
  return key.startsWith("sample/") ? `/images/${key}` : `${imagesBaseUrl}/${key}`;
}

/** The origin images are served from, for the Content Security Policy; null if this server. */
export function imagesOrigin(): string | null {
  return imagesBaseUrl.startsWith("http") ? new URL(imagesBaseUrl).origin : null;
}
