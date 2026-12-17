// app-navigation (openspec/specs/app-navigation/spec.md): the menu on a computer and on a phone.
// T1–T6 are the approved test plan. Highlight is checked through the link's class: the app has no aria-current.
import { expect, test, type Page } from "@playwright/test";

const LINKS = ["Chat", "Wardrobe", "Stats", "Calendar"];
const HIGHLIGHT = /bg-neutral-900/;
// A text each page shows once it has loaded (only on that page).
const LOADED = { Wardrobe: "Upper body", Stats: "Least worn" };

const menu = (page: Page) => page.getByRole("complementary"); // the <aside>
const link = (page: Page, name: string) => menu(page).getByRole("link", { name, exact: true });
const dimmedLayer = (page: Page) => page.locator("div.fixed.inset-0"); // no role: found by its classes

async function expectOnlyHighlighted(page: Page, current: string) {
  for (const name of LINKS) {
    if (name === current) await expect(link(page, name)).toHaveClass(HIGHLIGHT);
    else await expect(link(page, name)).not.toHaveClass(HIGHLIGHT);
  }
}

test.describe("computer", () => {
  test("T1 current page highlighted: on /stats only Stats, not Chat", async ({ page }) => {
    await page.goto("/stats");
    await expect(page.getByText(LOADED.Stats)).toBeVisible();
    await expect(menu(page).getByRole("link")).toHaveText(LINKS);
    await expectOnlyHighlighted(page, "Stats");
  });

  test("T2 current page highlighted: on / only Chat", async ({ page }) => {
    await page.goto("/");
    await expectOnlyHighlighted(page, "Chat");
  });

  test("T3 desktop: choosing Wardrobe keeps the sidebar visible", async ({ page }) => {
    await page.goto("/stats");
    await link(page, "Wardrobe").click();
    await expect(page).toHaveURL("/wardrobe");
    await expect(page.getByText(LOADED.Wardrobe).first()).toBeVisible();
    await expect(menu(page)).toBeInViewport();
    await expectOnlyHighlighted(page, "Wardrobe");
    // phone-only controls are hidden
    await expect(page.getByRole("button", { name: "Open menu" })).toBeHidden();
    await expect(page.getByRole("button", { name: "Close menu" })).toBeHidden();
  });
});

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  // The closed drawer is still in the page, moved off screen, so "closed" means "not in the viewport".
  async function expectClosed(page: Page) {
    await expect(menu(page)).not.toBeInViewport();
    await expect(dimmedLayer(page)).toHaveCount(0);
  }

  test("T4 drawer: starts closed with the page name, ☰ opens it over a dimmed page", async ({ page }) => {
    await page.goto("/stats");
    await expectClosed(page);
    await expect(page.getByRole("banner")).toHaveText("Stats");

    await page.getByRole("button", { name: "Open menu" }).tap();
    await expect(menu(page)).toBeInViewport({ ratio: 1 });
    await expect(dimmedLayer(page)).toBeVisible();
    await expect(menu(page).getByRole("link")).toHaveText(LINKS);
    await expectOnlyHighlighted(page, "Stats");
  });

  test("T5 navigate from the drawer: Calendar opens, menu closes, top bar reads Calendar", async ({ page }) => {
    await page.goto("/stats");
    await page.getByRole("button", { name: "Open menu" }).tap();
    await link(page, "Calendar").tap();
    await expect(page).toHaveURL("/calendar");
    await expect(page.getByRole("link", { name: "Previous month" })).toBeVisible(); // Calendar has loaded
    await expectClosed(page);
    await expect(page.getByRole("banner")).toHaveText("Calendar");
  });

  test("T6 close without navigating: tap outside, and ✕", async ({ page }) => {
    await page.goto("/stats");

    await page.getByRole("button", { name: "Open menu" }).tap();
    await expect(menu(page)).toBeInViewport({ ratio: 1 });
    await page.touchscreen.tap(340, 400); // the dimmed page, right of the 224 px drawer
    await expectClosed(page);
    await expect(page).toHaveURL("/stats");

    await page.getByRole("button", { name: "Open menu" }).tap();
    await expect(menu(page)).toBeInViewport({ ratio: 1 });
    await page.getByRole("button", { name: "Close menu" }).tap();
    await expectClosed(page);
    await expect(page).toHaveURL("/stats");
  });
});

// app-access (openspec/changes/deploy-to-cloud/specs/app-access/spec.md), "No sign-in on local runs": Local dev.
test("local run: pages open without signing in, and the menu has no Sign out", async ({ page }) => {
  await page.goto("/wardrobe");
  await expect(page).toHaveURL("/wardrobe");
  await expect(page.getByText(LOADED.Wardrobe).first()).toBeVisible();
  await expect(menu(page).getByRole("button", { name: "Sign out" })).toHaveCount(0);
});

// iPhone Safari zooms the page in when an input with text under 16 px gets focus, and keeps the zoom after the next
// page loads: signing in left the Chat page zoomed, with the top bar and side padding off screen (#5).
test("text inputs are at least 16 px, so iPhone Safari doesn't zoom in when one is tapped (#5)", async ({ page }) => {
  for (const [path, ready] of [
    ["/login", "Sign in to your wardrobe."],
    ["/", "Hi! I'm your Closet Agent."],
  ]) {
    await page.goto(path);
    await expect(page.getByText(ready)).toBeVisible();
    const sizes = await page
      .locator("input:not([type=file]):not([type=hidden]), textarea, select")
      .evaluateAll((els) => els.map((el) => `${el.getAttribute("name") ?? el.tagName} ${getComputedStyle(el).fontSize}`));
    expect(sizes.length, `inputs on ${path}`).toBeGreaterThan(0);
    for (const s of sizes) expect(parseFloat(s.split(" ").pop()!), `${path}: ${s}`).toBeGreaterThanOrEqual(16);
  }
});
