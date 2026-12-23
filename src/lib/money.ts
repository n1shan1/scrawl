// Money is whole cents. Quantities are whole hundredths, so 3.5 hours is 350.
// The database makes the same calculations and has the final say. A test compares the two.

export const lineTotal = (quantityHundredths: number, unitPriceCents: number) =>
  Math.round((quantityHundredths * unitPriceCents) / 100);

export function quoteTotals(lineTotals: number[], taxBp: number) {
  const subtotal = lineTotals.reduce((sum, cents) => sum + cents, 0);
  const tax = Math.round((subtotal * taxBp) / 10_000);
  return { subtotal, tax, total: subtotal + tax };
}

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
export const formatCents = (cents: number) => dollars.format(cents / 100);

/** 350 becomes "3.5". */
export const formatHundredths = (value: number) => String(value / 100);

/**
 * Reads a typed number into whole hundredths. "1,250.5" is 125050.
 * Returns null for anything unclear, including a third decimal place: it never rounds what someone typed.
 */
export function parseHundredths(text: string, max: number): number | null {
  const match = /^(\d+|\d{1,3}(?:,\d{3})+)?(?:\.(\d{0,2}))?$/.exec(text.trim());
  if (!match || !/\d/.test(text)) return null;
  const value = Number((match[1] ?? "0").replaceAll(",", "")) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return value <= max ? value : null;
}

export const MAX_QUANTITY = 9_999_999; // 99,999.99
export const MAX_PRICE = 10_000_000; // $100,000.00
export const MAX_TAX_BP = 2500; // 25%

export const parsePrice = (text: string) => parseHundredths(text.trim().replace(/^\$\s*/, ""), MAX_PRICE) || null;
export const parseQuantity = (text: string) => parseHundredths(text, MAX_QUANTITY) || null;
