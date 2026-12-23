"use client";

import { useCallback, useEffect, useState } from "react";
import { startRegistration } from "@simplewebauthn/browser";
import { useToast } from "@/components/Toasts";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { auth, rpc, type Access, type Res, type SessionRow } from "../api";
import { Ask, Btn, Group, Notice, fill, useAgo } from "../ui";
import { useReason } from "../useSave";

const picture = (device: string) => (/^(iPhone|Android)/.test(device) ? "phone" : /^iPad/.test(device) ? "tablet" : "laptop");

function Art({ of }: { of: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="adm-art adm-access-art" src={`/desk/admin-${of}.png`} alt="" width={66} height={66} draggable={false} />;
}

/**
 * Who can get in. The devices signed in now, each with a way to sign it
 * out, which locks it there and then (AdminApp watches for it); and the
 * passkeys that let a device sign in. The passkey this session was opened
 * with can't be removed from here, so there is always one that works.
 */
export function AccessGroups({ first, until }: { first: Access; until: string }) {
  const { t } = useI18n();
  const s = t.admin.system;
  const c = t.admin.common;
  const ago = useAgo();
  const reason = useReason();
  const { notify } = useToast();
  const { blip } = useSound();
  const [{ passkeys, sessions, refused }, setAccess] = useState<Access>(first);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [ask, setAsk] = useState<{ title: string; text: string; yes: string; run: () => void } | null>(null);
  const [msg, setMsg] = useState("");

  const load = useCallback(() => rpc<Access>("access.list").then((r) => r.ok && setAccess(r)), []);
  // as it stands now, and again on coming back from another device
  useEffect(() => {
    const seen = () => document.visibilityState === "visible" && void load();
    seen();
    document.addEventListener("visibilitychange", seen);
    return () => document.removeEventListener("visibilitychange", seen);
  }, [load]);

  const run = async (call: Promise<Res<Access>>) => {
    const r = await call;
    if (r.ok) setAccess(r);
    setMsg(r.ok ? "" : r.error === "last" || r.error === "current" ? s.keepKey : reason(r));
    return r.ok;
  };

  const add = async () => {
    setMsg("");
    const opts = await auth<{ options: Parameters<typeof startRegistration>[0]["optionsJSON"] }>("register.options");
    if (!opts.ok) return setMsg(t.admin.lock.errors.failed);
    try {
      const response = await startRegistration({ optionsJSON: opts.options });
      const r = await auth("register.verify", { response });
      if (!r.ok) return setMsg(t.admin.lock.errors.failed);
      blip("success");
      notify(s.added, t.shell.apps.admin);
      load();
    } catch (err) {
      const name = (err as { name?: string })?.name;
      setMsg(name === "InvalidStateError" ? t.admin.lock.errors.exists : t.admin.lock.errors.cancelled);
    }
  };

  const signOut = (x: SessionRow, name: string) => {
    const key = passkeys.find((p) => p.id === x.passkeyId);
    setAsk({
      title: fill(s.askSignOut, { name }),
      text: key ? fill(key.current ? s.askSignOutShared : s.askSignOutKey, { key: key.name }) : "",
      yes: s.signOut,
      run: () => run(rpc<Access>("session.revoke", { id: x.id })),
    });
  };

  return (
    <>
      {msg && <Notice tone="bad">{msg}</Notice>}

      <Group title={s.devices} hint={until}>
        <ul className="adm-rows adm-access">
          {sessions.map((x) => {
            const [device, browser] = x.device.split(" · ");
            return (
              <li key={x.id} data-current={x.current || undefined}>
                <Art of={picture(device)} />
                <span className="adm-row-main">
                  <span className="adm-row-title">
                    {device === "Device" ? s.device : device} {x.current && <span className="adm-tag">{s.thisOne}</span>}
                  </span>
                  <span className="adm-row-sub">{[browser, fill(s.signedIn, { time: ago(x.createdAt) }), x.current ? "" : fill(s.lastSeen, { time: ago(x.lastSeenAt) })].filter(Boolean).join(", ")}</span>
                </span>
                {!x.current && (
                  <span className="adm-access-keys">
                    <Btn kind="danger" onClick={() => signOut(x, device === "Device" ? s.device : device)}>
                      {s.signOut}
                    </Btn>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        {refused.count > 0 && refused.last && (
          <p className="adm-quiet">{fill(refused.count === 1 ? s.refusedOne : s.refused, { n: refused.count, time: ago(refused.last) })}</p>
        )}
        {sessions.length > 2 && (
          <Btn
            kind="danger"
            onClick={() => setAsk({ title: s.askOthers, text: s.askOthersText, yes: s.signOut, run: () => run(rpc<Access>("session.revokeOthers")) })}
          >
            {s.signOutOthers}
          </Btn>
        )}
      </Group>

      <Group title={s.passkeys} hint={s.passkeysHint}>
        <ul className="adm-rows adm-access">
          {passkeys.map((p) => (
            <li key={p.id}>
              <Art of="key" />
              {renaming?.id === p.id ? (
                <form
                  className="adm-rename"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (await run(rpc<Access>("passkey.rename", renaming))) setRenaming(null);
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
                    <span className="adm-row-title">
                      {p.name} {p.current && <span className="adm-tag">{s.keyHere}</span>}
                    </span>
                    <span className="adm-row-sub">
                      {p.synced ? s.synced : s.thisDevice}, {p.lastUsedAt ? fill(s.lastUsed, { time: ago(p.lastUsedAt) }) : s.neverUsed}
                    </span>
                  </span>
                  <span className="adm-access-keys">
                    <Btn onClick={() => setRenaming({ id: p.id, name: p.name })}>{s.rename}</Btn>
                    {!p.current && passkeys.length > 1 && (
                      <Btn
                        kind="danger"
                        onClick={() =>
                          setAsk({
                            title: fill(s.askRemove, { name: p.name }),
                            text: s.askRemoveKey,
                            yes: s.revoke,
                            run: () => run(rpc<Access>("passkey.revoke", { id: p.id })),
                          })
                        }
                      >
                        {s.revoke}
                      </Btn>
                    )}
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
        <Btn onClick={add}>{s.addPasskey}</Btn>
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
    </>
  );
}
