"use server";

import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Database } from "./database.types";
import { env } from "./env";
import { priceItemInput, quoteInput, type PriceItem, type PriceItemInput, type QuoteInput } from "./quote";
import { requireVisitor, session } from "./session";
import { priceList } from "./store";
import { clientAddress } from "./visitor";

const MESSAGES: Record<string, string> = {
  not_found: "This quote no longer exists.",
  locked: "This quote has been approved, so it can't be changed. Reload the page to see it.",
  conflict: "This quote was changed in another tab. Reload the page to see the latest version.",
  total_changed: "A price changed since you opened this quote. Check the new total, then approve it.",
  expired: "The valid-until date has passed. Choose a new one.",
  incomplete: "Something is still missing. Check the list, then try again.",
  bad_item: "One of these items is no longer on your price list. Reload the page.",
  too_many: "This demo has reached its size limit. Reset the demo to carry on.",
};
type Failed = { ok: false; error: string };

function failed(error: { message: string; code?: string }): Failed {
  if (error.code === "23505") return { ok: false, error: "That name is already on your price list." };
  if (!MESSAGES[error.message]) console.error("Database error", error.code, error.message);
  return { ok: false, error: MESSAGES[error.message] ?? "That didn't save. Check your connection and try again." };
}
const invalid = (error: z.ZodError): Failed => ({ ok: false, error: error.issues[0].message });

export async function startDemo(): Promise<{ error: string }> {
  const db = await session();
  const { data: visitor } = await db.auth.getUser();
  if (!visitor.user) {
    const secret = env("SUPABASE_SECRET_KEY");
    const client = createHash("sha256").update(secret + clientAddress(await headers())).digest("hex");
    const admin = createClient<Database>(env("SUPABASE_URL"), secret, { auth: { persistSession: false } });
    const { data: allowed, error } = await admin.rpc("allow_demo_start", { p_client: client, p_limit: Number(process.env.DEMO_START_LIMIT || 10) });
    if (error) return { error: "The demo couldn't start. Try again in a minute." };
    if (!allowed) return { error: "You've started several demos in the last hour. Try again later." };
    const { error: signIn } = await db.auth.signInAnonymously();
    if (signIn) return { error: "The demo couldn't start. Try again in a minute." };
  }
  const { error } = await db.rpc("start_demo");
  if (error) return { error: "The demo couldn't start. Try again in a minute." };
  redirect("/quotes");
}

export async function resetDemo() {
  const db = await requireVisitor();
  await db.rpc("reset_demo").throwOnError();
  redirect("/quotes");
}

export async function createQuote() {
  const db = await requireVisitor();
  const { data, error } = await db.rpc("create_quote");
  if (error) redirect("/quotes?full=1");
  redirect(`/quotes/${data}`);
}

/** Returns the current price list too, because prices may have changed since the page opened. */
export async function saveQuote(id: string, version: number, input: QuoteInput): Promise<Failed | { ok: true; version: number; items: PriceItem[] }> {
  const parsed = quoteInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const db = await requireVisitor();
  const { data, error } = await db.rpc("save_quote", { p_id: id, p_version: version, p: parsed.data });
  if (error) return failed(error);
  revalidatePath("/quotes", "layout");
  return { ok: true, version: data, items: await priceList() };
}

export async function approveQuote(id: string, version: number, totalCents: number): Promise<Failed | { ok: true }> {
  const db = await requireVisitor();
  const { error } = await db.rpc("approve_quote", { p_id: id, p_version: version, p_total: totalCents });
  if (error) return failed(error);
  revalidatePath("/quotes", "layout");
  return { ok: true };
}

export async function reopenQuote(id: string): Promise<Failed | { ok: true }> {
  const db = await requireVisitor();
  const { error } = await db.rpc("reopen_quote", { p_id: id });
  if (error) return failed(error);
  revalidatePath("/quotes", "layout");
  return { ok: true };
}

export async function deleteQuote(id: string): Promise<Failed> {
  const db = await requireVisitor();
  const { error } = await db.rpc("delete_quote", { p_id: id });
  if (error) return failed(error);
  redirect("/quotes");
}

export async function addPriceItem(input: PriceItemInput): Promise<Failed | { ok: true; item: PriceItem }> {
  const parsed = priceItemInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const db = await requireVisitor();
  const { category, name, unit, unitPriceCents } = parsed.data;
  const { data, error } = await db.from("price_item").insert({ category, name, unit, unit_price_cents: unitPriceCents }).select("id").single();
  if (error) return failed(error);
  revalidatePath("/price-list");
  return { ok: true, item: { ...parsed.data, id: data.id, active: true } };
}

const priceItemChange = priceItemInput.omit({ unit: true }).extend({ active: z.boolean() }).partial();

export async function updatePriceItem(id: string, change: z.infer<typeof priceItemChange>): Promise<Failed | { ok: true }> {
  const parsed = priceItemChange.safeParse(change);
  if (!parsed.success) return invalid(parsed.error);
  const db = await requireVisitor();
  const { unitPriceCents, ...rest } = parsed.data;
  const { data, error } = await db.from("price_item").update({ ...rest, unit_price_cents: unitPriceCents }).eq("id", id).select("id");
  if (error) return failed(error);
  if (!data.length) return { ok: false, error: "That item is no longer on your price list. Reload the page." };
  revalidatePath("/", "layout");
  return { ok: true };
}
