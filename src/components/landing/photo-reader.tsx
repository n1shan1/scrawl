"use client";

import Image from "next/image";
import { useState } from "react";

interface QuoteLine {
  item: string;
  quantity?: string;
  price?: string;
  note: string;
  missing?: boolean;
}

interface PhotoSample {
  id: string;
  label: string;
  src: string;
  alt: string;
  /** Where to look, in percent of the picture. */
  rings: [number, number][];
  seen: string;
  assumed: string;
  lines: QuoteLine[];
}

const SAMPLES: PhotoSample[] = [
  {
    id: "flashing",
    label: "Flashing",
    src: "/samples/flashing.jpg",
    alt: "Drawing of roof step flashing along a side wall with rust, one lifted piece and bare nail heads",
    rings: [[30, 58], [57, 54], [81, 48]],
    seen: "Rust along the metal by the wall, one piece lifted, and bare nail heads",
    assumed: "Water may be getting in behind the siding",
    lines: [
      {
        item: "Step flashing",
        quantity: "20 linear ft",
        price: "$370.00",
        note: "The 20 ft comes from your notes",
      },
      {
        item: "Reseal exposed nails and flashing",
        quantity: "1 job",
        price: "$225.00",
        note: "Only the photo shows this",
      },
    ],
  },
  {
    id: "shingles",
    label: "Shingles",
    src: "/samples/shingles.jpg",
    alt: "Drawing of two shingles side by side with cracks and broken lower edges",
    rings: [[42, 47], [61, 47]],
    seen: "Two shingles side by side with cracks and broken lower edges",
    assumed: "The wood under them may be damp",
    lines: [
      {
        item: "Replace damaged shingle",
        quantity: "2 each",
        price: "$76.00",
        note: "The 2 comes from your notes",
      },
    ],
  },
  {
    id: "slope",
    label: "Slope",
    src: "/samples/slope.jpg",
    alt: "Drawing of a steep roof slope meeting a side wall",
    rings: [[38, 46], [53, 34]],
    seen: "A steep slope that meets the side wall",
    assumed: "The other side may be just as steep",
    lines: [
      {
        item: "Steep roof charge",
        note: "Nobody can measure a roof from a photo",
        missing: true,
      },
    ],
  },
];

/** Interactive sample photo reader showing seen facts, assumptions and quote lines. */
export function PhotoReader() {
  const [selected, setSelected] = useState(0);
  const current = SAMPLES[selected];

  return (
    <div>
      <div className="grid items-start gap-6 lg:grid-cols-[1.15fr_1fr] lg:gap-10">
        <div>
          <div key={current.id} className="look bg-desk">
          <Image
            src={current.src}
            alt={current.alt}
            width={1200}
            height={900}
            sizes="(width >= 64rem) 38rem, 100vw"
            className="look-img aspect-[4/3] w-full object-cover"
          />
          <span aria-hidden="true" className="look-beam" />
          {current.rings.map(([x, y], i) => <span key={x} aria-hidden="true" className="look-ring" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${650 + i * 130}ms` }} />)}
          </div>
          <div role="group" aria-label="Sample roof photos" className="mt-3 grid grid-cols-3 gap-2 sm:gap-3">
            {SAMPLES.map((sample, i) => {
              const active = i === selected;
              return (
                <button
                  key={sample.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelected(i)}
                  className={
                    active
                      ? "flex min-h-11 flex-col gap-1.5 rounded-[4px] border-2 border-white bg-white p-1.5 text-left text-ink transition-[background-color,border-color,scale] duration-150 active:scale-[0.97] sm:p-2"
                      : "flex min-h-11 flex-col gap-1.5 rounded-[4px] border border-[#81949b] bg-desk p-1.5 text-left text-chalk transition-[background-color,border-color,scale] duration-150 hover:bg-desk-light active:scale-[0.97] sm:p-2"
                  }
                >
                  <Image
                    src={sample.src}
                    alt=""
                    width={1200}
                    height={900}
                    sizes="(width >= 64rem) 12rem, 33vw"
                    className="aspect-[4/3] w-full rounded-[2px] object-cover outline-1 -outline-offset-1 outline-black/10"
                  />
                  <span className="text-sm font-semibold sm:text-base">{sample.label}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-sm">The sample pictures are drawings, and these notes on them were written by hand.</p>
        </div>

        <div key={current.id} className="sheet photo-reveal p-5 sm:p-7">
          <div className="grid gap-3">
            <div className="rounded-[3px] border-2 border-ink bg-white p-4">
              <h3 className="text-base font-bold text-ink">Seen</h3>
              <p className="mt-1 text-base text-ink">{current.seen}</p>
            </div>
            <div className="rounded-[3px] border-2 border-dashed border-field bg-white p-4 italic">
              <h3 className="text-base font-semibold text-ink">Assumed, check on site</h3>
              <p className="mt-1 text-base text-muted">{current.assumed}</p>
            </div>
          </div>

          <div className="mt-5 border-t-2 border-ink pt-4">
            <h3 className="text-base font-bold text-ink">On the quote</h3>
            <ul className="mt-1">
              {current.lines.map((line) => (
                <li key={line.item} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 border-b border-rule py-3 last:border-b-0">
                  <span className="font-semibold text-ink">{line.item}</span>
                  <span className="text-right font-semibold text-ink">
                    {line.missing ? <span className="gap-mark text-sm">Needs a quantity</span> : line.price}
                  </span>
                  <span className="text-sm text-muted">{line.note}</span>
                  <span className="text-right text-sm text-muted">{line.quantity ?? ""}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      <p role="status" className="sr-only">Seen: {current.seen}. Assumed: {current.assumed}.</p>
    </div>
  );
}
