import { useEffect, useRef } from "react";
import Link from "next/link";
import { useI18n } from "@/i18n/client";

function useRoaming(home: boolean) {
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const dog = ref.current!;
    const shelf = dog.parentElement!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let timer: number;
    let run: Animation | undefined;
    let away = false;
    let east = false;

    function pause() {
      if (run?.playState === "finished") return;
      if (dog.matches(":hover, :focus-within") || document.hidden) {
        run?.pause();
      } else if (run?.playState === "paused") run.play();
    }
    function trot() {
      if (document.hidden || dog.matches(":hover, :focus-within")) {
        timer = window.setTimeout(trot, 1200);
        return;
      }
      const { left, width } = shelf.getBoundingClientRect();
      const lip = east ? width - dog.offsetLeft - dog.offsetWidth : dog.offsetLeft;
      const distance = Math.round(left + lip - 18);
      const jump = home && left > dog.offsetWidth + 72;
      // The floor is alongside the dock. On small screens the whole walk stays on its rim.
      const floor = jump ? shelf.offsetHeight - 8 : 0;
      const stops = [[0, 0]];
      if (jump) stops.push([lip, 0], [lip + 50, -16], [lip + 106, floor]);
      stops.push([distance, floor]);
      if (away) stops.reverse();
      run?.cancel();
      delete dog.dataset.alert;
      dog.dataset.stride = east !== away ? "right" : "left";
      run = dog.animate(
        stops.map(([x, y]) => ({
          transform: "translate3d(" + (east ? x : -x) + "px," + y + "px,0)",
          offset: away ? 1 - x / distance : x / distance,
        })),
        { duration: distance * 4.5, fill: "forwards" },
      );
      run.onfinish = () => {
        delete dog.dataset.stride;
        away = !away;
        if (away) dog.dataset.alert = "";
        else if (jump) east = !east;
        timer = window.setTimeout(trot, away ? 2700 : 16000);
      };
      pause();
    }
    function reset() {
      window.clearTimeout(timer);
      if (run) {
        run.onfinish = null;
        run.cancel();
        run = undefined;
      }
      away = false;
      east = false;
      delete dog.dataset.stride;
      delete dog.dataset.alert;
      dog.hidden = false;
      const room = shelf.getBoundingClientRect().left + dog.offsetLeft;
      dog.hidden = !home && room < 110;
      if (!reduced.matches && room >= 110) timer = window.setTimeout(trot, 3200);
    }
    const resize = new ResizeObserver(reset);
    resize.observe(shelf);
    window.addEventListener("resize", reset);
    reduced.addEventListener("change", reset);
    document.addEventListener("visibilitychange", pause);
    const events = ["mouseenter", "mouseleave", "focus", "blur"];
    events.forEach((event) => dog.addEventListener(event, pause));
    return () => {
      resize.disconnect();
      window.removeEventListener("resize", reset);
      reduced.removeEventListener("change", reset);
      document.removeEventListener("visibilitychange", pause);
      events.forEach((event) => dog.removeEventListener(event, pause));
      window.clearTimeout(timer);
      if (run) run.onfinish = null;
      run?.cancel();
      delete dog.dataset.stride;
      delete dog.dataset.alert;
    };
  }, [home]);
  return ref;
}

function Paws({ far = false }: { far?: boolean }) {
  return (
    <g fill={far ? "#cea998" : "#fff6dc"}>
      {[16, 30].map((x, i) => (
        <g key={x} transform={"translate(" + (x + (far ? 2 : 0)) + " 13)"}>
          <g className={"terrier-paw" + (Boolean(i) === far ? "" : " opposite")}>
            <path fill="#271b24" d="M-2 0H3V9H2V11H-4V8H-2Z" />
            <path d="M-1 0H2V9H1V10H-3V9H-1Z" />
          </g>
        </g>
      ))}
    </g>
  );
}

