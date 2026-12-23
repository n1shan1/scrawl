import { describe, expect, it } from "vitest";
import { formatCents, formatHundredths, lineTotal, parsePrice, parseQuantity, quoteTotals } from "@/lib/money";
import { blockers, formatQuantity, quoteInput } from "@/lib/quote";

describe("totals", () => {
  it("multiplies whole and part quantities", () => {
    expect(lineTotal(2000, 1850)).toBe(37000); // 20 ft at $18.50
    expect(lineTotal(350, 16500)).toBe(57750); // 3.5 hours at $165.00
  });
  it("rounds half a cent up", () => {
    expect(lineTotal(50, 325)).toBe(163); // 162.5
    expect(lineTotal(33, 325)).toBe(107); // 107.25
    expect(lineTotal(115, 100)).toBe(115); // 1.15 is not exact in floating point.
  });
  it("adds lines, then tax on the subtotal", () => {
    expect(quoteTotals([37000, 7600], 750)).toEqual({ subtotal: 44600, tax: 3345, total: 47945 });
    expect(quoteTotals([0.1, 0.2].map((d) => d * 100), 0).total).toBe(30);
    expect(quoteTotals([], 750)).toEqual({ subtotal: 0, tax: 0, total: 0 });
  });
  it("stays exact at the largest quote allowed", () => {
    const line = lineTotal(9_999_999, 10_000_000);
    expect(line).toBe(999_999_900_000);
    expect(Number.isSafeInteger(quoteTotals(Array(60).fill(line), 2500).subtotal * 2500)).toBe(false); // Why the database decides.
  });
});

describe("typed numbers", () => {
  it.each([["20", 2000], ["3.5", 350], [".25", 25], ["1,250.50", 125050], [" 7. ", 700]])("reads %j", (text, value) => expect(parseQuantity(text)).toBe(value));
  it.each(["", ".", "0", "-3", "1.234", "1,25", "12abc", "1e3", "100000", "٣"])("refuses %j", (text) => expect(parseQuantity(text)).toBeNull());
  it("reads prices with a dollar sign", () => {
    expect(parsePrice("$1,250")).toBe(125000);
    expect(parsePrice("18.5")).toBe(1850);
    expect(parsePrice("0")).toBeNull();
    expect(parsePrice("100,000.01")).toBeNull();
  });
  it("shows them again", () => {
    expect(formatCents(1240000)).toBe("$12,400.00");
    expect(formatHundredths(350)).toBe("3.5");
    expect([formatQuantity(100, "hour"), formatQuantity(350, "hour"), formatQuantity(2000, "linear ft")]).toEqual(["1 hour", "3.5 hours", "20 linear ft"]);
  });
});

describe("approval checks", () => {
  const line = { unitPriceCents: 100, quantityHundredths: 100 };
  const ready = { customerName: "Ann", validUntil: "2026-12-23", questions: [] as string[], lines: [line] };
  it("passes a complete quote, up to and including its last valid day", () => expect(blockers(ready, "2026-12-23")).toEqual([]));
  it("names every gap", () => {
    expect(blockers({ customerName: " ", validUntil: "2026-12-22", questions: ["How long?"], lines: [{ unitPriceCents: null, quantityHundredths: null }, { ...line, quantityHundredths: null }] }, "2026-12-23"))
      .toEqual(["Add the customer's name", "1 line needs a price", "2 lines need a quantity", "1 question to answer", "Choose a valid-until date that hasn't passed"]);
    expect(blockers({ ...ready, lines: [] }, "2026-12-23")).toEqual(["Add at least one line"]);
  });
  it("refuses a custom line with no description", () => {
    const quote = { customerName: "", phone: "", email: "", address: "", service: "", scope: "", assumptions: "", validUntil: "2026-12-23", taxBp: 0, notes: "", questions: [], photos: [] };
    const custom = { priceItemId: null, description: " ", note: "", unit: "each", quantityHundredths: null, source: "", reason: "", photoId: null, seen: "" };
    expect(quoteInput.safeParse({ ...quote, lines: [custom] }).success).toBe(false);
    expect(quoteInput.safeParse({ ...quote, lines: [{ ...custom, description: "Skylight kit" }] }).success).toBe(true);
  });
});
