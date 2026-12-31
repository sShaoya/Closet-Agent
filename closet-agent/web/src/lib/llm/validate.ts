// Check a value against the small JSON Schema subset used in our structured-output schemas:
// type (object | array | string | boolean | integer | number), properties, required, additionalProperties: false,
// items, enum. Structured outputs should already guarantee the shape; this guards against anything that slips through.

export type JsonSchema = {
  type: "object" | "array" | "string" | "boolean" | "integer" | "number";
  description?: string; // for Claude; not checked
  properties?: Record<string, JsonSchema>;
  required?: string[];
  additionalProperties?: boolean;
  items?: JsonSchema;
  enum?: readonly (string | number)[];
};

/** Problems found, as "path: message" lines; empty = the value matches. */
export function schemaErrors(value: unknown, schema: JsonSchema, at = "$"): string[] {
  const fail = (msg: string) => [`${at}: ${msg}`];
  switch (schema.type) {
    case "object": {
      if (typeof value !== "object" || value === null || Array.isArray(value)) return fail("expected an object");
      const obj = value as Record<string, unknown>;
      const props = schema.properties ?? {};
      const errors = (schema.required ?? []).filter((k) => !(k in obj)).map((k) => `${at}.${k}: missing`);
      for (const [k, v] of Object.entries(obj)) {
        if (props[k]) errors.push(...schemaErrors(v, props[k], `${at}.${k}`));
        else if (schema.additionalProperties === false) errors.push(`${at}.${k}: not allowed`);
      }
      return errors;
    }
    case "array":
      if (!Array.isArray(value)) return fail("expected an array");
      return schema.items ? value.flatMap((v, i) => schemaErrors(v, schema.items!, `${at}[${i}]`)) : [];
    case "integer":
      if (!Number.isInteger(value)) return fail("expected an integer");
      break;
    default:
      if (typeof value !== schema.type) return fail(`expected a ${schema.type}`);
  }
  if (schema.enum && !schema.enum.includes(value as string | number))
    return fail(`${JSON.stringify(value)} is not one of the allowed values`);
  return [];
}
