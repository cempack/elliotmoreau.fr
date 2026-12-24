import type { GhostPost } from "./ghost";
import type { ActivityInfo, DayPush, PushHistory, RepoInfo, YearsInfo } from "./github";
import type { DayTrack, SpotifyStatus } from "./spotify";

/**
 * Sample data for local work and preview builds, used only when a live
 * source is unreachable (no tokens in dev). Never served in production
 * (see getSiteData in ./data.ts; EM_NO_FIXTURES=1 shows the empty states).
 */

const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();

export const FIXTURE_POSTS: GhostPost[] = [
  {
    title: "Ricing a laptop until it feels like mine",
    slug: "ricing-a-laptop",
    excerpt:
      "Notes on building a desktop that gets out of the way, and the details that make it mine.",
    published_at: daysAgo(6),
    reading_time: 7,
    feature_image: null,
    url: "https://blog.elliotmoreau.fr/ricing-a-laptop/",
    tags: [{ name: "Linux", slug: "linux" }],
  },
  {
    title: "What a pixel font taught me about spacing",
    slug: "pixel-font-spacing",
    excerpt: "Designing a 3×5 typeface forces every decision into the open.",
    published_at: daysAgo(19),
    reading_time: 5,
    feature_image: null,
    url: "https://blog.elliotmoreau.fr/pixel-font-spacing/",
    tags: [{ name: "Design", slug: "design" }],
  },
  {
    title: "A week in Ireland with one camera and no plan",
    slug: "ireland-no-plan",
    excerpt: "Cliffs, rain, and the best soup of my life.",
    published_at: daysAgo(41),
    reading_time: 9,
    feature_image: null,
    url: "https://blog.elliotmoreau.fr/ireland-no-plan/",
    tags: [{ name: "Travel", slug: "travel" }],
  },
];