// One unit per pixel. The paws stay on the edge of the shelf when he looks up.
export function Terrier({ home = true }: { home?: boolean }) {
  const ref = useRoaming(home);
  const { t, path } = useI18n();
  const ink = "#271b24",
    cream = "#fff6dc",
    shadow = "#cea998",
    tan = "#d67c34",
    brown = "#864124";
  return (
    <Link
      ref={ref}
      data-home={home}
      href={path("/now")}
      aria-label={t.shell.apps.now}
      className="desk-terrier"
      transitionTypes={["app-open"]}
    >
      <svg viewBox="0 0 42 24" fill={ink} aria-hidden="true" shapeRendering="crispEdges">
        <g className="terrier-sprite">
          <g className="terrier-running">
            <Paws far />
            <path d="M12 6H21V5H32V6H35V8H37V15H34V17H14V15H12Z" />
            <path fill={cream} d="M13 7H22V6H32V7H35V9H36V14H33V16H15V14H13Z" />
            <path fill={tan} d="M26 6H32V7H35V9H36V14H34V12H31V10H28V9H26Z" />
            <Paws />
            <path fill="#fc5842" d="M15 7H19V12H17V14H15Z" />
            <path fill="#ffcb52" d="M16 14H18V16H16Z" />
          </g>
          <g className="terrier-rump">
            <g className="terrier-tail">
              <path d="M32 13h3v-1h1v-1h1V9h1V6h3v6h-1v2h-1v1h-1v1h-2v1h-4z" />
              <path fill={cream} d="M33 14h3v-1h1v-1h1v-2h1V7h1v5h-1v2h-1v1h-2v1h-3z" />
              <path fill={tan} d="M33 14h3v-1h1v2h-1v1h-3z" />
            </g>
          </g>
          <g className="terrier-rest">
            <path d="M5 22v-2h1v-1h6v-6h5v-2h4v-1h10v1h3v1h1v1h1v2h1v5h-1v1h-2v1h-9v-1h-7v1h-5v1H6v-1z" />
            <path fill={cream} d="M6 22v-2h8v-6h4v-2h4v-1h9v1h3v1h1v2h1v5h-3v1h-7v-1h-9v1h-5v1z" />
            <path fill={tan} d="M26 11h5v1h3v1h1v2h1v3h-2v-2h-3v-1h-3v-1h-2z" />
            <path fill={brown} d="M32 12h2v1h1v2h-2v-1h-1z" />
            <path
              fill={shadow}
              d="M15 16h6v2h2v1h5v-2h2v-1h3v1h-2v1h-2v2h-3v1h-1v-1h-8v1h-5v1H7v-1h7v-1h3v-1h-2zM34 18h2v2h-3v1h-6v-1h6v-1h1z"
            />
            <path d="M24 21v-2h1v-1h3v1h-2v2zM9 22v-1h1v1zM14 21v-1h1v1z" />
            <path fill="#ad3028" d="M16 11h4v6h-2v2h-3z" />
            <path fill="#fc5842" d="M18 11h2v4h-1v2h-2z" />
            <path fill="#ffcb52" d="M17 17h2v2h-2z" />
          </g>
          <g className="terrier-head">
            <path d="M1 14h1v-1h4v-1h1V9h1V6h1V5h2V4h6v1h3v1h2v2h1v4h-1v2h-2v1h-2v2h-2v1h-4v1H4v-1H2v-1H1z" />
            <path fill={cream} d="M3 14h4v-1h1V9h1V6h3V5h5v1h3v1h1v5h-2v2h-2v2h-2v1h-4v1H5v-1H3z" />
            <path fill={shadow} d="M4 17h6v-1h2v1h-1v1H5zM13 16h2v-1h2v-2h2v1h-1v2h-2v1h-3z" />
            <path fill={tan} d="M9 6h2v3H9v2H8V8h1zM13 5h4v1h2v3h-1v5h-2v1h-3v-1h-2v-2h-1V9h2V8h1z" />
            <path fill="#f3a448" d="M13 5h4v1h-2v1h-2zM11 9h3v1h-3z" />
            <path d="M16 7h1v2h1v2h1v2h2v1h-1v1h-2v-1h-1v-3h-1z" />
            <path fill={brown} d="M17 7h4v1h1v4h-1v1h-2v-2h-1V9h-1z" />
            <path fill={tan} d="M17 6h3v1h1v1h1v1h-2V8h-3z" />
            <path d="M1 14h4v2H4v1H2v-1H1zM8 16h2v1H8z" />
            <path fill="#907780" d="M2 14h2v1H2z" />
            <path className="terrier-nap" d="M10 11h1v1h3v1h-4z" />
            <g className="terrier-eye">
              <path d="M10 10h3v4h-3z" />
              <path fill="white" d="M10 10h1v1h-1z" />
            </g>
          </g>
        </g>
      </svg>
    </Link>
  );
}
