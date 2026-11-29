const string = (maxLength) => ({ type: "string", minLength: 1, maxLength });
const array = (maxItems, items) => ({ type: "array", maxItems, items });
const object = (properties) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });

export const EXPLANATION_SCHEMA = object({
  usage: object({ contexts: array(3, string(180)), confusables: array(3, object({ word: string(60), distinction: string(180) })), common_errors: array(3, string(180)) }),
  expansion: object({ collocations: array(4, string(100)), examples: array(3, object({ en: string(180), vi: string(180) })) }),
  memory: object({ tip: string(240) }),
});

export function exactKeys(value, keys) {
  return value && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

export function matchesExplanationSchema(value, schema = EXPLANATION_SCHEMA) {
  if (schema.type === "string") return typeof value === "string" && value.trim() === value && value.length > 0 && [...value].length <= schema.maxLength;
  if (schema.type === "array") return Array.isArray(value) && value.length <= schema.maxItems && value.every((entry) => matchesExplanationSchema(entry, schema.items));
  return exactKeys(value, schema.required) && schema.required.every((key) => matchesExplanationSchema(value[key], schema.properties[key]));
}
