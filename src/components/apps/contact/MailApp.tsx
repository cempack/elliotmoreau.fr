"use client";

import "./mail.css";
import "./stationery.css";
import { useId, useRef, useSyncExternalStore } from "react";
import { AppWindow, PathBar } from "@/components/os/AppWindow";
import { useI18n } from "@/i18n/client";
import { SOCIALS } from "@/lib/places";
import { InlineScript } from "@/components/InlineScript";
import { Compose } from "./Compose";
import { Paper } from "./Paper";
import { HASH_SCRIPT, useMailboxes } from "./useMailboxes";
import { useClassic } from "../home/deskMode";
import { Elsewhere } from "./Elsewhere";
import { KeyView } from "./KeyView";
import { SentBox } from "./SentBox";
import { HASH, MailTabs, type Box } from "./Sidebar";
import { draftFile } from "./mail";
import { threadStore } from "./threads";
import { useSiteData } from "@/components/os/SiteData";
import { useContextMenu, useCopy } from "@/components/os/context/ContextMenu";

/** "~/contact/drafts/<file>.eml": only this re-renders when the draft is saved. */
function DraftPath() {
  const { t } = useI18n();
  const file = useSyncExternalStore(draftFile.subscribe, draftFile.get, draftFile.server);
  return (
    <PathBar
      crumbs={[
        { label: "contact" },
        { label: t.contact.draftsDir },
        { label: `${file || t.contact.untitled}.eml` },
      ]}
    />
  );
}

type Props = { mailReady?: boolean; turnstileKey?: string };

/**
 * Mail (the /contact app). One column under a row of tabs: Write (the
 * letter), Sent (the visitor's own letters and Elliot's replies, once
 * there are any), Elsewhere (profiles) and PGP key.
 * All stay mounted, so a half-written message survives a look at the key,
 * and the inactive ones are simply hidden. The open mailbox lives in the
 * URL hash (#sent, #elsewhere, #pgp) so it can be linked. Before
 * hydration a tiny inline script (or, without scripts, `:target` on two
 * empty anchors) tells the CSS which mailbox to show, so a shared link
 * never flashes the wrong one.
 *
 * `mailReady`: the server can send mail (SMTP is configured). Without it,
 * or once the server says it can't, Send goes through the visitor's own
 * mail app instead. `turnstileKey`: Cloudflare Turnstile's site key, when
 * the server checks that a letter comes from a person.
 *
 * In the room all of it is typed on the sheet in the typewriter (Paper);
 * the classic desktop keeps its window.
 */
export function MailApp(props: Props) {
  return useClassic() ? <MailWindow {...props} /> : <Paper {...props} />;
}

function MailWindow({ mailReady = false, turnstileKey }: Props) {
  const data = useSiteData();
  const { t } = useI18n();
  const c = t.contact;
  const formId = `${useId()}-form`;
  const { box: shown, ready, switched, select, mode, sent, hasSent, selected, setSelected, giveUp } = useMailboxes(mailReady);

  const email = SOCIALS.email;

  // right-click in the mail: the address, and the mailboxes (the open one checked)
  const viewsRef = useRef<HTMLDivElement>(null);
  const copy = useCopy();
  useContextMenu(viewsRef, () => {
    const box = (b: Box, label: string) => ({ label, checked: shown === b, onSelect: () => select(b) });
    return [
      { items: [{ label: c.copyAddress, onSelect: () => copy(email, c.copied) }] },
      {
        items: [
          box("compose", c.boxComposeShort),
          ...(hasSent ? [box("sent", c.boxSent)] : []),
          box("elsewhere", c.boxElsewhere),
          box("key", c.boxKey),
        ],
      },
    ];
  });
  // ~/contact/<mailbox>: "contact" goes back to a new message
  const up = { label: "contact", onClick: () => select("compose") };
  const subtitle =
    shown === "compose" ? (
      <DraftPath />
    ) : (
      <PathBar
        crumbs={[
          up,
          { label: shown === "sent" ? c.sentDir : shown === "elsewhere" ? c.elsewhereDir : "pgp.asc" },
        ]}
      />
    );

  return (
    <AppWindow
      app="contact"
      className="app-contact"
      subtitle={subtitle}
      toolbar={<MailTabs box={shown} onSelect={select} sent={{ show: hasSent, unread: sent.unread }} />}
    >
      <div
        ref={viewsRef}
        className="app-contact-views"
        data-anim={switched || undefined}
        data-ready={ready || undefined}
        // the pre-paint script adds data-hash before React arrives
        suppressHydrationWarning
      >
        <InlineScript html={HASH_SCRIPT} />
        {/* pre-hydration: `#elsewhere` / `#pgp` set data-hash (script) or match these (no script), and mail.css shows that mailbox */}
        <span id={HASH.elsewhere} className="app-contact-anchor" aria-hidden />
        <span id={HASH.key} className="app-contact-anchor" aria-hidden />
        <div className="app-contact-view" data-view="compose" data-off={shown !== "compose" || undefined}>
          <Compose
            formId={formId}
            mode={mode}
            turnstileKey={turnstileKey}
            onDelivered={(token, subject) =>
              threadStore.add({ token, subject, at: new Date().toISOString() })
            }
            onOpenSent={(token) => {
              setSelected(token);
              select("sent");
            }}
            onFallback={giveUp}
          />
        </div>
        <div className="app-contact-view" data-view="sent" data-off={shown !== "sent" || undefined}>
          <SentBox
            active={shown === "sent"}
            items={sent.items}
            loading={sent.loading}
            failed={sent.failed}
            selected={selected}
            onSelect={setSelected}
            refresh={sent.refresh}
            canReply={mode === "send"}
          />
        </div>
        <div className="app-contact-view" data-view="elsewhere" data-off={shown !== "elsewhere" || undefined}>
          <Elsewhere data={data} active={shown === "elsewhere"} />
        </div>
        <div className="app-contact-view" data-view="key" data-off={shown !== "key" || undefined}>
          <KeyView active={shown === "key"} />
        </div>
      </div>
    </AppWindow>
  );
}
