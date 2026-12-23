import { COMPANY, formatDay } from "@/lib/company";
import { formatCents, formatHundredths } from "@/lib/money";
import { formatQuantity } from "@/lib/quote";
import type { Quote } from "@/lib/store";

type Shown = Pick<Quote, "number" | "customerName" | "address" | "phone" | "email" | "service" | "scope" | "assumptions" | "validUntil" | "taxBp" | "subtotalCents" | "taxCents" | "totalCents"> & { lines: Omit<Quote["lines"][number], "source" | "reason" | "photoId" | "seen">[] };

/** A finished quote, as the customer would see it. */
export function QuoteSheet({ quote, as: Heading = "h1" }: { quote: Shown; as?: "h1" | "h2" }) {
  return (
    <article className="sheet p-5 sm:p-9">
      <header className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4 border-b-2 border-ink pb-5">
        <div>
          <p className="text-lg font-bold">{COMPANY.name}</p>
          <p className="text-sm text-muted">{COMPANY.address}<br />{COMPANY.phone}</p>
        </div>
        <div className="sm:text-right">
          <Heading className="text-lg font-bold">Quote {quote.number}</Heading>
          <p className="text-sm text-muted">Valid until {formatDay(quote.validUntil)}</p>
        </div>
      </header>
      <div className="grid gap-5 py-5 sm:grid-cols-2">
        <div>
          <p className="text-sm text-muted">Prepared for</p>
          <p className="font-semibold">{quote.customerName}</p>
          {[quote.address, quote.phone, quote.email].filter(Boolean).map((v) => <p key={v} className="text-sm break-words">{v}</p>)}
        </div>
        {quote.service && <div><p className="text-sm text-muted">Job</p><p className="font-semibold">{quote.service}</p></div>}
      </div>
      {quote.scope && <Block title="Scope of work" text={quote.scope} />}
      <table className="mt-5 w-full text-left">
        <thead className="border-b border-ink text-sm text-muted">
          <tr>
            <th className="pb-2 font-semibold">Item</th>
            <th className="hidden pb-2 text-right font-semibold sm:table-cell">Quantity</th>
            <th className="hidden pb-2 text-right font-semibold sm:table-cell">Price</th>
            <th className="pb-2 text-right font-semibold">Total</th>
          </tr>
        </thead>
        <tbody>
          {quote.lines.map((l) => {
            const quantity = l.quantityHundredths === null ? "" : formatQuantity(l.quantityHundredths, l.unit);
            const price = l.unitPriceCents === null ? "" : formatCents(l.unitPriceCents);
            return (
              <tr key={l.id} className="border-b border-rule align-top">
                <td className="py-2.5 pr-3">
                  {l.description}
                  {l.note && <span className="block text-sm text-muted">{l.note}</span>}
                  <span className="block text-sm text-muted sm:hidden">{quantity} at {price}</span>
                </td>
                <td className="hidden py-2.5 text-right whitespace-nowrap sm:table-cell">{quantity}</td>
                <td className="hidden py-2.5 pl-4 text-right sm:table-cell">{price}</td>
                <td className="py-2.5 pl-4 text-right">{l.totalCents !== null && formatCents(l.totalCents)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <Totals subtotal={quote.subtotalCents} tax={quote.taxCents} total={quote.totalCents} taxBp={quote.taxBp} />
      {quote.assumptions && <Block title="Assumptions" text={quote.assumptions} />}
    </article>
  );
}

function Block({ title, text }: { title: string; text: string }) {
  return (
    <section className="mt-2">
      <h3 className="font-semibold">{title}</h3>
      <p className="max-w-[70ch] break-words whitespace-pre-line">{text}</p>
    </section>
  );
}

export function Totals({ subtotal, tax, total, taxBp, label = "Total" }: { subtotal: number; tax: number; total: number; taxBp: number; label?: string }) {
  return (
    <dl className="my-5 ml-auto grid max-w-xs grid-cols-[1fr_auto] gap-x-6 gap-y-1">
      {taxBp > 0 && <>
        <dt>Subtotal</dt><dd className="text-right">{formatCents(subtotal)}</dd>
        <dt>Tax ({formatHundredths(taxBp)}%)</dt><dd className="text-right">{formatCents(tax)}</dd>
      </>}
      <dt className="text-xl font-bold">{label}</dt><dd className="text-right text-xl font-bold">{formatCents(total)}</dd>
    </dl>
  );
}
