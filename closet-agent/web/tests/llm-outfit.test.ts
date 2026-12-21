import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { analysisSchema, matchSchema } from "@/lib/llm/outfit";
import { analyzeOutfitPrompt, matchItemPrompt } from "@/lib/llm/prompts/outfit";
import { schemaErrors } from "@/lib/llm/validate";
import { COLOR_RULE, COLOR_SHADES, SUBCATEGORY_RULES as rules } from "@/lib/vocab";
import { makeItem } from "./helpers/tempData";

describe("analysisSchema", () => {
  const schema = analysisSchema(["upper_body/coat", "shoes"]);
  it("accepts a valid analysis", () => {
    const ok = {
      is_outfit_photo: true,
      message_if_not: "",
      items: [{ type: "shoes", item_type: "sneakers", colors: ["white"], description: "low-top" }],
    };
    expect(schemaErrors(ok, schema)).toEqual([]);
  });
  it("rejects wardrobe types and colours outside the lists", () => {
    const bad = {
      is_outfit_photo: true,
      message_if_not: "",
      items: [{ type: "dress", item_type: "x", colors: ["navy"], description: "" }],
    };
    expect(schemaErrors(bad, schema)).toHaveLength(2);
  });
});

describe("matchSchema", () => {
  it("allows only the candidates' ids or none", () => {
    const schema = matchSchema([makeItem(4, "shoes", "shoes"), makeItem(9, "shoes", "shoes")]);
    expect(schemaErrors({ match: "9", confidence: "high", reason: "" }, schema)).toEqual([]);
    expect(schemaErrors({ match: "none", confidence: "low", reason: "" }, schema)).toEqual([]);
    expect(schemaErrors({ match: "5", confidence: "high", reason: "" }, schema)).toHaveLength(1);
  });
});

describe("prompts", () => {
  it("analyze prompt lists the wardrobe types", () => {
    expect(analyzeOutfitPrompt(["upper_body/coat", "shoes"])).toContain("(upper_body/coat, shoes)");
  });
  it("analyze prompt adds the shared subcategory rules after the types", () => {
    const p = analyzeOutfitPrompt(["upper_body/fleece", "upper_body/sweater"]);
    expect(p).toContain(rules);
    expect(p.indexOf(rules)).toBeGreaterThan(p.indexOf("(upper_body/fleece, upper_body/sweater)"));
  });
  it("analyze prompt names colours by the tagger's standard: its colour rule and each family's shades, word for word", () => {
    const shades = Object.entries(COLOR_SHADES)
      .map(([family, covers]) => `${family} = ${covers}`)
      .join("; ");
    const colourText = `${COLOR_RULE} Families: ${shades}`;
    const taggerPrompt = fs.readFileSync(path.join(process.cwd(), "../pipeline/tests/fixtures/tagger_prompt.txt"), "utf8");
    expect(taggerPrompt).toContain(colourText); // the text the wardrobe was tagged with
    expect(analyzeOutfitPrompt(["lower_body/jeans"])).toContain(`colors = 1-2 colour families. ${colourText}`);
    expect(colourText).toContain("blue = navy, blue, light blue, denim"); // a navy coat is blue on both sides
  });
  it("match prompt describes the worn piece", () => {
    const p = matchItemPrompt({ item_type: "denim jacket", colors: ["blue", "white"], description: "Cropped, silver buttons." });
    expect(p).toContain("denim jacket (blue, white). Cropped, silver buttons.");
  });
});
