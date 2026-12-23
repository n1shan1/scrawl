import { z } from "zod";
import { formatHundredths, MAX_QUANTITY } from "./money";
import { MAX_QUESTIONS, UNITS, type PriceItem } from "./quote";

// Turns a model's answer into lines the owner can check. Nothing in the answer is trusted:
// every item must be on the price list, and every quantity must be written in the notes.
// Photos can show that work is needed. They can never say how much, and a guess about one supports nothing.

export type Unit = PriceItem["unit"];
/** What the model sees. No prices, so it can't quote one. */
export interface DraftItem { ref: string; id: string; name: string; unit: Unit; category: string }

export interface DraftLine { priceItemId: string | null; description: string; unit: Unit; quantityHundredths: number | null; source: string; reason: string; photoId: string | null; seen: string }
/** What one photo shows, kept apart from what the draft guessed from it. */
export interface PhotoNotes { id: string; seen: string[]; assumed: string[] }
export interface Draft { lines: DraftLine[]; questions: string[]; scope: string; assumptions: string; leftOut: string[]; photos: PhotoNotes[] }

const MAX_DRAFT_LINES = 30;
const MAX_FINDINGS = 12;

/** The shape providers must return. Sent to the model, and checked again here. */
export const draftSchema = {
  type: "object",
  additionalProperties: false,
  required: ["findings", "lines", "questions", "scope", "assumptions"],
  properties: {
    findings: {
      type: "array",
      description: "What the photos show. Empty if there are no photos.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["ref", "photo", "seen", "assumed"],
        properties: {
          ref: { type: "string", description: "F1, F2 and so on." },
          photo: { type: "integer", description: "The photo's number." },
          seen: { type: "string", description: "One thing anyone looking at the photo can see." },
          assumed: { anyOf: [{ type: "string" }, { type: "null" }], description: "What it might mean but the photo doesn't show. Null if nothing." },
        },
      },
    },
    lines: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["source", "finding", "reason", "item", "description", "quantity", "unit"],
        properties: {
          source: { type: "string", description: "The words in the notes that support this line, copied exactly. Empty if only a photo supports it." },
          finding: { anyOf: [{ type: "string" }, { type: "null" }], description: "The ref of the finding that supports this line, such as F1. Null if none does." },
          reason: { type: "string", description: "Why this item fits, in one short sentence." },
          item: { anyOf: [{ type: "string" }, { type: "null" }], description: "The ref of the matching price-list item, such as P4. Null if none matches." },
          description: { type: "string", description: "The item's name, or a short name for the work if nothing matches." },
          quantity: { anyOf: [{ type: "number" }, { type: "null" }], description: "The quantity written in the source. Null if it isn't there." },
          unit: { type: "string", enum: [...UNITS] },
        },
      },
    },
    questions: { type: "array", items: { type: "string" } },
    scope: { type: "string" },
    assumptions: { type: "string" },
  },
};

const answer = z.object({ findings: z.array(z.unknown()).default([]), lines: z.array(z.unknown()), questions: z.array(z.string()), scope: z.string(), assumptions: z.string() });
const answerFinding = z.object({ ref: z.string(), photo: z.number(), seen: z.string(), assumed: z.string().nullable() });
const answerLine = z.object({
  source: z.string(), finding: z.string().nullable().default(null), reason: z.string(), item: z.string().nullable(), description: z.string(), quantity: z.number().nullable(), unit: z.enum(UNITS),
});

export class BadDraft extends Error {}

const WORDS: Record<string, number> = Object.fromEntries(
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty"
    .split(" ").map((word, value) => [word, value]),
);
Object.assign(WORDS, { thirty: 30, forty: 40, fifty: 50, dozen: 12 });

