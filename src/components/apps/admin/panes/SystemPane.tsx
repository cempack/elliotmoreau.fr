"use client";

import { useEffect, useState } from "react";
import { startRegistration } from "@simplewebauthn/browser";
import { useI18n } from "@/i18n/client";
import { useToast } from "@/components/Toasts";
import { useSound } from "@/lib/sound";
import { announceContentChange } from "@/lib/contentSync";
import { auth, rpc, type AuditRow, type Overview, type Passkey, type SessionRow } from "../api";
import { Codes } from "../Lock";
import { useReason } from "../useSave";
import { Ask, Btn, Group, Notice, Page, Waiting, fill, useAgo } from "../ui";

export function SystemPane({ data, onChanged }: { data: Overview; onChanged: () => void }) {
  const { t, lang } = useI18n();
  const s = t.admin.system;
  const c = t.admin.common;
  const ago = useAgo();
  const { notify } = useToast();
  const { blip } = useSound();
  const sys = data.system;
  const [passkeys, setPasskeys] = useState<Passkey[]>(sys.passkeys);
  const [sessions, setSessions] = useState<SessionRow[]>(sys.sessions);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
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

  const addPasskey = async () => {
    setMsg("");
    const opts = await auth<{ options: Parameters<typeof startRegistration>[0]["optionsJSON"] }>("register.options");
    if (!opts.ok) return setMsg(t.admin.lock.errors.failed);
    try {
      const response = await startRegistration({ optionsJSON: opts.options });
      const r = await auth("register.verify", { response });
      if (!r.ok) return setMsg(t.admin.lock.errors.failed);
      blip("success");
      notify(s.added, title);
      onChanged();
    } catch (err) {
      const name = (err as { name?: string })?.name;
      setMsg(name === "InvalidStateError" ? t.admin.lock.errors.exists : t.admin.lock.errors.cancelled);
    }
  };

  const rename = async () => {
    if (!renaming) return;
    const r = await rpc<{ passkeys: Passkey[] }>("passkey.rename", renaming);
    if (!r.ok) return setMsg(reason(r));
    setMsg("");
    setPasskeys(r.passkeys);
    setRenaming(null);
  };

  const revoke = async (id: string) => {
    const r = await rpc<{ passkeys: Passkey[] }>("passkey.revoke", { id });
    if (r.ok) setPasskeys(r.passkeys);
    else setMsg(r.error === "last" ? s.lastKey : reason(r));
  };

  const revokeSession = async (id: string) => {
    const r = await rpc<{ sessions: SessionRow[] }>("session.revoke", { id });
    if (r.ok) setSessions(r.sessions);
    else setMsg(reason(r));
  };

  const revokeOthers = async () => {
    const r = await rpc<{ sessions: SessionRow[] }>("session.revokeOthers");
    if (r.ok) setSessions(r.sessions);
    else setMsg(reason(r));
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

      <Group title={s.passkeys} hint={s.passkeysHint}>
        <ul className="adm-rows">
          {passkeys.map((p) => (
            <li key={p.id}>
              {renaming?.id === p.id ? (
                <form
                  className="adm-rename"
                  onSubmit={(e) => {
                    e.preventDefault();
                    rename();
                  }}
                >
                  <input
                    className="adm-input"
                    aria-label={s.rename}
                    value={renaming.name}
                    maxLength={60}
                    autoFocus
                    onChange={(e) => setRenaming({ id: p.id, name: e.target.value })}
                    onKeyDown={(e) => e.key === "Escape" && setRenaming(null)}
                  />
                  <Btn onClick={() => setRenaming(null)}>{c.cancel}</Btn>
                  <Btn kind="primary" type="submit" disabled={!renaming.name.trim()}>
                    {c.save}
                  </Btn>
                </form>
              ) : (
                <>
                  <span className="adm-row-main">
                    <span className="adm-row-title">{p.name}</span>
                    <span className="adm-row-sub">
                      {p.synced ? s.synced : s.thisDevice}, {p.lastUsedAt ? fill(s.lastUsed, { time: ago(p.lastUsedAt) }) : s.neverUsed}
                    </span>
                  </span>
                  <Btn onClick={() => setRenaming({ id: p.id, name: p.name })}>{s.rename}</Btn>
                  {passkeys.length > 1 && (
                    <Btn
                      kind="danger"
                      onClick={() => setAsk({ title: fill(s.askRemove, { name: p.name }), text: s.askRemoveKey, yes: s.revoke, run: () => revoke(p.id) })}
                    >
                      {s.revoke}
                    </Btn>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
        <Btn onClick={addPasskey}>{s.addPasskey}</Btn>
      </Group>

      <Group title={s.recovery} hint={s.recoveryHint}>
        <p>{fill(s.recoveryLeft, { n: sys.recoveryLeft })}</p>
        <Btn onClick={() => setAsk({ title: s.askCodes, text: s.askCodesText, yes: s.regenerate, run: regenerate })}>{s.regenerate}</Btn>
      </Group>

      <Group title={s.sessions} hint={fill(s.until, { time: ago(sys.session.expiresAt) })}>
        <ul className="adm-rows">
          {sessions.map((x) => (
            <li key={x.id}>
              <span className="adm-row-main">
                <span className="adm-row-title">
                  {x.device} {x.current && <span className="adm-tag">{s.current}</span>}
                </span>
                <span className="adm-row-sub">{fill(s.since, { time: ago(x.createdAt) })}</span>
              </span>
              {!x.current && (
                <Btn kind="danger" onClick={() => revokeSession(x.id)}>
                  {s.signOut}
                </Btn>
              )}
            </li>
          ))}
        </ul>
        {sessions.length > 2 && (
          <Btn kind="danger" onClick={revokeOthers}>
            {s.revokeOthers}
          </Btn>
        )}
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
