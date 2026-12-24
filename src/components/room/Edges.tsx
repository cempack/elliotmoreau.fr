"use client";

import "./edges.css";
import { useEffect, useState } from "react";

/** the page's colour takes this long to turn (globals.css), in ms */
const TURN = 650;

/**
 * Safari's own bars take the colour of what is fixed along the edge of the
 * page, as it was when Safari first saw it there, and never ask again. So
 * there is something along each edge, barely tinted, and it is put there
 * anew each time the page has turned to another colour. Browsers that go by
 * `theme-color` are told as well.
 */
export function Edges() {
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    const html = document.documentElement;
    let was = "";
    let timer = 0;
    const look = () => {
      const paint = getComputedStyle(html).getPropertyValue("--paint").trim();
      if (!paint || paint === was) return;
      was = paint;
      document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", paint));
      setTurn((n) => n + 1);
    };
    const soon = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(look, TURN);
    };
    look();
    const watch = new MutationObserver(soon);
    watch.observe(html, { attributes: true, attributeFilter: ["style", "data-sky"] });
    return () => {
      window.clearTimeout(timer);
      watch.disconnect();
    };
  }, []);
  return (
    <div key={turn} aria-hidden>
      <div className="edge" />
      <div className="edge" data-foot />
    </div>
  );
}
