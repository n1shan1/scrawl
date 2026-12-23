import { JobScene } from "@/components/landing/job-scene";
import { NotesToQuote } from "@/components/landing/notes-to-quote";
import { PhotoReader } from "@/components/landing/photo-reader";
import { Lamp, Tilt } from "@/components/landing/pointer";
import { Words } from "@/components/landing/words";
import { StartDemo } from "@/components/start-demo";
import { contactUrl } from "@/lib/contact";
import { providerName } from "@/lib/model";

const CHECKED_LINES = [
  {
    item: "Steep roof charge",
    missing: "Needs a quantity",
    note: "Your notes leave out the measurement. The quantity stays blank, and you get a question.",
  },
  {
    item: "Skylight kit",
    missing: "Needs a price",
    note: "The job isn’t on your price list. Type a price, and you can add it to your list.",
  },
  {
    item: "Synthetic underlayment",
    missing: "Needs a quantity",
    note: "You wrote feet, but you charge by the square. It asks you. It doesn’t convert.",
  },
  {
    item: "Replace roof decking, 4 x 8 sheet",
    missing: null,
    note: "Left out. The AI added work you didn’t write down or photograph, and you’re told.",
  },
] as const;

const PRICE_ROWS = [
  ["Step flashing", "per linear ft", "$18.50"],
  ["Replace damaged shingle", "each", "$38.00"],
  ["Steep roof charge", "per square", "$55.00"],
] as const;

const STEPS = [
  ["Type notes and add photos", "Short words work, plus up to six photos."],
  ["Answer what’s missing", "Each line shows the words or the photo it came from, so you can check it."],
  ["Approve the total", "You can’t approve while a question is open. If a price changed, you see the new total first."],
  ["Download the PDF", "You send it yourself. The app never contacts a customer."],
] as const;

const PARTS = [
  ["Prices", "25 made-up roofing items.", "Your own list, with your units."],
  ["Company details", "Harrow & Pike Roofing, which is invented.", "Your name, address and phone number on every PDF."],
  ["Photos of the job", "Three sample drawings, or your own photos.", "Your own photos."],
  ["Sending the quote", "Download only.", "Can be added, from your own email address."],
] as const;

const QUESTIONS = [
  ["Which AI does it use?", "Claude, made by Anthropic. The part that talks to the AI can be replaced with another."],
  ["How good are the drafts?", "That hasn’t been measured yet. The checks on this page are tested, but the AI’s drafts haven’t been scored on real jobs. That’s why nothing counts until you approve it."],
  ["Can I write a quote without AI?", "Yes. Add lines from your price list by hand. Everything else works the same."],
  ["What happens to what I type in the demo?", "Only you can see it, and it’s deleted after a day. Notes and photos you draft from go to the AI provider, so use made-up details and leave people out of photos."],
] as const;

const heading = "text-3xl leading-[1.08] font-bold text-white sm:text-[2.75rem]";
const Roof = () => <div aria-hidden="true" className="roof"><div className="roof-far h-full"><div className="roof-slope">{Array.from({ length: 12 }, (_, i) => <span key={i} style={{ animationDelay: `${(11 - i) * 70}ms` }} />)}</div></div></div>;
const wrap = "mx-auto w-full max-w-6xl px-4 sm:px-6";

