import { describe, expect, it } from "vitest";
import { closetSummary, itemLine, wearText } from "@/lib/closetSummary";
import { makeItem } from "./helpers/tempData";

const coat = makeItem(140, "upper_body", "coat", {
  item_type: "belted wool coat",
  colors: ["grey", "black"],
  pattern: "solid",
  warmth: 4,
  description: "Long grey wool coat\nwith a  tie belt.",
});

describe("wearText", () => {
  it("shows count and last day, or never worn", () => {
    expect(wearText({ count: 2, lastWorn: "2026-11-15" })).toBe("worn 2×, last 2026-11-15");
    expect(wearText(undefined)).toBe("never worn");
  });
});

describe("itemLine", () => {
  it("puts id, type, colours, pattern, warmth, wear and description on one line", () => {
    expect(itemLine(coat, { count: 2, lastWorn: "2026-11-15" })).toBe(
      "#140 belted wool coat | grey/black | solid | warmth 4 | worn 2×, last 2026-11-15 | Long grey wool coat with a tie belt.",
    );
  });
});

describe("closetSummary", () => {
  const tax = [
    { category: "upper_body", subcategories: ["blazer", "coat"] },
    { category: "shoes", subcategories: ["shoes"] },
  ];

  it("groups items under category / subcategory headings, in taxonomy order", () => {
    const boots = makeItem(104, "shoes", "shoes", { item_type: "chelsea boots", warmth: 4 });
    const blazer = makeItem(20, "upper_body", "blazer", { item_type: "linen blazer", warmth: 3 });
    const stats = new Map([[104, { count: 1, lastWorn: "2026-11-17" }]]);

    expect(closetSummary([boots, coat, blazer], stats, tax)).toBe(
      [
        "## upper_body / blazer",
        "- #20 linen blazer | black | solid | warmth 3 | never worn | ",
        "",
        "## upper_body / coat",
        "- #140 belted wool coat | grey/black | solid | warmth 4 | never worn | Long grey wool coat with a tie belt.",
        "",
        "## shoes / shoes",
        "- #104 chelsea boots | black | solid | warmth 4 | worn 1×, last 2026-11-17 | ",
      ].join("\n"),
    );
  });

  it("is empty for an empty wardrobe", () => {
    expect(closetSummary([], new Map(), tax)).toBe("");
  });
});
