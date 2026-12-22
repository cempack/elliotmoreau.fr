"use client";

import "./mail.css";
import "./stationery.css";
import "./paper.css";
import { useRef, useState } from "react";
import { AppWindow } from "@/components/os/AppWindow";
import { InlineScript } from "@/components/InlineScript";
import { useContextMenu, useCopy } from "@/components/os/context/ContextMenu";
import { useI18n } from "@/i18n/client";
import { SOCIALS } from "@/lib/places";
import { useSound } from "@/lib/sound";
import { Addresses } from "./Addresses";
import { KeySheet } from "./KeySheet";
import { Letter } from "./Letter";
import { SentBox } from "./SentBox";
import { HASH, type Box } from "./Sidebar";
import { threadStore } from "./threads";
import { useMachine } from "./useMachine";
import { HASH_SCRIPT, useMailboxes } from "./useMailboxes";

/**
 * Mail, in the room: no window. The letter is typed on the sheet in the red
 * typewriter. The sheet comes up out of the roller line by line as the letter
 * grows, the keys go down as it's written (and write, if you press them), and
 * the ribbon follows the caret. To send it, stick the air mail stamp on: the
 * sheet folds itself into a dart, waits for the server's word, and leaves by
 * the window. If it can't leave it opens again, with nothing lost.
 *
 * The profiles, the key and the letters already sent are behind the index
 * tabs along the top of the sheet. On a phone the sheet is as tall as the
 * window allows and the letter scrolls on it, Send and the small print stand
 * under it on the machine, above the keyboard. Without a room the sheet is
 * simply a sheet of paper on the page.
 */
export function Paper({ mailReady = false, turnstileKey }: { mailReady?: boolean; turnstileKey?: string }) {
  const { t, path } = useI18n();
  const c = t.contact;
  const boxes = useMailboxes(mailReady);
  const { box, mode } = boxes;
  const { blip } = useSound();
  const root = useRef<HTMLDivElement>(null);
  const slip = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const tabs = useRef<HTMLElement>(null);
  /** the letter is gone, and the sheet says what became of it */
  const [left, setLeft] = useState(false);
  const machine = useMachine(root, slip, sheet, tabs, box === "compose" && left ? "report" : box);

  const copy = useCopy();
  const names: [Box, string][] = [
    ["compose", c.boxComposeShort],
    ...(boxes.hasSent ? [["sent", c.boxSent] as [Box, string]] : []),
    ["elsewhere", c.boxElsewhere],
    ["key", c.boxKeyShort],
  ];
  useContextMenu(sheet, () => [
    { items: [{ label: c.copyAddress, onSelect: () => copy(SOCIALS.email, c.copied) }] },
    { items: names.map(([b, label]) => ({ label, checked: box === b, onSelect: () => boxes.select(b) })) },
  ]);

  // (kept out of the letter, which changes with every key)
  const others = (
    <>
      <div className="app-contact-view tw-view" data-view="sent" data-off={box !== "sent" || undefined}>
        <div className="tw-roll">
          <SentBox
            active={box === "sent"}
            items={boxes.sent.items}
            loading={boxes.sent.loading}
            failed={boxes.sent.failed}
            selected={boxes.selected}
            onSelect={boxes.setSelected}
            refresh={boxes.sent.refresh}
            canReply={mode === "send"}
          />
        </div>
      </div>
      <div className="app-contact-view tw-view" data-view="elsewhere" data-off={box !== "elsewhere" || undefined}>
        <div className="tw-roll">
          <Addresses />
        </div>
      </div>
      <div className="app-contact-view tw-view" data-view="key" data-off={box !== "key" || undefined}>
        <div className="tw-roll">
          <KeySheet active={box === "key"} />
        </div>
      </div>
    </>
  );

  return (
    <AppWindow app="contact" className="app-contact" bare>
      <div ref={root} className="tw" data-room={machine.on || undefined}>
        <Letter
          mode={mode}
          turnstileKey={turnstileKey}
          machine={machine}
          root={root}
          onLeft={setLeft}
          onDelivered={(token, subject) => threadStore.add({ token, subject, at: new Date().toISOString() })}
          onOpenSent={(token) => {
            boxes.setSelected(token);
            boxes.select("sent");
          }}
          onFallback={boxes.giveUp}
        >
          {(letter) => (
            <>
              <div className="tw-stand">
                <div ref={slip} className="tw-slip">
                  <nav ref={tabs} className="tw-tabs k-tabs" aria-label={c.mailboxes}>
                    {names.map(([b, label]) => (
                      <a
                        key={b}
                        className="k-tab"
                        data-tab={b}
                        href={HASH[b] ? `#${HASH[b]}` : path("/contact")}
                        aria-current={box === b && !(b === "compose" && left) ? "page" : undefined}
                        onClick={(e) => {
                          if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                          e.preventDefault();
                          // Write always means a sheet to write on
                          if (b === "compose" && left) letter.again();
                          boxes.select(b);
                        }}
                      >
                        {label}
                        {b === "sent" && boxes.sent.unread > 0 && <b>{boxes.sent.unread}</b>}
                      </a>
                    ))}
                  </nav>
                  <section
                    ref={sheet}
                    className="tw-sheet app-contact-views"
                    data-ready={boxes.ready || undefined}
                    // the pre-paint script adds data-hash before React arrives
                    suppressHydrationWarning
                  >
                    <InlineScript html={HASH_SCRIPT} />
                    <span id={HASH.elsewhere} className="app-contact-anchor" aria-hidden />
                    <span id={HASH.key} className="app-contact-anchor" aria-hidden />
                    <div className="app-contact-view tw-view" data-view="compose" data-off={box !== "compose" || undefined}>
                      {letter.sheet}
                    </div>
                    {others}
                  </section>
                </div>
              </div>
              <div hidden={box !== "compose"}>{letter.foot}</div>
            </>
          )}
        </Letter>
        {/* the machine's own keys write too */}
        <div
          className="tw-keys"
          aria-hidden
          onPointerDown={(e) => {
            const key = box === "compose" && !left ? machine.keyAt(e.clientX, e.clientY) : null;
            if (!key) return;
            e.preventDefault();
            blip(key === " " ? "space" : "type");
            root.current?.dispatchEvent(new CustomEvent("tw-key", { detail: key }));
          }}
        />
      </div>
    </AppWindow>
  );
}
