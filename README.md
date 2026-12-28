# elliotmoreau.fr

Personal site of Elliot Moreau, a student at Epitech in Toulouse. The home page is
a room in 3D, lit by the real hour in Toulouse, and its objects are the apps: the
old computer opens Projects, the bookcase Blog, the globe Atlas, the turntable Now
and the red typewriter Mail. Around it: a Dock, Search, a Terminal, and a right-click
menu that knows where you are.
Bilingual (EN at `/`, FR at `/fr`).

Stack: Next.js 16 (App Router) · React 19 · TypeScript · Tailwind v4 ·
`motion` · Lenis. Self-hosted on Coolify, behind Cloudflare.

## The room

`src/components/room/` runs it. `RoomLayer` sits behind every page: it shows a photo
of the room at first paint, loads the real one when the page is idle, and walks the
camera to an app's object when its route opens. `room.ts` holds the scene, the camera
shots, the lamps and Poupie; `hours.ts` the light through the day; `outside.ts` the
view from the window; `Prints.tsx` what the page prints on things (book covers, the
record sleeve, the letter as it is typed, the pins on the globe). `theme.css` and
`apps.css` give the pop-ups and app windows their paper.

- With no WebGL, or on a machine that can't keep up, the photos stay and every link
  works over them. `?room=off` forces that, `?room=on` the opposite.
- Reduced motion cuts from one place to the next and draws only when something changes.
- A phone held upright gets four views of its own; a swipe steps between them.

The room is modelled and lit ahead of time in Blender (`pip install bpy numpy pillow`,
Python 3.13), from `scripts/room/`:

```
python fetch.py              CC0 materials and props from Poly Haven, into cache/
python preview.py out.png    a photo of the model, to check it (day|dusk|night, size, shot)
python bake.py 2048 14       seven layers of light: sky, flat, sun, and each lamp
python denoise.py            cleans them
python pack.py               writes public/room/
node stills.mjs <base url>   the photos, and where the links go on them (build and start the
                             site with EM_NO_FIXTURES=1, or the sample posts end up in them)
```

Each lamp is its own layer, so the page adds them up as they are switched. Poupie is
lit apart from the room, because she moves. The board on the wall is a dark
sheet in the model; the page fills it with discs that turn over (`src/components/room/board.ts`),
and `dots.ts` next to it draws what they show: Elliot's name, the time in Toulouse, the sky over the
Garonne, the song that is playing. The light across that wall comes from a window behind
the visitor that nobody sees (`panes` in `room.py`); it belongs to the `flat` layer.

## What the room turns into

Each app is a scene in the room (`src/components/apps/`), with the room's own parts behind it.
Without WebGL each has a flat version that does the same.

- **Projects** (`work/`): the lights go out and a slide projector throws the project on a canvas:
  its trailer or GIF, its picture, or a crystal of light made from its name when it has neither.
  Order, descriptions and pictures come from Admin; `/api/repo/screen` only serves images
  that are committed to the public repository.
- **Atlas** (`atlas/`): the rug rises into the country, and Poupie drives the trip in a small car.
  Stops are in `terrain.ts`. Land comes from `/api/relief`; home and coming places have no trip.
- **Now** (`now/`): the rug becomes the record that is playing on Spotify. Listen plays a
  30-second extract of that exact recording from Apple, in the site's own player
  (`components/os/listen/`), which goes on from page to page.
- **Blog** (`writing/`): the bookcase; a post is a book you take down and read.
- **Mail** (`contact/`): the letter is typed on the sheet in the typewriter
  (`components/room/machine.ts`). Send folds it into a paper plane that leaves by the window; if the
  letter can't leave, it unfolds and goes back in.
- **Terminal** (`terminal/`): the room written in code, until something is called by its name.
- **404** (`notfound/`): lost in the clouds.

On a first visit the room appears in the dust of a sunbeam. After changing
`scripts/room/opening/`, run `npm run opening`. The Garonne in the window is modelled in
`scripts/room/garonne.py` and lit by `river.ts`.

