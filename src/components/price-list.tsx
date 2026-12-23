"use client";

import { useRef, useState, useTransition } from "react";
import { addPriceItem, updatePriceItem } from "@/lib/actions";
import { formatCents, parsePrice } from "@/lib/money";
import { UNITS, type PriceItem, type PriceItemInput } from "@/lib/quote";

export function PriceList({ items }: { items: PriceItem[] }) {
  const [editing, setEditing] = useState<string | null>(null); // An item's ID, or "new".
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const [pending, start] = useTransition();
  const active = items.filter((i) => i.active);
  const removed = items.filter((i) => !i.active);
  const categories = [...new Set(items.map((i) => i.category))];

  const setActive = (item: PriceItem, on: boolean) => start(async () => {
    const result = await updatePriceItem(item.id, { active: on });
    setMessage(result.ok ? { text: `${item.name} ${on ? "restored" : "removed"}.` } : { text: result.error, bad: true });
  });
  const done = (text: string) => { setEditing(null); setMessage({ text }); };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold text-white">Price list</h1>
        <button type="button" className="button primary" onClick={() => setEditing("new")}>Add item</button>
      </div>
      <p className="mt-2 max-w-[65ch]">Every price in a quote comes from here. Drafts pick up a new price straight away. Approved quotes keep the price they were approved with.</p>
      <p role="status" className="mt-2 min-h-7">{message && <span className={message.bad ? "gap-mark" : "text-white"}>{message.text}</span>}</p>
      <div className="sheet mt-2 pb-2">
        {editing === "new" && <div className="border-b border-rule p-4 sm:px-6"><ItemForm categories={categories} onDone={done} onCancel={() => setEditing(null)} /></div>}
        {!active.length && <p className="p-8">Your price list is empty. Add an item to start pricing quotes.</p>}
        {categories.filter((c) => active.some((i) => i.category === c)).map((category) => (
          <section key={category} aria-label={category} className="px-4 pt-5 sm:px-6">
            <h2 className="border-b border-ink pb-1.5 text-lg font-bold">{category}</h2>
            <ul className="divide-y divide-rule">
              {active.filter((i) => i.category === category).map((item) => (
                <li key={item.id}>
                  {editing === item.id ? <div className="py-4"><ItemForm item={item} categories={categories} onDone={done} onCancel={() => setEditing(null)} /></div> : (
                    <div className="flex flex-wrap items-center gap-x-4 sm:flex-nowrap">
                      <span className="min-w-0 basis-full pt-2 break-words sm:flex-1 sm:basis-auto sm:pt-0">{item.name}</span>
                      <span className="mr-auto sm:mr-0"><strong className="font-semibold">{formatCents(item.unitPriceCents)}</strong> <span className="text-sm text-muted">per {item.unit === "each" ? "item" : item.unit}</span></span>
                      <span className="flex gap-4 text-sm">
                        <button type="button" className="min-h-11 underline underline-offset-4" aria-label={`Edit ${item.name}`} onClick={() => setEditing(item.id)}>Edit</button>
                        <button type="button" className="min-h-11 underline underline-offset-4" aria-label={`Remove ${item.name}`} disabled={pending} onClick={() => setActive(item, false)}>Remove</button>
                      </span>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
        {removed.length > 0 && (
          <details className="px-4 pt-5 sm:px-6">
            <summary className="min-h-11 py-2.5 font-semibold">Removed items ({removed.length})</summary>
            <ul className="divide-y divide-rule">
              {removed.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-4">
                  <span>{item.name}</span>
                  <button type="button" className="min-h-11 text-sm underline underline-offset-4" aria-label={`Restore ${item.name}`} disabled={pending} onClick={() => setActive(item, true)}>Restore</button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </>
  );
}

function ItemForm({ item, categories, onDone, onCancel }: { item?: PriceItem; categories: string[]; onDone: (message: string) => void; onCancel: () => void }) {
  const [error, setError] = useState("");
  const [priceError, setPriceError] = useState("");
  const [pending, start] = useTransition();
  const price = useRef<HTMLInputElement>(null);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "").trim();
    const unitPriceCents = parsePrice(text("price"));
    setError("");
    setPriceError(unitPriceCents ? "" : "Enter a price such as 18.50, up to $100,000.");
    if (!unitPriceCents) return price.current?.focus();
    const input = { name: text("name"), category: text("category"), unitPriceCents };
    start(async () => {
      const result = item ? await updatePriceItem(item.id, input) : await addPriceItem({ ...input, unit: text("unit") as PriceItemInput["unit"] });
      if (result.ok) onDone(`${input.name} ${item ? "saved" : "added"}.`);
      else setError(result.error);
    });
  }

  return (
    <form onSubmit={submit} aria-label={item ? `Edit ${item.name}` : "New item"} className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr_1fr]"
      onKeyDown={(e) => { if (e.key === "Escape") onCancel(); }}>
      <label><span className="label">Name</span><input name="name" required maxLength={120} defaultValue={item?.name} autoFocus className="field" /></label>
      <label><span className="label">Category</span><input name="category" required maxLength={40} defaultValue={item?.category} list="categories" className="field" /></label>
      <datalist id="categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
      {item ? <p><span className="label">Unit</span><span className="block py-2.5">{item.unit}</span></p> : (
        <label><span className="label">Unit</span><select name="unit" className="field">{UNITS.map((u) => <option key={u}>{u}</option>)}</select></label>
      )}
      <label>
        <span className="label">Price ($)</span>
        <input ref={price} name="price" required inputMode="decimal" defaultValue={item && (item.unitPriceCents / 100).toFixed(2)} className="field"
          aria-invalid={!!priceError} aria-describedby={priceError ? "price-error" : undefined} />
        {priceError && <span id="price-error" role="alert" className="mt-1 block text-sm font-semibold text-alarm">{priceError}</span>}
      </label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-4">
        <button disabled={pending} className="button primary">{item ? "Save item" : "Add item"}</button>
        <button type="button" className="button on-sheet" onClick={onCancel}>Cancel</button>
        {error && <p role="alert" className="font-semibold text-alarm">{error}</p>}
      </div>
    </form>
  );
}