/** Elliot's public repos as GitHub listed them (October 2026), for local work. */
export const FIXTURE_REPOS: RepoInfo[] = [
  {
    name: "omarchy-dos-moos-theme",
    description: "Dos Moos — muted sage Omarchy 4 theme with dark hills wallpaper",
    url: "https://github.com/cempack/omarchy-dos-moos-theme",
    homepage: "",
    language: "CSS",
    stars: 0,
    forks: 0,
    pushedAt: daysAgo(0.2),
    topics: [],
    preview: "/api/repo/screen?name=omarchy-dos-moos-theme&file=%2Fcempack%2Fomarchy-dos-moos-theme%2Fmain%2Fpreview.png",
  },
  {
    name: "euclide",
    description: "Euclide — le bureau d'enseignement local et portable pour un professeur de mathématiques et NSI",
    url: "https://github.com/cempack/euclide",
    homepage: "euclide.elliotmoreau.fr",
    language: "TypeScript",
    stars: 0,
    forks: 0,
    pushedAt: daysAgo(2),
    topics: [],
    preview: "/api/repo/screen?name=euclide&file=%2Fcempack%2Feuclide%2Fmain%2Fdocs%2Fdashboard.jpg",
  },
  {
    name: "epitech-dump-arch",
    description: "Unofficial Epitech dump installer for Arch Linux / Omarchy",
    url: "https://github.com/cempack/epitech-dump-arch",
    homepage: "",
    language: "Shell",
    stars: 0,
    forks: 0,
    pushedAt: daysAgo(10),
    topics: [],
    preview: null,
  },
  {
    name: "omapods",
    description: "A maintained OmaPods. AirPods and Powerbeats Pro in the Omarchy bar.",
    url: "https://github.com/cempack/omapods",
    homepage: "https://omarchyplugins.com/plugin.html?id=io.github.cempack.omapods",
    language: "C++",
    stars: 0,
    forks: 0,
    pushedAt: daysAgo(26),
    topics: [],
    preview: "/api/repo/screen?name=omapods&file=%2Fcempack%2Fomapods%2Fmain%2Fpreview.png",
  },
  {
    name: "ProtonPassPlugin",
    description: "Omarchy bar widget for searching and copying Proton Pass logins",
    url: "https://github.com/cempack/ProtonPassPlugin",
    homepage: "https://plugins.omarchy.org/plugin.html?id=io.github.cempack.proton-pass",
    language: "JavaScript",
    stars: 2,
    forks: 0,
    pushedAt: daysAgo(36),
    topics: [],
    preview: "/api/repo/screen?name=ProtonPassPlugin&file=%2Fcempack%2FProtonPassPlugin%2Fmain%2Fscreenshots%2Fpanel.png",
  },
  {
    name: "SongRec",
    description: "Identify the song playing on your computer or around you from the Omarchy bar.",
    url: "https://github.com/cempack/SongRec",
    homepage: "",
    language: "JavaScript",
    stars: 1,
    forks: 0,
    pushedAt: daysAgo(44),
    topics: [],
    preview: "/api/repo/screen?name=SongRec&file=%2Fcempack%2FSongRec%2Fmain%2Fscreenshots%2Fpanel.png",
  },
  {
    name: "hearth",
    description: "Mix Blanket's ambient loops from the Omarchy bar.",
    url: "https://github.com/cempack/hearth",
    homepage: "",
    language: "JavaScript",
    stars: 0,
    forks: 0,
    pushedAt: daysAgo(50),
    topics: [],
    preview: "/api/repo/screen?name=hearth&file=%2Fcempack%2Fhearth%2Fmain%2Fscreenshots%2Fpanel.png",
  },
  {
    name: "omarchy-arch-extra",
    description: "Omarchy bar plugin to install selected packages from live official Arch mirrors.",
    url: "https://github.com/cempack/omarchy-arch-extra",
    homepage: "",
    language: "JavaScript",
    stars: 0,
    forks: 0,
    pushedAt: daysAgo(55),
    topics: [],
    preview: "/api/repo/screen?name=omarchy-arch-extra&file=%2Fcempack%2Fomarchy-arch-extra%2Fmain%2Fscreenshots%2Fpanel.png",
  },
  {
    name: "CAI-Monitoring",
    description: "Python implementation of HPE's iLO API to provide a web user interface for managing and monitoring servers.",
    url: "https://github.com/cempack/CAI-Monitoring",
    homepage: "",
    language: "HTML",
    stars: 0,
    forks: 0,
    pushedAt: daysAgo(56),
    topics: [],
    preview: null,
  },
  {
    name: "archloom",
    description: "Native Arch Linux packaging workbench for DEB, RPM, AppImage, Flatpak, Flathub, and GitHub releases",
    url: "https://github.com/cempack/archloom",
    homepage: "",
    language: "Python",
    stars: 0,
    forks: 0,
    pushedAt: daysAgo(61),
    topics: ["appimage", "arch-linux", "aur", "deb"],
    preview: "/api/repo/screen?name=archloom&file=%2Fcempack%2Farchloom%2Fmain%2Fdocs%2Farchloom-window.png",
  },
  {
    name: "standard-notes-project",
    description: "Production-minded self-hosted Standard Notes installer for Ubuntu",
    url: "https://github.com/cempack/standard-notes-project",
    homepage: "",
    language: "Shell",
    stars: 0,
    forks: 0,
    pushedAt: daysAgo(134),
    topics: [],
    preview: null,
  },
  {
    name: "codego",
    description: "Run Claude Code through OpenCode Go with a polished local proxy",
    url: "https://github.com/cempack/codego",
    homepage: "",
    language: "Shell",
    stars: 0,
    forks: 0,
    pushedAt: daysAgo(187),
    topics: [],
    preview: null,
  },
  {
    name: "2026_1584_Stratus",
    description: "Suivi aérien en temps réel sur globe 3D",
    url: "https://github.com/cempack/2026_1584_Stratus",
    homepage: "",
    language: "JavaScript",
    stars: 0,
    forks: 0,
    pushedAt: daysAgo(205),
    topics: ["flask", "javascript", "opensky-network"],
    preview: "/api/repo/screen?name=2026_1584_Stratus&file=%2Fcempack%2F2026_1584_Stratus%2Fmain%2Fexample%2Fscreenshots%2Fglobe-overview.png",
  },
  {
    name: "Jeu-du-Dragon",
    description: "Explorez des niveaux variés, collectez des pièces, répondez aux quiz et affrontez un dragon légendaire dans ce jeu de plateforme rétro 2D.",
    url: "https://github.com/cempack/Jeu-du-Dragon",
    homepage: "https://nsi-edmond.fr/Dragon",
    language: "Python",
    stars: 0,
    forks: 0,
    pushedAt: daysAgo(561),
    topics: ["game", "game-development", "pygame", "python"],
    preview: "/api/repo/screen?name=Jeu-du-Dragon&file=%2Fcempack%2FJeu-du-Dragon%2Fmain%2Fdocs%2Faccueil.png",
  },
];

