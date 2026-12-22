"use client";

import { useEffect, useState } from "react";
import { useReduced } from "@/hooks/env";
import { useSound } from "@/lib/sound";
import { scrollToY, scrollTop } from "@/lib/scroller";
import { TOKEN_RE } from "./api";
import type { Mode } from "./Compose";
import { HASH, type Box } from "./Sidebar";
import { threadStore } from "./threads";
import { useSent } from "./useSent";

/**
 * runs while the HTML is parsed, before first paint: which mailbox a shared
 * link asks for. A thread link (?thread=…) or #sent (with letters in this
 * browser) opens Sent.
 */
export const HASH_SCRIPT = `(function(s){var h=location.hash.slice(1),q=/[?&]thread=/.test(location.search);if(q)h="${HASH.sent}";else if(h==="${HASH.sent}"){try{if(!JSON.parse(localStorage.getItem("em-threads")||"[]").length)h=""}catch(e){h=""}}if(h==="${HASH.sent}"||h==="${HASH.elsewhere}"||h==="${HASH.key}"){s.parentElement.setAttribute("data-hash",h);document.documentElement.dataset.mailHash=h}})(document.currentScript)`;

function boxFromHash(hash: string): Box {
  const h = hash.replace(/^#/, "");
  return h === HASH.sent ? "sent" : h === HASH.elsewhere ? "elsewhere" : h === HASH.key ? "key" : "compose";
}

/** which mailbox is open, kept in the address, and how letters leave: what the window and the sheet share */
export function useMailboxes(mailReady: boolean) {
  const reduced = useReduced();
  const { blip } = useSound();
  const [box, setBox] = useState<Box>("compose");
  const [ready, setReady] = useState(false);
  const [switched, setSwitched] = useState(false);
  const [fallback, setFallback] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const mode: Mode = mailReady && !fallback ? "send" : "mailto";
  const sent = useSent(box === "sent");
  const hasSent = sent.items.length > 0;
  // Sent only exists once there's a letter in it
  const shown: Box = box === "sent" && !hasSent && ready ? "compose" : box;

  useEffect(() => {
    const sync = () => setBox(boxFromHash(window.location.hash));
    queueMicrotask(() => {
      // arriving from the link in Elliot's reply: keep the key here, open the letter, and take it out of the address bar
      const u = new URL(window.location.href);
      const token = u.searchParams.get("thread");
      if (token && TOKEN_RE.test(token)) {
        threadStore.add({ token, subject: "", at: new Date().toISOString() });
        setSelected(token);
        setBox("sent");
        u.searchParams.delete("thread");
        window.history.replaceState(window.history.state, "", `${u.pathname}${u.search}#${HASH.sent}`);
      } else sync();
      setReady(true);
      delete document.documentElement.dataset.mailHash;
    });
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  const select = (b: Box) => {
    if (b === shown) return;
    setBox(b);
    setSwitched(true);
    blip("select");
    const u = new URL(window.location.href);
    window.history.replaceState(
      window.history.state,
      "",
      `${u.pathname}${u.search}${HASH[b] ? `#${HASH[b]}` : ""}`,
    );
    // the new mailbox starts at its top
    if (scrollTop() > 4) scrollToY(0, !reduced);
  };

  return { box: shown, ready, switched, select, mode, sent, hasSent, selected, setSelected, giveUp: () => setFallback(true) };
}
