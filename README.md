# Quote assistant

A quote tool for a roofing contractor. Pick items from a price list, type quantities, fill the gaps, approve, and download a PDF.

This is a concept project. Harrow & Pike Roofing, its customers and its prices are invented. Nothing is ever sent to a customer.

**Status:** step 1 of 4, the complete manual tool. There is no AI yet. Next: notes to quote lines, then photos, then a published evaluation.

## Run it

You need Node 24 or later and Docker.

```bash
npm install
npm run db:start
cp .env.example .env.local
npx supabase status -o env   # Copy SECRET_KEY and PUBLISHABLE_KEY into .env.local
npm run dev
```

Open http://localhost:3001. The local database uses ports 54420 to 54429, so it can run beside other Supabase projects.

## Demo steps

1. Choose **Try the demo**. You get a private copy with 25 priced items and 15 quotes.
2. Open **Beth Sandoval**. One line isn't on the price list, so it is marked "Needs a price" and the quote can't be approved.
3. Type a price and choose **Add to price list**. The gap closes and the total updates.
4. Choose **Approve quote**, check the total, and download the PDF.

## Checks

```bash
npm run lint
npm run typecheck
npm test            # Totals, database rules and PDF. Needs the local database.
npm run test:e2e    # Builds the app, then runs the browser tests.
```

## Decisions

- **Prices come only from the price list.** The app sends an item and a quantity. The database looks up the price and works out every total, so a changed request can't change a price.
- **Money is whole cents and quantities are whole hundredths.** The app calculates the same totals for display. A test compares the two across 480 lines.
- **Drafts follow the price list. Approved quotes keep their prices.** Reopening a quote picks up today's prices, and it must be approved again.
- **The owner approves the total they saw.** If a price changed meanwhile, approval stops and shows the new total.
- **An empty quantity is a gap, never a guess.** Steps 2 and 3 will rely on this when notes leave out a measurement.
- **An item's unit can't be edited,** because that would change what existing quantities mean. Remove the item and add a new one.
- **Each demo visitor is an anonymous Supabase user.** Row-level security keeps their copy private. A database job deletes demos after 24 hours.
- **PDFs are made with `pdfkit`** and use the same Archivo font as the site (`src/fonts`, SIL Open Font License).

## Known limits

- Tax is one rate on the whole subtotal. There are no discounts or untaxed lines.
- Lines can't be reordered.
- The PDF font covers Latin letters with accents. Other scripts and emoji print as "?".
- Company details are fixed in `src/lib/company.ts`.
- Two different quotes for the same customer hold separate customer records.
- Not deployed. No host has been chosen. When hosting, turn on anonymous sign-ins in Supabase and set `CLIENT_IP_HEADER` for your host. Supabase's own limit on anonymous sign-ins counts the server as one visitor, so raise it as in `supabase/config.jsonc`.
