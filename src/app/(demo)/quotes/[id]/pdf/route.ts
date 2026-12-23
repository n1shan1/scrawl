import { quotePdf } from "@/lib/pdf";
import { getQuote } from "@/lib/store";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const quote = await getQuote((await params).id);
  if (!quote.approved) return new Response("Approve this quote before you download it.", { status: 409 });
  return new Response(new Uint8Array(await quotePdf(quote)), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="quote-${quote.number}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