export const FIXTURE_SPOTIFY: SpotifyStatus = {
  now: {
    title: "Midnight City",
    artist: "M83",
    album: "Hurry Up, We're Dreaming",
    image: "",
    url: "https://open.spotify.com/track/1eyzqe2QqGZUmfcPZtrIyt",
    progressMs: 96_000,
    durationMs: 243_000,
    playing: true,
  },
  recent: null,
  artists: [
    { name: "M83", image: "", url: "" },
    { name: "Justice", image: "", url: "" },
    { name: "Daft Punk", image: "", url: "" },
    { name: "Air", image: "", url: "" },
    { name: "Phoenix", image: "", url: "" },
  ],
};

export const FIXTURE_ACTIVITY: ActivityInfo = {
  type: "PushEvent",
  repo: "elliotmoreau.fr",
  repoUrl: "https://github.com/cempack/elliotmoreau.fr",
  message: "tune the springs until they feel right",
  createdAt: daysAgo(0.1),
};

/** ~90 days of sample pushes: steady weekdays, quiet weekends, a few busy
    stretches. Seeded, so it is the same wall on every render. */
export const FIXTURE_PUSHES: PushHistory = (() => {
  let a = 0x5eed;
  const rnd = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" });
  const repos = ["elliotmoreau.fr", "omarchy-dos-moos-theme", "ttfx", "dotfiles"];
  const msgs = [
    "tune the springs until they feel right",
    "relight the city from the real sun",
    "fix the dock overlapping app bottoms",
    "dither the moon phase",
    "tighten the waybar spacing",
    "Safari: rims as real borders",
    "add the sundial",
    "write the French strings",
  ];
  const days: PushHistory["days"] = [];
  for (let k = 0; k < 90; k++) {
    const date = new Date(Date.now() - k * 86_400_000);
    const weekend = [0, 6].includes(date.getUTCDay());
    const busy = Math.sin(k / 9) > 0.55;
    const r = rnd();
    const n = weekend ? (r < 0.75 ? 0 : 1) : r < 0.22 ? 0 : Math.floor(1 + rnd() * (busy ? 8 : 4));
    if (!n) continue;
    days.push({ d: fmt.format(date), n, repo: repos[Math.floor(rnd() * (busy ? 1.5 : repos.length))], msg: msgs[Math.floor(rnd() * msgs.length)] });
  }
  return { days, since: fmt.format(new Date(Date.now() - 89 * 86_400_000)) };
})();

