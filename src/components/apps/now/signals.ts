import { useI18n } from "@/i18n/client";
import { loc } from "@/lib/content";
import { useSiteData } from "@/components/os/SiteData";
import { SOCIALS } from "@/lib/socials";
import type { PushHistory } from "@/lib/github";
import type { useSpotifyStatus } from "@/hooks/useSpotifyStatus";
import type { DayData } from "@/lib/data";
export type Signal = {
  image?: string;
  cover?: string;
  album?: string;
  durationMs?: number;
  title: string;
  body: string;
  url: string;
  at?: string;
};
export type Sources = {
  pushes: PushHistory | null;
  listen: ReturnType<typeof useSpotifyStatus>;
  day: DayData;
};
export const icons = ["tape", "crt", "books", "house"];
export function useChannels({ listen, day, pushes }: Sources) {
  const { lang, path } = useI18n(),
    fr = lang === "fr";
  const data = useSiteData(),
    { focus, intro, updated } = data.now;
  const { track } = listen;
  const music: Signal[] = day.tracks.map((t) => ({ ...t, body: t.artist }));
  if (track) {
    const first = music[0];
    const sameSong =
      first &&
      (track.url && first.url
        ? first.url === track.url
        : first.title === track.title && first.body === track.artist);
    const samePlay = sameSong && (!track.playedAt || first.at === track.playedAt);
    const live = { ...track, body: track.artist, at: track.playedAt };
    if (samePlay)
      music[0] = {
        ...first,
        ...live,
        at: first.at,
        image: first.image || track.image,
        cover: track.cover || first.cover || track.image,
      };
    else music.unshift(live);
  }
  const code: Signal[] = day.pushes.map((p) => ({
    title: p.repo,
    body: p.msg || (fr ? "Mise à jour du dépôt" : "Pushed to GitHub"),
    url: path("/work") + "?repo=" + encodeURIComponent(p.repo),
    at: p.at,
  }));
  const latest = data.activity;
  if (!code.length && latest)
    code.push({
      title: latest.repo,
      body: latest.message || latest.type,
      url: latest.repoUrl,
      at: latest.createdAt,
    });
  const days = new Set(code.map((s) => s.at?.slice(0, 10)));
  for (const { repo, n, d, msg } of pushes?.days ?? []) {
    if (days.has(d)) continue;
    const url = data.repos.some((item) => item.name === repo)
      ? path("/work") + "?repo=" + encodeURIComponent(repo)
      : SOCIALS.github + "/" + encodeURIComponent(repo);
    code.push({ title: repo, body: msg || n + " " + (n === 1 ? "push" : "pushes"), at: d, url });
  }
  const writing: Signal[] = data.posts.map((p) => ({
    title: p.title,
    body: p.excerpt,
    url: path("/blog/" + encodeURIComponent(p.slug)),
    at: p.published_at,
  }));
  const status = [
    { title: focus.name, body: loc(focus.title, lang), url: focus.url || SOCIALS.github, at: updated },
    { title: "Toulouse", body: loc(intro, lang), url: path("/contact"), at: updated },
  ];
  const names = fr ? ["Musique", "Code", "Blog", "Statut"] : ["Music", "Code", "Writing", "Status"];
  return { names, channels: [music, code, writing, status] as Signal[][] };
}

function parisDates(language: string) {
  const format = (dateStyle?: "medium", timeStyle?: "short") =>
    new Intl.DateTimeFormat(language, { timeZone: "Europe/Paris", dateStyle, timeStyle });
  const short = new Intl.DateTimeFormat(language, { timeZone: "Europe/Paris", day: "numeric", month: "short" });
  return { short, day: format("medium"), time: format(undefined, "short"), full: format("medium", "short") };
}
const dates = { fr: parisDates("fr-FR"), en: parisDates("en-GB") };
export function localStamp(iso: string | undefined, fr: boolean, part: "day" | "time" | "full" | "short" = "full") {
  if (!iso) return "";
  return dates[fr ? "fr" : "en"][iso.includes("T") ? part : "day"].format(new Date(iso));
}
