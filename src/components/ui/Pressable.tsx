"use client";

import { m } from "motion/react";
import { press, spring } from "@/lib/motion";

export function PressButton(props: React.ComponentProps<typeof m.button>) {
  return <m.button type="button" whileTap={press} transition={spring.snappy} {...props} />;
}

export function PressAnchor(props: React.ComponentProps<typeof m.a>) {
  return <m.a whileTap={press} transition={spring.snappy} {...props} />;
}
