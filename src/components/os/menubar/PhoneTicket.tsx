"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { encode } from "uqr";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { ChevronRight } from "./glyphs";

const subscribe = (cb: () => void) => {
  window.addEventListener("popstate", cb);
  window.addEventListener("hashchange", cb);
  return () => {
    window.removeEventListener("popstate", cb);
    window.removeEventListener("hashchange", cb);
  };
};
const href = () => window.location.href;

/** "elliotmoreau.fr/work?q=go" */
const short = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

function QrArt({ url }: { url: string }) {
  const { size, path } = useMemo(() => {
    const qr = encode(url, { ecc: "M", border: 4 });
    const pixels: string[] = [];
    qr.data.forEach((row, y) =>
      row.forEach((dark, x) => {
        if (dark) pixels.push(`M${x} ${y}h1v1h-1z`);
      }),
    );
    return { size: qr.size, path: pixels.join("") };
  }, [url]);
  return (
    <svg
      className="os-ticket-qr"
      width={size * 3}
      height={size * 3}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      aria-hidden
    >
      <path d={path} fill="#191a22" />
    </svg>
  );
}

export function PhoneTicket() {
  const { t } = useI18n();
  const a = t.shell.about;
  const { blip } = useSound();
  const url = useSyncExternalStore(subscribe, href, () => "");
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  if (!url) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      blip("copy");
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      blip("error");
    }
  };

  return (
    <details className="os-about-card os-ticket" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        {a.phoneTitle}
        <ChevronRight size={16} />
      </summary>
      <div className="os-ticket-body">
        {open && <QrArt url={url} />}
        <div>
          <p>{a.phoneBody}</p>
          <p className="os-ticket-url" title={url}>
            {short(url)}
          </p>
          <button type="button" className="os-ticket-copy" onClick={copy}>
            {copied ? a.copied : a.copyLink}
          </button>
        </div>
      </div>
    </details>
  );
}
