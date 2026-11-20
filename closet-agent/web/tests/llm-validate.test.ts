import { describe, expect, it } from "vitest";
import { schemaErrors, type JsonSchema } from "@/lib/llm/validate";

const schema: JsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["ok", "kind", "tags"],
  properties: {
    ok: { type: "boolean" },
    kind: { type: "string", enum: ["a", "b"] },
    n: { type: "integer" },
    tags: { type: "array", items: { type: "string" } },
  },
};

describe("schemaErrors", () => {
  it("accepts a matching value", () => {
    expect(schemaErrors({ ok: true, kind: "a", n: 2, tags: ["x"] }, schema)).toEqual([]);
  });
  it("reports missing and extra properties", () => {
    expect(schemaErrors({ ok: true, kind: "a", extra: 1 }, schema)).toEqual(["$.tags: missing", "$.extra: not allowed"]);
  });
  it("reports wrong types, enum values and nested errors with their path", () => {
    expect(schemaErrors({ ok: "yes", kind: "c", n: 1.5, tags: ["x", 3] }, schema)).toEqual([
      "$.ok: expected a boolean",
      '$.kind: "c" is not one of the allowed values',
      "$.n: expected an integer",
      "$.tags[1]: expected a string",
    ]);
  });
  it("rejects non-objects", () => {
    expect(schemaErrors(null, schema)).toEqual(["$: expected an object"]);
    expect(schemaErrors([], schema)).toEqual(["$: expected an object"]);
  });
});
