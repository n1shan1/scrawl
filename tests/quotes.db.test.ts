import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { businessToday } from "@/lib/company";
import type { Database, Json } from "@/lib/database.types";
import { lineTotal, quoteTotals } from "@/lib/money";

// Needs the local database: npm run db:start
type Db = SupabaseClient<Database>;
const client = (key: string) => createClient<Database>(process.env.SUPABASE_URL!, process.env[key]!, { auth: { persistSession: false } });
const admin = client("SUPABASE_SECRET_KEY");
const userIds: string[] = [];

async function visitor(): Promise<Db> {
  const db = client("SUPABASE_PUBLISHABLE_KEY");
  const { data, error } = await db.auth.signInAnonymously();
  if (error) throw error;
  userIds.push(data.user!.id);
  await db.rpc("start_demo").throwOnError();
  return db;
}

let ana: Db;
let ben: Db;
beforeAll(async () => { [ana, ben] = await Promise.all([visitor(), visitor()]); });
afterAll(async () => { await Promise.all(userIds.map((id) => admin.auth.admin.deleteUser(id))); });

const items = async (db: Db) => (await db.from("price_item").select("*").order("created_at").throwOnError()).data;
const read = async (db: Db, id: string) =>
  (await db.from("quote").select("*, quote_line(*)").eq("id", id).order("position", { referencedTable: "quote_line" }).single().throwOnError()).data;
const line = (priceItemId: string | null, quantityHundredths: number | null, more = {}) =>
  ({ priceItemId, quantityHundredths, description: "Skylight kit", note: "", unit: "each", ...more });
const input = (lines: Json[], more = {}) => ({
  customerName: "Test Customer", phone: "", email: "", address: "", service: "", scope: "", assumptions: "", validUntil: businessToday(), taxBp: 0, lines, ...more,
});
const save = (db: Db, id: string, version: number, p: Json) => db.rpc("save_quote", { p_id: id, p_version: version, p });

describe("demo data", () => {
  it("has 25 priced items and 16 quotes, all with totals the app agrees with", async () => {
    expect(await items(ana)).toHaveLength(25);
    const { data } = await ana.from("quote").select("*, quote_line(*)").throwOnError();
    expect(data).toHaveLength(16);
    for (const q of data) {
      const lines = q.quote_line.map((l) => l.quantity && l.unit_price_cents ? lineTotal(Math.round(l.quantity * 100), l.unit_price_cents) : 0);
      expect(q.total_cents, `quote ${q.number}`).toBe(quoteTotals(lines, q.tax_bp).total);
      if (q.status === "approved") expect(q.quote_line.every((l) => l.total_cents! > 0), `quote ${q.number}`).toBe(true);
    }
  });
  it("starting twice changes nothing, and resetting brings it all back", async () => {
    const db = await visitor();
    await db.rpc("start_demo").throwOnError();
    expect(await items(db)).toHaveLength(25);
    await db.rpc("create_quote").throwOnError();
    await db.rpc("reset_demo").throwOnError();
    expect((await db.from("quote").select("id").throwOnError()).data).toHaveLength(16);
  });
  it("limits how many demos one visitor starts", async () => {
    const p_client = `test-${Math.random()}`;
    const answers = [];
    for (let i = 0; i < 3; i++) answers.push((await admin.rpc("allow_demo_start", { p_client, p_limit: 2 }).throwOnError()).data);
    expect(answers).toEqual([true, true, false]);
    expect((await ana.rpc("allow_demo_start", { p_client, p_limit: 9 })).error).toBeTruthy();
    await admin.from("demo_start").delete().eq("client", p_client);
  });
  it("clears demos after a day, and leaves newer ones", async () => {
    expect((await ana.rpc("clear_old_demos")).error).toBeTruthy();
    await admin.rpc("clear_old_demos").throwOnError();
    expect(await items(ana)).toHaveLength(25);
  });
});