The Dock's icons are pixel models from `src/components/apps/home/miniatures.ts`. After editing
them, run `npx tsx scripts/desk/print.ts` to print the pictures again.

Posts are written in Admin → Blog: they keep themselves as drafts, and
only Publish or Update changes the site. Pictures are resized and kept
in the database with them. /rss.xml is the feed, with whole posts, and a
post goes out by email only when Send is pressed.

## Land

The Atlas has the land of the first places ready and builds the others on demand.
After changing borders or sampling, run
`npx tsx --conditions=react-server scripts/relief-seed.ts` to refresh
`src/server/relief/seed.json`. Boundaries come from Natural Earth, heights from
[Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/)
and [their sources](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).

## Run

```bash
npm install
cp .env.example .env.local   # optional tokens, see below
npm run dev                  # http://localhost:3000
npm run build && npm start   # production check
npm run lint
```

Without tokens, local and preview builds show **sample data** (posts, repos,
Spotify, last push) so every app is designable; production never does — a
missing source renders its designed empty state instead
(`src/lib/data.ts`, `src/lib/fixtures.ts`). Set `EM_NO_FIXTURES=1` to see
the empty states locally.

## Env

| Var | Used for |
| --- | --- |
| `GITHUB_TOKEN` | Projects + last push (higher rate limit, README screenshots) |
| `SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET` / `SPOTIFY_REFRESH_TOKEN` | Now playing (top bar, Now app) |
| `GHOST_API_URL` / `GHOST_ADMIN_KEY` | Only to move out of Ghost, once (Admin → Blog); remove them after |
| `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile on Mail's Send (see "Mail: spam and senders") |
| `IPINFO_TOKEN` / `IP_LOOKUP` | Who a letter's IP belongs to, in the admin (optional token; `off` to never ask) |

### Spotify refresh token

The refresh-token flow runs entirely server-side (`src/lib/spotify.ts`).

1. https://developer.spotify.com/dashboard → **Create app**, redirect URI
   `http://127.0.0.1:3000/callback`, tick **Web API**.
2. Copy the Client ID / Secret into `.env.local`.
3. Open (replace `CLIENT_ID`):
   `https://accounts.spotify.com/authorize?client_id=CLIENT_ID&response_type=code&redirect_uri=http%3A%2F%2F127.0.0.1%3A3000%2Fcallback&scope=user-read-currently-playing%20user-read-recently-played%20user-top-read`
4. Accept, copy `code` from the redirect URL, then:
   ```bash
   curl -X POST https://accounts.spotify.com/api/token \
     -H "Content-Type: application/x-www-form-urlencoded" \
     -d "grant_type=authorization_code&code=XXXX&redirect_uri=http://127.0.0.1:3000/callback&client_id=CLIENT_ID&client_secret=CLIENT_SECRET"
   ```
5. Put `refresh_token` in `SPOTIFY_REFRESH_TOKEN`.

## Mail: spam and senders

**Turnstile.** With both Turnstile keys set, the Mail app's Send needs
Cloudflare's word that a person wrote the letter, checked server-side
(`src/server/mail/turnstile.ts`) before anything is stored. The widget runs
in Managed mode with `appearance: interaction-only`: invisible for almost
everyone, a checkbox in the sheet only when Cloudflare isn't sure. Its
script loads once the visitor starts typing, never on a plain visit. To set
it up: dash.cloudflare.com → Turnstile → Add widget, hostname
`elliotmoreau.fr` (subdomains, so PR previews, are included), widget mode
Managed; put the site key and secret in Coolify as `TURNSTILE_SITE_KEY` and
`TURNSTILE_SECRET_KEY` and redeploy. The site key is read at run time.

