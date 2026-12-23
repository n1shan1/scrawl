"use client";

import { useEffect, useRef, type ReactNode } from "react";

const canMove = () => matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)").matches;

/** Leans its content a few degrees toward the mouse. Touch screens and reduced motion leave it still. */
export function Tilt({ children, className = "", most = 5 }: { children: ReactNode; className?: string; most?: number }) {
  const inner = useRef<HTMLDivElement>(null);
  return (
    <div
      className={`tilt ${className}`}
      onPointerMove={(e) => {
        if (!canMove()) return;
        const box = e.currentTarget.getBoundingClientRect();
        const x = (e.clientX - box.left) / box.width - 0.5;
        const y = (e.clientY - box.top) / box.height - 0.5;
        inner.current!.style.transform = `rotateX(${(-y * most).toFixed(2)}deg) rotateY(${(x * most).toFixed(2)}deg)`;
      }}
      onPointerLeave={() => { inner.current!.style.transform = ""; }}
    >
      <div ref={inner}>{children}</div>
    </div>
  );
}

/** A pool of lamplight that follows the mouse across the section it is in. */
export function Lamp() {
  const light = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = light.current!;
    const section = node.parentElement!;
    const move = (e: PointerEvent) => {
      if (!canMove()) return;
      const box = section.getBoundingClientRect();
      node.style.transform = `translate(${Math.round(e.clientX - box.left)}px, ${Math.round(e.clientY - box.top)}px)`;
    };
    section.addEventListener("pointermove", move, { passive: true });
    return () => section.removeEventListener("pointermove", move);
  }, []);
  return <div ref={light} aria-hidden="true" className="lamp" />;
}
