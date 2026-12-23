# The opening

What a visitor sees while the room downloads (about 6 MB on a phone). Two versions, until one is chosen:
`/?opening=neon` (the default) and `/?opening=zoom`.

- `neon.js`: a neon line draws the room, colours it in, and ends up as the sign. It follows what has arrived.
- `zoom.js`: a pull back out of the computer's screen, room after room, for as long as it takes.
- `run.js`: runs either on a canvas, in a worker (or in the page, where there is no OffscreenCanvas).
- `build.mjs`: puts each with its drawing into `public/room/o-*.js`. Run `npm run opening` after a change.
- `data/`: the room's outlines and the place of the monitor, traced from the home view. They have to be
  traced again when the furniture or the home camera moves, together with `stills.mjs`.

The page starts it from the HTML (`src/components/os/intro/opening-script.ts`), and `Opening.tsx` tells it
what has arrived and when the room is there. It never waits on a dead line: after 12 seconds with nothing
new, the visitor gets the photo of the room, and the room itself when it comes.