/** Local preview copy, only used when the Ghost integration is unavailable. */
export const FIXTURE_POST_HTML: Record<string,string> = {
  "pixel-font-spacing": `
<p>Try drawing a lowercase m on a grid three pixels wide. There’s room for the two outside strokes and one pixel of air between them. Where does the middle stroke go?</p>
<h2>Making room for the m</h2>
<p>A five-pixel m solves the first problem and creates a new one. The letter fits, but now it takes up almost twice as much space as its neighbours. In a long line you hardly notice it. In a four-letter name like emOS it changes the whole word.</p>
<h2>A gap you can see</h2>
<p>Two straight stems frame an empty column perfectly. A diagonal leaves a little more space at the top or bottom. Give both pairs the same gap and one looks wider.</p>
<p>Try closing the gap in the preview. At zero, the e and m fuse into a single shape. At four pixels, the spaces are wider than most of the letters. Somewhere in between you can read the whole word without stopping to count.</p>
<h2>At actual size</h2>
<p>Zoom back out until the letters are the size of the clock in the menu bar. That’s the useful test. A corner that looked awkward on the grid might be the only thing keeping a small S from turning into a 5.</p>
`,
  "ireland-no-plan": `
<p>The first picture is mostly grey. Somewhere behind the rain there’s a headland and, if you look closely, a white stripe from the lighthouse.</p>
<h2>One lens</h2>
<p>With a fixed lens, the only way to change the frame is to move. A few steps down the path brought a little of the sea into view. A few steps back put the whole lighthouse between two fence posts.</p>
<h2>Between showers</h2>
<p>For about a minute the water turned silver. The clouds stayed dark over the cliffs and the light picked out the edge of every wave. Then the rain started again.</p>
<h2>The missing photograph</h2>
<p>There’s no picture of the soup. The camera was still drying out on the windowsill.</p>
`,
  "ricing-a-laptop": `
<p>The first thing to go was the battery percentage. The second thing to go was the clock. The clock lasted about ten minutes in exile, because it turns out I look at it a lot, and because without one I missed a class.</p>
<p>That is more or less how the whole month went. I took something off the screen, lived without it, and either forgot it had ever been there or came crawling back. What follows is what survived, why, and the four files that do nearly all of the work.</p>
<h2 id="start-from-the-defaults">Start from the defaults</h2>
<p>Every setup begins the same way. You install the thing, it works, and then you notice the twelve small frictions that make it feel like someone else’s machine. The work is in removing them one at a time, and in knowing when to stop.<sup class="footnote-ref"><a href="#fn1" id="fnref1">[1]</a></sup></p>
<p>So I kept a list. Not of features I wanted, but of moments when the computer made me wait, look twice or reach for the mouse. After a week it looked like this:</p>
<ol>
<li>The launcher opened on the wrong screen, every time.</li>
<li>Two different fonts in the bar, one of them blurry.</li>
<li>Notifications covered the exact corner where I was typing.
<ul>
<li>Worse in a full-screen terminal.</li>
<li>Worse still in the middle of a class.</li>
</ul>
</li>
<li>No way to tell, from across the room, whether a build had finished.</li>
</ol>
<blockquote><p>The best configuration is the one you stop thinking about.</p></blockquote>
<h2 id="four-files">Four files</h2>
<p>Here is the part of the config that does most of the work. It rebuilds the bar after a theme change, and it is the script I run most in a day, by pressing <kbd>Super</kbd> + <kbd>Shift</kbd> + <kbd>B</kbd>:</p>
<pre><code class="language-bash">#!/usr/bin/env bash
# rebuild the bar after a theme change, and put it back on the screen that has focus
set -euo pipefail

theme="\${1:-dos-moos}"
screen="$(hyprctl monitors -j | jq -r '.[] | select(.focused) | .name')"

pkill waybar || true
envsubst &lt; "$HOME/.config/waybar/style.\${theme}.css" &gt; "$HOME/.config/waybar/style.css"
WAYBAR_OUTPUT="$screen" waybar &amp;&gt; /dev/null &amp; disown
</code></pre>
<p>The only clever line is the one with <code>jq</code>, and it is there because of the first item on the list. The rest is a <code>pkill</code> and some hope.</p>
<h3 id="what-each-one-is-for">What each one is for</h3>
<table>
<thead><tr><th>File</th><th>What it decides</th><th>Lines</th><th>Last time I touched it</th></tr></thead>
<tbody>
<tr><td><code>hyprland.conf</code></td><td>Where windows go, and which keys send them there</td><td>84</td><td>Last week, for one gap</td></tr>
<tr><td><code>style.css</code></td><td>The bar: one font, two sizes, seven colours</td><td>61</td><td>The day I changed theme</td></tr>
<tr><td><code>ghostty/config</code></td><td>The terminal, which is most of the screen</td><td>12</td><td>I honestly don’t remember</td></tr>
<tr><td><code>mako.ini</code></td><td>Notifications: bottom left, gone in four seconds</td><td>9</td><td>After that class</td></tr>
</tbody>
</table>
<figure class="kg-card kg-image-card kg-card-hascaption"><img src="/studio/computer.webp" class="kg-image" alt="A beige computer from another decade, its screen on" width="960" height="608"><figcaption>The look I was after: a machine that is plainly somebody’s.</figcaption></figure>
<h2 id="seven-colours">Seven colours, used with intent</h2>
<p>A palette of sixteen colours is a way of not choosing. I went down to seven, and gave each one a single job. Green means it worked. Red means it didn’t. Amber is for whatever I am looking at right now, and nothing else on the screen is allowed to be amber.</p>
<div class="kg-card kg-callout-card kg-callout-card-yellow"><div class="kg-callout-emoji">!</div><div class="kg-callout-text">Check your palette in the sun. Mine looked wonderful at midnight and disappeared at noon.</div></div>
<p>The names matter more than the values. Once a colour is called <code>--done</code> rather than <code>--green-400</code>, you can’t put it on a decoration without feeling a little silly.</p>
<pre><code class="language-css">:root {
  --paper: #f3ead6; --ink: #1f1a24; --done: #2b6655; --broken: #a3241a; --here: #d9a94e; --quiet: #6d504d; --line: #1f1a2430;
}</code></pre>
<h2 id="what-went-back-in">What went back in</h2>
<p>Some of it I had thrown out too fast. The clock, obviously. The battery came back too, but only under twenty per cent, which is the only time it has anything to say.</p>
<ul>
<li>One font, at two sizes.</li>
<li>Shortcuts you can say out loud: <em>B for bar, T for terminal, N for “not now”</em>.</li>
<li>A sound when a long build ends. Quiet, and only if the window isn’t in front.<sup class="footnote-ref"><a href="#fn2" id="fnref2">[2]</a></sup></li>
</ul>
<figure class="kg-card kg-embed-card"><iframe width="200" height="113" src="https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ" title="A short film to test the player with" allowfullscreen></iframe><figcaption>Any video will do to test how a player sits in the page.</figcaption></figure>
<p>And what stayed out: anything that animates for its own sake, every status icon I never read, and the third terminal multiplexer. <a href="https://github.com/basecamp/omarchy">Omarchy</a> is a good place to start if you’d rather begin from something that already works, and the same thinking about space is in <a href="https://blog.elliotmoreau.fr/pixel-font-spacing/">what a pixel font taught me about spacing</a>.</p>
<figure class="kg-card kg-bookmark-card"><a class="kg-bookmark-container" href="https://github.com/basecamp/omarchy"><div class="kg-bookmark-content"><div class="kg-bookmark-title">basecamp/omarchy</div><div class="kg-bookmark-description">An opinionated setup for Arch and Hyprland, ready to be made yours.</div><div class="kg-bookmark-metadata"><span class="kg-bookmark-author">GitHub</span></div></div></a></figure>
<h3 id="the-one-that-got-away">The one that got away</h3>
<p>I never fixed the cursor. Somewhere in <code>/usr/share/icons/default/index.theme/cursors/left_ptr_watch_and_wait_a_little_longer</code> there is a file that decides how big it is on the second screen, and it does not agree with me. I have made my peace with a slightly enormous arrow.</p>
<figure class="kg-card kg-gallery-card"><div class="kg-gallery-container"><div class="kg-gallery-row"><div class="kg-gallery-image"><img src="/studio/camera.webp" alt="An old camera" width="960" height="608"></div><div class="kg-gallery-image"><img src="/studio/computer.webp" alt="The same computer, again" width="960" height="608"></div></div></div><figcaption>Things on my desk that never needed configuring.</figcaption></figure>
<hr>
<h2 id="know-when-to-stop">Know when to stop</h2>
<p>A setup is done when the next change would be for the screenshot rather than for the work. That moment comes sooner than you think, and it is very easy to walk past it with a colour picker open.</p>
<p>I closed the list on a Sunday evening with one item left on it. It has been there since. On Monday I opened the laptop, did an afternoon of actual work, and only noticed around six that I hadn’t looked at the bar once.</p>
<p>It’s a good bar.</p>
<section class="footnotes"><ol class="footnotes-list">
<li id="fn1" class="footnote-item"><p>Twelve is a guess. I stopped counting when the list began to include the shape of the trackpad. <a href="#fnref1" class="footnote-backref">↩</a></p></li>
<li id="fn2" class="footnote-item"><p>It is the last half second of a cassette being pressed into a deck. Nobody has asked about it yet. <a href="#fnref2" class="footnote-backref">↩</a></p></li>
</ol></section>
`,
};

