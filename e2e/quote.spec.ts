import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import { expect, test as base, type Page } from "@playwright/test";
import { extractText } from "unpdf";

process.loadEnvFile(".env.local"); // Lets the tests remove the demos they start.
const admin = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

/** A page inside a fresh demo. Fails on any browser error, and deletes the demo afterwards. */
const test = base.extend<{ demo: Page }>({
  demo: async ({ page }, run) => {
    const problems: string[] = [];
    page.on("console", (m) => { if (["error", "warning"].includes(m.type())) problems.push(m.text()); });
    page.on("pageerror", (e) => problems.push(e.message));
    await page.goto("/");
    await page.getByRole("button", { name: "Try the demo" }).first().click();
    await expect(page.getByRole("heading", { name: "Quotes", exact: true })).toBeVisible();
    await run(page);
    const cookies = (await page.context().cookies()).filter((c) => c.name.includes("auth-token")).sort((a, b) => a.name.localeCompare(b.name));
    const session = JSON.parse(Buffer.from(cookies.map((c) => c.value).join("").replace("base64-", ""), "base64url").toString());
    await admin.auth.admin.deleteUser(session.user.id);
    expect(problems).toEqual([]);
  },
});

const add = async (page: Page, search: string, quantity: string) => {
  await page.getByRole("button", { name: "Add from price list" }).click();
  await page.getByLabel("Search your price list").fill(search);
  await page.keyboard.press("Enter");
  await expect(page.locator("input:focus")).toHaveAttribute("aria-label", /^Quantity of/);
  await page.keyboard.type(quantity);
};

