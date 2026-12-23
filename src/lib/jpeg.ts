// Reads and cleans JPEG files without decoding them. Photos from phones can hold the place they were taken.

import { MAX_SIDE } from "./photo-limits";

export class BadPhoto extends Error {}

/** Returns the size in pixels, and the file without location, camera details, comments or anything after the picture. */
export function cleanJpeg(file: Uint8Array): { bytes: Uint8Array; width: number; height: number } {
  const bad = () => new BadPhoto("This file isn't a photo the app can read. Use a JPEG.");
  if (file[0] !== 0xff || file[1] !== 0xd8) throw bad();
  const keep = [file.subarray(0, 2)];
  let width = 0, height = 0, pictures = 0, at = 2;
  while (at + 1 < file.length) {
    if (file[at] !== 0xff) throw bad();
    const marker = file[at + 1];
    if (marker === 0xff) { at++; continue; } // Padding.
    if (marker === 0xd9) { // The end of the picture.
      if (!width || !height || !pictures) throw bad();
      if (Math.max(width, height) > MAX_SIDE) throw new BadPhoto(`Photos can be ${MAX_SIDE} pixels wide or high at most.`);
      keep.push(file.subarray(at, at + 2));
      return { bytes: new Uint8Array(Buffer.concat(keep)), width, height };
    }
    const length = (file[at + 2] << 8) | file[at + 3];
    let end = at + 2 + length;
    if (!(length >= 2) || end > file.length) throw bad();
    // C0 to CF describe the frame, apart from three that hold tables.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      if (length < 8) throw bad();
      height = (file[at + 5] << 8) | file[at + 6];
      width = (file[at + 7] << 8) | file[at + 8];
    }
    if (marker === 0xda) { // Picture data runs to the next real marker. FF 00 and FF D0 to D7 are part of it.
      pictures++;
      while (end < file.length && !(file[end] === 0xff && file[end + 1] !== 0 && !(file[end + 1] >= 0xd0 && file[end + 1] <= 0xd7))) end++;
    }
    // E0, E2 and EE hold colour information. The other E1 to EF, and comments, are about the photographer.
    const personal = marker === 0xfe || (marker >= 0xe1 && marker <= 0xef && marker !== 0xe2 && marker !== 0xee);
    if (!personal) keep.push(file.subarray(at, end));
    at = end;
  }
  throw bad();
}

// How the database API writes file contents.
export const toHex = (bytes: Uint8Array) => `\\x${Buffer.from(bytes).toString("hex")}`;
export const fromHex = (text: string) => new Uint8Array(Buffer.from(text.slice(2), "hex"));
