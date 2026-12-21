// matchItem (lib/llm/outfit.ts) with Claude (askJson) and the photo resizer faked: no API calls, no cost.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeItem } from "./helpers/tempData";

vi.mock("@/lib/llm/client", async (original) => ({ ...(await original<object>()), askJson: vi.fn() }));
vi.mock("@/lib/photos", () => ({ resizedPhoto: vi.fn(async () => Buffer.from("photo")) }));

const { askJson } = await import("@/lib/llm/client");
const { matchItem } = await import("@/lib/llm/outfit");
const ask = vi.mocked(askJson);

const WORN = { type: "lower_body/jeans", item_type: "jeans", colors: ["blue"], description: "straight leg" };
const CANDIDATES = [makeItem(41, "lower_body", "jeans"), makeItem(42, "lower_body", "jeans")];

beforeEach(() => ask.mockReset());

describe("matchItem", () => {
  it("returns Claude's raw pick also when confidence is low, but no item (the app's behaviour)", async () => {
    ask.mockResolvedValueOnce({ match: "41", confidence: "low", reason: "" });
    expect(await matchItem(Buffer.from("x"), WORN, CANDIDATES)).toEqual({ item: null, confidence: "low", picked: 41 });
  });

  it("returns the item and its id when confident", async () => {
    ask.mockResolvedValueOnce({ match: "42", confidence: "high", reason: "" });
    const r = await matchItem(Buffer.from("x"), WORN, CANDIDATES);
    expect([r.item?.id, r.picked]).toEqual([42, 42]);
  });

  it("picked is null for none and when there are no candidates", async () => {
    ask.mockResolvedValueOnce({ match: "none", confidence: "medium", reason: "" });
    expect((await matchItem(Buffer.from("x"), WORN, CANDIDATES)).picked).toBeNull();
    expect(await matchItem(Buffer.from("x"), WORN, [])).toEqual({ item: null, picked: null });
  });
});
