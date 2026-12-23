import Image from "next/image";
import { ScrollScene } from "./scroll-scene";

const ROWS = [
  { item: "Step flashing", from: "about 20 ft", quantity: "20 linear ft", price: "$370.00" },
  { item: "Replace damaged shingle", from: "two damaged shingles", quantity: "2 each", price: "$76.00" },
  { item: "Repair crew, two people", from: "2 hours", quantity: "2 hours", price: "$330.00" },
];
const CHIPS = ["about 20 ft", "two damaged shingles", "2 hours", "steep roof"];

/** Turns a digit from one number to the next, like a mileage counter. */
const Reel = ({ digits }: { digits: string }) => (
  <span className="reel"><span className="reel-strip scrub" style={{ "--to": `${(-100 * (digits.length - 1)) / digits.length}%` } as React.CSSProperties}>{[...digits].map((d) => <span key={d}>{d}</span>)}</span></span>
);

/** One job, from the roof to the PDF. The picture is for the eyes only: the steps beside it say the same in text. */
export function JobScene({ steps }: { steps: readonly (readonly [string, string])[] }) {
  return (
    <ScrollScene className="job">
      <div className="scene-stage" aria-hidden="true" inert>
        <div className="scene-set">
          <div className="scene-actors">
            <div className="job-photo scrub">
              <Image src="/samples/flashing.jpg" alt="" width={1200} height={900} sizes="(width >= 64rem) 34rem, 75vw" />
              <span className="job-beam scrub" />
              {[["Rust", 30, 58], ["Lifted piece", 57, 54], ["Bare nails", 81, 48]].map(([label, x, y], i) => (
                <span key={label} className={`job-ring job-ring-${i} scrub`} style={{ left: `${x}%`, top: `${y}%` }}><b>{label}</b></span>
              ))}
            </div>
            <div className="job-note scrub">
              <p>replace flashing, <mark>about 20 ft</mark>, <mark>two damaged shingles</mark>, <mark>2 hours</mark>, <mark>steep roof</mark></p>
            </div>
            <div className="job-sheet scrub">
              <p className="job-head"><b>Harrow &amp; Pike Roofing</b><span>Quote 1015</span></p>
              {ROWS.map((r, i) => (
                <p key={r.item} className={`job-row job-row-${i} scrub`}><b>{r.item}</b><span>{r.price}</span><i>From “{r.from}”</i><i>{r.quantity}</i></p>
              ))}
              <p className="job-row job-row-3 scrub">
                <b>Steep roof charge</b>
                <span className="job-answer"><span className="job-gap scrub">How many squares?</span><span className="job-filled scrub">$55.00</span></span>
                <i>From “steep roof”</i><i className="job-filled scrub">1 square</i>
              </p>
              <p className="job-total"><b>Total</b><span>$<Reel digits="78" /><Reel digits="7890123" /><Reel digits="678901" />.00</span></p>
              <span className="job-stamp scrub">Approved</span>
            </div>
            {CHIPS.map((c, i) => <span key={c} className={`job-chip job-chip-${i} scrub`}>{c}</span>)}
            <div className="job-file scrub"><span>quote-1015.pdf</span><span className="job-load"><span className="scrub" /></span></div>
          </div>
        </div>
      </div>
      <ol className="scene-beats">
        {steps.map(([step, detail], i) => (
          <li key={step}>
            <div>
              <span aria-hidden="true" className="text-6xl leading-none font-bold text-white sm:text-8xl">{i + 1}</span>
              <h3 className="mt-3 text-3xl leading-tight font-bold text-white sm:text-5xl">{step}</h3>
              <p className="mt-3 max-w-[30ch] text-lg sm:text-2xl">{detail}</p>
            </div>
          </li>
        ))}
      </ol>
    </ScrollScene>
  );
}
