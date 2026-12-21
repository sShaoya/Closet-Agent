// The taxonomy comes from one file, web/src/lib/taxonomy.json, also read by the Python pipeline (vocab.py).
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { analysisSchema } from "@/lib/llm/outfit";
import { analyzeOutfitPrompt } from "@/lib/llm/prompts/outfit";
import { COLOR_FAMILIES, COLOR_RULE, COLOR_SHADES, SUBCATEGORY_RULES, taxonomy } from "@/lib/vocab";
import { wardrobeTypes } from "@/lib/wardrobe";

const file = JSON.parse(fs.readFileSync(path.join(process.cwd(), "src/lib/taxonomy.json"), "utf8")) as {
  categories: Record<string, string[]>;
  colors: Record<string, string>;
  patterns: Record<string, string>;
  rules: { subcategories: string; colors: string };
};

describe("taxonomy.json", () => {
  it("has categories with subcategories (a flat one lists only itself), colours and patterns with their meaning", () => {
    expect(Object.keys(file).sort()).toEqual(["categories", "colors", "patterns", "rules"]);
    for (const [cat, subs] of Object.entries(file.categories)) {
      expect([cat, subs.length > 0, new Set(subs).size === subs.length]).toEqual([cat, true, true]);
      if (subs.includes(cat)) expect(subs).toEqual([cat]);
    }
    expect(Object.values(file.colors).every((v) => v.length > 0)).toBe(true);
    expect(Object.values(file.patterns).every((v) => v.length > 0)).toBe(true);
  });
});

describe("taxonomy()", () => {
  it("lists the file's categories and subcategories in the file's order (the tab order)", async () => {
    expect(await taxonomy()).toEqual(
      Object.entries(file.categories).map(([category, subcategories]) => ({ category, subcategories })),
    );
  });

  it("gives the colour families in the file's order", () => {
    expect(COLOR_FAMILIES).toEqual(Object.keys(file.colors));
  });

  it("leaves the outfit-photo prompt and its colour list exactly as they were before the move", async () => {
    const types = wardrobeTypes(await taxonomy());
    const now = analyzeOutfitPrompt(types) + "\n---\n" + JSON.stringify(analysisSchema(types), null, 2) + "\n";
    expect(now).toBe(fs.readFileSync(path.join(process.cwd(), "tests/fixtures/outfit_prompt.txt"), "utf8"));
  });
});

describe("rules", () => {
  it("come from taxonomy.json, the file the Python tagger reads too; subcategoryRules.json is gone", () => {
    expect(Object.keys(file.rules).sort()).toEqual(["colors", "subcategories"]);
    expect(SUBCATEGORY_RULES).toBe(file.rules.subcategories);
    expect(COLOR_RULE).toBe(file.rules.colors);
    expect(COLOR_SHADES).toEqual(file.colors);
    expect(fs.existsSync(path.join(process.cwd(), "src/lib/subcategoryRules.json"))).toBe(false);
  });
});
