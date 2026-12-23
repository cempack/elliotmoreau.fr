# The opening

What a visitor sees while the room downloads: a beam of light in a dark room, and the dust in it, which
settles object by object as things really arrive, and becomes the room. `/?opening=dust` plays it again.

- `dust.js`: draws it (WebGL 2). `load` is what has arrived; `ready` that the room stands behind it.
- `run.js`: runs it on a canvas, in a worker (or in the page, where there is no OffscreenCanvas).
- `map.mjs`, `map.py`: read the live room, take the home photos, and write where each grain belongs and
  when it is called (`public/room/o-{wide,tall}-{day,night}.webp`, and `data.json`). Again whenever the
  furniture or the home camera moves; the order of the objects is the list in `map.py`.
- `build.mjs`: `npm run opening` puts it all into `public/room/o-dust.js`. After every change.

The page starts it from the HTML (`src/components/os/intro/opening-script.ts`), and `Opening.tsx` tells it
what has arrived and when the room is there. The beam and the free dust need nothing but that one file. It
never waits on a dead line: after 12 seconds with nothing new, the visitor gets the photo of the room, and
the room itself when it comes. With reduced motion there is only the photo.
