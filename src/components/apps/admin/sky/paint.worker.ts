/**
 * Paints off the main thread, one picture after the other: { id, ...Painting }
 * in, { id, px } out (the pixels handed over, not copied). A stretch of time
 * comes twice: rough straight away, then as it should be. { drop: id } gives
 * up a picture nobody is waiting for any more, even half painted, so it never
 * holds up the next.
 */
import { painting, type Painting } from "./paint";

type Job = Painting & { id: number };
type Scope = {
  onmessage: ((e: MessageEvent<Job | { drop: number }>) => void) | null;
  postMessage: (message: { id: number; px: Uint32Array; rough?: boolean }, transfer: Transferable[]) => void;
};
const scope = self as unknown as Scope;

let jobs: Job[] = [];
let busy = false;

/** lets the messages in */
const breath = () => new Promise<void>((resolve) => setTimeout(resolve));

async function finish(job: Job, rough: boolean) {
  const steps = painting(job, rough);
  let since = performance.now();
  for (;;) {
    const step = steps.next();
    if (step.done) return scope.postMessage({ id: job.id, px: step.value, rough }, [step.value.buffer]);
    if (performance.now() - since < 24) continue;
    await breath();
    if (jobs[0] !== job) return;
    since = performance.now();
  }
}

async function work() {
  if (busy) return;
  busy = true;
  await breath();
  while (jobs.length) {
    const job = jobs[0];
    if (job.to > job.from) await finish(job, true);
    if (jobs[0] === job) await finish(job, false);
    jobs = jobs.filter((j) => j !== job);
    await breath();
  }
  busy = false;
}

scope.onmessage = ({ data }) => {
  if ("drop" in data) jobs = jobs.filter((j) => j.id !== data.drop);
  else jobs.push(data);
  work();
};