describe("AI limits", () => {
  const begin = async (p_owner: string, limits: { owner?: number; day?: number; cap?: number }, p_reserve = 0) =>
    (await admin.rpc("begin_ai_use", { p_owner, p_reserve, p_owner_limit: limits.owner ?? 1e6, p_day_limit: limits.day ?? 1e6, p_month_cap: limits.cap ?? 1e12 }).single().throwOnError()).data;

  it("stops at each limit, even when requests arrive together", async () => {
    const owner = userIds[0];
    const answers = await Promise.all([1, 2, 3, 4, 5].map(() => begin(owner, { owner: 2 })));
    expect(answers.map((a) => a.refused).filter(Boolean)).toEqual(["owner", "owner", "owner"]);
    expect((await begin(userIds[1], { day: 0 })).refused).toBe("day");
    expect((await begin(userIds[1], { cap: 99 }, 100)).refused).toBe("month");
    const { id } = await begin(userIds[1], {}, 5000);
    await admin.rpc("finish_ai_use", { p_id: id, p_cost: 1234 }).throwOnError();
    expect((await admin.from("ai_use").select("cost_micros").eq("id", id).single().throwOnError()).data.cost_micros).toBe(1234);
    await admin.from("ai_use").delete().in("id", [id, ...answers.flatMap((a) => a.id ?? [])]).throwOnError();
  });
  it("can't be reached by visitors", async () => {
    expect((await ana.rpc("finish_ai_use", { p_id: 1, p_cost: 0 })).error).toBeTruthy();
    expect((await ana.from("ai_use").select("id")).error).toBeTruthy();
  });
});

