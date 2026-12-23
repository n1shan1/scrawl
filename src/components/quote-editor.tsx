"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { addPriceItem, approveQuote, deleteQuote, draftFromNotes, saveQuote } from "@/lib/actions";
import { formatCents, formatHundredths, lineTotal, parseHundredths, parsePrice, parseQuantity, quoteTotals, MAX_TAX_BP } from "@/lib/money";
import { blockers, MAX_LINES, MAX_NOTES, quoteInput, unitFor, UNITS, type PriceItem, type QuoteInput } from "@/lib/quote";
import type { Photo, Quote } from "@/lib/store";
import { Confirm } from "./confirm";
import { Photos } from "./photos";
import { Totals } from "./quote-sheet";

type Unit = PriceItem["unit"];
interface Line { key: string; priceItemId: string | null; description: string; note: string; unit: Unit; quantity: string; source: string; reason: string; photoId: string | null; seen: string }
type Fields = Omit<QuoteInput, "lines" | "taxBp" | "questions" | "photos"> & { tax: string };

const FIELDS = ["customerName", "phone", "email", "address", "service", "scope", "assumptions", "validUntil", "notes"] as const;

export function QuoteEditor({ quote, priceList, today, testMode }: { quote: Quote; priceList: PriceItem[]; today: string; testMode: boolean }) {
  const router = useRouter();
  const [fields, setFields] = useState<Fields>(() => ({
    ...(Object.fromEntries(FIELDS.map((f) => [f, quote[f]])) as Omit<Fields, "tax">),
    tax: quote.taxBp ? formatHundredths(quote.taxBp) : "",
  }));
  const [lines, setLines] = useState<Line[]>(() => quote.lines.map((l) => ({
    key: l.id, priceItemId: l.priceItemId, description: l.description, note: l.note, unit: l.unit, source: l.source, reason: l.reason, photoId: l.photoId, seen: l.seen,
    quantity: l.quantityHundredths === null ? "" : formatHundredths(l.quantityHundredths),
  })));
  const [questions, setQuestions] = useState(quote.questions);
  const [photos, setPhotos] = useState<Photo[]>(quote.photos);
  const [uploading, setUploading] = useState(false);
  const [leftOut, setLeftOut] = useState<string[]>([]);
  const [drafting, setDrafting] = useState(false);
  const [items, setItems] = useState(priceList);
  const [version, setVersion] = useState(quote.version);
  const current = JSON.stringify([fields, lines, questions, photos.map((p) => p.seen.length + p.assumed.length ? [p.id, p.seen, p.assumed] : null).filter(Boolean)]);
  const [saved, setSaved] = useState(current);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLDialogElement>(null);
  const redraft = useRef<HTMLDialogElement>(null);
  const approval = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLDivElement>(null);
  const dirty = current !== saved;

  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const priced = lines.map((l) => {
    const item = l.priceItemId ? byId.get(l.priceItemId) : undefined;
    const unitPriceCents = item?.unitPriceCents ?? null;
    const quantityHundredths = parseQuantity(l.quantity);
    return { ...l, item, unitPriceCents, quantityHundredths, total: unitPriceCents && quantityHundredths ? lineTotal(quantityHundredths, unitPriceCents) : null };
  });
  const taxBp = fields.tax.trim() ? parseHundredths(fields.tax.trim().replace(/%$/, ""), MAX_TAX_BP) : 0;
  const totals = quoteTotals(priced.map((l) => l.total ?? 0), taxBp ?? 0);
  const missing = blockers({ ...fields, questions, lines: priced }, today);
  const partial = priced.some((l) => l.total === null);

  // Warn before unsaved work is lost, whether the tab closes or a link is followed.
  useEffect(() => {
    if (!dirty) return;
    const leave = (e: BeforeUnloadEvent) => e.preventDefault();
    const follow = (e: MouseEvent) => {
      const link = (e.target as Element).closest?.("a[href]");
      if (!link || e.metaKey || e.ctrlKey || link.getAttribute("href")?.startsWith("#")) return;
      if (!window.confirm("Leave without saving? Your changes to this quote will be lost.")) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", leave);
    document.addEventListener("click", follow, true);
    return () => {
      window.removeEventListener("beforeunload", leave);
      document.removeEventListener("click", follow, true);
    };
  }, [dirty]);

  const focusOn = (name: string) => form.current?.querySelector<HTMLElement>(`[name="${name}"]`)?.focus();
  const set = (name: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setFields((f) => ({ ...f, [name]: e.target.value }));
  const change = (key: string, part: Partial<Line>) => setLines((all) => all.map((l) => (l.key === key ? { ...l, ...part } : l)));

  function addLine(item?: PriceItem) {
    const key = crypto.randomUUID();
    // Drawn at once, so focus is in place before the next key press.
    flushSync(() => setLines((all) => [...all, { key, priceItemId: item?.id ?? null, description: item?.name ?? "", note: "", unit: item?.unit ?? "each", quantity: "", source: "", reason: "", photoId: null, seen: "" }]));
    picker.current?.close();
    focusOn(`${item ? "quantity" : "description"}-${key}`);
  }
  function removeLine(key: string) {
    flushSync(() => setLines((all) => all.filter((l) => l.key !== key)));
    focusOn("add-line");
  }

  const drafted = (l: Line) => !!(l.source || l.photoId);
  const draftedCount = lines.filter(drafted).length;
  const photoNumber = (id: string | null) => photos.find((p) => p.id === id)?.number;

  /** Replaces lines and questions from an earlier draft. Lines added by hand stay, and so does any wording already written. */
  async function draft() {
    redraft.current?.close();
    setDrafting(true);
    setMessage(null);
    setLeftOut([]);
    try {
      const result = await draftFromNotes(quote.id, fields.notes);
      if (!result.ok) return setMessage({ text: result.error, bad: true });
      const found = result.draft;
      setLines((all) => [
        ...all.filter((l) => !drafted(l)),
        ...found.lines.map((l) => ({
          key: crypto.randomUUID(), priceItemId: l.priceItemId, description: l.description, note: "", unit: l.unit, source: l.source, reason: l.reason, photoId: l.photoId, seen: l.seen,
          quantity: l.quantityHundredths === null ? "" : formatHundredths(l.quantityHundredths),
        })),
      ].slice(0, MAX_LINES));
      setQuestions(found.questions);
      setPhotos((all) => all.map((p) => ({ ...p, seen: [], assumed: [], ...found.photos.find((f) => f.id === p.id) })));
      setFields((f) => ({ ...f, scope: f.scope.trim() ? f.scope : found.scope, assumptions: f.assumptions.trim() ? f.assumptions : found.assumptions }));
      setLeftOut(found.leftOut);
      const n = found.lines.length;
      setMessage(n ? { text: `${n} ${n === 1 ? "line" : "lines"} drafted. Check each one, then save.` } : { text: "Nothing here could be turned into a line. Add more detail to your notes, or add lines yourself.", bad: true });
    } catch {
      setMessage({ text: "The draft didn't work. Check your connection and try again.", bad: true });
    } finally {
      setDrafting(false);
    }
  }

  const toInput = (): QuoteInput => ({
    ...fields, questions, photos: photos.map(({ id, seen, assumed }) => ({ id, seen, assumed })), taxBp: taxBp ?? 0,
    lines: priced.map(({ priceItemId, description, note, unit, quantityHundredths, source, reason, photoId, seen }) => ({ priceItemId, description, note, unit, quantityHundredths, source, reason, photoId, seen })),
  });

  /** Returns the saved version, or null if something needs fixing first. */
  async function save(): Promise<number | null> {
    const found: Record<string, string> = {};
    for (const l of priced) {
      if (l.quantity.trim() && l.quantityHundredths === null) found[`quantity-${l.key}`] = "Enter a number such as 20 or 3.5.";
      if (!l.item && !l.description.trim()) found[`description-${l.key}`] = "Describe this line, or remove it.";
    }
    if (taxBp === null) found.tax = "Enter a rate from 0 to 25, such as 7.5.";
    const input = toInput();
    const parsed = quoteInput.safeParse(input);
    for (const issue of parsed.error?.issues ?? []) if (issue.path[0] !== "lines") found[String(issue.path[0])] ??= issue.message;
    setErrors(found);
    const [first] = Object.keys(found);
    if (first) {
      setMessage({ text: "Not saved. Fix the marked fields first.", bad: true });
      focusOn(first);
      return null;
    }
    setBusy(true);
    setMessage(null);
    try {
      const result = await saveQuote(quote.id, version, input);
      if (!result.ok) {
        setMessage({ text: result.error, bad: true });
        return null;
      }
      setVersion(result.version);
      setItems(result.items);
      setSaved(current);
      setMessage({ text: "Draft saved." });
      return result.version;
    } catch {
      setMessage({ text: "That didn't save. Check your connection and try again.", bad: true });
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function review() {
    if (dirty && (await save()) === null) return;
    approval.current?.showModal();
  }
  async function approve() {
    setBusy(true);
    try {
      const result = await approveQuote(quote.id, version, totals.total);
      if (result.ok) return router.refresh();
      approval.current?.close();
      setMessage({ text: result.error, bad: true });
      // Saving again brings back the current prices, so the new total is on screen.
      const latest = await saveQuote(quote.id, version, toInput());
      if (latest.ok) { setVersion(latest.version); setItems(latest.items); }
    } catch {
      approval.current?.close();
      setMessage({ text: "That didn't go through. Check your connection and try again.", bad: true });
    } finally {
      setBusy(false);
    }
  }

  const field = (name: keyof Fields, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block">
      <span className="label">{label}</span>
      <input name={name} value={fields[name]} onChange={set(name)} {...props} className={`field ${props.className ?? ""}`}
        aria-invalid={!!errors[name]} aria-describedby={errors[name] ? `${name}-error` : undefined} />
      <FieldError id={`${name}-error`} text={errors[name]} />
    </label>
  );

  return (
    <div className="grid gap-x-8 gap-y-6 lg:grid-cols-[19rem_1fr] lg:grid-rows-[auto_1fr]">
      <section aria-label="Notes" className="lg:pt-1">
        <label>
          <span className="mb-2 block text-xl font-bold text-white">Your notes</span>
          <textarea rows={6} maxLength={MAX_NOTES} value={fields.notes} onChange={set("notes")} disabled={drafting}
            placeholder="Such as: replace gutter, 40 ft, one downspout" className="field" />
        </label>
        <p className="mt-1 text-sm">
          {testMode ? "Test mode: simple word matching writes the draft, not AI." : "Your notes, photos and item names are sent to Claude, an AI. Prices and customer details aren't."}
        </p>
        <Photos quoteId={quote.id} photos={photos} onChange={setPhotos} onBusy={setUploading} disabled={drafting || busy} testMode={testMode}
          onRemoved={(id) => setLines((all) => all.map((l) => (l.photoId === id ? { ...l, photoId: null, seen: "" } : l)))} />
        <button type="button" className="button primary mt-5 w-full" disabled={drafting || busy || uploading || (fields.notes.trim().length < 5 && !photos.length)}
          onClick={() => (draftedCount ? redraft.current?.showModal() : draft())}>
          {drafting ? "Drafting…" : draftedCount ? "Draft again" : photos.length ? "Draft from notes and photos" : "Draft from notes"}
        </button>
        {questions.length > 0 && (
          <div className="mt-6">
            <h2 className="font-semibold text-white">Questions to answer</h2>
            <p className="text-sm">Fix the quote if you need to, then mark each one done.</p>
            <ul className="mt-2 divide-y divide-desk-light border-y border-desk-light">
              {questions.map((q) => (
                <li key={q} className="flex items-start justify-between gap-3 py-1">
                  <span className="min-w-0 py-2 break-words">{q}</span>
                  <button type="button" aria-label={`Done: ${q}`} className="min-h-11 shrink-0 font-semibold text-white underline underline-offset-4"
                    onClick={() => setQuestions((all) => all.filter((x) => x !== q))}>Done</button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {leftOut.length > 0 && (
          <div className="mt-6">
            <h2 className="font-semibold text-white">Left out of the draft</h2>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">{leftOut.map((text, i) => <li key={i}>{text}</li>)}</ul>
          </div>
        )}
      </section>

      <div ref={form} className="sheet p-4 sm:p-8 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <h1 className="border-b-2 border-ink pb-4 text-2xl font-bold">Quote {quote.number}</h1>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {field("customerName", "Customer", { maxLength: 120, autoComplete: "off", className: fields.customerName.trim() ? "" : "missing" })}
          {field("service", "Job", { maxLength: 120 })}
          {field("phone", "Phone", { type: "tel", maxLength: 40, autoComplete: "off" })}
          {field("email", "Email", { type: "email", maxLength: 200, autoComplete: "off" })}
          <div className="sm:col-span-2">{field("address", "Address", { maxLength: 300, autoComplete: "off" })}</div>
          <label className="sm:col-span-2">
            <span className="label">Scope of work</span>
            <textarea name="scope" rows={3} maxLength={2000} value={fields.scope} onChange={set("scope")} className="field" />
          </label>
        </div>

        <h2 className="mt-7 border-b border-ink pb-1.5 text-lg font-bold">Lines</h2>
        {!lines.length && <p className="py-5 text-muted">No lines yet. Draft them from your notes, or add the first one yourself.</p>}
        <ul className="divide-y divide-rule">
          {priced.map((l, i) => {
            const quantityError = errors[`quantity-${l.key}`];
            const descriptionError = errors[`description-${l.key}`];
            const name = l.item?.name ?? (l.description || `line ${i + 1}`);
            return (
              <li key={l.key} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-3 py-4 sm:grid-cols-[1fr_9.5rem_8.5rem]">
                <div className="col-span-2 min-w-0 sm:col-span-1">
                  {l.item ? <p className="font-semibold break-words">{l.item.name}</p> : (
                    <label>
                      <span className="label">Description</span>
                      <input name={`description-${l.key}`} value={l.description} maxLength={120} onChange={(e) => change(l.key, { description: e.target.value })} className="field"
                        aria-invalid={!!descriptionError} aria-describedby={descriptionError ? `description-${l.key}-error` : undefined} />
                      <FieldError id={`description-${l.key}-error`} text={descriptionError} />
                    </label>
                  )}
                  {l.item && <p className="text-sm text-muted">{formatCents(l.item.unitPriceCents)} per {l.unit === "each" ? "item" : l.unit}{!l.item.active && ", removed from your price list"}</p>}
                  {drafted(l) && (
                    <p className="mt-1 border-l-2 border-field pl-2 text-sm break-words text-muted">
                      {l.source && <span className="block">From your notes: &ldquo;{l.source}&rdquo;</span>}
                      {l.photoId && <span className="block">Seen in photo {photoNumber(l.photoId)}: {l.seen}</span>}
                      {l.reason && <span className="block">{l.reason}</span>}
                    </p>
                  )}
                  <input aria-label={`Note for ${name}`} placeholder="Add a note, such as where it goes" value={l.note} maxLength={200} onChange={(e) => change(l.key, { note: e.target.value })}
                    className="mt-1 w-full border-b border-rule py-2 text-sm placeholder:text-muted hover:border-field" />
                </div>
                <div className={l.item ? "" : "sm:pt-6"}>
                  <div className="flex items-center gap-2">
                    <input name={`quantity-${l.key}`} aria-label={`Quantity of ${name}`} inputMode="decimal" value={l.quantity} onChange={(e) => change(l.key, { quantity: e.target.value })}
                      className={`field w-20 text-right ${l.quantity.trim() ? "" : "missing"}`} aria-invalid={!!quantityError} aria-describedby={quantityError ? `quantity-${l.key}-error` : undefined} />
                    {l.item ? <span className="text-sm">{unitFor(l.unit, l.quantityHundredths)}</span> : (
                      <select aria-label={`Unit for ${name}`} value={l.unit} onChange={(e) => change(l.key, { unit: e.target.value as Unit })} className="field min-w-0 px-1">
                        {UNITS.map((u) => <option key={u}>{u}</option>)}
                      </select>
                    )}
                  </div>
                  <FieldError id={`quantity-${l.key}-error`} text={quantityError} />
                </div>
                <div className={`text-right ${l.item ? "" : "sm:pt-6"}`}>
                  <p className="min-h-11 py-2.5">
                    {!l.item ? <span className="gap-mark text-sm">Needs a price</span>
                      : l.total === null ? <span className="gap-mark text-sm">Needs a quantity</span>
                      : <span className="font-semibold">{formatCents(l.total)}</span>}
                  </p>
                  <button type="button" aria-label={`Remove ${name}`} onClick={() => removeLine(l.key)} className="min-h-11 text-sm underline underline-offset-4">Remove</button>
                </div>
                {!l.item && (
                  <SetPrice line={l} categories={[...new Set(items.map((x) => x.category))]} onPriced={(item) => {
                    setItems((all) => [...all, item]);
                    change(l.key, { priceItemId: item.id, description: item.name });
                    setMessage({ text: `${item.name} added to your price list.` });
                  }} />
                )}
              </li>
            );
          })}
        </ul>
        {lines.length < MAX_LINES ? (
          <div className="flex flex-wrap gap-3 border-t border-rule pt-4">
            <button type="button" name="add-line" className="button on-sheet" onClick={() => picker.current?.showModal()}>Add from price list</button>
            <button type="button" className="button px-0 underline underline-offset-4 sm:px-4" onClick={() => addLine()}>Add something else</button>
          </div>
        ) : <p className="border-t border-rule pt-4 text-muted">This quote has {MAX_LINES} lines, the most it can hold.</p>}

        <Totals {...totals} taxBp={taxBp ?? 0} label={partial ? "Total so far" : "Total"} />

        <div className="grid gap-4 border-t border-rule pt-5 sm:grid-cols-2">
          <label className="sm:col-span-2">
            <span className="label">Assumptions</span>
            <textarea name="assumptions" rows={2} maxLength={2000} value={fields.assumptions} onChange={set("assumptions")} className="field" />
          </label>
          {field("validUntil", "Valid until", { type: "date", className: fields.validUntil >= today ? "" : "missing" })}
          {field("tax", "Sales tax (%), if you charge it", { inputMode: "decimal", placeholder: "0" })}
        </div>
      </div>

      <aside className="lg:sticky lg:top-6 lg:col-start-1 lg:row-start-2 lg:self-start">
        <h2 className="text-xl font-bold text-white">{missing.length ? "Before you can approve" : "Ready to approve"}</h2>
        {missing.length ? (
          <ul className="mt-3 flex flex-col items-start gap-2">{missing.map((m) => <li key={m}><span className="gap-mark">{m}</span></li>)}</ul>
        ) : <p className="mt-1">Check it over first. Nothing is sent to the customer.</p>}
        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-desk-light bg-desk px-4 py-3 lg:static lg:mt-6 lg:border-0 lg:p-0">
          <p role="status" className={`text-sm lg:mb-3 lg:min-h-5 ${message || missing.length ? "mb-2" : ""}`}>
            {message ? <span className={message.bad ? "gap-mark" : "text-white"}>{message.text}</span> : <>
              <span className="hidden lg:inline">{dirty ? "Changes not saved" : "All changes saved"}</span>
              {missing.length > 0 && <span className="lg:hidden">To approve: {missing[0].toLowerCase()}{missing.length > 1 && `, and ${missing.length - 1} more`}</span>}
            </>}
          </p>
          <div className="flex gap-3 lg:flex-col">
            <button type="button" className="button on-desk flex-1" disabled={busy || drafting || !dirty} onClick={save}>Save draft</button>
            <button type="button" className="button primary flex-1" disabled={busy || drafting || missing.length > 0} onClick={review}>Approve quote</button>
          </div>
        </div>
        <Confirm label="Delete draft" title={`Delete quote ${quote.number}?`} text="This deletes the draft and the customer's details with it. It can't be undone." confirm="Delete draft" danger
          className="mt-4 mb-28 min-h-11 text-sm underline underline-offset-4 hover:text-white lg:mb-0" action={() => deleteQuote(quote.id)} />
      </aside>

      <dialog ref={redraft} aria-label="Draft again?" className="w-[min(28rem,calc(100vw-2rem))] p-6">
        <h2 className="text-xl font-bold">Draft again?</h2>
        <p className="mt-2">This replaces {draftedCount === 1 ? "the line" : `the ${draftedCount} lines`} drafted earlier, including your edits to {draftedCount === 1 ? "it" : "them"}. Lines you added yourself stay.</p>
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button type="button" className="button on-sheet" onClick={() => redraft.current?.close()}>Keep these lines</button>
          <button type="button" className="button primary" onClick={draft}>Draft again</button>
        </div>
      </dialog>

      <dialog ref={approval} aria-label={`Approve quote ${quote.number}?`} className="w-[min(28rem,calc(100vw-2rem))] p-6">
        <h2 className="text-xl font-bold">Approve quote {quote.number}?</h2>
        <p className="mt-2">For <strong className="font-semibold">{fields.customerName}</strong>, {lines.length} {lines.length === 1 ? "line" : "lines"}.</p>
        <p className="mt-3 text-3xl font-bold">{formatCents(totals.total)}</p>
        <p className="mt-3">The prices are fixed once you approve. You can then download the PDF.</p>
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button type="button" className="button on-sheet" onClick={() => approval.current?.close()}>Keep editing</button>
          <button type="button" className="button primary" disabled={busy} onClick={approve}>Approve quote</button>
        </div>
      </dialog>

      <Picker ref={picker} items={items.filter((i) => i.active)} onPick={addLine} />
    </div>
  );
}

function FieldError({ id, text }: { id: string; text?: string }) {
  return text ? <span id={id} role="alert" className="mt-1 block text-sm font-semibold text-alarm">{text}</span> : null;
}

/** Prices live only in the price list, so pricing a custom line adds it there. */
function SetPrice({ line, categories, onPriced }: { line: Line; categories: string[]; onPriced: (item: PriceItem) => void }) {
  const [price, setPrice] = useState("");
  const [category, setCategory] = useState(categories.at(-1) ?? "Other");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function add() {
    const unitPriceCents = parsePrice(price);
    if (!line.description.trim()) return setError("Describe the line first.");
    if (!unitPriceCents) return setError("Enter a price such as 18.50, up to $100,000.");
    setBusy(true);
    try {
      const result = await addPriceItem({ name: line.description.trim(), unit: line.unit, category, unitPriceCents });
      if (result.ok) onPriced(result.item);
      else setError(result.error);
    } catch {
      setError("That didn't save. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div role="group" aria-label={`Price for ${line.description || "this line"}`} className="col-span-full flex flex-wrap items-end gap-3 bg-[#fff3c0] p-3">
      <label className="w-28"><span className="label">Price ($)</span>
        <input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") add(); }} className="field" aria-invalid={!!error} /></label>
      <label className="min-w-36 flex-1"><span className="label">Category</span>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="field">{[...(categories.length ? categories : ["Other"])].map((c) => <option key={c}>{c}</option>)}</select></label>
      <button type="button" className="button primary" disabled={busy} onClick={add}>Add to price list</button>
      {error && <p role="alert" className="basis-full text-sm font-semibold text-alarm">{error}</p>}
    </div>
  );
}

function Picker({ ref, items, onPick }: { ref: React.RefObject<HTMLDialogElement | null>; items: PriceItem[]; onPick: (item: PriceItem) => void }) {
  const [search, setSearch] = useState("");
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const found = items.filter((i) => words.every((w) => `${i.name} ${i.category}`.toLowerCase().includes(w)));
  return (
    <dialog ref={ref} aria-label="Add from price list" onClose={() => setSearch("")} className="h-[min(40rem,calc(100svh-2rem))] w-[min(36rem,calc(100vw-2rem))] p-0">
      <div className="flex h-full flex-col">
        <div className="border-b border-rule p-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-xl font-bold">Add from price list</h2>
            <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => ref.current?.close()}>Close</button>
          </div>
          <input autoFocus type="search" aria-label="Search your price list" placeholder="Search, such as flashing" value={search} onChange={(e) => setSearch(e.target.value)} className="field"
            onKeyDown={(e) => { 
              if (e.key !== "Enter") return;
              e.preventDefault(); // Otherwise the same key press opens this again.
              if (found.length === 1) onPick(found[0]);
            }} />
        </div>
        <ul className="flex-1 divide-y divide-rule overflow-y-auto">
          {found.map((i) => (
            <li key={i.id}>
              <button type="button" onClick={() => onPick(i)} className="flex min-h-12 w-full items-center justify-between gap-4 px-4 py-2.5 text-left -outline-offset-4 hover:bg-[#eef2f2]">
                <span>{i.name}<span className="block text-sm text-muted">{i.category}</span></span>
                <span className="text-right">{formatCents(i.unitPriceCents)}<span className="block text-sm text-muted">per {i.unit === "each" ? "item" : i.unit}</span></span>
              </button>
            </li>
          ))}
          {!found.length && <li className="p-6">Nothing matches &ldquo;{search}&rdquo;. Close this and choose Add something else.</li>}
        </ul>
      </div>
    </dialog>
  );
}