// Longest first, so "sq ft" is not read as something else.
const UNIT_WORDS: [RegExp, Unit | "other"][] = [
  [/^(?:sq\.?|square)[\s-]*(?:ft|feet|foot)\b/, "sq ft"],
  [/^(?:(?:linear|lineal|lin\.?|running)[\s-]*(?:ft|feet|foot)|lf|ft|feet|foot|')(?![a-z])/, "linear ft"],
  [/^squares?\b/, "square"],
  [/^sheets?\b/, "sheet"],
  [/^(?:hours?|hrs?)\b/, "hour"],
  [/^days?\b/, "day"],
  [/^(?:yards?|yds?|inch(?:es)?|in\.|"|mm|cm|years?|yrs?|months?|weeks?|percent|%|x\s*\d|(?:st|nd|rd|th)\b|degrees?|dollars?)/, "other"],
];

/** Every number written in the text, in digits or words, with the unit straight after it if there is one. */
export function numbersIn(text: string): { value: number; unit: Unit | "other" | null }[] {
  const clean = text.toLowerCase().replaceAll("’", "'").replaceAll("”", '"');
  const pattern = /(\$\s*)?(?:(\d+)[\s-]+(\d+)\/(\d+)|(\d+)\/(\d+)|(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|\.\d+)|\b([a-z]+)\b)/g;
  const found: { value: number; unit: Unit | "other" | null }[] = [];
  for (const m of clean.matchAll(pattern)) {
    const [, dollar, whole, top, bottom, , , digits, word] = m;
    let value: number | undefined;
    if (whole) value = Number(whole) + Number(top) / Number(bottom);
    else if (digits) value = Number(digits.replaceAll(",", ""));
    else if (word && Object.hasOwn(WORDS, word)) value = WORDS[word];
    if (value === undefined || !Number.isFinite(value)) continue; // A bare fraction such as an 8/12 pitch is not a quantity.
    const after = clean.slice(m.index + m[0].length).replace(/^[\s-]+/, "");
    found.push({ value, unit: dollar ? "other" : UNIT_WORDS.find(([test]) => test.test(after))?.[1] ?? null });
  }
  return found;
}

const plain = (text: string) => text.toLowerCase().replaceAll("’", "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();
const short = (text: string, max: number) => {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`;
};

/** Is this quantity written in the source, with a unit that agrees? */
function isWritten(quantity: number, unit: Unit, source: string) {
  if (numbersIn(source).some((n) => n.value === quantity && (n.unit === null || n.unit === unit))) return true;
  // "Replace the pipe boot" means one, and a job is always one.
  return quantity === 1 && (unit === "job" || (unit === "each" && /\b(a|an|the|single)\b/i.test(source) && !numbersIn(source).length));
}

/** Lengths, prices and roof pitches. A photo can't show them, whatever the notes say. Counts such as "two shingles" are fine to describe. */
const measures = (text: string) => numbersIn(text).some((n) => n.unit !== null) || /\d\s*(?:\/|:|in)\s*\d/i.test(text);
/** Words that turn a description into a guess. */
const GUESS = /\b(?:probabl[ey]|likely|maybe|perhaps|possibl[ey]|presumably|may|might|could|must|suggest(?:s|ing)?|indicat(?:es?|ing)|implie?s|appears?|seems?|because|caused|due to|assum\w+)\b/i;

/** Throws BadDraft if the answer as a whole is unusable. Bad lines are fixed or left out one at a time. */
export function checkDraft(output: unknown, notes: string, items: DraftItem[], photos: { id: string; number: number }[] = []): Draft {
  const parsed = answer.safeParse(output);
  if (!parsed.success) throw new BadDraft(`The answer has the wrong shape: ${parsed.error.issues[0].path.join(".")}`);
  const byRef = new Map(items.map((i) => [i.ref, i]));
  const allNotes = plain(notes);
  const lines: DraftLine[] = [];
  const checks: string[] = []; // Questions raised by these rules, not by the model.
  const leftOut: string[] = [];
  const repeats = new Set<string>();

  // Photos first, because lines can rest on them.
  const found = new Map(photos.map((p) => [p.number, { id: p.id, seen: [] as string[], assumed: [] as string[] }]));
  const findings = new Map<string, { photo: number; id: string; seen: string | null }>();
  for (const raw of parsed.data.findings.slice(0, MAX_FINDINGS)) {
    const result = answerFinding.safeParse(raw);
    const notesFor = result.success ? found.get(result.data.photo) : undefined;
    if (!result.success || !notesFor) {
      leftOut.push("One note was about a photo that isn't here.");
      continue;
    }
    const { ref, photo } = result.data;
    const [seen, assumed] = [result.data.seen, result.data.assumed ?? ""].map((text) => {
      if (!measures(text)) return short(text, 200);
      const told = `Photo ${photo}: a note gave a measurement. Photos can't show one, so measure it on site.`;
      if (!leftOut.includes(told)) leftOut.push(told);
      return "";
    });
    const guess = GUESS.test(seen);
    if (seen) (guess ? notesFor.assumed : notesFor.seen).push(seen);
    if (assumed) notesFor.assumed.push(assumed);
    if (!findings.has(ref)) findings.set(ref, { photo, id: notesFor.id, seen: seen && !guess ? seen : null });
  }

  for (const raw of parsed.data.lines) {
    const result = answerLine.safeParse(raw);
    if (!result.success) {
      leftOut.push("One line was incomplete.");
      continue;
    }
    const line = result.data;
    const item = line.item === null ? undefined : byRef.get(line.item);
    const name = item?.name ?? short(line.description, 120);
    const source = plain(line.source);
    if (!name) {
      leftOut.push("One line had no description.");
      continue;
    }
    const written = source.length >= 3 && allNotes.includes(source);
    const finding = line.finding === null ? undefined : findings.get(line.finding);
    if (!written && !finding?.seen) {
      leftOut.push(finding ? `${name}: it rests on a guess about photo ${finding.photo}, not on something you can see there.`
        : `${name}: ${photos.length ? "neither your notes nor your photos show it" : "your notes don't mention it"}.`);
      continue;
    }
    const key = `${item?.id ?? plain(name)}|${written ? source : finding!.photo}`;
    if (repeats.has(key)) continue;
    repeats.add(key);
    if (lines.length === MAX_DRAFT_LINES) {
      leftOut.push(`${name}: a draft can have ${MAX_DRAFT_LINES} lines at most.`);
      continue;
    }

    const unit = item?.unit ?? line.unit;
    let quantityHundredths: number | null = null;
    if (line.quantity !== null) {
      const hundredths = Math.round(line.quantity * 100);
      const usable = hundredths >= 1 && hundredths <= MAX_QUANTITY && Math.abs(line.quantity * 100 - hundredths) < 1e-6;
      if (usable && line.unit === unit && isWritten(line.quantity, unit, written ? line.source : "")) quantityHundredths = hundredths;
      else if (usable && line.unit !== unit) checks.push(`${name} is priced per ${unit}, but the draft counted in ${line.unit}. How much is it?`);
      else if (usable && !written) checks.push(`${name}: how much is it? Photo ${finding!.photo} shows the work, but the app doesn't take quantities from photos.`);
      else if (usable) checks.push(`${name}: the draft said ${formatHundredths(hundredths)} ${unit}, but your notes don't. How much is it?`);
      else checks.push(`${name}: how much is it? The draft's quantity couldn't be used.`);
    }
    if (line.item !== null && !item) checks.push(`${name}: the draft chose an item that isn't on your price list. What should it cost?`);
    lines.push({
      priceItemId: item?.id ?? null, description: name, unit, quantityHundredths,
      source: written ? short(line.source, 300) : "", reason: short(line.reason, 200),
      photoId: finding?.seen ? finding.id : null, seen: finding?.seen ?? "",
    });
  }

  // A number in the wording that isn't in the notes is a made-up measurement or price.
  const known = new Set(numbersIn(notes).map((n) => n.value));
  const wording = (label: string, text: string) => {
    if (numbersIn(text).every((n) => known.has(n.value) || n.value === 1)) return text.trim().slice(0, 2000);
    leftOut.push(`${label}: it included a number that isn't in your notes.`);
    return "";
  };
  const questions = [...checks, ...parsed.data.questions.map((q) => short(q, 200))].map((q) => short(q, 300)).filter(Boolean);
  return {
    lines, questions: [...new Set(questions)].slice(0, MAX_QUESTIONS),
    scope: wording("Scope of work", parsed.data.scope), assumptions: wording("Assumptions", parsed.data.assumptions), leftOut,
    photos: [...found.values()],
  };
}
