// Choosing the pieces to wear in the chat (openspec/specs/outfit-recommendation/spec.md, "The user chooses the exact
// piece" and "Ask before using pieces that can't be worn together"). Both server replies (POST /api/chat and POST
// /api/recommendations) are faked in the browser with page.route: no Claude calls, no cost.
import { expect, type Page, type Route, test } from "@playwright/test";

const item = (id: number, itemType: string, category: string) => ({
  id,
  itemType,
  category,
  subcategory: category,
  photoUrl: "/api/photos/1?w=320", // any real image from the seeded data
});
const CHORE = item(151, "chore jacket", "upper_body");
const FIELD = item(255, "waxed cotton field jacket with a long name, field jacket", "upper_body");
const BOOTS = item(7, "brown boots", "shoes");
const SNEAKERS = item(8, "white sneakers", "shoes");
const OUTFIT = { text: "With your chore jacket.\n\nCosy.", image: "/api/photos/1?w=320" };

type Row = { name: string; options: (typeof CHORE)[]; pickedId: number | null };
const row = (name: string, options: Row["options"], pickedId: number | null = null): Row => ({ name, options, pickedId });
const jackets = row("brown jacket", [CHORE, FIELD]);

/** Open the chat and ask for a piece; the app answers with `rows`. `outfit` answers each request for an outfit. */
async function ask(page: Page, rows: Row[], outfit: (route: Route, n: number) => unknown = (r) => r.fulfill({ json: OUTFIT })) {
  const chats: { messages: unknown[] }[] = [];
  const outfits: { itemIds: number[]; mustNot: unknown[] }[] = [];
  const mustNot = [{ types: ["jeans"] }];
  await page.route("**/api/chat", (route) => {
    const body = route.request().postDataJSON();
    chats.push(body);
    const messages = [...body.messages, { role: "assistant", content: "Which one?" }];
    const choice = chats.length === 1 && { choice: { rows, mustNot, status: "choosing" } };
    return route.fulfill({ json: { text: "Which one?", messages, ...choice } });
  });
  await page.route("**/api/recommendations", async (route) => {
    outfits.push(route.request().postDataJSON());
    await outfit(route, outfits.length);
  });
  await page.goto("/");
  await send(page, "I want to wear my brown jacket");
  await expect(page.getByText("Which one?")).toBeVisible();
  return { chats, outfits, mustNot };
}
async function send(page: Page, text: string) {
  await page.getByPlaceholder("Ask about your wardrobe…").fill(text);
  await page.getByRole("button", { name: "Send" }).click();
}
const piece = (page: Page, name: string) => page.getByRole("button", { name });
const collage = (page: Page) => page.getByRole("img", { name: "Outfit collage" });

test("Click one: the outfit starts with that piece and the rules", async ({ page }) => {
  const { outfits, mustNot } = await ask(page, [jackets]);
  // Names of one and two lines: the pictures still line up.
  const tops = await page
    .getByRole("img", { name: /jacket$/ })
    .evaluateAll((imgs) => imgs.map((i) => i.getBoundingClientRect().top));
  expect(tops).toHaveLength(2);
  expect(tops[0]).toBe(tops[1]);
  expect(outfits).toEqual([]);

  await piece(page, "chore jacket").click();
  await expect(collage(page)).toBeVisible();
  expect(outfits).toEqual([{ itemIds: [151], mustNot }]);
});

test("Only one match: its picture is shown before the outfit is ready, with no click", async ({ page }) => {
  let finish = () => {};
  const waiting = new Promise<void>((resolve) => (finish = resolve));
  const { outfits } = await ask(page, [row("brown chore jacket", [CHORE], 151)], async (route) => {
    await waiting;
    await route.fulfill({ json: OUTFIT });
  });
  await expect(page.getByRole("img", { name: "chore jacket" })).toBeVisible();
  await expect(page.getByText("Making your outfit…")).toBeVisible();
  await expect(collage(page)).toHaveCount(0);

  finish();
  await expect(collage(page)).toBeVisible();
  expect(outfits).toHaveLength(1);
});

