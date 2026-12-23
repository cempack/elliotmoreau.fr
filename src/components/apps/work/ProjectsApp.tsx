"use client";

import { Suspense } from "react";
import { Slideshow } from "./Slideshow";
import { Whereabouts } from "./place";

/** Projects is a slide show in the dark. */
export function ProjectsApp() {
  return (
    <>
      <Suspense>
        <Whereabouts />
      </Suspense>
      <Slideshow />
    </>
  );
}
