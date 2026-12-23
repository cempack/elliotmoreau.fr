"use client";

import { useEffect, useState } from "react";
import type { RepoDetail, YearsInfo, getReadme } from "@/lib/github";

/** What GitHub and the README say about one project, fetched when its disk goes in. */
export type Doc = Awaited<ReturnType<typeof getReadme>>;
type Payload = { readme?: Doc; detail?: RepoDetail };

const asked = new Map<string, Promise<Payload>>();
function ask(url: string): Promise<Payload> {
  const have = asked.get(url);
  if (have) return have;
  const task = fetch(url)
    .then(async (r): Promise<Payload> => {
      if (r.ok) return await r.json();
      throw new Error(String(r.status));
    })
    .catch(() => {
      // a later look may have better luck
      asked.delete(url);
      return {};
    });
  asked.set(url, task);
  return task;
}
const about = (name: string) => "/api/repo?name=" + encodeURIComponent(name);

/** started while the disk is still on its way to the drive */
export function preload(name: string) {
  void ask(about(name) + "&view=readme");
  void ask(about(name));
}

/** `undefined` while it's on its way, `null` when it can't be had */
export function useRepository(name: string) {
  const [doc, setDoc] = useState<Doc | undefined>();
  const [data, setData] = useState<RepoDetail | null | undefined>();
  useEffect(() => {
    let live = true;
    ask(about(name) + "&view=readme").then((r) => live && setDoc(r.readme ?? null));
    ask(about(name)).then((r) => live && setData(r.detail ?? null));
    return () => {
      live = false;
    };
  }, [name]);
  return { doc, data };
}

let years: Promise<YearsInfo | null> | undefined;
/** its commits, week by week for a year; nothing when GitHub hasn't counted them */
export function useYear(name: string) {
  const [all, setAll] = useState<YearsInfo | null>(null);
  useEffect(() => {
    let live = true;
    years ??= fetch("/api/years")
      .then(async (r) => (r.ok ? ((await r.json()).years as YearsInfo) : Promise.reject(new Error(String(r.status)))))
      .catch(() => {
        years = undefined;
        return null;
      });
    void years.then((y) => live && setAll(y));
    return () => {
      live = false;
    };
  }, []);
  return all?.ranges.find((r) => r.repo === name);
}
