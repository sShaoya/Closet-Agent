// POST /api/recommendations — starts the outfit once the user chose the pieces to wear. The recommendation is faked: no
// Claude calls; the wardrobe is a temporary data folder.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { insertItem, makeDataDir } from "./helpers/tempData";

vi.mock("@/lib/recommend", () => ({ recommendOutfit: vi.fn() }));

const dir = makeDataDir();
process.env.CLOSET_DATA_DIR = dir; // read when lib/paths loads, so import after this line
const { POST } = await import("@/app/api/recommendations/route");
const { recommendOutfit } = await import("@/lib/recommend");
const recommend = vi.mocked(recommendOutfit);

const jacket = await insertItem(dir, { category: "upper_body", subcategory: "jacket" });
const boots = await insertItem(dir, { category: "shoes", subcategory: "boots" });
const post = (body: unknown) =>
  POST(
    new Request("http://x/api/recommendations", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }),
  );

beforeEach(() => void recommend.mockReset());

describe("POST /api/recommendations", () => {
  it("makes an outfit with the chosen pieces and the rules", async () => {
    recommend.mockResolvedValueOnce({ text: "With your jacket item.", image: "/api/recommendations/x.jpg" });
    const mustNot = [{ types: ["jeans"] }];
    const res = await post({ itemIds: [jacket, boots, jacket], mustNot });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ text: "With your jacket item.", image: "/api/recommendations/x.jpg" });
    const sent = recommend.mock.calls[0][0]!;
    expect(sent.mustHave!.map((i) => i.id)).toEqual([jacket, boots]);
    expect(sent.mustNot).toEqual(mustNot);
  });

  it.each([
    ["no pieces", { itemIds: [], mustNot: [] }],
    ["ids that aren't numbers", { itemIds: ["1; DROP TABLE items"], mustNot: [] }],
    ["no rules field", { itemIds: [1] }],
    ["an unknown type in a rule", { itemIds: [1], mustNot: [{ types: ["spacesuit"] }] }],
    ["an empty rule", { itemIds: [1], mustNot: [{}] }],
    ["nothing", null],
    ["a body that isn't JSON", "{"],
  ])("refuses %s without making an outfit", async (_, body) => {
    expect((await post(body)).status).toBe(400);
    expect(recommend).not.toHaveBeenCalled();
  });

  it("refuses more than 8 pieces: the shortlist has 16 places, and the other clothes need some", async () => {
    const itemIds = [jacket, boots];
    while (itemIds.length < 9) itemIds.push(await insertItem(dir, { category: "accessories", subcategory: "hats" }));
    const res = await post({ itemIds, mustNot: [] });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Please choose at most 8 pieces." });
    expect(recommend).not.toHaveBeenCalled();
  });

  it("says so when a chosen piece is no longer in the wardrobe", async () => {
    const res = await post({ itemIds: [jacket, 9999], mustNot: [] });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "That piece isn't in your wardrobe any more." });
    expect(recommend).not.toHaveBeenCalled();
  });
});
