/** Toulouse's clock, for placing things along its day. */
export const TZ = "Europe/Paris";

const clock = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export function toulouse(ms: number) {
  const p = Object.fromEntries(clock.formatToParts(ms).map((x) => [x.type, x.value]));
  return {
    /** "2026-12-23" */
    day: `${p.year}-${p.month}-${p.day}`,
    /** "08:49" */
    time: `${p.hour}:${p.minute}`,
    /** 8.82 */
    hour: Number(p.hour) + Number(p.minute) / 60,
  };
}

/** the instant a day begins there */
export function midnight(day: string) {
  const utc = Date.parse(`${day}T00:00:00Z`);
  // one or two hours ahead of UTC
  return [1, 2].map((h) => utc - h * 3_600_000).find((ms) => toulouse(ms).time === "00:00" && toulouse(ms).day === day) ?? utc;
}

/** to the ten minutes: close enough for a sky, and few enough to keep */
export const steady = (ms: number) => Math.floor(ms / 600_000) * 600_000;
