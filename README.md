# Quote assistant

A quote tool for a roofing contractor. Type rough notes, get a draft priced from your own price list, fill the gaps, approve, and download a PDF.

This is a concept project. Harrow & Pike Roofing, its customers and its prices are invented. Nothing is ever sent to a customer.

**Status:** steps 1 and 2 of 4: the manual tool, and drafting from notes. Next: photos, then a published evaluation. Drafting has been tested with stand-in answers, not yet with real Claude replies.

## Run it

You need Node 24 or later and Docker.

```bash
npm install
npm run db:start
cp .env.example .env.local
npx supabase status -o env   # Copy SECRET_KEY and PUBLISHABLE_KEY into .env.local
# To draft without an AI key, set MODEL_PROVIDER=scripted. It matches words and is labelled "Test mode".
npm run dev
```

Open http://localhost:3001. The start page explains the tool to a visitor, and has an example to play with. The local database uses ports 54420 to 54429, so it can run beside other Supabase projects.

## Demo steps

1. Choose **Try the demo**. You get a private copy with 25 priced items and 16 quotes.
2. Open **Ellen Voss**, which has only rough notes, and choose **Draft from notes**. Each line shows the words it came from, and missing details become questions.
3. Open **Beth Sandoval**. One line isn't on the price list, so it is marked "Needs a price" and the quote can't be approved.
4. Type a price and choose **Add to price list**. The gap closes and the total updates.
5. Choose **Approve quote**, check the total, and download the PDF.

## Checks

```bash
npm run lint
npm run typecheck
npm test            # Totals, database rules and PDF. Needs the local database.
npm run test:e2e    # Builds the app, then runs the browser tests.
```

## Put it on Vercel

It hasn't been deployed yet. The production build was tested on a laptop with the settings Vercel uses.

1. **Create a Supabase project** and add the tables. Read the list of changes before you accept:

   ```bash
   npx supabase login
   npx supabase link
   npx supabase db push
   ```
2. **Change two settings in the Supabase dashboard**, under Authentication. Turn on anonymous sign-ins. Raise their hourly limit to about 300, because all visitors reach Supabase from your server's address. Don't use `supabase config push`: this project's file has local addresses in it.
3. **Create a Claude API key** and set a monthly spending cap in the Claude Console.
4. **Import the repository in Vercel.** Keep the default build settings. Choose a function region close to your Supabase project. Add the environment variables for **Production** only, so preview copies can't reach the live database:

   | Name | Value |
   |---|---|
   | `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` | From the Supabase dashboard |
   | `ANTHROPIC_API_KEY` | From step 3. To start without AI, set `MODEL_PROVIDER=scripted` instead. The pages then say "test mode" |
   | `DRAFTS_PER_DEMO`, `DRAFTS_PER_DAY`, `AI_MONTHLY_CAP_USD` | Optional limits. The defaults are 10, 200 and 10 |
   | `CONTACT_URL` | Optional. Where the landing page's contact button goes |
5. **Deploy**, then open `/api/health`. It should return `{"ok":true}`. If a value is missing, every page returns an error and the log names it.
6. **Try one real draft** from the notes for Ellen Voss, and compare it with what the notes say. Real Claude drafts haven't been tested yet.

`CLIENT_IP_HEADER` can stay empty: [Vercel overwrites `x-forwarded-for`](https://vercel.com/docs/headers/request-headers), so visitors can't fake their address. If you put another proxy in front of Vercel, every visitor shares that proxy's limits. Check that your [Vercel plan](https://vercel.com/docs/limits/fair-use-guidelines) allows your use, because the free one is meant for personal projects.

To stop AI spending at once, set `DRAFTS_PER_DAY=0` and redeploy.

**If something goes wrong,** choose an earlier deployment in Vercel and promote it. Database changes only go forward, so back up before each new one.

## Decisions

- **Prices come only from the price list.** The app sends an item and a quantity. The database looks up the price and works out every total, so a changed request can't change a price.
- **Money is whole cents and quantities are whole hundredths.** The app calculates the same totals for display. A test compares the two across 480 lines.
- **Drafts follow the price list. Approved quotes keep their prices.** Reopening a quote picks up today's prices, and it must be approved again.
- **The owner approves the total they saw.** If a price changed meanwhile, approval stops and shows the new total.
- **An empty quantity is a gap, never a guess.** Steps 2 and 3 will rely on this when notes leave out a measurement.
- **An item's unit can't be edited,** because that would change what existing quantities mean. Remove the item and add a new one.
- **Each demo visitor is an anonymous Supabase user.** Row-level security keeps their copy private. A database job deletes demos after 24 hours.
- **PDFs are made with `pdfkit`** and use the same Archivo font as the site (`src/fonts`, SIL Open Font License).

## How drafting is kept safe

The model returns lines, each with an item, quantity, unit, reason and the words it came from. `src/lib/draft.ts` checks all of it before the owner sees it.

| If the model | Then |
|---|---|
| picks an item that isn't on the price list | the line is marked "Needs a price" and a question is added |
| gives a quantity that isn't in the words it quotes | the quantity is left blank and a question is added |
| counts feet when the item is priced per square | the same |
| adds work the notes don't mention | the line is left out, and the owner is told |
| writes a scope or assumption with a number that isn't in the notes | that text is left out |
| stops early or returns the wrong shape | nothing is used, and the notes stay as they were |

- A draft is never saved or approved by itself. Open questions block approval, in the database too.
- The model gets item names, units and the notes. It never gets prices or customer details.
- Limits: 10 drafts per demo, 200 a day for the site, and $10 a month. The most a request could cost is set aside before it is sent. Set a cap in the Claude Console too.
- To use another AI, add a provider in `src/lib/model`. Claude Opus 5.6 keeps requests for 30 days.

## Known limits

- The quantity check compares numbers, not meaning. It can't tell that "20 ft" belongs to a different item if the model quotes the wrong words, so the source is shown beside each line.
- Quantities that need adding up, such as "two walls of 12 ft", are left blank with a question.

- Tax is one rate on the whole subtotal. There are no discounts or untaxed lines.
- Lines can't be reordered.
- The PDF font covers Latin letters with accents. Other scripts and emoji print as "?".
- Company details are fixed in `src/lib/company.ts`.
- Two different quotes for the same customer hold separate customer records.
