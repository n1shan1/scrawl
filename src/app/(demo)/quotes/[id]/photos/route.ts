import { BadPhoto, cleanJpeg, toHex } from "@/lib/jpeg";
import { MAX_PHOTO_BYTES, MAX_PHOTOS } from "@/lib/photo-limits";
import { session } from "@/lib/session";

const TOO_BIG = "This photo is too large to upload.";
const MESSAGES: Record<string, string> = {
  not_found: "This quote no longer exists.",
  locked: "This quote has been approved, so photos can't be added.",
  photo_too_big: TOO_BIG,
  photos_quote: `A quote can have ${MAX_PHOTOS} photos. Remove one to add another.`,
  photos_demo: "This demo can hold 24 photos. Remove some to add more.",
  photos_full: "The demo is out of space for photos today. You can still draft from notes.",
};
const refuse = (error: string, status: number) => Response.json({ error }, { status });

/** Takes one JPEG as the request body. The browser has already made it small enough. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Only the site's own pages can send this type, because other sites would need permission first.
  if (request.headers.get("content-type") !== "image/jpeg") return refuse("Use a JPEG.", 415);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_PHOTO_BYTES) return refuse(TOO_BIG, 413);
  const db = await session();
  if (!(await db.auth.getUser()).data.user) return refuse("Your demo has ended. Start a new one from the first page.", 401);
  if (!/^[0-9a-f-]{36}$/.test(id)) return refuse(MESSAGES.not_found, 404);

  const file = new Uint8Array(await request.arrayBuffer());
  if (file.length > MAX_PHOTO_BYTES) return refuse(TOO_BIG, 413);
  let photo;
  try {
    photo = cleanJpeg(file);
  } catch (error) {
    if (error instanceof BadPhoto) return refuse(error.message, 422);
    throw error;
  }
  const { width, height } = photo;
  const { data, error } = await db.rpc("add_photo", { p_quote: id, p_bytes: toHex(photo.bytes), p_width: width, p_height: height }).single();
  if (error) {
    if (!MESSAGES[error.message]) console.error("Photo upload failed", error.code, error.message);
    return refuse(MESSAGES[error.message] ?? "That didn't upload. Try again in a minute.", MESSAGES[error.message] ? 409 : 500);
  }
  return Response.json({ ...data, width, height, seen: [], assumed: [] }, { status: 201 });
}
