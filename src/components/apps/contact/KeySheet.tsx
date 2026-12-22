"use client";

import { useEffect, useId, useState } from "react";
import { useI18n } from "@/i18n/client";
import { SITE_URL } from "@/i18n/config";
import { CopyButton } from "./Copy";
import { groups, loadKey, normalizeFp, type KeyInfo } from "./pgp";
import { groupMatches } from "./Seal";

/** The PGP key as a typed sheet: the fingerprint large enough to read out loud, a line to check another against it, and the key to take away. */
export function KeySheet({ active }: { active: boolean }) {
  const { t, lang } = useI18n();
  const c = t.contact;
  const uid = useId();
  const [info, setInfo] = useState<KeyInfo | null>(null);
  const [failed, setFailed] = useState(false);
  const [check, setCheck] = useState("");

  useEffect(() => {
    if (!active || info || failed) return;
    let alive = true;
    loadKey().then(
      (k) => alive && setInfo(k),
      () => alive && setFailed(true)
    );
    return () => {
      alive = false;
    };
  }, [active, info, failed]);

  const typed = normalizeFp(check);
  const same = !!info && typed.slice(0, info.fingerprint.length) === info.fingerprint;
  const match = info ? groupMatches(info.fingerprint, check) : [];
  const wrong = match.some((m) => m === "bad");
  const command = `curl -sL ${SITE_URL}/pgp.asc | gpg --import`;
  const created = info && new Intl.DateTimeFormat(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric" }).format(info.created);

  return (
    <div className="tw-key">
      <h2>{c.keyTitle}</h2>
      <p>{c.keyLead}</p>
      {failed ? (
        <p className="tw-error" role="alert">
          {c.keyError}{" "}
          <button type="button" className="tw-word" onClick={() => setFailed(false)}>
            {c.retry}
          </button>
        </p>
      ) : (
        <>
          <h3>{c.fingerprint}</h3>
          <p className="tw-fp" aria-busy={!info || undefined}>
            {info
              ? groups(info.fingerprint).flatMap((g, i) => [
                  " ",
                  <span key={i} data-match={match[i] ?? undefined}>
                    {g}
                  </span>,
                ])
              : c.keyLoading}
          </p>
          <p className="tw-small">{info ? `${info.algorithm} · ${created}` : " "}</p>
          <div className="tw-line">
            <label htmlFor={`${uid}-check`} className="sr-only">
              {c.checkLabel}
            </label>
            <input id={`${uid}-check`} value={check} placeholder={c.checkPlaceholder} autoComplete="off" autoCapitalize="characters" spellCheck={false} onChange={(e) => setCheck(e.target.value)} />
          </div>
          <p className="tw-small" role="status" data-wrong={wrong || undefined}>
            {same ? c.checkSame : wrong ? c.checkDiff : c.checkNote}
          </p>
        </>
      )}
      <div className="tw-do">
        <CopyButton className="k-key" text={info?.armored ?? null} ok={c.keyCopied} fail={c.keyCopyFailed}>
          <span>{c.copyKey}</span>
        </CopyButton>
        <a className="k-key" href="/pgp.asc" download="elliot-moreau.asc">
          {c.download}
        </a>
        <CopyButton className="k-key" text={command} ok={c.commandCopied} fail={c.commandCopyFailed}>
          <span>{c.copyCommand}</span>
        </CopyButton>
      </div>
      <p className="tw-small tw-command">{command}</p>
    </div>
  );
}
