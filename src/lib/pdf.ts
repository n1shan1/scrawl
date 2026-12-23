import "server-only";
import path from "node:path";
import PDFDocument from "pdfkit";
import { COMPANY, formatDay } from "./company";
import { formatCents, formatHundredths } from "./money";
import { formatQuantity } from "./quote";
import type { Quote } from "./store";

const INK = "#1c272b";
const MUTED = "#56656b";
const RULE = "#c9d2d2";
const font = (name: string) => path.join(process.cwd(), "src/fonts", `Archivo_${name}.ttf`);

const LEFT = 54;
const RIGHT = 558; // US Letter is 612 points wide.
const BOTTOM = 716; // Leaves room for the footer.
const COLUMNS = { quantity: { x: 318, width: 84 }, price: { x: 406, width: 70 }, total: { x: 480, width: 78 } };

interface Glyphs { hasGlyphForCodePoint(code: number): boolean }

export function quotePdf(quote: Quote): Promise<Buffer> {
  if (!quote.approved || !quote.approvedAt) throw new Error("Only approved quotes can be exported.");
  const doc = new PDFDocument({
    size: "LETTER", margins: { top: 54, left: LEFT, right: 54, bottom: 0 }, bufferPages: true, lang: "en-US",
    info: { Title: `Quote ${quote.number}`, Author: COMPANY.name },
  });
  const done = new Promise<Buffer>((resolve, reject) => {
    const parts: Buffer[] = [];
    doc.on("data", (part: Buffer) => parts.push(part)).on("end", () => resolve(Buffer.concat(parts))).on("error", reject);
  });
  doc.registerFont("regular", font("400Regular")).registerFont("semibold", font("600SemiBold")).registerFont("bold", font("700Bold"));
  doc.font("regular");
  const glyphs = (doc as unknown as { _font: { font: Glyphs } })._font.font;
  // Letters the font can't draw become "?", rather than an empty box.
  const clean = (text: string) =>
    [...text.replace(/\r\n?/g, "\n").replaceAll("\t", " ")].map((c) => (c === "\n" || glyphs.hasGlyphForCodePoint(c.codePointAt(0)!) ? c : "?")).join("");

  let y = 54;
  const write = (text: string, x: number, width: number, options: { font?: string; size?: number; color?: string; align?: "left" | "right" } = {}) => {
    doc.font(options.font ?? "regular").fontSize(options.size ?? 10).fillColor(options.color ?? INK)
      .text(text, x, y, { width, align: options.align, lineGap: 2 });
    return doc.y;
  };
  const heightOf = (text: string, width: number, size = 10, face = "regular") => doc.font(face).fontSize(size).heightOfString(text, { width, lineGap: 2 });
  const rule = (at: number, color = RULE, weight = 0.75) => doc.moveTo(LEFT, at).lineTo(RIGHT, at).lineWidth(weight).strokeColor(color).stroke();
  const room = (needed: number, onNewPage?: () => void) => {
    if (y + needed <= BOTTOM) return;
    doc.addPage();
    y = 54;
    onNewPage?.();
  };

  // Company on the left, quote number and dates on the right.
  const top = y;
  y = write(COMPANY.name, LEFT, 290, { font: "bold", size: 17 }) + 2;
  y = write(`${COMPANY.address}\n${COMPANY.phone}\n${COMPANY.email}`, LEFT, 290, { color: MUTED });
  const headerEnd = y;
  y = top;
  y = write(`Quote ${quote.number}`, 350, 208, { font: "bold", size: 17, align: "right" }) + 2;
  const approved = new Intl.DateTimeFormat("en-CA", { timeZone: COMPANY.timeZone }).format(new Date(quote.approvedAt));
  y = write(`Date: ${formatDay(approved)}\nValid until: ${formatDay(quote.validUntil)}`, 350, 208, { align: "right", color: MUTED });
  y = Math.max(headerEnd, y) + 16;
  rule(y, INK, 1.5);
  y += 16;

  const start = y;
  y = write("Prepared for", LEFT, 240, { font: "semibold", color: MUTED });
  y = write(clean(quote.customerName), LEFT, 240, { font: "semibold", size: 12 });
  y = write(clean([quote.address, quote.phone, quote.email].filter(Boolean).join("\n")), LEFT, 240);
  const customerEnd = y;
  y = start;
  if (quote.service) {
    y = write("Job", 318, 240, { font: "semibold", color: MUTED });
    y = write(clean(quote.service), 318, 240, { font: "semibold", size: 12 });
  }
  y = Math.max(customerEnd, y) + 18;

  /** Long text runs on to the next page, one line of the original at a time. */
  const section = (title: string, text: string) => {
    if (!text) return;
    room(44);
    y = write(title, LEFT, RIGHT - LEFT, { font: "semibold", size: 12 }) + 2;
    for (const paragraph of clean(text).split("\n")) {
      let words = paragraph.split(" ");
      while (words.length) {
        // Take as many words as fit in the space left on this page.
        let count = words.length;
        while (count > 1 && y + heightOf(words.slice(0, count).join(" "), RIGHT - LEFT) > BOTTOM) count = Math.floor(count * 0.9);
        const part = words.slice(0, count).join(" ") || " ";
        room(heightOf(part, RIGHT - LEFT));
        y = write(part, LEFT, RIGHT - LEFT);
        words = words.slice(count);
      }
    }
    y += 14;
  };
  section("Scope of work", quote.scope);

  const { quantity, price, total } = COLUMNS;
  const tableHeader = () => {
    const at = y;
    for (const [label, column] of [["Quantity", quantity], ["Price", price], ["Total", total]] as const) {
      y = at;
      write(label, column.x, column.width, { font: "semibold", size: 9, color: MUTED, align: "right" });
    }
    y = at;
    y = write("Item", LEFT, 250, { font: "semibold", size: 9, color: MUTED }) + 4;
    rule(y, INK, 1);
    y += 7;
  };
  room(70);
  tableHeader();
  for (const line of quote.lines) {
    const name = clean(line.description);
    const note = clean(line.note);
    room(heightOf(name, 250) + (note ? heightOf(note, 250, 9) : 0) + 12, tableHeader);
    const at = y;
    write(formatQuantity(line.quantityHundredths!, line.unit), quantity.x, quantity.width, { align: "right" });
    y = at;
    write(formatCents(line.unitPriceCents!), price.x, price.width, { align: "right" });
    y = at;
    write(formatCents(line.totalCents!), total.x, total.width, { align: "right" });
    y = at;
    y = write(name, LEFT, 250);
    if (note) y = write(note, LEFT, 250, { size: 9, color: MUTED });
    y += 5;
    rule(y);
    y += 7;
  }

  // The totals always stay together.
  room(80);
  const sum = (label: string, cents: number, strong = false) => {
    const at = y;
    const style = strong ? { font: "bold", size: 14 } : {};
    write(label, 318, 130, style);
    y = at;
    y = write(formatCents(cents), 440, 118, { ...style, align: "right" }) + 4;
  };
  if (quote.taxBp) {
    sum("Subtotal", quote.subtotalCents);
    sum(`Tax (${formatHundredths(quote.taxBp)}%)`, quote.taxCents);
  }
  sum("Total", quote.totalCents, true);
  y += 18;

  section("Assumptions", quote.assumptions);

  const { count } = doc.bufferedPageRange();
  for (let page = 0; page < count; page++) {
    doc.switchToPage(page);
    y = 744;
    write("Concept project. This is not a real quote.", LEFT, 300, { size: 8, color: MUTED });
    y = 744;
    write(`Quote ${quote.number}, page ${page + 1} of ${count}`, 358, 200, { size: 8, color: MUTED, align: "right" });
  }
  doc.end();
  return done;
}
