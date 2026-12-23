import { expect, test, type Page } from "@playwright/test";

// The scroll scene: START is what shows at the top, END at the bottom.
const START = ".job-photo";
const END = ".job-stamp";
const STEPS = 4;

const opacity = (page: Page, part: string) => page.locator(`.scroll-scene ${part}`).first().evaluate((node) => Number(getComputedStyle(node).opacity));
const scrollTo = (page: Page, share: number) => page.evaluate((to) => {
  const box = document.querySelector(".scroll-scene")!.getBoundingClientRect();
  window.scrollTo({ top: scrollY + box.top + (box.height - innerHeight) * to, behavior: "instant" });
}, share);

for (const timelines of [true, false]) {
  test(`the scene follows the scroll ${timelines ? "in CSS" : "where scroll timelines are missing"}`, async ({ page }) => {
    if (!timelines) {
      await page.addInitScript(() => { CSS.supports = () => false; });
      await page.route("**/*.css*", async (route) => {
        const response = await route.fetch();
        await route.fulfill({ response, body: (await response.text()).replace(/@supports ?\(animation-timeline: ?view\(\)\)/g, "@supports (display: nothing)") });
      });
    }
    await page.goto("/");
    const scene = async () => [await opacity(page, START), await opacity(page, END)];
    await scrollTo(page, 0);
    await expect.poll(scene).toEqual([1, 0]);
    await scrollTo(page, 1);
    await expect.poll(scene).toEqual([0, 1]);
    await scrollTo(page, 1.1); // The picture leaves with its section and never covers the next one.
    const bottom = (part: string) => page.locator(part).evaluate((node) => Math.round(node.getBoundingClientRect().bottom));
    expect(await bottom(".scene-stage")).toBeLessThanOrEqual(await bottom(".scroll-scene"));
    await scrollTo(page, 0);
    await expect.poll(scene).toEqual([1, 0]);
  });
}

for (const width of [360, 1440]) {
  test(`with reduced motion nothing moves and every step can be read, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await scrollTo(page, 0.5);
    expect(await page.evaluate(() => document.getAnimations().filter((a) => !(a instanceof CSSTransition)).length)).toBe(0);
    await expect(page.locator(".scene-beats h3")).toHaveCount(STEPS);
    expect(await opacity(page, END)).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    // Clipped sections hide text that is too wide without making the page scroll, so look at the text itself.
    expect(await page.evaluate((edge) => [...document.querySelectorAll("main :is(h1, h2, h3, p, a, button, li)")]
      .filter((node) => !node.closest("[aria-hidden=true]") && node.getBoundingClientRect().right > edge + 1)
      .map((node) => node.textContent), width)).toEqual([]);
  });
}
