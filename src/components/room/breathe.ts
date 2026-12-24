/** lets the page have a turn: scrolling, tapping and the picture on screen go before whatever comes next */
export const breathe = () => new Promise<void>((f) => window.setTimeout(f));

let line: Promise<unknown> = Promise.resolve();
/** hands `v` on when it is its turn: things that all become possible at the same moment don't all happen in it */
export function turn<T>(v: T): Promise<T> {
  const mine = line.then(breathe).then(() => v);
  line = mine;
  return mine;
}
