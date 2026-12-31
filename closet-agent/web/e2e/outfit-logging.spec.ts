// outfit-logging (openspec/specs/outfit-logging/spec.md): the chat side of logging an outfit photo, on the fake data
// from e2e/seed.mts. Claude's analysis (POST /api/ootd) is faked in the browser with page.route: no Claude calls,
// no cost, and nothing is saved (Make collage is never tapped here; saving is covered by tests/ootd.test.ts).
// Claude's real judgement is checked by the in-app recipe (verify skill, --real, outfit-photo).
import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import type { AnalyzeResponse, ItemSummary } from "../src/lib/types";
import { ITEMS } from "./fixtures.mts";

/** The seeded item with this name, as the server describes it (ids follow ITEMS order). */
function summary(itemType: string): ItemSummary {
  const i = ITEMS.findIndex((it) => it.itemType === itemType);
  const it = ITEMS[i];
  return { id: i + 1, itemType, category: it.category, subcategory: it.subcategory, photoUrl: `/api/photos/${i + 1}?w=320` };
}

// Three pieces: a coat and jeans found in the wardrobe, shoes not found.
const OUTFIT: AnalyzeResponse = {
  isOutfit: true,
  text: "I spotted **3** pieces and found 2 in your wardrobe.",
  draftId: "e2e-fake-draft",
  pieces: [
    {
      detected: { type: "upper_body/coat", itemType: "grey coat" },
      suggestion: summary("wool coat"),
      confidence: "high",
      alternatives: [summary("wool coat")],
    },
    {
      detected: { type: "lower_body/jeans", itemType: "blue jeans" },
      suggestion: summary("straight-leg jeans"),
      confidence: "high",
      alternatives: [summary("straight-leg jeans"), summary("black jeans")],
    },
    {
      detected: { type: "shoes", itemType: "white sneakers" },
      suggestion: null,
      confidence: null,
      alternatives: [summary("canvas sneakers"), summary("leather boots")],
    },
  ],
};
const NOT_AN_OUTFIT: AnalyzeResponse = {
  isOutfit: false,
  text: "That looks like a product photo. Send one of you wearing it?",
  draftId: "e2e-fake-photo",
};

const photoFile = async () => ({
  name: "outfit.jpg",
  mimeType: "image/jpeg",
  buffer: await sharp({ create: { width: 300, height: 400, channels: 3, background: "#999999" } })
    .jpeg()
    .toBuffer(),
});

/** Fake Claude's analysis; returns how many analysis requests reached the (fake) server. */
async function fakeAnalysis(page: Page, reply: AnalyzeResponse) {
  const calls = { n: 0 };
  await page.route("**/api/ootd", (route) => {
    calls.n++;
    return route.fulfill({ json: reply });
  });
  return calls;
}
async function attachPhoto(page: Page) {
  await page.locator('input[type="file"]').setInputFiles(await photoFile());
  await expect(page.getByRole("img", { name: "Attached outfit photo" })).toBeVisible();
}
async function sendPhoto(page: Page) {
  await attachPhoto(page);
  await page.getByRole("button", { name: "Send" }).click();
}
const row = (page: Page, text: string) => page.locator("div.rounded-xl.border").filter({ hasText: text });
const collageButton = (page: Page) => page.getByRole("button", { name: /^Make collage/ });

// The file input allows several photos so the iPhone picker stays on the album, where a tap can be undone (#8).
// The chat still attaches one photo, the first one picked, and says so when more were picked.
const ONLY_FIRST = "Only the first photo is used. Send one outfit at a time.";

test("Picking two photos attaches only the first, with a note", async ({ page }) => {
  await page.goto("/");
  const second = { ...(await photoFile()), name: "second.jpg" };
  await page.locator('input[type="file"]').setInputFiles([await photoFile(), second]);
  await expect(page.getByRole("img", { name: "Attached outfit photo" })).toHaveCount(1);
  await expect(page.getByText(ONLY_FIRST)).toBeVisible();
  await expect(page.getByRole("button", { name: "Send" })).toBeEnabled();
});

test("Picking one photo shows no 'only the first' note", async ({ page }) => {
  await page.goto("/");
  await attachPhoto(page);
  await expect(page.getByText(ONLY_FIRST)).toHaveCount(0);
});

