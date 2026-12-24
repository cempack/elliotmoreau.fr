import "server-only";
import { createHash } from "node:crypto";
import sharp, { type OutputInfo } from "sharp";
import type { BlogImage } from "@/lib/blog";
import { db, nowIso } from "../db";

/**
 * The posts' pictures, kept in the database beside them, so one file holds
 * the whole blog. Each is turned upright, scaled down to what a sharp screen
 * can show and saved as WebP (a GIF keeps moving); camera data, the place
 * included, is dropped. Named after its contents, so it can be cached for good.
 */
const WIDEST = 2000;
export const MAX_UPLOAD = 25 * 1024 * 1024;

/** null when it isn't a picture that can be read */
export async function storeImage(file: Buffer): Promise<BlogImage | null> {
  let out: { data: Buffer; info: OutputInfo };
  try {
    const { pages = 1, format } = await sharp(file).metadata();
    if (!["jpeg", "png", "webp", "gif", "avif", "heif"].includes(format ?? "")) return null;
    const moving = pages > 1;
    out = await sharp(file, { animated: moving, limitInputPixels: 120_000_000 })
      .rotate()
      .resize({ width: moving ? 1000 : WIDEST, withoutEnlargement: true })
      .webp({ quality: 84 })
      .toBuffer({ resolveWithObject: true });
  } catch {
    return null;
  }
  const { data, info } = out;
  const name = `${createHash("sha256").update(data).digest("hex").slice(0, 24)}.webp`;
  const height = info.pageHeight ?? info.height;
  db().prepare(`INSERT OR IGNORE INTO blog_images (name, width, height, bytes, created_at) VALUES (?, ?, ?, ?, ?)`).run(name, info.width, height, data, nowIso());
  return { src: `/media/${name}`, width: info.width, height };
}

export const readImage = (name: string) =>
  (db().prepare(`SELECT bytes FROM blog_images WHERE name = ?`).get(name) as { bytes: Buffer } | undefined)?.bytes ?? null;
