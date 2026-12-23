"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** A section whose picture stays on screen while its text scrolls past. Browsers with scroll timelines run it in CSS alone. For the rest, this writes the scroll position to --p. */
export function ScrollScene({ children, className = "" }: { children: ReactNode; className?: string }) {
  const element = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (CSS.supports("animation-timeline: view()")) return;
    const node = element.current!;
    let frame = 0;
    const update = () => {
      frame = 0;
      const { top, height } = node.getBoundingClientRect();
      node.style.setProperty("--p", String(Math.min(1, Math.max(0, -top / (height - innerHeight)))));
    };
    const request = () => { frame ||= requestAnimationFrame(update); };
    update();
    addEventListener("scroll", request, { passive: true });
    addEventListener("resize", request);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("scroll", request);
      removeEventListener("resize", request);
    };
  }, []);

  return <div ref={element} className={`scroll-scene ${className}`}>{children}</div>;
}
