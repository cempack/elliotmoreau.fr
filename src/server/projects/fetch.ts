import "server-only";
import { publicAddress } from "@/lib/pageMedia";

/** fetch, for an address that came from a page: every step of the way must be on the open web, over https */
export async function fetchPublic(address: string, init: RequestInit = {}): Promise<Response | null> {
  let at = publicAddress(address);
  for (let hop = 0; at && hop < 5; hop++) {
    const res = await fetch(at, { ...init, redirect: "manual" });
    const next = res.status >= 300 && res.status < 400 && res.status !== 304 ? res.headers.get("location") : null;
    if (!next) return res;
    await res.body?.cancel();
    at = publicAddress(next, at);
  }
  return null;
}

/** what it holds, or null when that's more than `most` bytes */
export async function bytes(res: Response, most: number): Promise<Buffer | null> {
  if (!res.body || Number(res.headers.get("content-length")) > most) {
    await res.body?.cancel();
    return null;
  }
  const parts: Uint8Array[] = [];
  let n = 0;
  for await (const p of res.body as unknown as AsyncIterable<Uint8Array>) {
    if ((n += p.length) > most) return null;
    parts.push(p);
  }
  return Buffer.concat(parts);
}
