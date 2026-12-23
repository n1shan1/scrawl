import { expect, test } from "@playwright/test";

for (const width of [360, 768, 1440]) {
  test(`the landing page turns an answer into a total, at ${width} px`, async ({ page }) => {
    const problems: string[] = [];
    page.on("console", (m) => { if (["error", "warning"].includes(m.type())) problems.push(m.text()); });
    page.on("pageerror", (e) => problems.push(e.message));
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.getByText("Total so far $446.00")).toBeVisible();
    await expect(page.getByText("Needs a quantity").first()).toBeVisible();
    await page.getByRole("button", { name: "1 square", exact: true }).click();
    await expect(page.getByText("Total $501.00")).toBeVisible(); // The same notes give the same total in the app.
    await expect(page.getByText("Ready for you to approve")).toBeVisible();
    const photos = page.getByRole("group", { name: "Sample roof photos" });
    await expect(page.getByText("Reseal exposed nails and flashing")).toBeVisible();
    await photos.getByRole("button", { name: "Slope" }).focus();
    await page.keyboard.press("Enter");
    await expect(photos.getByRole("button", { name: "Slope" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("img", { name: /steep roof slope/ })).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "Seen: A steep slope that meets the side wall." })).toHaveCount(1);
    await expect(page.getByText("Nobody can measure a roof from a photo")).toBeVisible();
    await expect(page.getByText("Reseal exposed nails and flashing")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Ask for one like this" })).toHaveCount(0); // No CONTACT_URL is set.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(problems).toEqual([]);
  });
}

test("the health check answers, and only the landing page is for search engines", async ({ request }) => {
  expect(await (await request.get("/api/health")).json()).toEqual({ ok: true });
  expect(await (await request.get("/robots.txt")).text()).toContain("Disallow: /quotes");
  expect((await request.get("/opengraph-image")).headers()["content-type"]).toBe("image/png");
});
