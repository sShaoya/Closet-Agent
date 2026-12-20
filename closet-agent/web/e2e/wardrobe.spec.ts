// wardrobe-browsing (openspec/specs/wardrobe-browsing/spec.md): one test per spec scenario, on the fake data from
// e2e/seed.mts. Highlight is checked through the tab's class: the app has no aria-current.
import { expect, test, type Page } from "@playwright/test";
import { shortDate } from "../src/lib/dates";
import { TODAY } from "./fixtures.mts";

const TABS = ["Upper body", "Lower body", "Dress", "Shoes", "Accessories"];
const HIGHLIGHT = /border-neutral-900/;

// Tabs link to /wardrobe?category=… only; tiles add &subcategory=…; the back link has an aria-label.
const tabs = (page: Page) => page.locator('a[href^="/wardrobe?category="]:not([href*="subcategory"]):not([aria-label])');
const tab = (page: Page, name: string) => tabs(page).filter({ hasText: new RegExp(`^${name}$`) });
// A tile's accessible name is "<alt> <Name> <count>", e.g. "jeans Jeans 2 items".
const tile = (page: Page, name: string) => page.getByRole("link", { name: new RegExp(`\\b${name}\\b.*\\d+ items?$`) });
const tiles = (page: Page) => page.locator('a[href*="subcategory="]');
const heading = (page: Page) => page.getByRole("heading", { level: 2 });
const card = (page: Page, name: string) => page.getByRole("figure").filter({ hasText: name });
const backLink = (page: Page) => page.getByRole("link", { name: /^Back to / });

test("Open the Wardrobe: five tabs, first category selected", async ({ page }) => {
  await page.goto("/wardrobe");
  await expect(tabs(page)).toHaveText(TABS); // text content; CSS shows it uppercased
  await expect(tab(page, "Upper body")).toHaveClass(HIGHLIGHT);
  for (const name of TABS.slice(1)) await expect(tab(page, name)).not.toHaveClass(HIGHLIGHT);
  await expect(tile(page, "Coat")).toBeVisible();
});

test("Category with subcategories: Lower body shows tiles with counts", async ({ page }) => {
  await page.goto("/wardrobe");
  await tab(page, "Lower body").click();
  await expect(tile(page, "Jeans")).toContainText("2 items");
  await expect(tile(page, "Pants")).toContainText("1 item");
  await expect(tiles(page)).toHaveCount(2);
  await expect(tab(page, "Lower body")).toHaveClass(HIGHLIGHT);
});

test("Category without subcategories: Dress lists its items at once", async ({ page }) => {
  await page.goto("/wardrobe");
  await tab(page, "Dress").click();
  await expect(card(page, "slip dress")).toBeVisible();
  await expect(tiles(page)).toHaveCount(0);
  await expect(backLink(page)).toHaveCount(0);
});

test("One-item subcategory: tile reads '1 item'; a category with items in one subcategory still shows tiles", async ({
  page,
}) => {
  // Accessories has only bags: it must still show a Bags tile (the taxonomy file gives it subcategories), not be flat.
  await page.goto("/wardrobe?category=accessories");
  await expect(tile(page, "Bags")).toBeVisible();
  await expect(tile(page, "Bags")).toHaveAccessibleName(/1 item$/);
  await expect(tile(page, "Bags")).not.toContainText("1 items");
});

test("Grouped by tag: the blazer is listed under Blazer, not Tops", async ({ page }) => {
  await page.goto("/wardrobe?category=upper_body");
  await expect(tile(page, "Blazer")).toBeVisible();
  await expect(tile(page, "Tops")).toHaveCount(0);
  await tile(page, "Blazer").click();
  await expect(heading(page)).toHaveText("Blazer 1");
  await expect(card(page, "navy blazer")).toBeVisible();
});

test("Open a subcategory: heading count and wear history on each card", async ({ page }) => {
  await page.goto("/wardrobe?category=lower_body");
  await tile(page, "Jeans").click();
  await expect(page).toHaveURL("/wardrobe?category=lower_body&subcategory=jeans");
  await expect(heading(page)).toHaveText("Jeans 2");
  await expect(page.getByRole("figure")).toHaveCount(2);
  await expect(card(page, "straight-leg jeans")).toContainText(`Worn 1× · last ${shortDate(TODAY)}`);
  await expect(card(page, "black jeans")).toContainText("Not worn yet");
});

test("Back: the link above the heading returns to the category's tiles", async ({ page }) => {
  await page.goto("/wardrobe?category=lower_body&subcategory=jeans");
  await backLink(page).click();
  await expect(page).toHaveURL("/wardrobe?category=lower_body");
  await expect(tile(page, "Jeans")).toBeVisible();
  await expect(tile(page, "Pants")).toBeVisible();
});

test("Direct link: /wardrobe?category=lower_body&subcategory=jeans shows the jeans", async ({ page }) => {
  await page.goto("/wardrobe?category=lower_body&subcategory=jeans");
  await expect(heading(page)).toHaveText("Jeans 2");
  await expect(card(page, "straight-leg jeans")).toBeVisible();
  await expect(tab(page, "Lower body")).toHaveClass(HIGHLIGHT);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("Tabs: the gap between each tab's text is the same (#6)", async ({ page }) => {
    await page.goto("/wardrobe");
    await expect(tab(page, "Upper body")).toBeVisible(); // the tabs are hidden while the page is still loading
    // Measure the text itself (not the tab box): a Range around the label gives its on-screen extent.
    const gaps = await tabs(page).evaluateAll((links) => {
      const text = links.map((a) => {
        const range = document.createRange();
        range.selectNodeContents(a);
        return range.getBoundingClientRect();
      });
      return text.slice(1).map((r, i) => r.left - text[i].right);
    });
    const spread = Math.max(...gaps) - Math.min(...gaps);
    expect(spread, `gaps between tab labels: ${gaps.map((g) => g.toFixed(1)).join(", ")}`).toBeLessThanOrEqual(1);
  });
});
