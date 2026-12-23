import { MAX_PHOTO_BYTES, MAX_SIDE } from "./photo-limits";
import type { Photo } from "./store";

/** Makes a photo small enough to upload. Drawing it again also drops the location a phone saves in it. */
async function shrink(file: Blob): Promise<Blob> {
  const picture = await createImageBitmap(file).catch(() => null);
  if (!picture) throw new Error("This browser can't open that file. Use a JPEG or PNG photo.");
  const scale = Math.min(1, MAX_SIDE / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  const draw = canvas.getContext("2d")!;
  draw.fillStyle = "#fff"; // JPEG has no see-through parts.
  draw.fillRect(0, 0, canvas.width, canvas.height);
  draw.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  for (const quality of [0.82, 0.6, 0.4]) {
    const small = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
    if (small && small.size <= MAX_PHOTO_BYTES) return small;
  }
  throw new Error("This photo is too large to upload.");
}

/** Uploads one photo. Throws an Error with a message to show. Sample photos are already the right size. */
export async function uploadPhoto(quoteId: string, file: Blob, { sample = false } = {}): Promise<Photo> {
  const body = sample ? file : await shrink(file);
  const response = await fetch(`/quotes/${quoteId}/photos`, { method: "POST", headers: { "Content-Type": "image/jpeg" }, body })
    .catch(() => { throw new Error("That didn't upload. Check your connection and try again."); });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error ?? "That didn't upload. Try again in a minute.");
  return result;
}