describe("a quote", () => {
  let id: string;
  beforeEach(async () => { id = (await ana.rpc("create_quote").throwOnError()).data!; });

  it("gets a new number each time, even when several are made at once", async () => {
    const made = await Promise.all([1, 2, 3, 4].map(() => ana.rpc("create_quote").throwOnError()));
    const numbers = await Promise.all(made.map(async (m) => (await read(ana, m.data!)).number));
    expect(new Set(numbers).size).toBe(4);
  });

  it("takes names, units and prices from the price list, whatever is sent", async () => {
    const [item] = await items(ana);
    await save(ana, id, 1, input([line(item.id, 150, { description: "Cheap", unit: "job", unitPriceCents: 1, totalCents: 1 })])).throwOnError();
    const q = await read(ana, id);
    expect(q.quote_line[0]).toMatchObject({ description: item.name, unit: item.unit, unit_price_cents: item.unit_price_cents });
    expect(q.total_cents).toBe(lineTotal(150, item.unit_price_cents));
  });

  it("agrees with the app's totals across many quantities, prices and tax rates", async () => {
    const all = await items(ana);
    let version = 1;
    for (let round = 0; round < 12; round++) {
      const lines = Array.from({ length: 40 }, (_, i) => ({ item: all[(i * 7 + round) % all.length], q: ((i + 1) * 7919 * (round + 3)) % 99_999 + 1 }));
      const taxBp = [0, 750, 725, 1, 2500, 575][round % 6];
      version = (await save(ana, id, version, input(lines.map((l) => line(l.item.id, l.q)), { taxBp })).throwOnError()).data!;
      const q = await read(ana, id);
      const expected = quoteTotals(lines.map((l) => lineTotal(l.q, l.item.unit_price_cents)), taxBp);
      expect({ subtotal: q.subtotal_cents, tax: q.tax_cents, total: q.total_cents }).toEqual(expected);
    }
  });

  it("rejects bad items and quantities without changing the quote", async () => {
    const [item] = await items(ana);
    const [other] = await items(ben);
    await save(ana, id, 1, input([line(item.id, 100)])).throwOnError();
    const before = await read(ana, id);
    const tries: Json[][] = [[line(other.id, 100)], [line(crypto.randomUUID(), 100)], [line("nonsense", 100)], [line(item.id, -100)], [line(item.id, 0)], [line(item.id, 1_000_000_000)], Array(61).fill(line(item.id, 100))];
    for (const lines of tries) expect((await save(ana, id, 2, input(lines))).error, JSON.stringify(lines[0])).toBeTruthy();
    expect((await save(ana, id, 2, input([], { taxBp: -1 }))).error).toBeTruthy();
    expect(await read(ana, id)).toEqual(before);
  });

  it("refuses a save from an out-of-date tab", async () => {
    await save(ana, id, 1, input([])).throwOnError();
    expect((await save(ana, id, 1, input([]))).error?.message).toBe("conflict");
  });

  it("cannot be approved with anything missing", async () => {
    const [item] = await items(ana);
    let version = 1;
    const attempt = async (p: Json) => {
      version = (await save(ana, id, version, p).throwOnError()).data!;
      return (await ana.rpc("approve_quote", { p_id: id, p_version: version, p_total: (await read(ana, id)).total_cents })).error?.message;
    };
    expect(await attempt(input([]))).toBe("incomplete");
    expect(await attempt(input([line(item.id, 100), line(null, 100)]))).toBe("incomplete");
    expect(await attempt(input([line(item.id, null)]))).toBe("incomplete");
    expect(await attempt(input([line(item.id, 100)], { customerName: " " }))).toBe("incomplete");
    expect(await attempt(input([line(item.id, 100)], { validUntil: "2020-01-01" }))).toBe("expired");
    expect(await attempt(input([line(item.id, 100)], { questions: ["How long is the wall?"] }))).toBe("incomplete");
    expect(await attempt(input([line(item.id, 100)]))).toBeUndefined();
  });

  it("follows the price list until it is approved, then keeps its prices", async () => {
    const { data: item } = await ana.from("price_item").insert({ category: "Labor", name: `Test ${id}`, unit: "hour", unit_price_cents: 1000 }).select().single().throwOnError();
    const price = (cents: number) => ana.from("price_item").update({ unit_price_cents: cents }).eq("id", item.id).throwOnError();
    const approve = (p_version: number, p_total: number) => ana.rpc("approve_quote", { p_id: id, p_version, p_total });
    await save(ana, id, 1, input([line(item.id, 200)])).throwOnError();

    await price(1500);
    expect((await read(ana, id)).total_cents).toBe(3000);
    expect((await approve(2, 2000)).error?.message).toBe("total_changed"); // The total the owner last saw.
    expect((await approve(2, 3000)).error).toBeNull();

    await price(9900);
    expect((await read(ana, id)).total_cents).toBe(3000);
    expect((await save(ana, id, 3, input([]))).error?.message).toBe("locked");
    expect((await ana.rpc("delete_quote", { p_id: id })).error?.message).toBe("locked");

    await ana.rpc("reopen_quote", { p_id: id }).throwOnError();
    const reopened = await read(ana, id);
    expect(reopened).toMatchObject({ status: "draft", total_cents: 19800, approved_at: null });
    const { data: log } = await ana.from("activity").select("action, total_cents").eq("quote_id", id).order("id").throwOnError();
    expect(log).toEqual([{ action: "created", total_cents: null }, { action: "approved", total_cents: 3000 }, { action: "reopened", total_cents: 3000 }]);
    await ana.rpc("delete_quote", { p_id: id }).throwOnError();
  });

  it("is out of reach for anyone else", async () => {
    expect((await ben.from("quote").select("id").eq("id", id).throwOnError()).data).toEqual([]);
    expect((await save(ben, id, 1, input([]))).error?.message).toBe("not_found");
    expect((await ben.rpc("approve_quote", { p_id: id, p_version: 1, p_total: 0 })).error?.message).toBe("not_found");
    expect((await ben.rpc("reopen_quote", { p_id: id })).error?.message).toBe("not_found");
    expect((await ben.rpc("delete_quote", { p_id: id })).error).toBeTruthy();
    const [item] = await items(ana);
    expect((await ben.from("price_item").update({ unit_price_cents: 1 }).eq("id", item.id).select().throwOnError()).data).toEqual([]);
    const nobody = client("SUPABASE_PUBLISHABLE_KEY");
    expect((await nobody.from("quote").select("id")).error).toBeTruthy();
    expect((await nobody.rpc("create_quote")).error).toBeTruthy();
  });

  it("cannot have its total or status written directly", async () => {
    expect((await ana.from("quote").update({ total_cents: 1 }).eq("id", id)).error).toBeTruthy();
    expect((await ana.from("quote").update({ status: "approved" }).eq("id", id)).error).toBeTruthy();
    expect((await ana.from("quote_line").delete().eq("quote_id", id)).error).toBeTruthy();
    const [item] = await items(ana);
    expect((await ana.from("price_item").update({ unit: "job" }).eq("id", item.id)).error).toBeTruthy();
  });
});
