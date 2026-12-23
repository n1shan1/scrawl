"use client";

import { useState } from "react";
import { formatCents, lineTotal } from "@/lib/money";

const STEEP_CENTS = 5500;
const LINES = [
  { item: "Step flashing", from: "replace flashing, about 20 ft", quantity: "20 linear ft", cents: lineTotal(2000, 1850) },
  { item: "Replace damaged shingle", from: "two damaged shingles", quantity: "2 each", cents: lineTotal(200, 3800) },
];

/** The main idea to play with: notes become priced lines, and what they leave out becomes a question. */
export function NotesToQuote() {
  const [squares, setSquares] = useState<number | null>(null);
  const steep = squares === null ? null : lineTotal(squares * 100, STEEP_CENTS);
  const total = LINES.reduce((sum, l) => sum + l.cents, steep ?? 0);
  return (
    <div>
      <figure className="drop-note rounded-t-md bg-desk-light px-5 pt-4 pb-5 sm:px-8">
        <figcaption className="text-sm">Your notes</figcaption>
        <p className="mt-1 text-xl leading-snug text-white">replace flashing, about 20 ft, two damaged shingles, steep roof</p>
      </figure>
      <div className="fold sheet rounded-t-none px-5 py-5 sm:px-8 sm:py-7">
        <h2 className="text-lg font-bold">Your draft</h2>
        <ul className="mt-2">
          {LINES.map((l, i) => (
            <li key={l.item} style={{ animationDelay: `${1000 + i * 300}ms` }} className="written grid grid-cols-[1fr_auto] gap-x-6 border-b border-rule py-3">
              <span className="font-semibold">{l.item}</span><span className="text-right">{formatCents(l.cents)}</span>
              <span className="text-sm text-muted">From “{l.from}”</span><span className="text-right text-sm text-muted">{l.quantity}</span>
            </li>
          ))}
          <li style={{ animationDelay: "1600ms" }} className="written border-b border-rule py-3">
            <div className="grid grid-cols-[1fr_auto] gap-x-6">
              <span className="font-semibold">Steep roof charge</span>
              <span className="text-right">{steep === null ? <span className="gap-mark">Needs a quantity</span> : formatCents(steep)}</span>
              <span className="text-sm text-muted">From “steep roof”</span>
              <span className="text-right text-sm text-muted">{squares && `${squares} ${squares === 1 ? "square" : "squares"}`}</span>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <p id="how-steep">How many squares are steep?</p>
              <div role="group" aria-labelledby="how-steep" className="flex gap-2">
                {[1, 2, 3].map((n) => (
                  <button key={n} type="button" aria-label={`${n} ${n === 1 ? "square" : "squares"}`} aria-pressed={squares === n} onClick={() => setSquares(n)}
                    className="button on-sheet min-w-12 aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white aria-pressed:hover:bg-ink">{n}</button>
                ))}
              </div>
            </div>
          </li>
        </ul>
        <div role="status" className="mt-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <p className="font-semibold">{squares ? "Ready for you to approve" : "One question left before you can approve"}</p>
          <p className="text-xl font-bold">{squares ? "Total" : "Total so far"} {formatCents(total)}</p>
        </div>
      </div>
    </div>
  );
}
