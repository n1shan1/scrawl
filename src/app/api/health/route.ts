import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

/** For an uptime monitor. It only says whether the database answers. */
export async function GET() {
  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SECRET_KEY"), { auth: { persistSession: false } });
  const { error } = await db.from("price_item").select("id").limit(1).abortSignal(AbortSignal.timeout(8000));
  if (error) console.error("Health check failed", error.message);
  return Response.json({ ok: !error }, { status: error ? 503 : 200, headers: { "Cache-Control": "no-store" } });
}
