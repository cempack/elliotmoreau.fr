"use client";

export type Box = "compose" | "sent" | "elsewhere" | "key";

/** each mailbox's URL fragment ("" = the page itself) */
export const HASH: Record<Box, string> = { compose: "", sent: "sent", elsewhere: "elsewhere", key: "pgp" };
