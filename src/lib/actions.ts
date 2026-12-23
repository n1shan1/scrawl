"use server";

import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Database } from "./database.types";
import { BadDraft, checkDraft, draftSchema, type Draft } from "./draft";
import { env, limit } from "./env";
import { draftInput, INSTRUCTIONS } from "./instructions";
import { getProvider, providerName } from "./model";
import { ModelError } from "./model/types";
import { MAX_NOTES, priceItemInput, quoteInput, type PriceItem, type PriceItemInput, type QuoteInput } from "./quote";
import { requireVisitor, session } from "./session";
import { getQuote, photoFiles, priceList } from "./store";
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
/** Skips row-level security, so use it only for limits. */
const admin = () => createClient<Database>(env("SUPABASE_URL"), env("SUPABASE_SECRET_KEY"), { auth: { persistSession: false } });
const invalid = (error: z.ZodError): Failed => ({ ok: false, error: error.issues[0].message });

export async function startDemo(): Promise<{ error: string }> {
  const db = await session();
  const { data: visitor } = await db.auth.getUser();
  if (!visitor.user) {
    const secret = env("SUPABASE_SECRET_KEY");
    const client = createHash("sha256").update(secret + clientAddress(await headers())).digest("hex");
    const { data: allowed, error } = await admin().rpc("allow_demo_start", { p_client: client, p_limit: limit("DEMO_START_LIMIT", 10) });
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

const REFUSED: Record<string, string> = {
  owner: "This demo has used all its drafts. You can still add lines yourself.",
  day: "Drafting has reached today's limit for all visitors. You can still add lines yourself.",
  month: "Drafting has reached this month's budget. You can still add lines yourself.",
};
/** More than one request can cost: 8,000 tokens out and a full price list in, at the usual model's price. The largest photo is 3,364 tokens. */
const RESERVE_MICROS = 250_000;
const RESERVE_PER_PHOTO = 14_000;

/** Drafts lines from notes and photos. It saves nothing: the owner checks the draft in the editor first. */
export async function draftFromNotes(id: string, notes: string): Promise<Failed | { ok: true; draft: Draft }> {
  const text = z.string().trim().max(MAX_NOTES, `Use ${MAX_NOTES} characters or fewer.`).safeParse(notes);
  if (!text.success) return invalid(text.error);
  const db = await requireVisitor();
  const [{ data: visitor }, quote, list, photos] = await Promise.all([db.auth.getUser(), getQuote(id), priceList(), photoFiles(id)]);
  if (quote.approved || !visitor.user) return { ok: false, error: MESSAGES.locked };
  if (text.data.length < 5 && !photos.length) return { ok: false, error: "Write a few words about the job, or add a photo, first." };
  // Prices and customer details stay here. The model sees item names, units, the notes and the photos.
  const items = list.filter((i) => i.active).map((i, n) => ({ ref: `P${n + 1}`, id: i.id, name: i.name, unit: i.unit, category: i.category }));

  const free = providerName() === "scripted";
  const { data: use, error } = await admin().rpc("begin_ai_use", {
    p_owner: visitor.user.id, p_reserve: free ? 0 : RESERVE_MICROS + photos.length * RESERVE_PER_PHOTO, p_owner_limit: limit("DRAFTS_PER_DEMO", 10),
    p_day_limit: limit("DRAFTS_PER_DAY", 200), p_month_cap: limit("AI_MONTHLY_CAP_USD", 10) * 1_000_000,
  }).single();
  if (error) return failed(error);
  if (use.refused) return { ok: false, error: REFUSED[use.refused] };

  let cost: number | null = null; // Unknown means the full amount set aside is kept.
  try {
    const response = await getProvider().draft({ instructions: INSTRUCTIONS, input: draftInput(text.data, items), schema: draftSchema, notes: text.data, items, photos });
    cost = response.costMicros;
    return { ok: true, draft: checkDraft(response.output, text.data, items, photos) };
  } catch (problem) {
    if (problem instanceof ModelError) cost = problem.costMicros;
    else if (!(problem instanceof BadDraft)) throw problem;
    console.error("Drafting failed:", problem.message);
    return { ok: false, error: "The draft didn't work this time. Your notes are still here. Try again, or add lines yourself." };
  } finally {
    if (cost !== null) await admin().rpc("finish_ai_use", { p_id: use.id, p_cost: cost });
  }
}

export async function deletePhoto(id: string): Promise<Failed | { ok: true }> {
  const db = await requireVisitor();
  const { error } = await db.rpc("delete_photo", { p_id: id });
  return error ? failed(error) : { ok: true };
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
