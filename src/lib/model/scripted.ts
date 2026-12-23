import { createHash } from "node:crypto";
import { numbersIn, type DraftItem } from "../draft";
import type { ModelProvider } from "./types";

// A free, predictable stand-in for tests and for running the app without an AI key.
// It matches words between the notes and the price list. It does not understand language.

/** Notes on the sample photos in public/samples, written by hand. This provider can't look at pictures. */
const SAMPLES: Record<string, { seen: string; assumed: string | null; shows: string; adds?: string }> = {
  "0e25aedf976cf15ad4c4db174e21bacbdc510ddcec0789c9fc10cbb0f18dbc96": { // flashing.jpg
    seen: "Rust along the metal by the wall, one piece lifted, and bare nail heads", assumed: "Water may be getting in behind the siding",
    shows: "Step flashing", adds: "Reseal exposed nails and flashing",
  },
  "88b3d4063a7f82bb87cd0e25b7d1f40ac96191f6baa3a0d9ebd2365cb0d78efd": { // shingles.jpg
    seen: "Two shingles side by side with cracks and broken lower edges", assumed: "The wood under them may be damp", shows: "Replace damaged shingle",
  },
  "944214cf60eefbd8381c802795c26d71eda79ffedfaf6153524935fb08c23ece": { // slope.jpg
    seen: "A steep slope that meets the side wall", assumed: "The other side may be just as steep", shows: "Steep roof charge",
  },
};

const IGNORED = new Set(["replace", "roof", "about", "with", "and", "the", "for", "new", "installed", "from", "need", "needs", "some"]);
const words = (text: string) =>
  new Set(text.toLowerCase().split(/[^a-z]+/).map((w) => w.replace(/s$/, "")).filter((w) => w.length > 3 && !IGNORED.has(w)));

function best(text: string, items: DraftItem[]) {
  const wanted = words(text);
  const scored = items.map((item) => ({ item, score: [...words(item.name)].filter((w) => wanted.has(w)).length }));
  const top = Math.max(0, ...scored.map((s) => s.score));
  return top ? scored.filter((s) => s.score === top).map((s) => s.item) : [];
}

export const scriptedProvider: ModelProvider = {
  async draft({ notes, items, photos }) {
    const known = photos.flatMap(({ number, jpeg }) => {
      const sample = SAMPLES[createHash("sha256").update(jpeg).digest("hex")];
      return sample ? [{ ...sample, ref: `F${number}`, photo: number }] : [];
    });
    // One part per phrase. A phrase that is only a measurement belongs to the one before it.
    const parts: string[] = [];
    for (const [part] of notes.matchAll(/[^,;.\n]+(?:\.\d+[^,;.\n]*)?[,;.\n]*/g)) {
      const onlyMeasure = numbersIn(part).length > 0 && !words(part).size;
      if (onlyMeasure && parts.length) parts[parts.length - 1] += part;
      else parts.push(part);
    }
    const questions: string[] = [];
    const lines = parts.map((part) => part.trim().replace(/[,;.]+$/, "")).filter((part) => words(part).size).map((source) => {
      const matches = best(source, items);
      const item = matches[0];
      if (matches.length > 1) questions.push(`"${source}" could be ${matches.slice(0, 3).map((m) => m.name).join(", or ")}. Is ${item.name} right?`);
      const unit = item?.unit ?? "each";
      const quantity = numbersIn(source).find((n) => n.unit === null || n.unit === unit)?.value ?? (unit === "job" ? 1 : null);
      if (item && quantity === null) questions.push(`${item.name}: how much is it?`);
      if (quantity !== null && /\b(about|around|roughly|approx)/i.test(source)) questions.push(`${item?.name ?? source}: is ${quantity} exact?`);
      return { source, reason: item ? "Shares words with this item." : "No item shares its words.", item: item?.ref ?? null, description: item?.name ?? source, quantity, unit, finding: known.find((k) => k.shows === item?.name)?.ref ?? null };
    });
    for (const { ref, adds } of known) {
      const item = items.find((i) => i.name === adds);
      if (!item) continue;
      lines.push({ source: "", reason: "Only the photo shows this work.", item: item.ref, description: item.name, quantity: item.unit === "job" ? 1 : null, unit: item.unit, finding: ref });
      if (item.unit !== "job") questions.push(`${item.name}: how much is it?`);
    }
    return { output: { findings: known.map(({ ref, photo, seen, assumed }) => ({ ref, photo, seen, assumed })), lines, questions: questions.slice(0, 6), scope: "", assumptions: "" }, costMicros: 0 };
  },
};
