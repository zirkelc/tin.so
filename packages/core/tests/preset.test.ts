import { describe, expect, test } from "vite-plus/test";
import { applyPreset, checkPreset, pickPreset, presetGroups } from "../src/preset.ts";
import { SpecError, type SpecInput } from "../src/spec.ts";
import { DEFAULT_THEME } from "../src/themes/index.ts";

const WINDOW = { type: "window", panes: [{ code: "x" }] } as const;
const LOGO = "data:image/svg+xml;base64,PHN2Zy8+";

// A spec with a window and the given fields and extra layers
function specWith(fields: Record<string, unknown>, layers: Array<unknown> = []): SpecInput {
  return { ...fields, layers: [WINDOW, ...layers] } as SpecInput;
}

describe("pickPreset", () => {
  test("should keep only the fields of the given groups, and never the windows", () => {
    // Arrange
    const spec = specWith({ theme: "nord", mode: "light", background: "#000000", padding: 32 });

    // Act
    const preset = pickPreset({ spec, groups: ["theme", "spacing"] });

    // Assert
    expect(preset).toEqual({ theme: "nord", padding: 32 });
  });

  test("should keep the mode in its own group, also the default mode", () => {
    // Arrange
    const light = specWith({ theme: "nord", mode: "light" });
    const dark = specWith({ theme: "nord" });

    // Act
    const fromLight = pickPreset({ spec: light, groups: ["mode"] });
    const fromDark = pickPreset({ spec: dark, groups: ["mode"] });

    // Assert
    expect([fromLight, fromDark]).toEqual([{ mode: "light" }, { mode: "dark" }]);
  });

  test("should keep the default theme, which a spec leaves out", () => {
    // Arrange
    const spec = specWith({ background: "#000000" });

    // Act
    const preset = pickPreset({ spec, groups: ["theme"] });

    // Assert
    expect(preset).toEqual({ theme: DEFAULT_THEME });
  });

  test("should take the window style of the first window and the line numbers", () => {
    // Arrange
    const spec = {
      lineNumbers: true,
      layers: [
        { type: "window", titleBar: false, panes: [{ code: "x" }] },
        { type: "window", tabs: true, controls: "color", title: "a.ts", panes: [{ code: "y" }] },
      ],
    } as SpecInput;

    // Act
    const preset = pickPreset({ spec, groups: ["window"] });

    // Assert
    expect(preset).toEqual({ lineNumbers: true, window: { titleBar: false } });
  });

  test("should take all layers without the mark of an earlier preset", () => {
    // Arrange
    const spec = specWith({}, [
      { type: "text", text: "@me", position: "bottom", "x-preset": "old" },
      { type: "image", src: LOGO },
    ]);

    // Act
    const preset = pickPreset({ spec, groups: ["layers"] });

    // Assert
    expect(preset).toEqual({
      layers: [
        WINDOW,
        { type: "text", text: "@me", position: "bottom" },
        { type: "image", src: LOGO },
      ],
    });
  });

  test("should take only the given layers, and the window style still of the first window", () => {
    // Arrange
    const spec = {
      layers: [
        { type: "window", titleBar: "solid", panes: [{ code: "a" }] },
        { type: "window", title: "b.ts", panes: [{ code: "b" }] },
        { type: "text", text: "@me" },
      ],
    } as SpecInput;

    // Act
    const preset = pickPreset({ spec, groups: ["window", "layers"], layers: [1, 2] });

    // Assert
    expect(preset).toEqual({
      window: { titleBar: "solid" },
      layers: [
        { type: "window", title: "b.ts", panes: [{ code: "b" }] },
        { type: "text", text: "@me" },
      ],
    });
  });
});

describe("applyPreset", () => {
  test("should keep the mode of the image when the preset holds only the theme", () => {
    // Arrange
    const spec = specWith({ theme: "nord", mode: "light" });

    // Act
    const result = applyPreset({ spec, preset: { theme: "dracula" }, name: "brand" });

    // Assert
    expect([result.theme, result.mode]).toEqual(["dracula", "light"]);
  });

  test("should set the fields of the preset and remove the other fields of the same group", () => {
    // Arrange
    const spec = specWith({ theme: "nord", backgroundImage: LOGO, padding: 32 });

    // Act
    const result = applyPreset({ spec, preset: { background: "#101010" }, name: "dark" });

    // Assert
    expect(result).toEqual(specWith({ theme: "nord", background: "#101010", padding: 32 }));
  });

  test("should give each window the window style of the preset", () => {
    // Arrange
    const spec = specWith({}, [{ ...WINDOW, tabs: true, title: "b.ts" }]);

    // Act
    const result = applyPreset({
      spec,
      preset: { window: { controls: "color" } },
      name: "brand",
    });

    // Assert
    expect(result.layers).toEqual([
      { ...WINDOW, controls: "color" },
      { ...WINDOW, title: "b.ts", controls: "color" },
    ]);
  });

  test("should replace the texts and images of an earlier preset, and keep the other layers", () => {
    // Arrange
    const spec = specWith({}, [
      { type: "text", text: "old", "x-preset": "old" },
      { type: "text", text: "mine" },
    ]);

    // Act
    const result = applyPreset({
      spec,
      preset: { layers: [{ type: "image", src: LOGO }] },
      name: "brand",
    });

    // Assert
    expect(result.layers).toEqual([
      WINDOW,
      { type: "text", text: "mine" },
      { type: "image", src: LOGO, "x-preset": "brand" },
    ]);
  });

  test("should keep the texts and images of an earlier preset when the preset has none", () => {
    // Arrange
    const spec = specWith({}, [{ type: "text", text: "old", "x-preset": "old" }]);

    // Act
    const result = applyPreset({ spec, preset: { theme: "nord" }, name: "brand" });

    // Assert
    expect(result.layers).toEqual(spec.layers);
  });
});

describe("presetGroups", () => {
  test("should list the groups that a preset holds, in the order of the groups", () => {
    // Arrange
    const preset = { layers: [{ type: "text" as const, text: "a" }], mode: "light" as const };

    // Act
    const groups = presetGroups(preset);

    // Assert
    expect(groups).toEqual(["mode", "layers"]);
  });
});

describe("checkPreset", () => {
  test("should accept a window with its code as a layer", () => {
    // Arrange
    const input = { theme: "nord", layers: [WINDOW] };

    // Act
    const preset = checkPreset(input);

    // Assert
    expect(preset).toEqual(input);
  });

  test("should reject a layer that is not a window, a text or an image", () => {
    // Arrange
    const input = { layers: [{ type: "popover" }] };

    // Act
    const result = () => checkPreset(input);

    // Assert
    expect(result).toThrow("layers.0: a preset holds only windows, texts and images");
  });

  test("should reject an invalid value with the error of the spec", () => {
    // Arrange
    const input = { theme: "nord", padding: -1 };

    // Act
    const result = () => checkPreset(input);

    // Assert
    expect(result).toThrow(SpecError);
  });
});
