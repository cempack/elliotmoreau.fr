"use client";

import { useI18n } from "@/i18n/client";
import { SOCIALS } from "@/lib/places";
import { type Cells } from "@/components/glyphs";
import { M_CASE, M_CODE, M_NOTES, M_PLAY, M_TOOT, M_X } from "./glyphs";

type Id = "github" | "spotify" | "linkedin" | "youtube" | "mastodon" | "x";
type Profile = { id: Id; name: string; handle: string; href: string; note: string; mark: Cells; rel?: string };

/** every profile, with its handle and what it's for */
export const profilesOf = (c: ReturnType<typeof useI18n>["t"]["contact"]): Record<Id, Profile> => ({
  github: { id: "github", name: "GitHub", handle: "@cempack", href: SOCIALS.github, note: c.githubNote, mark: M_CODE },
  spotify: { id: "spotify", name: "Spotify", handle: c.spotifyHandle, href: SOCIALS.spotifyUser, note: c.spotifyNote, mark: M_NOTES },
  linkedin: { id: "linkedin", name: "LinkedIn", handle: "in/elliot-moreau", href: SOCIALS.linkedin, note: c.linkedinNote, mark: M_CASE },
  youtube: { id: "youtube", name: "YouTube", handle: "@cempack", href: SOCIALS.youtube, note: c.youtubeNote, mark: M_PLAY },
  mastodon: {
    id: "mastodon",
    name: "Mastodon",
    handle: "@cempack@mastodon.social",
    href: SOCIALS.mastodon,
    note: c.mastodonNote,
    mark: M_TOOT,
    rel: "me noopener noreferrer",
  },
  x: { id: "x", name: "X", handle: "@cempack_", href: SOCIALS.x, note: c.xNote, mark: M_X },
});

/** the cards' order; those with something live move to the front */
export const ORDER: Id[] = ["github", "spotify", "linkedin", "youtube", "mastodon", "x"];
