import { describe, expect, it } from "vitest";
import { pretty } from "@/lib/format";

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
