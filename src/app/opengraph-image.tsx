import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "Scrawl. Turn tonight's rough notes into a quote.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const row = { display: "flex", justifyContent: "space-between", borderBottom: "2px solid #c9d2d2", padding: "18px 0", fontSize: 28 } as const;

export default async function Image() {
  const font = await readFile(join(process.cwd(), "src/fonts/Archivo_700Bold.ttf"));
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", gap: 70, padding: 80, background: "#26343a", color: "#fff", fontFamily: "Archivo" }}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 28 }}>
          <div style={{ fontSize: 44 }}>Scrawl</div>
          <div style={{ fontSize: 80, lineHeight: 1.06 }}>Turn tonight&apos;s rough notes into a quote.</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", width: 440, padding: 36, background: "#fff", color: "#1c272b", borderRadius: 4 }}>
          <div style={row}><span>Step flashing</span><span>$370.00</span></div>
          <div style={row}><span>Two shingles</span><span>$76.00</span></div>
          <div style={row}><span>Steep roof</span><span style={{ background: "#ffd84a", padding: "0 10px" }}>How much?</span></div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Archivo", data: font, weight: 700 }] },
  );
}
