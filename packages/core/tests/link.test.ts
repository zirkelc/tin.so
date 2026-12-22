import { describe, expect, test } from "vite-plus/test";
import { createLink, decodeSpec, encodeSpec, readLink } from "../src/link.ts";
import { LATEST_SPEC_VERSION } from "../src/migrate.ts";

const SPEC = {
  theme: "dracula",
  layers: [
    {
      type: "window",
      panes: [{ title: "main.ts", code: 'import plans from "./plans.toml";\n// → ü 日本' }],
    },
  ],
};

describe("encodeSpec", () => {
  test("should round trip a spec", async () => {
    // Act
    const decoded = await decodeSpec(await encodeSpec(SPEC));

    // Assert
    expect(decoded).toEqual({ v: LATEST_SPEC_VERSION, ...SPEC });
  });

  test("should only use URL-safe characters", async () => {
    // Act
    const encoded = await encodeSpec(SPEC);

    // Assert
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
  });
});

describe("createLink", () => {
  test("should put the spec in the fragment of the app URL", async () => {
    // Act
    const link = await createLink(SPEC, "https://example.com/editor");

    // Assert
    const url = new URL(link);
    expect(url.origin + url.pathname).toBe("https://example.com/editor");
    expect(url.hash.startsWith("#spec=")).toBe(true);
    expect(await readLink(link)).toEqual({ v: LATEST_SPEC_VERSION, ...SPEC });
  });

  test("should read no spec from a link without one", async () => {
    // Act
    const spec = await readLink("https://example.com/#other");

    // Assert
    expect(spec).toBeUndefined();
  });
});

describe("image data in links", () => {
  // A PNG of 40 x 20 px: the signature and the header chunk with the size
  const PNG = `data:image/png;base64,${btoa(String.fromCharCode(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 40, 0, 0, 0, 20, 8, 6, 0, 0, 0, 0, 0, 0, 0))}`;
  const URL_SRC = "https://example.com/logo.png";

  test("should leave out the data of an image layer and keep its size", async () => {
    // Arrange
    const spec = {
      layers: [
        { type: "window", panes: [{ code: "x" }] },
        { type: "image", src: PNG, height: 10, x: 5 },
      ],
    };

    // Act
    const decoded = await decodeSpec(await encodeSpec(spec));

    // Assert
    expect(decoded).toEqual({
      v: 3,
      layers: [
        { type: "window", panes: [{ code: "x" }] },
        { type: "image", width: 20, height: 10, x: 5 },
      ],
    });
  });

  test("should keep an image from an https URL", async () => {
    // Arrange
    const spec = {
      background: { image: URL_SRC },
      layers: [
        { type: "window", panes: [{ code: "x" }] },
        { type: "image", src: URL_SRC },
      ],
    };

    // Act
    const decoded = await decodeSpec(await encodeSpec(spec));

    // Assert
    expect(decoded).toEqual({ v: 3, ...spec });
  });

  test("should leave out the data of a background picture and keep its preset mark", async () => {
    // Arrange
    const spec = {
      background: { color: "#123456", image: PNG, "x-preset": "Brand" },
      layers: [{ type: "window", panes: [{ code: "x" }] }],
    };

    // Act
    const decoded = await decodeSpec(await encodeSpec(spec));

    // Assert
    expect(decoded).toEqual({
      v: 3,
      background: { color: "#123456", "x-preset": "Brand" },
      layers: [{ type: "window", panes: [{ code: "x" }] }],
    });
  });

  test("should leave out the data of a background image and of the images of version 1", async () => {
    // Arrange
    const spec = {
      v: 1,
      backgroundImage: PNG,
      images: [{ src: PNG }],
      windows: [{ panes: [{ code: "x" }] }],
    };

    // Act
    const decoded = await decodeSpec(await encodeSpec(spec));

    // Assert
    expect(decoded).toEqual({
      v: 1,
      images: [{ width: 40, height: 20 }],
      windows: [{ panes: [{ code: "x" }] }],
    });
  });
});

describe("decodeSpec limit", () => {
  test("should refuse a spec that inflates past the limit", async () => {
    // Arrange
    const encoded = await encodeSpec({
      v: 1,
      windows: [{ panes: [{ code: "a".repeat(10_000) }] }],
    });

    // Act
    const result = decodeSpec(encoded, { maxBytes: 1_000 });

    // Assert
    await expect(result).rejects.toThrow();
  });
});

describe("spec version in links", () => {
  test("should put the latest version first into a spec without a version", async () => {
    // Act
    const decoded = await decodeSpec(await encodeSpec(SPEC));

    // Assert
    expect(Object.keys(decoded as object)[0]).toBe("v");
    expect((decoded as { v: number }).v).toBe(LATEST_SPEC_VERSION);
  });

  test("should keep the version of a spec", async () => {
    // Arrange
    const spec = { v: 2, windows: [] };

    // Act
    const decoded = await decodeSpec(await encodeSpec(spec));

    // Assert
    expect(decoded).toEqual({ v: 2, windows: [] });
  });

  test("should keep an input that is not a spec object", async () => {
    // Act
    const decoded = await decodeSpec(await encodeSpec([1, 2]));

    // Assert
    expect(decoded).toEqual([1, 2]);
  });
});
