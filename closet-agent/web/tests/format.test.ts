import { describe, expect, it } from "vitest";
import { itemCount, pretty } from "@/lib/format";

describe("pretty", () => {
  it("turns folder names into labels", () => {
    expect(pretty("upper_body")).toBe("Upper body");
    expect(pretty("t-shirt")).toBe("T-shirt");
    expect(pretty("bags")).toBe("Bags");
  });
  it("leaves an empty string alone", () => {
    expect(pretty("")).toBe("");
  });
});

describe("itemCount", () => {
  it("uses the singular only for one item", () => {
    expect(itemCount(0)).toBe("0 items");
    expect(itemCount(1)).toBe("1 item");
    expect(itemCount(2)).toBe("2 items");
    expect(itemCount(17)).toBe("17 items");
  });
});
