// The scoring of the "don't want" check (lib/rulesEval.ts): no Claude.
import { describe, expect, it } from "vitest";
import { isAsExpected } from "@/lib/rulesEval";
import type { WantedPiece } from "@/lib/types";

const jeans = { types: ["jeans"] };
const black = { colors: ["black"] };

describe("isAsExpected", () => {
  it("ignores the order of rules and values", () => {
    const got = { mustNot: [black, { types: ["dress", "skirts"], colors: [] }], noTag: [] };
    expect(isAsExpected(got, { mustNot: [{ types: ["skirts", "dress"] }, black] })).toBe(true);
  });

  it("fails on a missing, an extra or a merged rule", () => {
    const expected = { mustNot: [jeans, black] };
    expect(isAsExpected({ mustNot: [jeans], noTag: [] }, expected)).toBe(false);
    expect(isAsExpected({ mustNot: [jeans, black, { colors: ["red"] }], noTag: [] }, expected)).toBe(false);
    expect(isAsExpected({ mustNot: [{ ...jeans, ...black }], noTag: [] }, expected)).toBe(false);
  });

  it("allows types marked as optional, and no others", () => {
    const expected = { mustNot: [{ types: ["jacket", "down"] }], optionalTypes: ["blazer"] };
    expect(isAsExpected({ mustNot: [{ types: ["jacket", "down", "blazer"] }], noTag: [] }, expected)).toBe(true);
    expect(isAsExpected({ mustNot: [{ types: ["jacket", "down", "vest"] }], noTag: [] }, expected)).toBe(false);
    expect(isAsExpected({ mustNot: [{ types: ["jacket", "blazer"] }], noTag: [] }, expected)).toBe(false);
  });

  it("checks that a word with no tag is reported, or not", () => {
    expect(isAsExpected({ mustNot: [], noTag: ["leather"] }, { mustNot: [], hasNoTag: true })).toBe(true);
    expect(isAsExpected({ mustNot: [], noTag: [] }, { mustNot: [], hasNoTag: true })).toBe(false);
    expect(isAsExpected({ mustNot: [], noTag: ["leather"] }, { mustNot: [] })).toBe(false);
    // The app stops at a word with no tag, so the rules next to it change nothing.
    expect(isAsExpected({ mustNot: [jeans], noTag: ["stripes"] }, { mustNot: [], hasNoTag: true })).toBe(true);
  });

  it("fails when the tool wasn't used, unless no tool was expected", () => {
    expect(isAsExpected("no tool", { mustNot: [] })).toBe(false);
    expect(isAsExpected("no tool", "no tool")).toBe(true);
    expect(isAsExpected({ mustNot: [], noTag: [] }, "no tool")).toBe(false);
  });

  it("fails when the tool's input can't be read, also when no tool was expected", () => {
    expect(isAsExpected(null, { mustNot: [] })).toBe(false);
    expect(isAsExpected(null, "no tool")).toBe(false);
  });

  it("compares the wanted pieces: tags, words in any case, and a chosen piece's number, but not the name", () => {
    const chore = { name: "chore jacket", types: ["jacket"], colors: ["brown"], words: ["Chore"] };
    const expected = { mustNot: [], mustHave: [{ name: "any", types: ["jacket"], colors: ["brown"], words: ["chore"] }] };
    const got = (...mustHave: WantedPiece[]) => ({ mustHave, mustNot: [], noTag: [] });
    expect(isAsExpected(got(chore), expected)).toBe(true);
    expect(isAsExpected(got({ ...chore, words: [] }), expected)).toBe(false);
    expect(isAsExpected(got(), expected)).toBe(false);
    expect(isAsExpected(got(chore), { mustNot: [] })).toBe(false); // a piece nobody asked for

    const chosen = { mustNot: [], mustHave: [{ name: "any", item_id: 151 }] };
    expect(isAsExpected(got({ name: "jacket", item_id: 151 }), chosen)).toBe(true);
    expect(isAsExpected(got({ name: "jacket", item_id: 255 }), chosen)).toBe(false);
  });
});