export default async function Home({ searchParams }: { searchParams: Promise<{ ended?: string }> }) {
  const { ended } = await searchParams;
  const contact = contactUrl();
  return (
    <>
      <header className={`${wrap} flex min-h-16 flex-wrap items-center justify-between gap-x-6 gap-y-2 py-2`}>
        <p className="text-lg font-bold text-white">Scrawl</p>
        <div className="sm:order-3"><StartDemo small /></div>
        <nav aria-label="Page" className="order-3 flex w-full gap-5 sm:order-2 sm:ml-auto sm:w-auto">
          <a href="#how" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-white">How it works</a>
          <a href="#your-version" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-white">Your version</a>
        </nav>
      </header>
      <main className="flex-1 overflow-x-clip">
        <section className="relative overflow-clip">
          <Roof />
          <Lamp />
          <div className={`${wrap} relative grid items-center gap-10 pt-8 pb-16 lg:min-h-[calc(100svh-4rem)] lg:grid-cols-[5fr_6fr] lg:gap-14 lg:pt-6 lg:pb-16`}>
          <div>
            {ended && <p role="status" className="mb-6 w-fit gap-mark">Your demo has ended. Start a new one below.</p>}
            <h1 className="text-[2.9rem] leading-[1] font-bold text-white sm:text-7xl"><Words>Turn tonight’s rough notes into a quote.</Words></h1>
            <p className="mt-5 max-w-[46ch] text-lg">Type what you saw on the roof and add up to six photos. You get a draft with your own prices, and a question about anything you left out. Check it, approve it and download the PDF.</p>
            <div className="mt-8"><StartDemo /></div>
            <p className="mt-4 max-w-[46ch] text-sm">No sign-up. You get a private copy with 25 priced items and 16 quotes.{providerName() === "scripted" && " This copy runs in test mode: it matches words and doesn’t use AI."}</p>
          </div>
          <Tilt><NotesToQuote /></Tilt>
          </div>
        </section>

        <section className="bg-desk-light py-16 sm:py-24">
          <div className={wrap}>
            <div className="max-w-2xl">
              <h2 className={heading}>What the photo shows, and what the AI assumes</h2>
              <p className="mt-4 text-lg">Add up to six photos to a quote. The draft keeps what can be seen apart from what it assumes, and no line can rest on a guess. A photo never gives a quantity, unless the work is priced per job.</p>
            </div>
            <div className="mt-10"><PhotoReader /></div>
          </div>
        </section>

        <section className="py-16 sm:py-24">
          <div className={`${wrap} grid items-start gap-x-16 gap-y-8 lg:grid-cols-[1fr_1.4fr]`}>
            <div>
              <h2 className={heading}>It asks. It never guesses.</h2>
              <p className="mt-4 max-w-[44ch] text-lg">A wrong number on a quote costs you the job or the profit. So code checks every line the AI writes before you see it.</p>
              <p className="mt-4 max-w-[44ch] text-base">If the AI stops halfway, nothing is used and your notes stay as they were.</p>
            </div>
            <div className="sheet px-5 py-2 sm:px-8 sm:py-3">
              <ul>
                {CHECKED_LINES.map((row) => (
                  <li key={row.item} className="border-b border-rule py-4 last:border-b-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <span className="font-semibold text-ink">{row.item}</span>
                      {row.missing
                        ? <span className="swipe gap-mark text-sm">{row.missing}</span>
                        : <span className="rounded-[2px] border border-rule px-2 py-0.5 text-sm font-semibold text-muted">Not added</span>}
                    </div>
                    <p className="mt-1.5 text-sm text-muted">{row.note}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section id="how" aria-labelledby="how-heading" className="bg-desk-light">
          <div className={`${wrap} pt-16 sm:pt-24`}><h2 id="how-heading" className="words-on-scroll text-[2.9rem] leading-none font-bold text-white sm:text-8xl"><Words>From notes to a PDF</Words></h2></div>
          <JobScene steps={STEPS} />
        </section>

        <section className={`${wrap} py-16 sm:py-24`}>
          <div className="max-w-2xl">
            <h2 className={heading}>The AI never sees your prices.</h2>
            <p className="mt-4 text-lg">It picks which of your items fit the notes and photos. Your price list sets every price, and the app does the sums. Customer names, phone numbers and addresses stay off the request unless you type them in your notes.</p>
          </div>
          <div className="mt-10 grid gap-6 md:grid-cols-2">
            <div className="sheet px-5 py-5 sm:px-7">
              <h3 className="border-b-2 border-ink pb-2 text-base font-bold text-ink">As you see your price list</h3>
              <ul>
                {PRICE_ROWS.map(([name, unit, price]) => (
                  <li key={name} className="grid grid-cols-[1fr_auto] items-baseline gap-x-4 border-b border-rule py-3 last:border-b-0">
                    <div>
                      <p className="font-semibold text-ink">{name}</p>
                      <p className="text-sm text-muted">{unit}</p>
                    </div>
                    <p className="font-semibold text-ink">{price}</p>
                  </li>
                ))}
              </ul>
            </div>
            <div className="sheet px-5 py-5 sm:px-7">
              <h3 className="border-b-2 border-ink pb-2 text-base font-bold text-ink">As the AI gets it</h3>
              <ul>
                {PRICE_ROWS.map(([name, unit, price]) => (
                  <li key={name} className="grid grid-cols-[1fr_auto] items-center gap-x-4 border-b border-rule py-3 last:border-b-0">
                    <div>
                      <p className="font-semibold text-ink">{name}</p>
                      <p className="text-sm text-muted">{unit}</p>
                    </div>
                    <span className="relative font-semibold">
                      <span aria-hidden="true">{price}</span>
                      <span aria-hidden="true" className="redact absolute -inset-x-1.5 inset-y-0 rounded-[2px] bg-ink" />
                      <span className="sr-only">not sent</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <div className="bg-white py-16 text-ink sm:py-24">
          <section id="your-version" className={`${wrap} sheet scroll-mt-4`}>
            <h2 className="text-3xl leading-[1.08] font-bold sm:text-[2.75rem]">What changes in your version</h2>
            <div aria-hidden="true" className="mt-8 hidden grid-cols-[13rem_1fr_1fr] gap-x-8 border-b-2 border-ink pb-2 font-semibold sm:grid">
              <span /><span>In this demo</span><span>In your version</span>
            </div>
            <dl className="mt-6 sm:mt-0">
              {PARTS.map(([part, now, yours]) => (
                <div key={part} className="grid gap-x-8 gap-y-1 border-b border-rule py-4 sm:grid-cols-[13rem_1fr_1fr]">
                  <dt className="font-bold">{part}</dt>
                  <dd className="text-muted"><span className="font-semibold text-ink sm:sr-only">In this demo: </span>{now}</dd>
                  <dd><span className="font-semibold sm:sr-only">In your version: </span>{yours}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section aria-labelledby="questions-heading" className={`${wrap} sheet mt-14 border-t-2 border-ink pt-12`}>
            <h2 id="questions-heading" className="text-2xl font-bold">Questions</h2>
            <dl className="mt-6 grid gap-x-16 gap-y-7 sm:grid-cols-2">
              {QUESTIONS.map(([question, answer]) => (
                <div key={question}>
                  <dt className="text-lg font-semibold">{question}</dt>
                  <dd className="mt-1 max-w-[56ch]">{answer}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>

        <section className="relative overflow-clip">
          <Roof />
          <Lamp />
          <div className={`${wrap} relative py-24 sm:py-40`}>
          <h2 className="words-on-scroll max-w-[14ch] text-[2.9rem] leading-none font-bold text-white sm:text-8xl"><Words>Try it with notes from a made-up job.</Words></h2>
          <div className="mt-8 flex flex-wrap items-start gap-3">
            <StartDemo />
            {contact && <a href={contact} className="button on-desk px-6 text-lg">Ask for one like this</a>}
          </div>
          </div>
        </section>
      </main>
    </>
  );
}
