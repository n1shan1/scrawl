import { fromHex } from "@/lib/jpeg";
import { session } from "@/lib/session";

/** One photo. Row-level security decides who can see it. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string; photo: string }> }) {
  const { id, photo } = await params;
  const uuid = /^[0-9a-f-]{36}$/;
  const { data } = uuid.test(id) && uuid.test(photo)
    ? await (await session()).from("quote_photo").select("quote_photo_file(bytes)").eq("id", photo).eq("quote_id", id).maybeSingle().throwOnError()
    : { data: null };
  if (!data?.quote_photo_file) return new Response("There's no photo at this address.", { status: 404 });
  return new Response(fromHex(data.quote_photo_file.bytes) as BodyInit, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store" } });
}
