"use client";

import { useEffect, useState } from "react";

/** the books with a ribbon in them, kept in this browser */
export function useBookmarks() {
  const [saved, setSaved] = useState<string[]>([]);
  useEffect(() => {
    try {
      const list = JSON.parse(localStorage.getItem("emos.books") ?? "[]");
      if (Array.isArray(list)) queueMicrotask(() => setSaved(list));
    } catch {}
  }, []);
  return {
    saved,
    toggle: (slug: string) => {
      const next = saved.includes(slug) ? saved.filter((s) => s !== slug) : [...saved, slug];
      setSaved(next);
      try {
        localStorage.setItem("emos.books", JSON.stringify(next));
      } catch {}
    },
  };
}
