"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/i18n/client";
import { useToast } from "@/components/Toasts";
import { announceContentChange } from "@/lib/contentSync";
import { rpc, type AuditRow, type Overview } from "../api";
import { Codes } from "../Lock";
import { useReason } from "../useSave";
import { Ask, Btn, Group, Notice, Page, Waiting, fill, useAgo } from "../ui";
import { AccessGroups } from "./Access";

export function SystemPane({ data, onChanged }: { data: Overview; onChanged: () => void }) {
  const { t, lang } = useI18n();
  const s = t.admin.system;
  const c = t.admin.common;
  const ago = useAgo();
  const { notify } = useToast();
  const sys = data.system;
  /** what's about to be done, once it's confirmed */
  const [ask, setAsk] = useState<{ title: string; text: string; yes: string; run: () => Promise<unknown> } | null>(null);
  const reason = useReason();
  const [codes, setCodes] = useState<string[] | null>(null);
  const [audit, setAudit] = useState<AuditRow[] | null>(null);
  const [auditFailed, setAuditFailed] = useState("");
  const [more, setMore] = useState(false);
  const [msg, setMsg] = useState("");
  const title = t.shell.apps.admin;

  const loadAudit = () =>
    rpc<{ entries: AuditRow[] }>("audit.list").then((r) => {
      if (!r.ok) return setAuditFailed(reason(r));
      setAuditFailed("");
      setAudit(r.entries);
      setMore(r.entries.length === 100);
    });
  useEffect(() => {
    loadAudit();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, and again on Try again
  }, []);

  const older = async () => {
    const last = audit?.[audit.length - 1];
    if (!last) return;
    const r = await rpc<{ entries: AuditRow[] }>("audit.list", { before: last.id });
    if (r.ok) {
      setAudit((a) => [...(a ?? []), ...r.entries]);
      setMore(r.entries.length === 100);
    }
  };

  const regenerate = async () => {
    const r = await rpc<{ codes: string[] }>("recovery.regenerate");
    if (r.ok) setCodes(r.codes);
    else setMsg(reason(r));
  };

  const refresh = async () => {
    const r = await rpc("site.refresh");
    if (!r.ok) return setMsg(reason(r));
    announceContentChange();
    notify(s.refreshed, title);
  };

  const exportBackup = async () => {
    const r = await rpc<{ backup: unknown }>("export");
    if (!r.ok) return setMsg(reason(r));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(r.backup, null, 2)], { type: "application/json" }));
    a.download = `emos-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  if (codes)
    return (
      <Codes
        codes={codes}
        onDone={() => {
          setCodes(null);
          onChanged();
        }}
      />
    );

  const integ = sys.integrations;
  const state = (ok: boolean) => (ok ? t.admin.mail.ok : t.admin.mail.off);
  const services: [name: string, ok: boolean, value: string][] = [
    [s.database, integ.database === "volume", integ.database === "volume" ? s.volume : s.local],
    [t.admin.mail.smtp, integ.smtp, state(integ.smtp)],
    [t.admin.mail.imap, integ.imap, state(integ.imap)],
    [s.github, integ.github, state(integ.github)],
    [s.ghost, integ.ghost, state(integ.ghost)],
    [s.spotify, integ.spotify, state(integ.spotify)],
    [s.turnstile, integ.turnstile, state(integ.turnstile)],
  ];
  const did = (action: string) => (s.actions as Record<string, string>)[action] ?? action;

  return (
    <Page title={s.title}>
      {msg && <Notice tone="bad">{msg}</Notice>}

      <AccessGroups first={sys} until={fill(s.until, { time: ago(sys.session.expiresAt) })} />

      <Group title={s.recovery} hint={s.recoveryHint}>
        <p>{fill(s.recoveryLeft, { n: sys.recoveryLeft })}</p>
        <Btn onClick={() => setAsk({ title: s.askCodes, text: s.askCodesText, yes: s.regenerate, run: regenerate })}>{s.regenerate}</Btn>
      </Group>

      <Group title={s.integrations}>
        <dl className="adm-facts" data-states="">
          {services.map(([name, ok, value]) => (
            <div key={name} data-ok={ok || undefined}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </Group>

      <Group title={s.site} hint={integ.siteUrl.replace(/^https?:\/\//, "")}>
        <div className="adm-keys">
          <Btn onClick={refresh}>{s.refresh}</Btn>
          <Btn onClick={exportBackup}>{s.export}</Btn>
        </div>
      </Group>

      <Group title={s.audit}>
        {!audit ? (
          <Waiting error={auditFailed} onRetry={loadAudit} />
        ) : (
          <>
            <ol className="adm-log">
              {audit.map((e) => (
                <li key={e.id} data-ok={e.ok || undefined}>
                  <span>
                    {did(e.action)}
                    {!e.ok && <strong> {s.didFail}</strong>}
                  </span>
                  <time dateTime={e.at} title={new Date(e.at).toLocaleString(lang)}>
                    {ago(e.at)}
                  </time>
                  {e.detail && <small>{e.detail}</small>}
                </li>
              ))}
            </ol>
            {more && <Btn onClick={older}>{s.more}</Btn>}
          </>
        )}
      </Group>

      {ask && (
        <Ask
          title={ask.title}
          text={ask.text}
          yes={ask.yes}
          no={c.cancel}
          onNo={() => setAsk(null)}
          onYes={() => {
            setAsk(null);
            ask.run();
          }}
        />
      )}
    </Page>
  );
}
