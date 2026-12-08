// wear-stats (openspec/specs/wear-stats/spec.md): one test per spec scenario that needs the full page, on the fake
// data from e2e/seed.mts. Expected numbers come from e2e/fixtures.mts, whose outfit dates are relative to today.
// Counting and ranking rules on their own are unit-tested (tests/stats.test.ts, tests/db.test.ts).
import { expect, test, type Locator, type Page } from "@playwright/test";
import { periodStart, shortDate } from "../src/lib/dates";
import type { Period } from "../src/lib/types";
import { ITEMS, LAST_YEAR, expectedStats } from "./fixtures.mts";

const TITLES: Record<Period, string> = { week: "This week", month: "This month", year: "This year" };
const HIGHLIGHT = /bg-neutral-900/;

const section = (page: Page, title: string) =>
  page.locator("section").filter({ has: page.getByRole("heading", { name: title }) });
const summary = (page: Page) => page.getByText(/^This (week|month|year) \(since/);
const periodButton = (page: Page, label: string) => page.getByRole("link", { name: label, exact: true });

/** A ranked row's name and count, read from the page. */
async function readRow(row: Locator): Promise<{ name: string; count: number }> {
  const name = (await row.locator("p").first().textContent()) ?? "";
  const count = Number((await row.locator("span").last().textContent())?.replace("×", ""));
  return { name, count };
}

/** Summary line and Most worn for `period` match the fake data. */
async function expectPeriod(page: Page, period: Period) {
  const since = periodStart(period);
  const { days, counts, lastWorn } = expectedStats(since);
  const notWorn = ITEMS.length - counts.size;
  await expect(summary(page)).toHaveText(
    `${TITLES[period]} (since ${shortDate(since)}) · ${days} day${days === 1 ? "" : "s"} with an outfit logged · ` +
      `${notWorn} of ${ITEMS.length} items not worn`,
  );

  // Up to 5 rows, each with its days-worn count, ranked by count then most recent; no item left out ranks higher.
  const rows = section(page, "Most worn").getByRole("link");
  await expect(rows).toHaveCount(Math.min(5, counts.size));
  const shown = await Promise.all((await rows.all()).map(readRow));
  const key = (name: string) => `${counts.get(name)}|${lastWorn.get(name)}`; // counts are single digits here
  for (const { name, count } of shown) expect(count, name).toBe(counts.get(name));
  const keys = shown.map((r) => key(r.name));
  expect(keys).toEqual([...keys].sort().reverse());
  const lowestShown = keys.at(-1)!;
  for (const name of counts.keys()) if (!shown.some((r) => r.name === name)) expect(key(name) <= lowestShown).toBe(true);
}

test("Week (default): this week's outfits, two on one day counted once", async ({ page }) => {
  await page.goto("/stats");
  expect(expectedStats(periodStart("week")).counts.get("white t-shirt")).toBe(1); // in both of today's outfits
  await expect(periodButton(page, "Week")).toHaveClass(HIGHLIGHT);
  await expectPeriod(page, "week");
});

test("Switch to Month: summary since the 1st, and this month's most worn", async ({ page }) => {
  await page.goto("/stats");
  await periodButton(page, "Month").click();
  await expect(page).toHaveURL("/stats?period=month");
  await expect(periodButton(page, "Month")).toHaveClass(HIGHLIGHT);
  await expectPeriod(page, "month");
});

test("Year with outfits: top 5 match the saved outfits; last year's outfit is left out", async ({ page }) => {
  await page.goto("/stats?period=year");
  await expect(periodButton(page, "Year")).toHaveClass(HIGHLIGHT);
  await expectPeriod(page, "year");
  await expect(section(page, "Most worn")).not.toContainText("navy blazer"); // worn only last Dec 31
});

test("Unknown period in the address: Week is shown and selected", async ({ page }) => {
  await page.goto("/stats?period=xyz");
  await expect(summary(page)).toContainText("This week");
  await expect(periodButton(page, "Week")).toHaveClass(HIGHLIGHT);
  await expect(periodButton(page, "Month")).not.toHaveClass(HIGHLIGHT);
});

test("More than 5 not worn: Least worn says how many more", async ({ page }) => {
  await page.goto("/stats");
  const notWorn = ITEMS.length - expectedStats(periodStart("week")).counts.size;
  expect(notWorn).toBeGreaterThan(5); // the fake data makes sure of this
  await expect(section(page, "Least worn").getByRole("link")).toHaveCount(5);
  await expect(section(page, "Least worn")).toContainText(`…and ${notWorn - 5} more items not worn in this period.`);
});

test("Open a row: it shows rank, photo, name, subcategory, all-time last worn and count", async ({ page }) => {
  // The blazer was worn only last Dec 31: 0× this week, but its row still shows that all-time date.
  await page.goto("/stats");
  const row = section(page, "Least worn").getByRole("link").filter({ hasText: "navy blazer" });
  await expect(row).toContainText(`Blazer · last worn ${shortDate(LAST_YEAR)}`);
  await expect(row).toContainText("0×");
  await expect(row.getByRole("img", { name: "navy blazer" })).toBeVisible();
  await expect(row.locator("span").first()).toHaveText(/^[1-5]$/);

  await row.click();
  await expect(page).toHaveURL("/wardrobe?category=upper_body&subcategory=blazer");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("Blazer 1");
});