test("writes a quote from nothing, approves it and downloads the PDF", async ({ demo: page }) => {
  await page.getByRole("button", { name: "New quote" }).click();
  await expect(page.getByRole("heading", { name: "Quote 1017" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Approve quote" })).toBeDisabled();
  await page.getByLabel("Customer").fill("Alex Romero");
  await page.getByLabel("Job", { exact: true }).fill("Skylight and flashing");
  await add(page, "step flashing", "20");
  await add(page, "repair crew", "3.5");

  // Something that isn't on the price list.
  await page.getByRole("button", { name: "Add something else" }).click();
  await page.keyboard.type("Skylight kit");
  await page.getByLabel("Quantity of Skylight kit").fill("1");
  await expect(page.getByText("1 line needs a price", { exact: true })).toBeVisible();
  await expect(page.getByText("Total so far")).toBeVisible();
  await page.getByLabel("Price ($)").fill("240");
  await page.getByRole("button", { name: "Add to price list" }).click();
  await page.getByLabel(/Sales tax/).fill("7.5");

  // 370.00 + 577.50 + 240.00 = 1187.50, plus 89.06 tax.
  await expect(page.getByText("Ready to approve")).toBeVisible();
  await page.getByRole("button", { name: "Approve quote" }).click();
  const dialog = page.getByRole("dialog", { name: /Approve quote/ });
  await expect(dialog).toContainText("$1,276.56");
  await dialog.getByRole("button", { name: "Approve quote" }).click();

  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download PDF" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("quote-1017.pdf");
  const { text } = await extractText(new Uint8Array(await readFile(await file.path())), { mergePages: true });
  for (const part of ["Alex Romero", "Skylight kit", "3.5 hour", "$1,187.50", "$89.06", "$1,276.56"]) expect(text).toContain(part);

  await page.getByRole("link", { name: "Price list" }).click();
  await expect(page.getByText("Skylight kit")).toBeVisible();
});

test("refuses numbers it can't read, and keeps what was typed", async ({ demo: page }) => {
  await page.getByRole("link", { name: /Carol Dempsey/ }).click();
  const quantity = page.getByLabel("Quantity of Step flashing");
  await quantity.fill("about 20");
  await page.getByLabel("Email").fill("carol");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Enter a number such as 20 or 3.5.")).toBeVisible();
  await expect(page.getByText("Enter a full email address, or leave it empty.")).toBeVisible();
  await expect(quantity).toBeFocused();
  await expect(quantity).toHaveValue("about 20");
  await quantity.fill("22");
  await page.getByLabel("Email").fill("");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Draft saved.")).toBeVisible();
  await page.reload();
  await expect(quantity).toHaveValue("22");
});

test("warns before unsaved changes are lost", async ({ demo: page }) => {
  await page.getByRole("link", { name: /Carol Dempsey/ }).click();
  await page.getByLabel("Assumptions").fill("Changed");
  page.once("dialog", (d) => d.dismiss());
  await page.getByRole("link", { name: "Price list" }).click();
  await expect(page.getByLabel("Assumptions")).toHaveValue("Changed");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("link", { name: "Price list" }).click();
  await expect(page.getByRole("heading", { name: "Price list" })).toBeVisible();
});

test("a new price reaches drafts but not approved quotes, and stops an out-of-date approval", async ({ demo: page }) => {
  await page.getByRole("link", { name: /Carol Dempsey/ }).click(); // 370 + 76 + 55 + 330
  await expect(page.getByRole("definition").last()).toHaveText("$831.00");
  const prices = await page.context().newPage();
  await prices.goto("/price-list");
  await prices.getByRole("button", { name: "Edit Replace damaged shingle" }).click();
  await prices.getByLabel("Price ($)").fill("48");
  await prices.getByRole("button", { name: "Save item" }).click();
  await expect(prices.getByText("Replace damaged shingle saved.")).toBeVisible();

  await page.getByRole("button", { name: "Approve quote" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Approve quote" }).click();
  await expect(page.getByText("A price changed since you opened this quote.")).toBeVisible();
  await expect(page.getByRole("definition").last()).toHaveText("$851.00");
  await page.getByRole("button", { name: "Approve quote" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Approve quote" }).click();
  await expect(page.getByText(/Approved at \$851\.00/)).toBeVisible();

  await page.getByRole("button", { name: "Reopen to edit" }).click();
  await page.getByRole("button", { name: "Reopen quote" }).click();
  await expect(page.getByRole("button", { name: "Save draft" })).toBeVisible();
});

test("a draft has no PDF, and nobody else can open a quote", async ({ demo: page, browser }) => {
  await page.getByRole("link", { name: /Carol Dempsey/ }).click();
  await expect(page.getByRole("heading", { name: "Quote 1015" })).toBeVisible();
  const url = page.url();
  expect((await page.request.get(`${url}/pdf`)).status()).toBe(409);
  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto(`${url}/pdf`);
  await expect(stranger).toHaveURL(/\/\?ended=1$/);
  await expect(stranger.getByText("Your demo has ended.")).toBeVisible();
});

test("removes, restores, deletes and resets", async ({ demo: page }) => {
  await page.getByRole("link", { name: /Owen Marsh/ }).click();
  await page.getByRole("button", { name: "Delete draft" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete draft" }).click();
  await expect(page.getByRole("heading", { name: "Quotes", exact: true })).toBeVisible();
  await expect(page.getByText("Owen Marsh")).toHaveCount(0);
  await page.getByRole("link", { name: "Price list" }).click();
  await page.getByRole("button", { name: "Remove Drip edge" }).click();
  await page.getByText("Removed items (1)").click();
  await page.getByRole("button", { name: "Restore Drip edge" }).click();
  await expect(page.getByRole("button", { name: "Edit Drip edge" })).toBeVisible();
  await page.getByRole("button", { name: "Reset demo" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Reset demo" }).click();
  await expect(page.getByText("Owen Marsh")).toBeVisible();
});

test("drafts a quote from notes, then holds it until every gap is dealt with", async ({ demo: page }) => {
  await page.getByRole("link", { name: /Ellen Voss/ }).click();
  await page.getByRole("button", { name: "Draft from notes" }).click();
  await expect(page.getByText("3 lines drafted. Check each one, then save.")).toBeVisible();
  await expect(page.getByLabel("Quantity of Step flashing")).toHaveValue("20");
  await expect(page.getByLabel("Quantity of Replace damaged shingle")).toHaveValue("2");
  await expect(page.getByLabel("Quantity of Steep roof charge")).toHaveValue("");
  await expect(page.getByText("From your notes: “two damaged shingles”")).toBeVisible();
  await expect(page.getByRole("button", { name: "Approve quote" })).toBeDisabled();

  // Nothing is saved until the owner says so, and questions survive a reload once it is.
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Draft saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("From your notes: “two damaged shingles”")).toBeVisible();
  await page.getByLabel("Quantity of Steep roof charge").fill("1");
  await expect(page.getByRole("button", { name: "Approve quote" })).toBeDisabled();
  const done = page.getByRole("button", { name: /^Done:/ });
  await expect(done.first()).toBeVisible();
  while (await done.count()) await done.first().click();
  await page.getByRole("button", { name: "Approve quote" }).click();
  await expect(page.getByRole("dialog")).toContainText("$501.00"); // 370 + 76 + 55
  await page.getByRole("dialog").getByRole("button", { name: "Approve quote" }).click();
  await expect(page.getByRole("link", { name: "Download PDF" })).toBeVisible();
  await expect(page.getByText("From your notes")).toHaveCount(0);
});

test("drafts from photos, and keeps what is seen apart from what is assumed", async ({ demo: page, browser }) => {
  await page.getByRole("link", { name: /Ellen Voss/ }).click();
  await page.getByRole("button", { name: "Use 3 sample photos" }).click();
  await expect(page.getByRole("button", { name: /^Remove photo/ })).toHaveCount(3);
  await page.getByRole("button", { name: "Draft from notes and photos" }).click();
  await expect(page.getByText("4 lines drafted. Check each one, then save.")).toBeVisible();

  const photo = page.getByRole("region", { name: "Photos" }).getByRole("listitem").filter({ has: page.getByText("Photo 1", { exact: true }) });
  await expect(photo.locator("div", { has: page.getByRole("heading", { name: "Seen" }) }).last()).toHaveText(/^SeenRust along the metal/);
  await expect(photo.locator("div", { has: page.getByRole("heading", { name: "Assumed, check on site" }) }).last()).toHaveText(/^Assumed, check on siteWater may be getting in/);

  // The notes give the length. The photo only shows that the work is needed.
  await expect(page.getByLabel("Quantity of Step flashing")).toHaveValue("20");
  await expect(page.getByText("From your notes: “replace flashing, about 20 ft”")).toBeVisible();
  const sheet = page.locator(".sheet");
  await expect(sheet.getByText(/Seen in photo 1: Rust along/)).toHaveCount(2);
  await expect(sheet.getByText(/Water may be/)).toHaveCount(0);
  await expect(page.getByLabel("Quantity of Steep roof charge")).toHaveValue("");

  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Draft saved.")).toBeVisible();
  await page.reload();
  await expect(sheet.getByText(/Seen in photo 1: Rust along/)).toHaveCount(2);
  await expect(photo).toContainText("Water may be getting in");

  // Opens in full, with the keyboard.
  await page.getByRole("button", { name: /^Photo 1: Rust/ }).press("Enter");
  const large = page.getByRole("dialog", { name: "Photo 1" });
  await expect(large.getByRole("button", { name: "Close" })).toBeFocused();
  await expect.poll(() => large.getByRole("img").evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1200);
  await page.keyboard.press("Escape");
  await expect(large).toBeHidden();

  // Nobody else can open it.
  const url = await page.getByRole("img", { name: /^Photo 1/ }).first().getAttribute("src");
  expect((await page.request.get(url!)).headers()["cache-control"]).toBe("private, no-store");
  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto("/");
  await stranger.getByRole("button", { name: "Try the demo" }).first().click();
  await expect(stranger.getByRole("heading", { name: "Quotes", exact: true })).toBeVisible();
  expect((await stranger.request.get(url!)).status()).toBe(404);
  expect((await stranger.request.post(url!.replace(/\/[^/]+$/, ""), { headers: { "content-type": "image/jpeg" }, data: await readFile("public/samples/slope.jpg") })).status()).toBe(409);
  const cookies = (await stranger.context().cookies()).filter((c) => c.name.includes("auth-token")).sort((a, b) => a.name.localeCompare(b.name));
  await admin.auth.admin.deleteUser(JSON.parse(Buffer.from(cookies.map((c) => c.value).join("").replace("base64-", ""), "base64url").toString()).user.id);

  // Removing a photo takes its words off the lines, and the approved quote keeps the rest.
  await page.getByRole("button", { name: "Remove photo 3" }).click();
  await expect(page.getByRole("button", { name: /^Remove photo/ })).toHaveCount(2);
  await expect(page.locator("input[type=file]")).toBeFocused();
  await expect(sheet.getByText(/Seen in photo 3/)).toHaveCount(0);
  await page.getByLabel("Quantity of Steep roof charge").fill("1");
  const done = page.getByRole("button", { name: /^Done:/ });
  while (await done.count()) await done.first().click();
  await page.getByRole("button", { name: "Approve quote" }).click();
  await page.getByRole("dialog", { name: /Approve quote/ }).getByRole("button", { name: "Approve quote" }).click();
  await expect(page.getByRole("link", { name: "Download PDF" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Photos" }).getByText(/^Photo \d$/)).toHaveCount(2);
  await expect(page.getByRole("button", { name: /^Remove photo/ })).toHaveCount(0);
  const { text } = await extractText(new Uint8Array(await (await page.request.get(`${page.url()}/pdf`)).body()), { mergePages: true });
  expect(text).not.toContain("Rust along");
});

test("shrinks photos before upload, and explains the ones it can't take", async ({ demo: page }) => {
  await page.getByRole("button", { name: "New quote" }).click();
  await expect(page.getByRole("button", { name: "Draft from notes" })).toBeDisabled();
  const big = Buffer.from((await page.evaluate(() => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 4000, height: 1000 });
    canvas.getContext("2d")!.fillRect(0, 0, 2000, 1000);
    return canvas.toDataURL("image/png");
  })).split(",")[1], "base64");
  const png = (name: string) => ({ name, mimeType: "image/png", buffer: big });
  const input = page.locator("input[type=file]");
  await input.setInputFiles([png("wide.png"), { name: "notes.heic", mimeType: "image/heic", buffer: Buffer.from("not a photo") }, png("again.png")]);
  await expect(page.getByRole("button", { name: /^Remove photo/ })).toHaveCount(2);
  await expect(page.getByRole("region", { name: "Photos" }).getByRole("alert")).toHaveText("notes.heic: This browser can't open that file. Use a JPEG or PNG photo.");
  const shown = page.getByRole("img", { name: "Photo 1" }).first();
  await expect.poll(() => shown.evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight])).toEqual([1600, 400]);

  await input.setInputFiles(Array.from({ length: 6 }, (_, i) => png(`${i}.png`)));
  await expect(page.getByText("Only 6 photos fit on a quote, so 2 weren't added.")).toBeVisible();
  await expect(page.getByText("This quote has 6 photos, the most it can hold.")).toBeVisible();
  await page.getByRole("button", { name: "Remove photo 6" }).click();
  await expect(input).toBeFocused();

  // Test mode can't look at these, so with no notes there is nothing to draft.
  await page.getByRole("button", { name: "Draft from notes and photos" }).click();
  await expect(page.getByText("Nothing here could be turned into a line.")).toBeVisible();

  // The address refuses anything that isn't a small, whole JPEG.
  const url = `${page.url()}/photos`;
  const send = async (data: Buffer, type = "image/jpeg") => (await page.request.post(url, { headers: { "content-type": type }, data })).status();
  expect(await send(big, "image/png")).toBe(415);
  expect(await send(big)).toBe(422);
  expect(await send(Buffer.alloc(1_500_001))).toBe(413);
  expect((await page.request.get(`${url}/not-an-id`)).status()).toBe(404);
});

test("drafting again keeps lines added by hand, and stops at the limit", async ({ demo: page }) => {
  await page.getByRole("link", { name: /Ellen Voss/ }).click();
  await add(page, "drip edge", "12");
  await page.getByRole("button", { name: "Draft from notes" }).click();
  await expect(page.getByLabel("Quantity of Step flashing")).toHaveValue("20");
  await page.getByLabel("Your notes").fill("one pipe boot, solar panel");
  for (const next of ["2 lines drafted.", "2 lines drafted.", "This demo has used all its drafts."]) {
    await page.getByRole("button", { name: "Draft again" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Draft again" }).click();
    await expect(page.getByText(next)).toBeVisible();
  }
  await expect(page.getByLabel("Quantity of Drip edge")).toHaveValue("12");
  await expect(page.getByLabel("Quantity of Step flashing")).toHaveCount(0);
  await expect(page.getByLabel("Quantity of Pipe boot, replace")).toHaveValue("1");
  await expect(page.getByText("Needs a price", { exact: true })).toBeVisible();
});

test("keeps the notes when drafting fails", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try the demo" }).first().click();
  await page.getByRole("link", { name: /Ellen Voss/ }).click();
  await expect(page.getByLabel("Your notes")).toBeVisible();
  await page.context().setOffline(true);
  await page.getByRole("button", { name: "Draft from notes" }).click();
  await expect(page.getByText("The draft didn't work. Check your connection and try again.")).toBeVisible();
  await expect(page.getByLabel("Your notes")).toHaveValue(/two damaged shingles/);
  await page.context().setOffline(false);
  await page.getByRole("button", { name: "Draft from notes" }).click();
  await expect(page.getByText("3 lines drafted.")).toBeVisible();
});

for (const width of [360, 768, 1440]) {
  test(`fits a ${width} px screen`, async ({ demo: page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    const shot = async (name: string) => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth), name).toBeLessThanOrEqual(width);
      await page.screenshot({ path: info.outputPath(`${name}.png`), fullPage: true });
    };
    await shot("list");
    await page.getByRole("link", { name: /Beth Sandoval/ }).click();
    await expect(page.getByText("Needs a price", { exact: true })).toBeVisible();
    await shot("editor");
    await page.getByRole("button", { name: "Add from price list" }).click();
    await page.screenshot({ path: info.outputPath("picker.png") });
    await page.getByRole("button", { name: "Close" }).click();
    await page.goto("/quotes");
    await page.getByRole("link", { name: /Ellen Voss/ }).click();
    await page.getByRole("button", { name: "Use 3 sample photos" }).click();
    await expect(page.getByRole("button", { name: /^Remove photo/ })).toHaveCount(3);
    await page.getByRole("button", { name: "Draft from notes and photos" }).click();
    await expect(page.getByText("4 lines drafted.")).toBeVisible();
    await shot("draft");
    page.once("dialog", (d) => d.accept());
    await page.getByRole("link", { name: "Price list" }).click();
    await expect(page.getByRole("heading", { name: "Price list" })).toBeVisible();
    await page.getByRole("button", { name: "Edit Step flashing" }).click();
    await shot("prices");
    await page.goto("/quotes?show=approved");
    await page.getByRole("link", { name: /Samir Haddad/ }).click();
    await expect(page.getByRole("link", { name: "Download PDF" })).toBeVisible();
    await shot("approved");
    await page.goto("/");
    await shot("home");
  });
}
