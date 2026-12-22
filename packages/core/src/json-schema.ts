import { toJsonSchema } from "@valibot/to-json-schema";
import { DEFAULT_APP_URL } from "./link.ts";
import { EXTENSION_PREFIX } from "./migrate.ts";
import { LATEST_SPEC_VERSION, PRESET_SCHEMAS, SPEC_SCHEMAS } from "./spec.ts";

/** The URL of the JSON Schema of a spec version, on the hosted app */
export function specSchemaUrl(version: number): string {
  return new URL(`schema/v${version}.json`, DEFAULT_APP_URL).toString();
}

/** The URL of the JSON Schema of the latest spec version, on the hosted app */
export const SPEC_SCHEMA_URL = specSchemaUrl(LATEST_SPEC_VERSION);

/**
 * The spec of a version as a JSON Schema, for editors and agents: the latest version by default.
 * JSON Schema cannot express the custom checks of the spec, such as line ranges, so their rules are
 * only in the descriptions.
 */
export function specJsonSchema(version: number = LATEST_SPEC_VERSION): Record<string, unknown> {
  const { $schema, ...schema } = toJsonSchema(SPEC_SCHEMAS[version]!, { errorMode: "ignore" });
  const $id = specSchemaUrl(version);
  return { $schema, $id, title: "tin.so spec", ...allowExtensions(schema) };
}

/** The URL of the JSON Schema of the presets of a spec version, on the hosted app */
export function presetSchemaUrl(version: number): string {
  return new URL(`schema/preset/v${version}.json`, DEFAULT_APP_URL).toString();
}

/** The URL of the JSON Schema of the presets of the latest spec version, on the hosted app */
export const PRESET_SCHEMA_URL = presetSchemaUrl(LATEST_SPEC_VERSION);

/** The spec versions that have a preset schema */
export const PRESET_SCHEMA_VERSIONS = Object.keys(PRESET_SCHEMAS).map(Number);

/**
 * The preset of a spec version as a JSON Schema, for editors and agents: the latest version by
 * default
 */
export function presetJsonSchema(version: number = LATEST_SPEC_VERSION): Record<string, unknown> {
  const { $schema, ...schema } = toJsonSchema(PRESET_SCHEMAS[version]!, { errorMode: "ignore" });
  const $id = presetSchemaUrl(version);
  return { $schema, $id, title: "tin.so preset", ...allowExtensions(schema) };
}

// Each closed object also accepts the keys of other tools, which the renderer ignores
function allowExtensions(node: unknown): any {
  if (Array.isArray(node)) return node.map(allowExtensions);
  if (typeof node !== "object" || node === null) return node;
  const out = Object.fromEntries(
    Object.entries(node).map(([key, value]) => [key, allowExtensions(value)]),
  );
  if (out.type === "object" && out.additionalProperties === false)
    out.patternProperties = { [`^${EXTENSION_PREFIX}`]: {} };
  return out;
}

// Earlier hosts of the app, so that specs with an older schema URL are still specs
const SPEC_SCHEMA_HOSTS = ["code-image.zirkelc.workers.dev"];

const SPEC_SCHEMA_PATH = /\/schema\/v\d+\.json$/;

/**
 * True when the value is the URL of a tin.so spec schema: a path that ends with
 * /schema/v<number>.json on the host of the hosted app, on an earlier host of the app, or on the
 * host of the given app URL (for example a local editor).
 */
export function isSpecSchemaUrl(value: unknown, appUrl?: string): boolean {
  if (typeof value !== "string" || !URL.canParse(value)) return false;
  const url = new URL(value);
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  if (!SPEC_SCHEMA_PATH.test(url.pathname)) return false;
  const hosts = [new URL(SPEC_SCHEMA_URL).host, ...SPEC_SCHEMA_HOSTS];
  if (appUrl !== undefined && URL.canParse(appUrl)) hosts.push(new URL(appUrl).host);
  return hosts.includes(url.host);
}
