import { describe, expect, test } from "vite-plus/test";
import {
  isSpecSchemaUrl,
  SPEC_SCHEMA_URL,
  specJsonSchema,
  specSchemaUrl,
} from "../src/json-schema.ts";

describe("specJsonSchema", () => {
  test("should give the schema its URL and describe the fields of the spec", () => {
    // Act
    const result = specJsonSchema() as {
      $id: string;
      $schema: string;
      required: Array<string>;
      properties: Record<string, unknown>;
    };

    // Assert
    expect(result.$id).toBe(SPEC_SCHEMA_URL);
    expect(result.$schema).toBe("http://json-schema.org/draft-07/schema#");
    expect(result.required).toEqual(["layers"]);
    expect(Object.keys(result.properties).includes("$schema")).toBe(true);
  });

  test("should allow the keys of other tools in each closed object", () => {
    // Act
    const result = specJsonSchema() as {
      patternProperties: Record<string, unknown>;
      definitions?: unknown;
    };

    // Assert
    const closed = JSON.stringify(result).match(/"additionalProperties":false/g)!.length;
    const open = JSON.stringify(result).match(/"patternProperties":\{"\^x-":\{\}\}/g)!.length;
    expect(result.patternProperties).toEqual({ "^x-": {} });
    expect(open).toBe(closed);
  });

  test("should put the schema at the versioned path of the app", () => {
    // Assert
    expect(SPEC_SCHEMA_URL).toBe("https://tin.so/schema/v2.json");
  });

  test("should make the schema of an older version at its own path", () => {
    // Act
    const result = specJsonSchema(1) as { $id: string; required: Array<string> };

    // Assert
    expect(result.$id).toBe("https://tin.so/schema/v1.json");
    expect(specSchemaUrl(1)).toBe("https://tin.so/schema/v1.json");
    expect(result.required).toEqual(["windows"]);
  });
});

describe("isSpecSchemaUrl", () => {
  test("should accept the schema URL of the hosted app and of its earlier host", () => {
    // Act
    const hosted = isSpecSchemaUrl(SPEC_SCHEMA_URL);
    const tin = isSpecSchemaUrl("https://tin.so/schema/v2.json");
    const earlier = isSpecSchemaUrl("https://code-image.zirkelc.workers.dev/schema/v1.json");

    // Assert
    expect(hosted).toBe(true);
    expect(tin).toBe(true);
    expect(earlier).toBe(true);
  });

  test("should accept the schema URL on the host of the given app", () => {
    // Act
    const local = isSpecSchemaUrl("http://localhost:5173/schema/v1.json", "http://localhost:5173/");
    const withoutApp = isSpecSchemaUrl("http://localhost:5173/schema/v1.json");

    // Assert
    expect(local).toBe(true);
    expect(withoutApp).toBe(false);
  });

  test("should reject other URLs and values", () => {
    // Act
    const results = [
      isSpecSchemaUrl("https://json.schemastore.org/package.json"),
      isSpecSchemaUrl("https://example.com/schema/v1.json"),
      isSpecSchemaUrl("https://tin.so/schema/latest.json"),
      isSpecSchemaUrl("ftp://tin.so/schema/v1.json"),
      isSpecSchemaUrl("not a url"),
      isSpecSchemaUrl(1),
    ];

    // Assert
    expect(results).toEqual([false, false, false, false, false, false]);
  });
});
