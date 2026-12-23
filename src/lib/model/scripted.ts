import { numbersIn, type DraftItem } from "../draft";
import type { ModelProvider } from "./types";

// A free, predictable stand-in for tests and for running the app without an AI key.
// It matches words between the notes and the price list. It does not understand language.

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
  async draft({ notes, items }) {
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
      return { source, reason: item ? "Shares words with this item." : "No item shares its words.", item: item?.ref ?? null, description: item?.name ?? source, quantity, unit };
    });
    return { output: { lines, questions: questions.slice(0, 6), scope: "", assumptions: "" }, costMicros: 0 };
  },
};
