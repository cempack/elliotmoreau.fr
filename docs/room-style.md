# How the site looks, feels and moves

The site is one room in Toulouse at the real hour. The apps are the objects in it. The interface is
made of the same things as the room, so nothing looks laid over the picture. If a piece could sit on
any other website, it isn't finished.

## The idea in five lines

1. **The object is the app.** Work happens on the thing itself: the sheet in the typewriter, the glass
   of the computer, the globe, the record. A panel is the last resort, and then it is a real thing
   (a drawer, a card, a poster) with thickness, a place it hangs from or lies on, and a shadow.
2. **One gesture people will tell a friend about** per app, like the letter that folds into a paper
   plane. It answers a real action, takes under 2.5 s, and a tap skips it.
3. **Pressable at a glance**, on a phone, without hover. Never plain words. See *What can be pressed*.
4. **Calm.** One focus per view, few things around it. Replace, don't add. If in doubt, take it out.
5. **Reading and writing win** over the scenery every time.

## Materials (`src/components/room/kit.css`)

`.k-wood` + `.k-wood-front` oak shelf and its edge · `.k-paper` (with `.k-ruled`, `.k-type`) · `.k-tag`
· `.k-brass` · `.k-enamel` (red metal) · `.k-screen` (glass display, with `.k-pixel` text) · `.k-label`
(typed sticker) · shadows `--k-drop`, `--k-drop-low`. Colours are the `--k-*` variables; add no new greys,
glows, gradients of two hues, glass blur, or rounded cards. Light comes from above, slightly left, and
follows `html[data-sky]` (day, dawn, dusk, night). Shadows are warm brown, never black or blue.

Corners are what the material would have: paper is cut square, enamel is rounded 6 to 10 px, wood 2 to 3 px.

## Letters

| for | font |
| --- | --- |
| typed or printed things, buttons, labels | `--font-type` (Courier Prime) |
| reading an article | `--font-book` (Literata), 18 px or more on a phone |
| screens, the name, small display words | `EmPixel` (`.k-pixel`), 16 px or more, in multiples that stay crisp |
| code, the Terminal | `--font-jetbrains` |
| dense data only | `--font-inter` |

Nothing below 13 px on a phone, 12 px elsewhere. Text on paper is `--k-ink` or `--k-ink-2`; contrast 4.5:1 or
better, checked at night too. Copy is short, first person where Elliot speaks, plain words, no exclamation
marks, no "explore", "discover", "journey". Everything exists in English and French (`src/i18n/dict/*.ts`).

## What can be pressed

- **Key** `.k-key`: does something. Goes down under the finger.
- **Tab** `.k-tab`: changes what this sheet shows. The current one belongs to the paper.
- **Knob / switch** `.k-knob`, `.k-switch`: turns, closes, or stays where it's put.
- **Ink link** `.k-link`: goes somewhere, inside running text only.
- An object in the 3D room: has a tag, or visibly reacts, and has a real button or link behind it.

At least 44 by 44 px on touch, 8 px apart. Every view has an obvious way out in the same corner (top right,
the bare tools of `AppWindow`), Escape works, and the browser's Back works.

## Phones are their own design

Design 390 x 664 first (that is what Safari leaves on an iPhone), then 390 x 844, 844 x 390 (landscape),
820 x 1180 (tablet), 1440 x 900 and 1920 x 1080. The object and what you do with it share the screen: no
empty wall over half of it, nothing cropped by accident, nothing under the Dock, the notch
(`env(safe-area-inset-*)`) or the keyboard (`visualViewport`). Use `svh`/`dvh`, never `vh`. Inputs are 16 px or
more so that iOS doesn't zoom. One thing scrolls, and it scrolls like a page. Swipes have a button too.

## Movement

- Answer a tap within 100 ms (`--k-press`), even while something bigger gets going.
- Pieces move in 220 ms (`--k-move`), hanging things swing once (`--k-swing`), the camera takes about a second.
- Only `transform`, `translate`, `rotate`, `scale` and `opacity`. No animated blur, shadow, filter, width or height.
  No `backdrop-filter`. No endless animation on something that sits still.
- Everything can be interrupted: a second tap goes where it says, from where things are now.
- Reduced motion: the same result at once, or a short fade.
- No page transitions over the room (`startViewTransition` freezes a phone that has a 3D canvas).

## The 3D room

`room.ts` owns the scene. Don't grow it: build your own part in your app's folder and hand it over.

```ts
useRoomEffect((r) => {
  const it = r.fix("tv", (host) => makeTv(host));          // Fixture: built once, kept
  const leave = r.seat("now", (W, H) => ({ eye, look, fov })); // where the camera stands
  return leave;
}, []);
```

- `Fixture.frame(now, dt)` returns true only if something moved; after a change from outside call
  `host.redraw()`. The room draws nothing while everything is still: keep it that way.
- `host.part(name)`, `host.joint(name)` reach what is in the model; `host.light` is the baked light.
  `host.small` means a phone (fewer triangles, smaller canvases), `host.calm` reduced motion.
- Load three.js only inside files that the room loads (dynamic import), never from an app's first bundle.
- Make every texture and shader before the moment it's needed. Dispose what you make.
- Real contact: things rest on something, cast a soft shadow there, and take the room's light at night.
- No WebGL (`?room=off`): a photo stands behind, and the app must still be complete and good-looking.

## Before calling it done

Look at real screenshots of every state (first, empty, long, error, offline, loading, French), at every size
above, by day and by night, with motion on. Then ask: what here would a very good designer remove? What
looks default? Could someone who has never seen the site use it at once? Fix, and look again. At least three
rounds. Then keyboard only, reduced motion, and `?room=off`.
