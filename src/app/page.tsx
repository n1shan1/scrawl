import { QuoteSheet } from "@/components/quote-sheet";
import { StartDemo } from "@/components/start-demo";
import { businessToday } from "@/lib/company";
import { lineTotal, quoteTotals } from "@/lib/money";

const LINES = [
  ["Step flashing", "Side wall", "linear ft", 2000, 1850],
  ["Replace damaged shingle", "", "each", 200, 3800],
  ["Steep roof charge", "Working area only", "square", 100, 5500],
  ["Repair crew, two people", "", "hour", 200, 16500],
] as const;

export default async function Home({ searchParams }: { searchParams: Promise<{ ended?: string }> }) {
  const { ended } = await searchParams;
  const lines = LINES.map(([description, note, unit, quantityHundredths, unitPriceCents]) => ({
    id: description, priceItemId: description, description, note, unit, quantityHundredths, unitPriceCents,
    totalCents: lineTotal(quantityHundredths, unitPriceCents),
  }));
  const { subtotal, tax, total } = quoteTotals(lines.map((l) => l.totalCents), 0);
  const validUntil = new Date(Date.parse(businessToday()) + 30 * 86_400_000).toISOString().slice(0, 10);
  return (
    <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[5fr_6fr] lg:gap-14 lg:py-16">
      <div>
        {ended && <p role="status" className="mb-6 w-fit gap-mark">Your demo has ended. Start a new one below.</p>}
        <h1 className="text-4xl leading-[1.05] font-bold text-white sm:text-6xl">Write tonight&rsquo;s quotes from your own price list.</h1>
        <p className="mt-5 max-w-[46ch] text-lg">
          Pick the items, type the quantities, and the totals are worked out for you. Anything still missing is marked, and a quote can&rsquo;t be approved until it&rsquo;s complete.
        </p>
        <div className="mt-8"><StartDemo /></div>
        <p className="mt-4 text-sm">No sign-up. You get a private copy with 25 priced items and 15 quotes.</p>
      </div>
      <QuoteSheet as="h2" quote={{
        number: 1015, customerName: "Carol Dempsey", address: "74 Ridgecrest Dr, Columbus, OH", phone: "", email: "",
        service: "Flashing and shingle repair", scope: "Replace about 20 ft of step flashing where the roof meets the side wall. Replace two damaged shingles.",
        assumptions: "The siding can be lifted without damage.", validUntil, taxBp: 0, subtotalCents: subtotal, taxCents: tax, totalCents: total, lines,
      }} />
    </main>
  );
}