/** A sample day (outside production, when Spotify or GitHub can't be reached): plays and pushes over the last hours, relative to `now`. */
export function fixtureDay(now = Date.now()): { tracks: DayTrack[]; pushes: DayPush[] } {
  const H = 3_600_000;
  const plays: [number, string, string, string?][] = [
    [0.2, "Midnight City", "M83", "1eyzqe2QqGZUmfcPZtrIyt"], [0.6, "Lisztomania", "Phoenix", "7fmJGzyvOcbh6UANsH8Cp6"], [1.1, "1901", "Phoenix", "1Ug5wxoHthwxctyWTUMGta"], [1.9, "Digital Love", "Daft Punk", "2VEZx7NWsZ1D0eJ4uv5Fym"],
    [2.4, "Something About Us", "Daft Punk", "1NeLwFETswx8Fzxl2AFl91"], [3.2, "Playground Love", "Air", "5iGf8QFnltrfTCxT5u6YI4"], [4.6, "La femme d’argent", "Air", "6tEaLXZlN8b71vWV1SSsRf"], [5.3, "Genesis", "Justice", "3qVsBGUBYC7bfV5Pul6HWM"],
    [5.8, "D.A.N.C.E.", "Justice", "0GyHND3iHS0jMz4dVLsC0N"], [6.7, "Wait", "M83", "3rTnGUeDrnZV22DvRuUuXr"], [13.5, "Outro", "M83", "2QVmiA93GVhWNTWQctyY1K"], [14.1, "Alive", "Daft Punk", "0HadrlP2mwJidGF3pyBX4H"],
  ];
  const pushes: [number, string, string][] = [
    [0.4, "elliotmoreau.fr", "tune the springs until they feel right"], [1.3, "elliotmoreau.fr", "the letter crosses the world"],
    [2.1, "elliotmoreau.fr", "rework the cassette"], [5.5, "dotfiles", "waybar: quieter clock"], [6.2, "elliotmoreau.fr", "calmer post rows"],
    [13.8, "omarchy-dos-moos-theme", "warmer ember"],
  ];
  return {
    tracks: plays.map(([h, title, artist, id]) => ({ at: new Date(now - h * H).toISOString(), title, artist, image: "", url: id ? `https://open.spotify.com/track/${id}` : "" })),
    pushes: pushes.map(([h, repo, msg]) => ({ at: new Date(now - h * H).toISOString(), repo, msg })),
  };
}

