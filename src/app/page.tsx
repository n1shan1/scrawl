import { NotesToQuote } from "@/components/landing/notes-to-quote";
import { QuoteSheet } from "@/components/quote-sheet";
import { StartDemo } from "@/components/start-demo";
import { businessToday } from "@/lib/company";
import { contactUrl } from "@/lib/contact";
import { providerName } from "@/lib/model";
import { lineTotal, quoteTotals } from "@/lib/money";

const LINES = [
  ["Step flashing", "Side wall", "linear ft", 2000, 1850],
  ["Replace damaged shingle", "", "each", 200, 3800],
  ["Steep roof charge", "Working area only", "square", 100, 5500],
  ["Repair crew, two people", "", "hour", 200, 16500],
] as const;

const GAPS = [
  ["The notes leave out a measurement", "The quantity stays blank, and you get a question."],
  ["The job isn’t on your price list", "The line says “Needs a price”. Type one, and you can add it to your list."],
  ["You wrote feet, but you charge by the square", "It asks you. It doesn’t convert."],
  ["The AI adds work you didn’t write down", "That line is left out, and you’re told."],
  ["The AI stops halfway", "Nothing is used. Your notes stay as they were."],
];
const STEPS = [
  ["Type your notes", "Short words are fine, the way you’d write them on site."],
  ["Answer what’s missing", "Each line shows the words it came from, so you can check it."],
  ["Approve the total", "You can’t approve while a question is open. If a price changed meanwhile, you see the new total first."],
  ["Download the PDF", "You send it yourself. The app never contacts a customer."],
];
const PARTS = [
  ["Prices", "25 made-up roofing items.", "Your own list, with your units."],
  ["Company details", "Harrow & Pike Roofing, which is invented.", "Your name, address and phone number on every PDF."],
  ["Photos of the job", "Not built yet.", "Can be added."],
  ["Sending the quote", "Download only.", "Can be added, from your own email address."],
];
const QUESTIONS = [
  ["Which AI does it use?", "Claude, made by Anthropic. The part that talks to the AI can be replaced with another."],
  ["How good are the drafts?", "That hasn’t been measured yet. The checks on this page are tested, but the AI’s drafts haven’t been scored on real jobs. That’s why nothing counts until you approve it."],
  ["Can I write a quote without AI?", "Yes. Add lines from your price list by hand. Everything else works the same."],
  ["What happens to what I type in the demo?", "Only you can see it, and it’s deleted after a day. Notes you draft from go to the AI provider, so use made-up details."],
];
const heading = "text-3xl leading-[1.08] font-bold text-white sm:text-[2.75rem]";
const wrap = "mx-auto w-full max-w-6xl px-4 sm:px-6";

