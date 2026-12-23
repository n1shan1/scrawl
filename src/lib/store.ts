import "server-only";
import { notFound } from "next/navigation";
import { fromHex } from "./jpeg";
import { requireVisitor } from "./session";
import type { PriceItem, UNITS } from "./quote";

type Unit = (typeof UNITS)[number];

export async function priceList(): Promise<PriceItem[]> {
  const db = await requireVisitor();
  const { data } = await db.from("price_item").select("*").order("created_at").throwOnError();
  return data.map((i) => ({
    id: i.id, category: i.category, name: i.name, unit: i.unit as Unit, unitPriceCents: i.unit_price_cents, active: i.active,
  }));
}

export async function quoteList() {
  const db = await requireVisitor();
  const { data } = await db.from("quote")
    .select("id, number, status, total_cents, valid_until, created_at, notes, questions, lead(service, customer(name)), quote_line(quantity, unit_price_cents)")
    .order("number", { ascending: false }).throwOnError();
  return data.map((q) => ({
    id: q.id, number: q.number, approved: q.status === "approved", totalCents: q.total_cents, validUntil: q.valid_until,
    createdAt: q.created_at, service: q.lead.service, customerName: q.lead.customer.name,
    gaps: q.quote_line.filter((l) => l.quantity === null || l.unit_price_cents === null).length + q.questions.length,
    onlyNotes: !q.quote_line.length && !!q.notes,
  }));
}

export async function getQuote(id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const db = await requireVisitor();
  const { data: q } = await db.from("quote")
    .select("*, lead(service, customer(*)), quote_line(*), quote_photo(id, number, width, height, seen, assumed), activity(id, action, total_cents, created_at)")
    .eq("id", id).order("position", { referencedTable: "quote_line" })
    .order("number", { referencedTable: "quote_photo" })
    .order("id", { referencedTable: "activity", ascending: false }).maybeSingle().throwOnError();
  if (!q) notFound();
  const { customer } = q.lead;
  return {
    id: q.id, number: q.number, approved: q.status === "approved", version: q.version, approvedAt: q.approved_at, createdAt: q.created_at,
    customerName: customer.name, phone: customer.phone, email: customer.email, address: customer.address,
    service: q.lead.service, scope: q.scope, assumptions: q.assumptions, validUntil: q.valid_until, taxBp: q.tax_bp, notes: q.notes, questions: q.questions,
    subtotalCents: q.subtotal_cents, taxCents: q.tax_cents, totalCents: q.total_cents,
    lines: q.quote_line.map((l) => ({
      id: l.id, priceItemId: l.price_item_id, description: l.description, note: l.note, unit: l.unit as Unit,
      quantityHundredths: l.quantity === null ? null : Math.round(l.quantity * 100),
      unitPriceCents: l.unit_price_cents, totalCents: l.total_cents, source: l.source, reason: l.reason, photoId: l.photo_id, seen: l.seen,
    })),
    photos: q.quote_photo,
    activity: q.activity,
  };
}
export type Quote = Awaited<ReturnType<typeof getQuote>>;
export type Photo = Quote["photos"][number];

/** The files, for the model. Row-level security limits them to the visitor's own. */
export async function photoFiles(quoteId: string) {
  const db = await requireVisitor();
  const { data } = await db.from("quote_photo").select("id, number, quote_photo_file(bytes)").eq("quote_id", quoteId).order("number").throwOnError();
  return data.flatMap((p) => (p.quote_photo_file ? [{ id: p.id, number: p.number, jpeg: fromHex(p.quote_photo_file.bytes) }] : []));
}
