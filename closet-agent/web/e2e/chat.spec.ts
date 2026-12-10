// chat-assistant "Show an image in a reply" (openspec/changes/recommend-outfit/specs/chat-assistant/spec.md): a reply
// with a recommended outfit's collage. The server's reply (POST /api/chat) is faked in the browser with page.route:
// no Claude calls, no cost. Claude's real recommendation is checked by the in-app recipe (verify-closet-agent).
import { expect, test } from "@playwright/test";

const OUTFIT_TEXT = "Today in Vancouver it feels like 3 to 9 °C.";
const COLLAGE_URL = "/api/photos/1?w=320"; // any real image from the seeded data stands in for the collage

test("Reply with an image: the collage is shown with the text, also after reloading", async ({ page }) => {
  const sent: { messages: Record<string, unknown>[] }[] = [];
  await page.route("**/api/chat", (route) => {
    const body = route.request().postDataJSON();
    sent.push(body);
    const reply = sent.length === 1 ? { text: OUTFIT_TEXT, image: COLLAGE_URL } : { text: "You're welcome!" };
    return route.fulfill({
      json: { ...reply, messages: [...body.messages, { role: "assistant", content: reply.text }] },
    });
  });
  await page.goto("/");

  await page.getByPlaceholder("Ask about your wardrobe…").fill("what should I wear today?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(OUTFIT_TEXT)).toBeVisible();
  await expect(page.getByRole("img", { name: "Outfit collage" })).toHaveAttribute("src", COLLAGE_URL);

  await page.reload();
  await expect(page.getByText(OUTFIT_TEXT)).toBeVisible();
  await expect(page.getByRole("img", { name: "Outfit collage" })).toHaveAttribute("src", COLLAGE_URL);

  // Next turn after a recommendation: Claude gets the text, never the image.
  await page.getByPlaceholder("Ask about your wardrobe…").fill("thanks");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("You're welcome!")).toBeVisible();
  expect(sent[1].messages).toContainEqual({ role: "assistant", content: OUTFIT_TEXT });
  expect(JSON.stringify(sent[1].messages)).not.toContain(COLLAGE_URL);
});