export default async function Home({ searchParams }: { searchParams: Promise<{ ended?: string }> }) {
  const { ended } = await searchParams;
  const contact = contactUrl();
  const lines = LINES.map(([description, note, unit, quantityHundredths, unitPriceCents]) => ({
    id: description, priceItemId: description, description, note, unit, quantityHundredths, unitPriceCents,
    totalCents: lineTotal(quantityHundredths, unitPriceCents),
  }));
  const { subtotal, tax, total } = quoteTotals(lines.map((l) => l.totalCents), 0);
  const validUntil = new Date(Date.parse(businessToday()) + 30 * 86_400_000).toISOString().slice(0, 10);
  return (
    <>
      <header className={`${wrap} flex min-h-16 flex-wrap items-center justify-between gap-x-6`}>
        <p className="text-lg font-bold text-white">Quote assistant</p>
        <nav aria-label="Page" className="flex gap-5">
          <a href="#how" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-white">How it works</a>
          <a href="#your-version" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-white">Your version</a>
        </nav>
      </header>
      <main className="flex-1">
        <section className={`${wrap} grid items-center gap-10 pt-8 pb-16 lg:grid-cols-[5fr_6fr] lg:gap-14 lg:pt-12 lg:pb-24`}>
          <div>
            {ended && <p role="status" className="mb-6 w-fit gap-mark">Your demo has ended. Start a new one below.</p>}
            <h1 className="text-[2.6rem] leading-[1.04] font-bold text-white sm:text-6xl">Turn tonight&rsquo;s rough notes into a quote.</h1>
            <p className="mt-5 max-w-[46ch] text-lg">Type what you saw on the roof. You get a draft with your own prices, and a question about anything you left out. Check it, approve it and download the PDF.</p>
            <div className="mt-8"><StartDemo /></div>
            <p className="mt-4 max-w-[46ch] text-sm">No sign-up. You get a private copy with 25 priced items and 16 quotes.{providerName() === "scripted" && " This copy runs in test mode: it matches words and doesn’t use AI."}</p>
          </div>
          <NotesToQuote />
        </section>

        <section className="border-t border-desk-light py-16 sm:py-24">
          <div className={`${wrap} grid gap-x-16 gap-y-8 lg:grid-cols-[1fr_1.6fr]`}>
            <div>
              <h2 className={heading}>It asks. It never guesses.</h2>
              <p className="mt-4 max-w-[44ch] text-lg">A wrong number on a quote costs you the job or the profit. So code checks every line the AI writes before you see it.</p>
            </div>
            <dl>
              {GAPS.map(([gap, result]) => (
                <div key={gap} className="grid gap-x-8 gap-y-1 border-t border-[#81949b] py-5 last:border-b sm:grid-cols-2">
                  <dt className="font-semibold text-white">{gap}</dt><dd>{result}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="how" className="scroll-mt-4 overflow-x-clip bg-desk-light py-16 sm:py-24">
          <div className={`${wrap} grid items-center gap-x-16 gap-y-12 lg:grid-cols-[5fr_6fr]`}>
            <div>
              <h2 className={heading}>From notes to a PDF</h2>
              <ol className="mt-8 grid gap-6">
                {STEPS.map(([step, detail], i) => (
                  <li key={step} className="grid grid-cols-[2.25rem_1fr]">
                    <span aria-hidden="true" className="text-2xl leading-tight font-bold text-white">{i + 1}</span>
                    <div><h3 className="text-xl font-semibold text-white">{step}</h3><p className="mt-1 max-w-[44ch]">{detail}</p></div>
                  </li>
                ))}
              </ol>
            </div>
            <div className="land"><QuoteSheet as="h2" quote={{
              number: 1015, customerName: "Carol Dempsey", address: "74 Ridgecrest Dr, Columbus, OH", phone: "", email: "",
              service: "Flashing and shingle repair", scope: "Replace about 20 ft of step flashing where the roof meets the side wall. Replace two damaged shingles.",
              assumptions: "The siding can be lifted without damage.", validUntil, taxBp: 0, subtotalCents: subtotal, taxCents: tax, totalCents: total, lines,
            }} /></div>
          </div>
        </section>

        <section className={`${wrap} grid gap-x-16 gap-y-8 py-16 sm:py-24 lg:grid-cols-2`}>
          <div>
            <h2 className={`${heading} max-w-[14ch]`}>The AI never sees your prices.</h2>
            <p className="mt-4 max-w-[46ch] text-lg">It picks which of your items fit the notes. Your price list sets every price, and the app does the sums.</p>
          </div>
          <div className="grid gap-x-10 gap-y-8 self-center text-lg sm:grid-cols-2">
            <div><h3 className="font-semibold text-white">The AI gets</h3><ul className="mt-2 grid gap-1"><li>Your notes</li><li>The names and units of your items</li></ul></div>
            <div><h3 className="font-semibold text-white">It doesn&rsquo;t get</h3><ul className="mt-2 grid gap-1"><li>Prices or totals</li><li>The customer&rsquo;s name, phone or address, unless you type them in your notes</li></ul></div>
          </div>
        </section>

        <section id="your-version" className="scroll-mt-4 bg-white py-16 text-ink sm:py-24">
          <div className={`${wrap} sheet`}>
            <h2 className="text-3xl leading-[1.08] font-bold sm:text-[2.75rem]">What changes in your version</h2>
            <div aria-hidden="true" className="mt-8 hidden grid-cols-[13rem_1fr_1fr] gap-x-8 border-b-2 border-ink pb-2 font-semibold sm:grid"><span /><span>In this demo</span><span>In your version</span></div>
            <dl className="mt-6 sm:mt-0">
              {PARTS.map(([part, now, yours]) => (
                <div key={part} className="grid gap-x-8 gap-y-1 border-b border-rule py-4 sm:grid-cols-[13rem_1fr_1fr]">
                  <dt className="font-bold">{part}</dt>
                  <dd className="text-muted"><span className="font-semibold sm:sr-only">In this demo: </span>{now}</dd>
                  <dd><span className="font-semibold sm:sr-only">In your version: </span>{yours}</dd>
                </div>
              ))}
            </dl>
            <h2 className="mt-14 text-2xl font-bold">Questions</h2>
            <dl className="mt-5 grid gap-x-16 gap-y-7 sm:grid-cols-2">
              {QUESTIONS.map(([question, answer]) => <div key={question}><dt className="text-lg font-semibold">{question}</dt><dd className="mt-1 max-w-[56ch]">{answer}</dd></div>)}
            </dl>
          </div>
        </section>

        <section className={`${wrap} flex flex-wrap items-center justify-between gap-x-12 gap-y-6 py-14 sm:py-20`}>
          <h2 className={`${heading} max-w-[20ch]`}>Try it with notes from a made-up job.</h2>
          <div className="flex flex-wrap items-start gap-3"><StartDemo />{contact && <a href={contact} className="button on-desk px-6 text-lg">Ask for one like this</a>}</div>
        </section>
      </main>
    </>
  );
}
