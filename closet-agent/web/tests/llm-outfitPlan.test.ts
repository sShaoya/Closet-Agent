import { afterEach, describe, expect, it, vi } from "vitest";
import * as client from "@/lib/llm/client";
import { checkPlan, planOutfit, planSchema } from "@/lib/llm/outfitPlan";
import { outfitPlanPrompt } from "@/lib/llm/prompts/outfitPlan";
import { schemaErrors } from "@/lib/llm/validate";
import type { OutfitPlan, PlanSlot } from "@/lib/types";
import { makeItem } from "./helpers/tempData";

const TAX = [
  { category: "upper_body", subcategories: ["coat", "sweater"] },
  { category: "lower_body", subcategories: ["pants"] },
  { category: "dress", subcategories: ["dress"] },
  { category: "shoes", subcategories: ["shoes"] },
];
const ITEMS = [
  makeItem(1, "upper_body", "coat"),
  makeItem(2, "upper_body", "sweater"),
  makeItem(3, "lower_body", "pants"),
  makeItem(4, "dress", "dress"),
  makeItem(5, "shoes", "shoes"),
];

const slot = (over: Partial<PlanSlot> & Pick<PlanSlot, "slot" | "category" | "subcategories">): PlanSlot => ({
  warmth: { min: 2, max: 4 },
  colors: [],
  pattern: "any",
  candidate_ids: [],
  ...over,
});
const plan = (slots: PlanSlot[]): OutfitPlan => ({ occasion: "", style: "cozy", slots, notes: [] });

const GOOD = plan([
  slot({ slot: "outer", category: "upper_body", subcategories: ["coat"], candidate_ids: [1] }),
  slot({ slot: "top", category: "upper_body", subcategories: ["sweater"], candidate_ids: [2] }),
  slot({ slot: "bottom", category: "lower_body", subcategories: ["pants"], candidate_ids: [3] }),
  slot({ slot: "shoes", category: "shoes", subcategories: ["shoes"], candidate_ids: [5] }),
]);

afterEach(() => vi.restoreAllMocks());

describe("planSchema", () => {
  const schema = planSchema(TAX, [1, 2, 3, 4, 5]);

  it("accepts a good plan", () => {
    expect(schemaErrors(GOOD, schema)).toEqual([]);
  });

  it("only allows real slots, groups, colours, warmth levels and item ids", () => {
    const bad = plan([
      slot({
        slot: "gloves" as PlanSlot["slot"],
        category: "bags",
        subcategories: ["trousers"],
        warmth: { min: 2, max: 9 },
        colors: ["navy"],
        candidate_ids: [99],
      }),
    ]);
    const errors = schemaErrors(bad, schema).join("\n");
    for (const path of ["slot", "category", "subcategories[0]", "warmth.max", "colors[0]", "candidate_ids[0]"]) {
      expect(errors).toContain(`$.slots[0].${path}:`);
    }
  });
});

describe("checkPlan", () => {
  it("passes a good plan through unchanged", () => {
    expect(checkPlan(GOOD, ITEMS, TAX)).toEqual({ plan: GOOD, fixes: [] });
  });

  it("drops candidates from groups the slot didn't list, and duplicates", () => {
    const { plan: p, fixes } = checkPlan(
      plan([slot({ slot: "top", category: "upper_body", subcategories: ["sweater"], candidate_ids: [2, 1, 3, 2] })]),
      ITEMS,
      TAX,
    );
    expect(p.slots[0].candidate_ids).toEqual([2]);
    expect(fixes).toEqual(["top: 3 candidate(s) dropped"]);
  });

  it("drops subcategories from another category, and the slot if none are left", () => {
    const { plan: p, fixes } = checkPlan(
      plan([
        slot({ slot: "top", category: "upper_body", subcategories: ["sweater", "pants"] }),
        slot({ slot: "outer", category: "upper_body", subcategories: ["pants"] }),
      ]),
      ITEMS,
      TAX,
    );
    expect(p.slots.map((s) => [s.slot, s.subcategories])).toEqual([["top", ["sweater"]]]);
    expect(fixes).toContain("outer: no subcategories left, slot dropped");
  });

  it("swaps a reversed warmth range, drops repeated slots and slots in the wrong category", () => {
    const { plan: p, fixes } = checkPlan(
      plan([
        slot({ slot: "top", category: "upper_body", subcategories: ["sweater"], warmth: { min: 4, max: 2 } }),
        slot({ slot: "top", category: "upper_body", subcategories: ["coat"] }),
        slot({ slot: "shoes", category: "lower_body", subcategories: ["pants"] }),
      ]),
      ITEMS,
      TAX,
    );
    expect(p.slots).toHaveLength(1);
    expect(p.slots[0].warmth).toEqual({ min: 2, max: 4 });
    expect(fixes).toEqual([
      "top: warmth min/max swapped",
      "top: repeated slot dropped",
      "shoes: category lower_body doesn't fit the slot, slot dropped",
    ]);
  });

  it("rejects a dress mixed with a top or bottom, and a plan with nothing usable", () => {
    const dress = slot({ slot: "dress", category: "dress", subcategories: ["dress"] });
    expect(() => checkPlan(plan([dress, GOOD.slots[2]]), ITEMS, TAX)).toThrow(client.LlmReplyError);
    expect(() => checkPlan(plan([]), ITEMS, TAX)).toThrow(client.LlmReplyError);
  });
});

describe("outfitPlanPrompt", () => {
  const base = { request: "office, something warm", today: "2026-12-01", closet: "## shoes / shoes\n- #5 boots" };

  it("includes the request, date, weather, warmth scale and closet", () => {
    const text = outfitPlanPrompt({
      ...base,
      weather: { place: "Vancouver, BC", date: "2026-12-01", feelsLikeLowC: 2.6, feelsLikeHighC: 6.3 },
    });
    for (const part of ["office, something warm", "2026-12-01", "feels like 3°C", "6°C", "5 = cold", "- #5 boots"]) {
      expect(text).toContain(part);
    }
  });

  it("lets bottoms under a coat start at warmth 2, and keeps rain out (no rain data yet)", () => {
    const text = outfitPlanPrompt({ ...base, weather: null });
    expect(text).toContain("let the top's and bottom's range start at 2");
    expect(text).toContain("don't mention rain");
  });

  it("says when the weather is unknown", () => {
    expect(outfitPlanPrompt({ ...base, weather: null })).toContain("Unknown");
  });
});

describe("planOutfit", () => {
  it("asks Claude with the plan schema and returns the raw and checked plan", async () => {
    const ask = vi.spyOn(client, "askJson").mockResolvedValue(GOOD);
    const result = await planOutfit({ ...{ request: "hi", today: "2026-12-01", closet: "" }, weather: null }, ITEMS, TAX);
    expect(result).toEqual({ raw: GOOD, plan: GOOD, fixes: [] });
    expect(ask).toHaveBeenCalledWith([expect.objectContaining({ type: "text" })], planSchema(TAX, [1, 2, 3, 4, 5]), "medium");
  });
});
