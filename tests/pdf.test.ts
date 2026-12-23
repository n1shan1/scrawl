import { extractText } from "unpdf";
import { expect, it } from "vitest";
import { quotePdf } from "@/lib/pdf";
import type { Quote } from "@/lib/store";

const line = (n: number) => ({
  id: String(n), priceItemId: String(n), description: `Item number ${n}`, note: n % 2 ? "" : `Note ${n}`, unit: "linear ft" as const,
  quantityHundredths: 350, unitPriceCents: 1850, totalCents: 6475, source: "private source", reason: "private reason", photoId: null, seen: "private photo note",
});
const quote: Quote = {
  id: "q", number: 1015, approved: true, version: 2, approvedAt: "2026-12-24T02:00:00Z", createdAt: "2026-12-23T15:00:00Z",
  customerName: "Zoë Łukasz", phone: "+1 614-555-0192", email: "zoe@example.com", address: "74 Ridgecrest Dr", service: "Flashing repair",
  scope: "Replace the flashing.", assumptions: "The siding can be lifted.", validUntil: "2027-01-22", taxBp: 750, notes: "private notes", questions: [], photos: [],
  subtotalCents: 6475, taxCents: 486, totalCents: 6961, lines: [line(1)], activity: [],
};
const pages = async (q: Quote) => (await extractText(new Uint8Array(await quotePdf(q)))).text.map((t) => t.replace(/\s+/g, " "));

it("shows the customer, lines, totals and dates", async () => {
  const [text, ...rest] = await pages(quote);
  expect(rest).toEqual([]);
  expect(text).not.toContain("private"); // Notes and sources are for the owner only.
  for (const part of ["Harrow & Pike Roofing", "Quote 1015", "Zoë Łukasz", "Flashing repair", "Item number 1", "3.5 linear ft", "$18.50", "$64.75", "Tax (7.5%)", "$4.86", "$69.61",
    "Date: Dec 23, 2026", "Valid until: Jan 22, 2027", "The siding can be lifted.", "Concept project"]) expect(text).toContain(part);
});

it("keeps every line and the total when it runs over several pages", async () => {
  const all = await pages({ ...quote, lines: Array.from({ length: 60 }, (_, i) => line(i + 1)), scope: "A long scope of work. ".repeat(90), assumptions: "One\nTwo\n".repeat(150) });
  const text = all.join(" ");
  for (let n = 1; n <= 60; n++) expect(text).toMatch(new RegExp(`Item number ${n} `));
  expect(text.match(/A long scope of work\./g)).toHaveLength(90);
  expect(text.match(/Two/g)).toHaveLength(150);
  expect(text).toContain("$69.61");
  all.forEach((page, i) => expect(page).toContain(`page ${i + 1} of ${all.length}`));
});

it("refuses a draft", () => expect(() => quotePdf({ ...quote, approved: false })).toThrow());