test("Two pieces: the outfit starts after both are chosen", async ({ page }) => {
  const { outfits } = await ask(page, [jackets, row("shoes", [BOOTS, SNEAKERS])]);
  await piece(page, "chore jacket").click();
  await expect(piece(page, "chore jacket")).toHaveAttribute("aria-pressed", "true");
  expect(outfits).toEqual([]);

  await piece(page, "brown boots").click();
  await expect(collage(page)).toBeVisible();
  expect(outfits.map((o) => o.itemIds)).toEqual([[151, 7]]);
});

test("Use both: two pairs of shoes are used after the user confirms", async ({ page }) => {
  const { outfits } = await ask(page, [row("boots", [BOOTS], 7), row("sneakers", [SNEAKERS], 8)]);
  await expect(page.getByText("You chose two pairs of shoes. Use both?")).toBeVisible();
  expect(outfits).toEqual([]);

  await page.getByRole("button", { name: "Yes, use both" }).click();
  await expect(collage(page)).toBeVisible();
  expect(outfits.map((o) => o.itemIds)).toEqual([[7, 8]]);
});

test("Choose again: the user can remove one of the two pairs", async ({ page }) => {
  const { outfits } = await ask(page, [row("boots", [BOOTS], 7), row("sneakers", [SNEAKERS], 8)]);
  await page.getByRole("button", { name: "Choose again" }).click();
  await expect(page.getByText("Use both?")).toHaveCount(0);
  expect(outfits).toEqual([]);

  await page.getByRole("button", { name: "Leave out sneakers" }).click();
  await piece(page, "brown boots").click();
  await expect(collage(page)).toBeVisible();
  expect(outfits.map((o) => o.itemIds)).toEqual([[7]]);
});

test("The outfit fails after the choice: the user reads why and can choose again", async ({ page }) => {
  const { outfits } = await ask(page, [jackets], (route, n) => {
    if (n === 1) return route.fulfill({ status: 502, json: { error: "Claude is busy" } });
    if (n === 2) return route.fulfill({ json: { text: "I couldn't get today's weather." } });
    return route.fulfill({ json: OUTFIT });
  });
  await piece(page, "chore jacket").click();
  await expect(page.getByText("Claude is busy")).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("I couldn't get today's weather.")).toBeVisible();
  await piece(page, "field jacket").click();
  await expect(collage(page)).toBeVisible();
  expect(outfits.map((o) => o.itemIds)).toEqual([[151], [151], [255]]);
});

test("Add a rule: Claude gets the chosen piece, and the choice is still shown after reloading", async ({ page }) => {
  const { chats } = await ask(page, [jackets]);
  await piece(page, "chore jacket").click();
  await expect(collage(page)).toBeVisible();

  await page.reload();
  await expect(page.getByRole("img", { name: "chore jacket" })).toBeVisible();
  await send(page, "No jeans");
  await expect.poll(() => chats.length).toBe(2);
  expect(chats[1].messages).toContainEqual({ role: "user", content: "[I chose: #151 chore jacket]" });
  expect(chats[1].messages).toContainEqual({ role: "assistant", content: OUTFIT.text });
});

test("While the outfit is being made: no new chat, and the chat stays busy after visiting another page", async ({ page }) => {
  let finish = () => {};
  const waiting = new Promise<void>((resolve) => (finish = resolve));
  await ask(page, [jackets], async (route) => {
    await waiting;
    await route.fulfill({ json: OUTFIT });
  });
  await piece(page, "chore jacket").click();
  await expect(page.getByRole("button", { name: "New chat" })).toBeDisabled();

  await page.getByRole("link", { name: "Stats" }).click();
  await expect(page).toHaveURL(/stats/);
  await page.getByRole("link", { name: "Chat" }).click();
  await expect(page.getByText("Making your outfit…")).toBeVisible();
  await page.getByPlaceholder("Ask about your wardrobe…").fill("No jeans");
  await expect(page.getByRole("button", { name: "Send" })).toBeDisabled();

  finish();
  await expect(collage(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "Send" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "New chat" })).toBeEnabled();
});
