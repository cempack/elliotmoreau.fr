import type { BlogImage } from "@/lib/blog";
import type { CurrentAway, LiveOverrides, NowContent, PlaceRow, ProjectsContent, Status } from "@/lib/content";

/**
 * The admin panel's calls: /api/admin/auth (passkeys, sessions) and
 * /api/admin/rpc (everything else). Same-origin JSON POSTs; a network
 * failure reads as { ok: false, error: "offline" }, a lost session as
 * "expired" (the panel locks itself).
 */

export type Fail = { ok: false; error: string; message?: string; field?: string; retryIn?: number };
export type Res<T> = ({ ok: true } & T) | Fail;

async function post<T>(url: string, body: unknown): Promise<Res<T>> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      credentials: "same-origin",
    });
    if (res.status === 401 && url.endsWith("/rpc")) {
      window.dispatchEvent(new Event("emos-admin-expired"));
      return { ok: false, error: "expired" };
    }
    const data = (await res.json().catch(() => null)) as Res<T> | null;
    return data ?? { ok: false, error: res.ok ? "failed" : "unavailable" };
  } catch {
    return { ok: false, error: "offline" };
  }
}

export const auth = <T = object>(op: string, args: Record<string, unknown> = {}) => post<T>("/api/admin/auth", { op, ...args });

/** answers asked for before the screen that shows them: each serves the next call like it, once, while fresh */
const early = new Map<string, { at: number; answer: Promise<unknown> }>();
const FRESH = 10_000;

export function rpc<T = object>(op: string, args: Record<string, unknown> = {}): Promise<Res<T>> {
  const key = JSON.stringify([op, args]);
  const kept = early.get(key);
  early.delete(key);
  if (kept && Date.now() - kept.at < FRESH) return kept.answer as Promise<Res<T>>;
  return post<T>("/api/admin/rpc", { op, ...args });
}

/** ask now for what a screen is about to call */
export function ahead(op: string, args: Record<string, unknown> = {}) {
  const key = JSON.stringify([op, args]);
  const answer = post("/api/admin/rpc", { op, ...args });
  early.set(key, { at: Date.now(), answer });
  // a refusal is no use to anyone: the screen asks again itself
  return answer.then((r) => {
    if (!r.ok && early.get(key)?.answer === answer) early.delete(key);
  });
}

export type AuthState = { signedIn: boolean; setup: boolean; setupReady: boolean };

export type Passkey = { id: string; name: string; createdAt: string; lastUsedAt?: string; synced: boolean; current: boolean };
export type SessionRow = { id: string; createdAt: string; lastSeenAt: string; device: string; current: boolean; passkeyId?: string };
/** who can get in (rpc "access.list"), and the sign-ins turned down lately */
export type Access = { passkeys: Passkey[]; sessions: SessionRow[]; refused: { count: number; last?: string } };
export type MailHealth = { smtp: boolean; imap: boolean; lastSync?: string; lastError?: string };

