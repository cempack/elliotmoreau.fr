"use client";

import { useState } from "react";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";

export type Signup = "idle" | "sending" | "done" | "exists" | "invalid" | "error";

/** same shape check as the route, so obvious typos never leave the page */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Being told about new posts: sends { email } to /api/newsletter, which
 * keeps the address and answers { ok, already, reason }.
 */
export function useSignup() {
  const { lang } = useI18n();
  const { blip } = useSound();
  const [email, setEmail] = useState("");
  const [state, setState] = useState<Signup>("idle");
  const end = (s: Signup) => {
    setState(s);
    blip(s === "done" || s === "exists" ? "success" : "error");
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (state === "sending" || state === "done" || state === "exists") return;
    if (!EMAIL_RE.test(email.trim())) return end("invalid");
    setState("sending");
    try {
      const res = await fetch("/api/newsletter", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: email.trim(), lang }) });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; already?: boolean; reason?: string } | null;
      end(json?.ok ? (json.already ? "exists" : "done") : json?.reason === "invalid" ? "invalid" : "error");
    } catch {
      end("error");
    }
  };
  const type = (value: string) => {
    setEmail(value);
    if (state === "invalid" || state === "error") setState("idle");
  };
  return { email, state, type, submit };
}
