import { readImage } from "@/server/blog/images";

/** GET /media/<name>.webp (next.config.ts sends it here): a picture from a post. */
export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const bytes = /^[a-z0-9]+\.webp$/.test(name) ? readImage(name) : null;
  if (!bytes) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