/** A sample year of work (outside production, when GitHub can't be reached): weekly commits for the sample repos. */
export function fixtureYears(now = Date.now()): YearsInfo {
  const week = 7 * 86_400_000;
  // the Sunday that starts the week 51 weeks ago (UTC), like GitHub's own stats
  const today = new Date(now);
  const sunday = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()) - today.getUTCDay() * 86_400_000;
  const start = new Date(sunday - 51 * week).toISOString().slice(0, 10);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  /** busy stretches (week index, width, height) over a quiet floor */
  const shape = (bursts: [number, number, number][], floor: number) =>
    Array.from({ length: 52 }, (_, i) => {
      let v = floor * rnd();
      for (const [at, w, h] of bursts) v += h * Math.max(0, 1 - Math.abs(i - at) / w) * (0.7 + 0.3 * rnd());
      return Math.round(v);
    });
  const mk = (repo: string, language: string, weeks: number[], message: string, ago: number) => ({
    repo,
    language,
    url: `https://github.com/cempack/${repo}`,
    weeks,
    total: weeks.reduce((a, b) => a + b, 0),
    last: { message, date: new Date(now - ago * 86_400_000).toISOString() },
  });
  return {
    start,
    ranges: [
      mk("elliotmoreau.fr", "TypeScript", shape([[50, 6, 46], [40, 4, 18], [30, 3, 12]], 3), "tune the springs until they feel right", 0),
      mk("omarchy-dos-moos-theme", "Lua", shape([[26, 5, 24], [33, 3, 14]], 2), "warmer ember", 12),
      mk("ttfx", "TypeScript", shape([[14, 4, 20], [20, 3, 10]], 1), "kerning pairs for the pixel face", 120),
      mk("dotfiles", "Shell", shape([[8, 3, 9], [24, 2, 8], [45, 3, 9]], 2), "waybar: quieter clock", 9),
      mk("pixel-planets", "Go", shape([[4, 4, 16], [10, 2, 8]], 1), "ring shadows", 260),
      mk("spotify-now", "TypeScript", shape([[36, 3, 13]], 1), "cache the token", 80),
    ],
  };
}
