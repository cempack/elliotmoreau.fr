import { roomCamera, THINGS, type Thing, type Rect } from "./scene";
import { roomPainter, type Frame, type Picture, type RoomInput } from "./painter";

type Spots = Partial<Record<Thing, Rect>>;

export function roomLoop(canvas: HTMLCanvasElement, reduced: boolean, place: (spots: Spots) => void) {
  const camera = roomCamera(reduced);
  const ctx = canvas.getContext("2d");
  let worker: Worker | null = null;
  let fallback: ReturnType<typeof roomPainter> | undefined;
  let input: RoomInput | undefined;
  let width = 0,
    height = 0,
    top = 0,
    bottom = 0;
  let raf = 0,
    last = 0,
    pending = false,
    dirty = false,
    changed = false;
  let buffer: ArrayBuffer | undefined;
  let previous = "";

  function wake() {
    dirty = true;
    if (!pending && !raf && !document.hidden) raf = requestAnimationFrame(draw);
  }

  function show({ w, h, cell, buffer: pixels, boxes }: Picture) {
    pending = false;
    buffer = pixels;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    canvas.style.width = w * cell + "px";
    canvas.style.height = h * cell + "px";
    ctx?.putImageData(new ImageData(new Uint8ClampedArray(pixels), w, h), 0, 0);
    // Don't restore stale hit targets when a new drag or resize intervenes.
    if (boxes && !dirty) {
      const key = cell + JSON.stringify(boxes);
      if (key !== previous) {
        previous = key;
        const spots: Spots = {};
        for (const id of THINGS) {
          const q = boxes[id];
          if (q) spots[id] = { x: q.x * cell, y: q.y * cell, w: q.w * cell, h: q.h * cell };
        }
        place(spots);
      }
    }
    if (dirty) wake();
  }

  function switchToFallback() {
    worker?.terminate();
    worker = null;
    pending = false;
    changed = true;
    wake();
  }

  // At most one outstanding render, regardless of pointer event rate.
  function draw(now: number) {
    raf = 0;
    if (!input || !ctx || document.hidden || !width || !height) return;
    const pose = camera.step(Math.max(0, Math.min(0.06, (now - last) / 1000)));
    last = now;
    // Keep fine detail at rest. Limit the shaded area during a turn.
    const still = width < 740 ? 1 : Math.max(2, Math.ceil(width / 960));
    const cell = pose.moving ? Math.max(still, Math.ceil(Math.min(width, height * 1.5) / 390)) : still;
    const frame: Frame = {
      w: Math.ceil(width / cell),
      h: Math.ceil(height / cell),
      cell,
      top,
      bottom,
      pose,
      change: changed ? input : undefined,
      buffer,
    };
    changed = false;
    dirty = pose.coasting;
    if (worker) {
      pending = true;
      worker.postMessage(frame, buffer ? [buffer] : []);
      buffer = undefined;
    } else {
      fallback ??= roomPainter();
      show(fallback(frame));
    }
  }

  try {
    worker = new Worker(new URL("./room.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<Picture>) => show(e.data);
    worker.onerror = switchToFallback;
  } catch {
    switchToFallback();
  }
  document.addEventListener("visibilitychange", wake);
  return {
    ...camera,
    grab() {
      previous = "";
      camera.grab();
    },
    resize(w: number, h: number, start: number, end: number) {
      width = w;
      height = h;
      top = start;
      bottom = end;
      wake();
    },
    set(state: RoomInput["state"], art: RoomInput["art"]) {
      input = { state, art };
      changed = true;
      wake();
    },
    wake,
    dispose() {
      worker?.terminate();
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", wake);
    },
  };
}
