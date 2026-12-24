import { audit, requireAdminUpload } from "@/server/auth";
import { MAX_UPLOAD, storeImage } from "@/server/blog/images";
import { json } from "@/server/mail/http";

/** POST /api/admin/image: a picture for a post, as the request's body → { ok, src, width, height } */
export async function POST(req: Request) {
  const ctx = await requireAdminUpload(req);
  if (ctx instanceof Response) return ctx;
  if (Number(req.headers.get("content-length") ?? 0) > MAX_UPLOAD) return json({ ok: false, error: "big" }, 413);
  const file = Buffer.from(await req.arrayBuffer());
  if (file.length > MAX_UPLOAD) return json({ ok: false, error: "big" }, 413);
  const image = await storeImage(file);
  if (!image) return json({ ok: false, error: "picture" }, 415);
  audit("blog.image", true, image.src, ctx.ip);
  return json({ ok: true, ...image });
}
