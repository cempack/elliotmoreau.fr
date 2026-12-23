"use client";

import { useLayoutEffect, useRef } from "react";
import type { RepoInfo } from "@/lib/github";
import { kindOf, plainOf } from "./kind";
import { Floppy } from "./Floppy";
import { useI18n } from "@/i18n/client";

export type Rect = { x: number; y: number; w: number; h: number };
/** when, in the ride, the drive catches the disk (ms) */
export const CAUGHT = 760;

/**
 * A disk between its place and the drive of the upright computer (pc.css):
 * lifted out of the box, carried over, pushed in until the spring catches.
 * Coming out it does the same the other way round, and quicker.
 */
export function Flight({ repo, from, back = false, done }: { repo: RepoInfo; /** where it lies, on the page; nowhere, and it comes from above */ from: Rect | null; back?: boolean; done?: () => void }) {
  const { t, lang } = useI18n();
  const air = useRef<HTMLDivElement>(null);
  const end = useRef(done);
  useLayoutEffect(() => {
    end.current = done;
  });
  useLayoutEffect(() => {
    const el = air.current?.firstElementChild as HTMLElement | null;
    const slot = air.current?.closest(".pc-case")?.querySelector(".pc-slot")?.getBoundingClientRect();
    if (!el || !slot || !air.current) return;
    const box = air.current.getBoundingClientRect();
    const aside = slot.height > slot.width;
    // as wide as the slot takes; a disk from the box is drawn as it was there, and grows a little on the way
    const fits = (aside ? slot.height : slot.width) * 0.82;
    const own = from && from.w > 110 ? from.w : fits;
    const tall = (fits * 94) / 90;
    el.style.width = `${own}px`;
    const at = (x: number, y: number, turn: number, size: number) =>
      `translate(${x - box.x - own / 2}px, ${y - box.y - (own * 47) / 90}px) rotate(${turn}deg) scale(${size})`;
    const full = fits / own;
    const flat = aside ? -90 : 0;
    /** `deep` of the disk is in the drive */
    const inside = (deep: number, turn = flat) => {
      const off = tall * (deep - 0.5);
      return aside ? at(box.right + off, slot.y + slot.height / 2, turn, full) : at(slot.x + slot.width / 2, box.bottom + off, turn, full);
    };
    const start = from && { x: from.x + from.w / 2, y: from.y + from.h / 2, size: from.w / own };
    const away = start ? at(start.x, start.y, 0, start.size) : at(aside ? box.x : slot.x + slot.width / 2, box.y - tall, flat - 8, full);
    const up = start ? at(start.x, start.y - 12, start.x > slot.x ? 2 : -2, start.size * 1.05) : away;
    const small = !!start && start.size < 0.9;
    const move = back
      ? el.animate(
          [
            { transform: inside(1), easing: "cubic-bezier(0.1, 0.8, 0.3, 1)" },
            { transform: inside(0.42), offset: 0.26, easing: "cubic-bezier(0.5, 0, 0.3, 1)" },
            ...(start ? [{ transform: up, offset: 0.82, easing: "cubic-bezier(0.5, 0, 1, 0.6)" }] : [{ transform: inside(-0.25), opacity: 1, offset: 0.62 }]),
            { transform: start ? away : inside(-0.3), opacity: start && !small ? 1 : 0 },
          ],
          { duration: start ? 460 : 340, fill: "both" }
        )
      : el.animate(
          [
            { transform: away, opacity: small ? 0 : 1, easing: "cubic-bezier(0.2, 0.8, 0.3, 1)" },
            { transform: up, opacity: 1, offset: 0.16, easing: "cubic-bezier(0.55, 0, 0.25, 1)" },
            { transform: inside(-0.1, flat + 3), offset: 0.55, easing: "cubic-bezier(0.3, 0, 0.5, 1)" },
            { transform: inside(0.8), offset: 0.79, easing: "linear" },
            { transform: inside(0.83), offset: 0.88, easing: "cubic-bezier(0.6, 0, 1, 0.8)" },
            { transform: inside(1.02) },
          ],
          { duration: CAUGHT, fill: "both" }
        );
    move.onfinish = () => end.current?.();
    return () => move.cancel();
    // one flight a mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div ref={air} className="pc-fly" aria-hidden>
      <div>
        <Floppy repo={repo} note={t.work.kinds[kindOf(repo)].one} about={plainOf(repo, lang)} />
      </div>
    </div>
  );
}
