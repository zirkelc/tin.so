import { describe, expect, test } from "vite-plus/test";
import { bytesToBase64 } from "../src/base64.ts";
import { imageSize, isImageSource, loadImageUrls } from "../src/image.ts";

// The start of a PNG file: the signature and the header chunk with the width and the height
function png(width: number, height: number): string {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return `data:image/png;base64,${bytesToBase64(bytes)}`;
}

// A JPEG file with an APP0 segment before the frame segment that has the size
function jpeg(width: number, height: number): string {
  const bytes = new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xe0,
    0,
    4,
    0,
    0,
    0xff,
    0xc0,
    0,
    11,
    8,
    height >> 8,
    height & 0xff,
    width >> 8,
    width & 0xff,
    1,
    1,
    0x11,
    0,
  ]);
  return `data:image/jpeg;base64,${bytesToBase64(bytes)}`;
}

function svg(markup: string): string {
  return `data:image/svg+xml;base64,${bytesToBase64(new TextEncoder().encode(markup))}`;
}

describe("imageSize", () => {
  test.each([
    ["a PNG", png(300, 120), { width: 300, height: 120 }],
    ["a JPEG", jpeg(640, 480), { width: 640, height: 480 }],
    [
      "an SVG with a size",
      svg('<svg xmlns="http://www.w3.org/2000/svg" width="48" height="24px"/>'),
      { width: 48, height: 24 },
    ],
    [
      "an SVG with only a view box",
      svg('<svg viewBox="0 0 100 50" xmlns="http://www.w3.org/2000/svg"></svg>'),
      { width: 100, height: 50 },
    ],
    [
      "an SVG with a width and a view box",
      svg('<svg width="200" viewBox="0 0 100 50"/>'),
      { width: 200, height: 100 },
    ],
  ])("should read the size of %s", (_name, src, size) => {
    // Act
    const result = imageSize(src);

    // Assert
    expect(result).toEqual(size);
  });

  test("should give undefined for an SVG without a size", () => {
    // Act
    const result = imageSize(svg("<svg/>"));

    // Assert
    expect(result).toBeUndefined();
  });
});

describe("isImageSource", () => {
  test.each([
    [png(1, 1), true],
    [svg("<svg/>"), true],
    ["data:image/gif;base64,R0lGODlh", false],
    ["https://example.com/logo.png", false],
    ["data:image/png;base64,not base64!", false],
  ])("should check %s", (src, valid) => {
    // Act
    const result = isImageSource(src);

    // Assert
    expect(result).toBe(valid);
  });
});

describe("loadImageUrls", () => {
  const URL_SRC = "https://example.com/logo.png";

  test("should put the loaded data in place of the URLs of the images and the background", async () => {
    // Arrange
    const data = png(4, 2);
    const spec = {
      backgroundImage: URL_SRC,
      layers: [
        { type: "window", panes: [{ code: "x" }] },
        { type: "image", src: URL_SRC, x: 1 },
      ],
    };

    // Act
    const loaded = await loadImageUrls(spec, async () => data);

    // Assert
    expect(loaded).toEqual({
      backgroundImage: data,
      layers: [
        { type: "window", panes: [{ code: "x" }] },
        { type: "image", src: data, x: 1 },
      ],
    });
  });

  test("should keep the URL of an image that does not load", async () => {
    // Arrange
    const spec = { v: 1, images: [{ src: URL_SRC }], windows: [] };

    // Act
    const loaded = await loadImageUrls(spec, async () => undefined);

    // Assert
    expect(loaded).toEqual(spec);
  });
});