**Who sent it.** Every letter from the site keeps, for the admin's Mail
only: the IP (CF-Connecting-IP, believed only when the request reached the
app through Cloudflare's edge or a tunnel), its reverse DNS and network
(ipinfo.io: ISP or host, AS number, hosting flag), Cloudflare's place for it
(country; with Cloudflare → Rules → Settings → Managed Transforms → **Add
visitor location headers** on, city, region, postcode, coordinates and time
zone too), every request header except cookies, what the browser says about
itself (languages, time zone, screen, hardware, settings, automation flag),
the visit (the site it came from, landing page, pages seen, time on site),
how long the letter took and whether it was pasted. It's kept 90 days, then
deleted (`src/server/mail/senders.ts`); the thread keeps only a salted hash
of the IP for the spam and rate limits.

## Map

```
src/
  app/[lang]/            one static build per locale (en, fr), ISR every 5 min
    layout.tsx           <html lang>, fonts, providers, OS shell, pre-paint script, base metadata
    page.tsx             the room (+ Person JSON-LD)  ·  work/ blog/ atlas/ now/ contact/
    opengraph-image.tsx  localized share cards (one per app), icon / icon1 / icon2 / apple-icon
    not-found.tsx        the 404 app, for notFound() inside a locale
  app/global-not-found.tsx  the 404 for every unmatched address (own <html>, same shell)
  app/sitemap.ts robots.ts manifest.ts
  app/api/               newsletter (subscribe, leave), media/ (the posts' pictures), spotify/status (live now playing),
                         hit (the page-view beacon), oops (crash reports), relief
                         (a place's land as a heightmap, for the Atlas card), admin/
                         (passkeys, the panel's RPC, the sources' icons)
  server/                SQLite (blog, content, mail, admin auth, stats): blog/ holds
                         posts, pictures and email readers; content/ holds
                         places, status, /now, live overrides, Projects' notes and
                         the words edited from admin (Texts, laid over i18n/dict);
                         stats/ counts visits without cookies (a daily-salted visitor
                         hash, country from the time zone), read by the admin's Stats
                         dashboard (visits, sources, a map, live, filters);
                         relief/ bakes the Atlas relief from Natural Earth outlines
                         (public domain) and AWS's open Terrain Tiles (Terrarium)
  components/apps/admin/ the admin: a page of its own (no room, bar or Dock).
                         admin.css holds its look as tokens; ui.tsx its parts;
                         route.ts where you are (#mail/<letter>) and the guard over
                         unsaved changes; its icons are printed by scripts/desk/admin.ts
  proxy.ts               EN unprefixed (rewrite to /en), FR at /fr, saved choice
  i18n/                  config, server getDict + appMetadata, client I18nProvider,
                         dict/<area>.ts (meta.ts = titles, descriptions, share cards),
                         base.ts (the strings as written, before admin edits)
  components/room/       the room (above), and what every scene shares: scene.css, sign.css
  components/os/         around it: Dock, corner, Terminal, the opening (intro/), the player
                         (listen/), sky (Toulouse time), context/ (the right-click menu)
  components/apps/       one folder per app
  components/ui/         Search (CommandPalette) and small primitives
  lib/motion.ts          house springs and momentum
  lib/data.ts            server data for every app (posts, GitHub, Spotify),
                         sample fallbacks in lib/fixtures.ts
  lib/og.tsx             share cards + app icons (ImageResponse; fonts in assets/og)
  content/now.ts         hand-written /now content — edit me
```

## Look

The room is painted in the colour of Toulouse's sky at that hour, and pages take their
`--paint` and `--ink` from it (`components/room/tint.ts`, `theme.css`). Type on the site is
Anybody; sheets are flat `#fffdf8`, ink `#0a1f4d`, one yellow `#ffc531`. Icons are pixels.
Little text. Motion answers a press at once and can be interrupted; reduced motion cuts.
While the camera moves nothing may compile, decode or upload (`room.quiet()`), and the
number of lights never changes: it would rebuild every shader.

## Edit me

- `src/content/now.ts` — what you're building / reading / drafting.
- `src/i18n/dict/*.ts` — every visible string, EN + FR (`meta.ts` holds the
  page titles and descriptions used by search results and share cards).
  Or change them live from the admin panel's Texts section: an edit there
  is stored in the database and wins over the file until it's reset.
- `src/lib/places.ts` — places for the Atlas, socials, email.
- `public/pgp.asc` — PGP key served on the Mail app.
