// Checks a model's tool arguments against the tool's JSON Schema, so a wrong
// call comes back to the model as an error it can fix instead of running on
// defaults. Covers the subset the tools use: object, properties, required,
// additionalProperties false, enum, array items, and the scalar types.
// A property with no `type` (description only) accepts anything.

type Schema = Record<string, unknown>;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function typeOk(type: string, v: unknown): boolean {
  switch (type) {
    case "string":
      return typeof v === "string";
    case "boolean":
      return typeof v === "boolean";
    // Numeric strings pass: the tools read these with Number(), and models often send "7".
    case "integer":
      return (typeof v === "number" && Number.isInteger(v)) || (typeof v === "string" && /^-?\d+$/.test(v.trim()));
    case "number":
      return (typeof v === "number" && Number.isFinite(v)) || (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)));
    case "array":
      return Array.isArray(v);
    case "object":
      return isObject(v);
    default:
      return true;
  }
}

function walk(schema: Schema, value: unknown, path: string, out: string[]): void {
  const type = typeof schema.type === "string" ? schema.type : null;
  if (type && !typeOk(type, value)) {
    out.push(`${path || "arguments"} must be ${type === "integer" ? "an integer" : `a ${type}`}`);
    return;
  }
  if (Array.isArray(schema.enum) && !schema.enum.includes(value)) {
    out.push(`${path || "arguments"} must be one of ${schema.enum.map((e) => JSON.stringify(e)).join(", ")}`);
    return;
  }
  if (type === "array" && isObject(schema.items) && Array.isArray(value)) {
    value.forEach((item, i) => walk(schema.items as Schema, item, `${path}[${i}]`, out));
  }
  if (type === "object" && isObject(value)) {
    const props = isObject(schema.properties) ? (schema.properties as Record<string, Schema>) : {};
    const required = Array.isArray(schema.required) ? (schema.required as string[]) : [];
    for (const key of required) {
      if (value[key] === undefined || value[key] === null) out.push(`${path ? `${path}.` : ""}${key} is required`);
    }
    for (const [key, v] of Object.entries(value)) {
      const p = path ? `${path}.${key}` : key;
      if (props[key]) {
        if (v !== undefined && v !== null) walk(props[key], v, p, out);
      } else if (schema.additionalProperties === false) {
        out.push(`${p} is not a parameter of this tool`);
      }
    }
  }
}

/** Returns a list of problems; empty means the arguments fit the schema. */
export function validateArgs(schema: Schema, args: unknown): string[] {
  const out: string[] = [];
  walk(schema, args, "", out);
  return out;
}