export type ThreadStatus = "open" | "answered" | "archived" | "spam";
/** who sent a letter from the site (src/server/mail/senders SenderRow) */
export type Sender = {
  ip: string;
  host?: string;
  network?: {
    asn?: string;
    org?: string;
    hostname?: string;
    city?: string;
    region?: string;
    country?: string;
    loc?: string;
    postal?: string;
    timezone?: string;
    datacenter?: boolean;
    vpn?: boolean;
    proxy?: boolean;
    tor?: boolean;
    relay?: boolean;
    hosting?: boolean;
  };
  country?: string;
  continent?: string;
  region?: string;
  city?: string;
  postal?: string;
  latitude?: string;
  longitude?: string;
  ipTimeZone?: string;
  userAgent?: string;
  acceptLanguage?: string;
  timeZone?: string;
  ray?: string;
  colo?: string;
  viaCloudflare: boolean;
  headers?: Record<string, string>;
  clues?: {
    languages?: string[];
    platform?: string;
    mobile?: boolean;
    brands?: string[];
    screen?: string;
    window?: string;
    dpr?: number;
    colorDepth?: number;
    cores?: number;
    memory?: number;
    touch?: number;
    dark?: boolean;
    reducedMotion?: boolean;
    connection?: string;
    saveData?: boolean;
    cookies?: boolean;
    webdriver?: boolean;
    dnt?: boolean;
    ref?: string;
    landing?: string;
    pages?: string[];
    onSiteMs?: number;
    writingMs?: number;
    pasted?: boolean;
  };
  turnstile: "passed" | "off";
  sameIp: { threads: number; spam: number };
};
export type Message = {
  id: string;
  direction: "in" | "out";
  body: string;
  source: "site" | "admin" | "imap";
  createdAt: string;
  error?: string;
  sender?: Sender;
};
export type Thread = {
  id: string;
  name: string;
  email: string;
  subject: string;
  lang: "en" | "fr";
  status: ThreadStatus;
  createdAt: string;
  lastAt: string;
  adminUnread: number;
  /** where the first letter came from (two letters, Cloudflare's guess) */
  country?: string;
  messages?: Message[];
};

export type Overview = {
  places: PlaceRow[];
  status: Status;
  now: NowContent;
  live: LiveOverrides;
  projects: ProjectsContent;
  away: CurrentAway | null;
  mail: { unread: number; health: MailHealth; addresses: { to: string; from: string } };
  system: {
    passkeys: Passkey[];
    sessions: SessionRow[];
    refused: Access["refused"];
    recoveryLeft: number;
    session: { createdAt: string; expiresAt: number; hardExpiresAt: number };
    integrations: {
      database: "volume" | "local";
      smtp: boolean;
      imap: boolean;
      github: boolean;
      spotify: boolean;
      turnstile: boolean;
      siteUrl: string;
    };
  };
};

export type StatsRow = { key: string; visitors: number; views: number };
export type StatsRange = 1 | 7 | 30 | 90 | 365;
export type StatsDim = "path" | "ref" | "country" | "device" | "browser" | "os" | "lang";
export type StatsFilter = Partial<Record<StatsDim, string>>;
/** a stretch of time's figures (src/server/stats); `duration` is the visits' combined length in ms */
export type StatsBucket = { visitors: number; views: number; visits: number; bounces: number; duration: number };
export type StatsRecent = { at: number; path: string; country: string; device: string; ref: string };
export type Stats = {
  range: StatsRange;
  filter: StatsFilter;
  days: (StatsBucket & { day: string })[];
  previousDays: (StatsBucket & { day: string })[];
  hours?: (StatsBucket & { hour: number })[];
  previousHours?: (StatsBucket & { hour: number })[];
  arrivals?: number[];
  totals: StatsBucket;
  previous: StatsBucket;
  live: number;
  recent: StatsRecent[];
  pages: StatsRow[];
  entries: StatsRow[];
  exits: StatsRow[];
  referrers: StatsRow[];
  countries: StatsRow[];
  devices: StatsRow[];
  browsers: StatsRow[];
  systems: StatsRow[];
  languages: StatsRow[];
  week: number[];
  since: string | null;
};

/** a picture for a post: sent as it is, the server scales it */
export async function uploadImage(file: File): Promise<Res<BlogImage>> {
  try {
    const res = await fetch("/api/admin/image", { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: file, credentials: "same-origin" });
    if (res.status === 401) {
      window.dispatchEvent(new Event("emos-admin-expired"));
      return { ok: false, error: "expired" };
    }
    // (413 may come from a server in front of ours, without a word)
    const data = (await res.json().catch(() => null)) as Res<BlogImage> | null;
    return data ?? { ok: false, error: res.status === 413 ? "big" : "failed" };
  } catch {
    return { ok: false, error: "offline" };
  }
}
