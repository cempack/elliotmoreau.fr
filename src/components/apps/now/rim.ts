/**
 * The band of paper round a record's label, with the small print that goes
 * round it: the song, who it's by, and whom its extract comes from.
 */
export async function rim(art: HTMLCanvasElement, words: string[]) {
  const px = art.width;
  const c = document.createElement("canvas");
  c.width = c.height = px;
  const g = c.getContext("2d")!;
  g.drawImage(art, 0, 0);
  const family = getComputedStyle(document.body).getPropertyValue("--font-show") || "sans-serif";
  const font = `700 ${px * 0.037}px ${family}`;
  await document.fonts?.load(font).catch(() => {});
  const mid = px / 2;
  const wide = px * 0.062;
  const r = mid - wide / 2;
  g.lineWidth = wide;
  g.strokeStyle = "#fffdf8";
  g.beginPath();
  g.arc(mid, mid, r, 0, Math.PI * 2);
  g.stroke();
  g.font = font;
  g.fillStyle = "#0a1f4d";
  g.textAlign = "center";
  g.textBaseline = "middle";
  // as many times round as it goes, with a dot between
  const one = words.join("  •  ") + "  •  ";
  const round = Math.PI * 2 * r;
  const times = Math.max(1, Math.floor(round / g.measureText(one).width));
  const all = [...one.repeat(times)];
  const widths = all.map((ch) => g.measureText(ch).width);
  const stretch = round / widths.reduce((a, b) => a + b, 0);
  let at = 0;
  all.forEach((ch, i) => {
    const a = ((at + (widths[i] * stretch) / 2) / round) * Math.PI * 2;
    at += widths[i] * stretch;
    g.save();
    g.translate(mid, mid);
    g.rotate(a);
    g.scale(Math.min(1, stretch), 1);
    g.fillText(ch, 0, -r);
    g.restore();
  });
  return c;
}