test("Attach and remove: preview with a remove button, nothing sent", async ({ page }) => {
  const calls = await fakeAnalysis(page, OUTFIT);
  await page.goto("/");
  await attachPhoto(page);
  await expect(page.getByRole("button", { name: "Remove photo" })).toBeVisible();
  await page.getByRole("button", { name: "Remove photo" }).click();
  await expect(page.getByRole("img", { name: "Attached outfit photo" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Send" })).toBeDisabled();
  expect(calls.n).toBe(0);
});

test("Product photo: a kind reply and no review card", async ({ page }) => {
  await fakeAnalysis(page, NOT_AN_OUTFIT);
  await page.goto("/");
  await sendPhoto(page);
  await expect(page.getByText(NOT_AN_OUTFIT.text)).toBeVisible();
  await expect(page.getByText(/^I saw:/)).toHaveCount(0);
  await expect(collageButton(page)).toHaveCount(0);
});

test("Pieces found: one row per piece, with the suggestion or 'not found'", async ({ page }) => {
  await fakeAnalysis(page, OUTFIT);
  await page.goto("/");
  await sendPhoto(page);
  await expect(page.getByText(/^I saw:/)).toHaveCount(3);
  await expect(row(page, "I saw: grey coat")).toContainText("wool coat");
  await expect(row(page, "I saw: blue jeans")).toContainText("straight-leg jeans");
  await expect(row(page, "I saw: white sneakers")).toContainText("Not found in your wardrobe");
  await expect(row(page, "I saw: white sneakers").getByRole("button", { name: "Pick from wardrobe" })).toBeVisible();
});

test("Change a suggestion: closest matches first, and the pick replaces it", async ({ page }) => {
  await fakeAnalysis(page, OUTFIT);
  await page.goto("/");
  await sendPhoto(page);
  await row(page, "I saw: blue jeans").getByRole("button", { name: "Change" }).click();
  await expect(page.getByText("Which item is it? (blue jeans)")).toBeVisible();
  await expect(page.getByText("Closest matches")).toBeVisible();
  // It opens on the piece's subcategory (Jeans). Under "All": the suggested jeans first, then everything else.
  await page.getByRole("button", { name: "All", exact: true }).click();
  await expect(page.getByText("Everything else")).toBeVisible();
  const order = await page.getByRole("figure").allTextContents();
  expect(order.slice(0, 2).sort()).toEqual(["black jeans", "straight-leg jeans"]);
  expect(order.slice(2)).toContain("linen pants");
  await page.getByRole("figure", { name: "black jeans" }).click();
  await expect(page.getByText("Which item is it? (blue jeans)")).toHaveCount(0);
  await expect(row(page, "I saw: blue jeans")).toContainText("black jeans");
  await expect(row(page, "I saw: blue jeans")).not.toContainText("straight-leg jeans");
});

test("Picker on a short screen: tabs and pills keep their full height (bug: they were squished)", async ({ page }) => {
  await fakeAnalysis(page, OUTFIT);
  await page.goto("/");
  await sendPhoto(page);
  await row(page, "I saw: blue jeans").getByRole("button", { name: "Change" }).click();
  await page.getByRole("button", { name: "All", exact: true }).click();
  await expect(page.getByText("Everything else")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 300 }); // now the photo grid is taller than the sheet
  for (const name of ["Upper body", "All"]) {
    const strip = page.getByRole("button", { name, exact: true }).locator("..");
    const { clientHeight, scrollHeight } = await strip.evaluate((el) => ({
      clientHeight: el.clientHeight,
      scrollHeight: el.scrollHeight,
    }));
    expect(clientHeight, `${name} row is cut off`).toBeGreaterThanOrEqual(scrollHeight);
  }
});

test("Add a missing item: a new row, already confirmed", async ({ page }) => {
  await fakeAnalysis(page, OUTFIT);
  await page.goto("/");
  await sendPhoto(page);
  await page.getByRole("button", { name: "+ Add a missing item" }).click();
  await expect(page.getByText("Add an item")).toBeVisible();
  await page.getByRole("button", { name: "Accessories", exact: true }).click();
  await page.getByRole("figure", { name: "shoulder bag" }).click();
  await expect(row(page, "Added by you")).toContainText("shoulder bag");
  await expect(row(page, "Added by you")).toContainText("Confirmed");
});

test("Collage blocked until all confirmed: the count goes down, then the button turns on", async ({ page }) => {
  await fakeAnalysis(page, OUTFIT);
  await page.goto("/");
  await sendPhoto(page);
  await expect(collageButton(page)).toHaveText("Make collage (3 to confirm)");
  await expect(collageButton(page)).toBeDisabled();
  await row(page, "I saw: grey coat").getByRole("button", { name: "Confirm" }).click();
  await expect(collageButton(page)).toHaveText("Make collage (2 to confirm)");
  await row(page, "I saw: white sneakers").getByRole("button", { name: "Remove" }).click();
  await expect(collageButton(page)).toHaveText("Make collage (1 to confirm)");
  await expect(collageButton(page)).toBeDisabled();
  await row(page, "I saw: blue jeans").getByRole("button", { name: "Confirm" }).click();
  await expect(collageButton(page)).toHaveText("Make collage");
  await expect(collageButton(page)).toBeEnabled();
});

// Open a sent photo at full size: once the server has replied, your photo links to its draft (new tab).
const photoLink = (page: Page) => page.getByRole("link").filter({ has: page.getByRole("img", { name: "Your outfit photo" }) });

for (const [kind, reply] of [
  ["an outfit photo", OUTFIT],
  ["a photo that isn't an outfit", NOT_AN_OUTFIT],
] as const) {
  test(`Open ${kind}: your photo links to its full-size copy, also after reloading`, async ({ page }) => {
    await fakeAnalysis(page, reply);
    await page.goto("/");
    await sendPhoto(page);
    await expect(page.getByText(reply.isOutfit ? /^I saw:/ : reply.text).first()).toBeVisible();
    await expect(photoLink(page)).toHaveAttribute("href", `/api/drafts/${reply.draftId}/photo`);
    await expect(photoLink(page)).toHaveAttribute("target", "_blank");
    await page.reload();
    await expect(photoLink(page)).toHaveAttribute("href", `/api/drafts/${reply.draftId}/photo`);
  });
}

test("Sending failed: your photo is not a link", async ({ page }) => {
  await page.route("**/api/ootd", (route) => route.fulfill({ status: 500, json: { error: "Server down" } }));
  await page.goto("/");
  await sendPhoto(page);
  await expect(page.getByText("Server down")).toBeVisible();
  await expect(page.getByRole("img", { name: "Your outfit photo" })).toBeVisible();
  await expect(photoLink(page)).toHaveCount(0);
});
