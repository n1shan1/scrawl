import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BadPhoto, cleanJpeg, fromHex, toHex } from "@/lib/jpeg";

const samples = ["flashing", "shingles", "slope"].map((name) => ({ name, bytes: new Uint8Array(readFileSync(`public/samples/${name}.jpg`)) }));
const [{ bytes: sample }] = samples;
const segment = (marker: number, text: string) => Buffer.concat([Buffer.from([0xff, marker, 0, text.length + 2]), Buffer.from(text)]);
const insert = (...parts: Buffer[]) => new Uint8Array(Buffer.concat([sample.subarray(0, 2), ...parts, sample.subarray(2)]));

describe("cleaning a photo", () => {
  it.each(samples)("$name.jpg is ready to use as it is", ({ bytes }) => {
    const clean = cleanJpeg(bytes);
    expect(Buffer.from(clean.bytes).equals(Buffer.from(bytes))).toBe(true);
    expect(Math.max(clean.width, clean.height)).toBeLessThanOrEqual(1600);
    expect(bytes.length).toBeLessThan(500_000);
  });
  it("drops the location, comments and anything after the picture", () => {
    const dirty = Buffer.concat([insert(segment(0xe1, "Exif GPS 39.96,-82.99"), segment(0xed, "Photoshop name"), segment(0xfe, "a comment")), Buffer.from("hidden"), sample]);
    expect(Buffer.from(cleanJpeg(new Uint8Array(dirty)).bytes).equals(Buffer.from(sample))).toBe(true);
  });
  it("refuses files that aren't whole JPEG photos", () => {
    const png = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
    const html = Buffer.from("<script>alert(1)</script>");
    const disguised = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), html]);
    for (const bytes of [new Uint8Array(), png, html, disguised, sample.subarray(0, 2), sample.subarray(0, 300), sample.subarray(0, sample.length - 2), Buffer.from([0xff, 0xd8, 0xff, 0xd9])]) {
      expect(() => cleanJpeg(new Uint8Array(bytes))).toThrow(BadPhoto);
    }
  });
  it("refuses a photo that is too many pixels wide", () => {
    const wide = new Uint8Array(sample);
    const frame = wide.findIndex((b, i) => b === 0xff && (wide[i + 1] === 0xc0 || wide[i + 1] === 0xc2));
    wide[frame + 7] = 0xff;
    expect(() => cleanJpeg(wide)).toThrow("1600 pixels");
  });
  it("survives the trip through the database", () => expect(fromHex(toHex(sample.subarray(0, 50)))).toEqual(new Uint8Array(sample.subarray(0, 50))));
});
