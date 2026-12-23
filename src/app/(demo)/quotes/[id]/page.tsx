import type { Metadata } from "next";
import { Confirm } from "@/components/confirm";
import { PhotoStrip } from "@/components/photos";
import { QuoteEditor } from "@/components/quote-editor";
import { QuoteSheet } from "@/components/quote-sheet";
import { reopenQuote } from "@/lib/actions";
import { businessToday, formatDay, formatMoment } from "@/lib/company";
import { formatCents } from "@/lib/money";
import { providerName } from "@/lib/model";
import { getQuote, priceList, type Quote } from "@/lib/store";

export const maxDuration = 90; // Seconds. Drafting can take most of a minute.

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Quote ${(await getQuote((await params).id)).number}` };
}

const ACTIONS: Record<string, string> = { created: "Created", approved: "Approved", reopened: "Reopened" };

export default async function QuotePage({ params }: Props) {
  const quote = await getQuote((await params).id);
  if (!quote.approved) return <QuoteEditor quote={quote} priceList={await priceList()} today={businessToday()} testMode={providerName() === "scripted"} />;
  return <Approved quote={quote} />;
}

function Approved({ quote }: { quote: Quote }) {
  const expired = quote.validUntil < businessToday();
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_17rem]">
      <QuoteSheet quote={quote} />
      <aside className="space-y-5 lg:sticky lg:top-6 lg:self-start">
        <div>
          <p className="text-xl font-bold text-white">{expired ? "Approved, now expired" : "Approved"}</p>
          <p className="mt-1">{expired ? `It was valid until ${formatDay(quote.validUntil)}. Reopen it to set a new date.` : "The prices are fixed. Download the PDF and send it yourself."}</p>
        </div>
        <div className="flex flex-wrap gap-3 lg:flex-col">
          <a href={`/quotes/${quote.id}/pdf`} className="button primary">Download PDF</a>
          <Confirm label="Reopen to edit" title={`Reopen quote ${quote.number}?`} confirm="Reopen quote" className="button on-desk"
            text="It becomes a draft again and picks up today's prices from your price list. You'll need to approve it again."
            action={reopenQuote.bind(null, quote.id)} />
        </div>
        <PhotoStrip quoteId={quote.id} photos={quote.photos} />
        <section>
          <h2 className="font-semibold text-white">History</h2>
          <ol className="mt-1 space-y-1 text-sm">
            {quote.activity.map((a) => (
              <li key={a.id}>{ACTIONS[a.action]}{a.action === "approved" && a.total_cents !== null && ` at ${formatCents(a.total_cents)}`}, {formatMoment(a.created_at)}</li>
            ))}
          </ol>
        </section>
      </aside>
    </div>
  );
}
