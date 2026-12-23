import { z } from "zod";
import { MAX_PHOTOS } from "./photo-limits";
import { formatHundredths, MAX_PRICE, MAX_QUANTITY, MAX_TAX_BP } from "./money";

export const UNITS = ["each", "linear ft", "sq ft", "square", "sheet", "hour", "day", "job"] as const;
export const MAX_LINES = 60;
export const MAX_NOTES = 4000;
export const MAX_QUESTIONS = 12;

/** The unit to show beside a quantity: "1 hour", "3.5 hours", "20 linear ft". */
export const unitFor = (unit: string, quantityHundredths: number | null) =>
  quantityHundredths !== 100 && ["square", "sheet", "hour", "day", "job"].includes(unit) ? `${unit}s` : unit;
export const formatQuantity = (quantityHundredths: number, unit: string) => `${formatHundredths(quantityHundredths)} ${unitFor(unit, quantityHundredths)}`;

const text = (max: number) => z.string().trim().max(max, `Use ${max} characters or fewer.`);

export const priceItemInput = z.object({
  category: text(40).min(1, "Choose a category."),
  name: text(120).min(1, "Enter a name."),
  unit: z.enum(UNITS),
  unitPriceCents: z.number().int().min(1).max(MAX_PRICE),
});
export type PriceItemInput = z.infer<typeof priceItemInput>;

export interface PriceItem extends PriceItemInput {
  id: string;
  active: boolean;
}

export const lineInput = z.object({
  priceItemId: z.uuid().nullable(),
  description: text(120),
  note: text(200),
  unit: z.enum(UNITS),
  quantityHundredths: z.number().int().min(1).max(MAX_QUANTITY).nullable(),
  /** The words in the notes this line came from, and why. Empty for lines added by hand. */
  source: text(300),
  reason: text(200),
  /** The photo that supports this line, and what it shows. */
  photoId: z.uuid().nullable(),
  seen: text(200),
}).refine((line) => line.priceItemId || line.description, { path: ["description"], error: "Describe this line, or remove it." });

export const quoteInput = z.object({
  customerName: text(120),
  phone: text(40),
  email: z.union([z.literal(""), z.email("Enter a full email address, or leave it empty.").max(200)]),
  address: text(300),
  service: text(120),
  scope: text(2000),
  assumptions: text(2000),
  validUntil: z.iso.date("Choose a date."),
  notes: text(MAX_NOTES),
  questions: z.array(text(300).min(1)).max(MAX_QUESTIONS),
  photos: z.array(z.object({ id: z.uuid(), seen: z.array(text(200).min(1)).max(12), assumed: z.array(text(200).min(1)).max(12) })).max(MAX_PHOTOS),
  taxBp: z.number().int().min(0).max(MAX_TAX_BP),
  lines: z.array(lineInput).max(MAX_LINES, `A quote can have ${MAX_LINES} lines at most.`),
});
export type QuoteInput = z.infer<typeof quoteInput>;

/** What stops a quote being approved. The database refuses the same things. */
export function blockers(quote: {
  customerName: string;
  validUntil: string;
  questions: string[];
  lines: { unitPriceCents: number | null; quantityHundredths: number | null }[];
}, today: string): string[] {
  const count = (n: number, one: string, many: string) => (n ? [n === 1 ? one : `${n} ${many}`] : []);
  return [
    ...(quote.customerName.trim() ? [] : ["Add the customer's name"]),
    ...(quote.lines.length ? [] : ["Add at least one line"]),
    ...count(quote.lines.filter((l) => l.unitPriceCents === null).length, "1 line needs a price", "lines need a price"),
    ...count(quote.lines.filter((l) => l.quantityHundredths === null).length, "1 line needs a quantity", "lines need a quantity"),
    ...count(quote.questions.length, "1 question to answer", "questions to answer"),
    ...(quote.validUntil >= today ? [] : ["Choose a valid-until date that hasn't passed"]),
  ];
}
