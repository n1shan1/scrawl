import type { Metadata } from "next";
import Link from "next/link";
import { createQuote } from "@/lib/actions";
import { businessToday, formatDay, formatMoment } from "@/lib/company";
import { formatCents } from "@/lib/money";
import { quoteList } from "@/lib/store";

export const metadata: Metadata = { title: "Quotes" };

const FILTERS = [["all", "All"], ["drafts", "Drafts"], ["approved", "Approved"]] as const;

export default async function Quotes({ searchParams }: { searchParams: Promise<{ show?: string; full?: string }> }) {
  const { show = "all", full } = await searchParams;
  const all = await quoteList();
  const today = businessToday();
  const groups = { all, drafts: all.filter((q) => !q.approved), approved: all.filter((q) => q.approved) };
  const quotes = groups[show as keyof typeof groups] ?? all;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold text-white">Quotes</h1>
        <form action={createQuote}><button className="button primary">New quote</button></form>
      </div>
      {full && <p role="alert" className="mt-4 w-fit gap-mark">This demo has reached 200 quotes. Delete a draft or reset the demo.</p>}
      <nav aria-label="Filter quotes" className="mt-3 flex gap-5">
        {FILTERS.map(([key, label]) => (
          <Link key={key} href={key === "all" ? "/quotes" : `/quotes?show=${key}`} aria-current={quotes === groups[key] ? "true" : undefined}
            className="py-2.5 aria-[current=true]:font-semibold aria-[current=true]:text-white aria-[current=true]:underline aria-[current=true]:underline-offset-8">
            {label} ({groups[key].length})
          </Link>
        ))}
      </nav>
      <div className="sheet mt-2">
        {!quotes.length && <p className="p-8">{show === "approved" ? "No approved quotes yet. Open a draft, check it and approve it." : "No quotes here. Start one with New quote."}</p>}
        <ul className="divide-y divide-rule">
          {quotes.map((q) => (
            <li key={q.id}>
              <Link href={`/quotes/${q.id}`} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 px-4 py-3.5 hover:bg-[#eef2f2] sm:px-6 md:grid-cols-[4rem_1fr_15rem_7.5rem] md:items-center">
                <span className="hidden text-muted md:block">{q.number}</span>
                <span className="min-w-0">
                  <span className="block font-semibold break-words">{q.customerName || "No customer yet"}</span>
                  <span className="block text-sm break-words text-muted"><span className="md:hidden">Quote {q.number}{q.service && ", "}</span>{q.service}</span>
                </span>
                <span className="col-start-1 text-sm md:col-auto">
                  {q.approved
                    ? q.validUntil < today ? <span className="text-muted">Approved, expired {formatDay(q.validUntil)}</span> : `Approved, valid until ${formatDay(q.validUntil)}`
                    : q.onlyNotes ? <span className="gap-mark">Notes only, ready to draft</span> : q.gaps ? <span className="gap-mark">Draft, {q.gaps} {q.gaps === 1 ? "gap" : "gaps"} to fill</span> : `Draft from ${formatMoment(q.createdAt).split(",").slice(0, 2).join(",")}`}
                </span>
                <span className="col-start-2 row-start-1 text-right font-semibold md:col-auto md:row-auto">{formatCents(q.totalCents)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
