import { describe, expect, test } from "vite-plus/test";
import {
  applyPreset,
  checkPreset,
  pickPreset,
  type Preset,
  presetGroups,
  presetPart,
} from "../src/preset.ts";
import { PRESET_SCHEMA_URL, presetJsonSchema, SPEC_SCHEMA_URL } from "../src/json-schema.ts";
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
    const spec = specWith({
      theme: "nord",
      mode: "light",
      background: { color: "#000000" },
      padding: 32,
    });

    // Act
    const preset = pickPreset({ spec, groups: ["theme", "spacing"] });

    // Assert
    expect(preset).toEqual({ $schema: PRESET_SCHEMA_URL, theme: "nord", padding: 32 });
  });

  test("should keep the mode in its own group, also the default mode", () => {
    // Arrange
    const light = specWith({ theme: "nord", mode: "light" });
    const dark = specWith({ theme: "nord" });

    // Act
    const fromLight = pickPreset({ spec: light, groups: ["mode"] });
    const fromDark = pickPreset({ spec: dark, groups: ["mode"] });

    // Assert
    expect([fromLight, fromDark]).toEqual([
      { $schema: PRESET_SCHEMA_URL, mode: "light" },
      { $schema: PRESET_SCHEMA_URL, mode: "dark" },
    ]);
  });

  test("should keep the default theme, which a spec leaves out", () => {
    // Arrange
    const spec = specWith({ background: { color: "#000000" } });

    // Act
    const preset = pickPreset({ spec, groups: ["theme"] });

    // Assert
    expect(preset).toEqual({ $schema: PRESET_SCHEMA_URL, theme: DEFAULT_THEME });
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
    expect(preset).toEqual({
      $schema: PRESET_SCHEMA_URL,
      lineNumbers: true,
      window: { titleBar: false },
    });
  });

  test("should take the window color as a part of the window style", () => {
    // Arrange
    const spec = {
      layers: [
        { type: "window", background: "#1f1e1d", controls: "color", panes: [{ code: "x" }] },
      ],
    } as SpecInput;

    // Act
    const preset = pickPreset({ spec, groups: ["window"] });

    // Assert
    expect(preset).toEqual({
      $schema: PRESET_SCHEMA_URL,
      window: { background: "#1f1e1d", controls: "color" },
    });
  });

  test("should take all layers without the mark of an earlier preset", () => {
    // Arrange
    const spec = specWith({}, [
      { type: "text", text: "@me", position: "bottom-right", "x-preset": "old" },
      { type: "image", src: LOGO },
    ]);

    // Act
    const preset = pickPreset({ spec, groups: ["layers"] });

    // Assert
    expect(preset).toEqual({
      $schema: PRESET_SCHEMA_URL,
      layers: [
        WINDOW,
        { type: "text", text: "@me", position: "bottom-right" },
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
      $schema: PRESET_SCHEMA_URL,
      window: { titleBar: "solid" },
      layers: [
        { type: "window", title: "b.ts", panes: [{ code: "b" }] },
        { type: "text", text: "@me" },
      ],
    });
  });

  test("should take the background without the mark of an earlier preset", () => {
    // Arrange
    const spec = specWith({ background: { image: LOGO, opacity: 0.5, "x-preset": "old" } });

    // Act
    const preset = pickPreset({ spec, groups: ["background"] });

    // Assert
    expect(preset).toEqual({
      $schema: PRESET_SCHEMA_URL,
      background: { image: LOGO, opacity: 0.5 },
    });
  });
});

describe("applyPreset", () => {
  test("should keep the $schema URL of the spec", () => {
    // Arrange
    const spec = { $schema: SPEC_SCHEMA_URL, ...specWith({}) };

    // Act
    const result = applyPreset({
      spec,
      preset: { $schema: PRESET_SCHEMA_URL, theme: "nord" },
      name: "nord",
    });

    // Assert
    expect(result.$schema).toBe(SPEC_SCHEMA_URL);
  });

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
    const spec = specWith({ theme: "nord", background: { image: LOGO }, padding: 32 });

    // Act
    const result = applyPreset({
      spec,
      preset: { background: { color: "#101010" } },
      name: "dark",
    });

    // Assert
    expect(result).toEqual(
      specWith({ theme: "nord", background: { color: "#101010" }, padding: 32 }),
    );
  });

  test("should mark a background picture with the name of the preset", () => {
    // Arrange
    const spec = specWith({});

    // Act
    const result = applyPreset({ spec, preset: { background: { image: LOGO } }, name: "brand" });

    // Assert
    expect(result.background).toEqual({ image: LOGO, "x-preset": "brand" });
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

describe("presetPart", () => {
  test("should keep only the given groups and the layers at the given indexes", () => {
    // Arrange
    const preset = {
      theme: "nord",
      background: { color: "#101010" },
      lineNumbers: true,
      window: { controls: "color" },
      layers: [
        { type: "text", text: "@me" },
        { type: "image", src: LOGO },
      ],
    } satisfies Preset;

    // Act
    const part = presetPart({ preset, groups: ["theme", "window", "layers"], layers: [1] });

    // Assert
    expect(part).toEqual({
      theme: "nord",
      lineNumbers: true,
      window: { controls: "color" },
      layers: [{ type: "image", src: LOGO }],
    });
  });

  test("should leave out the layers when no layer is given", () => {
    // Act
    const part = presetPart({
      preset: { theme: "nord", layers: [{ type: "text", text: "@me" }] },
      groups: ["theme", "layers"],
      layers: [],
    });

    // Assert
    expect(part).toEqual({ theme: "nord" });
  });
});

describe("checkPreset", () => {
  test("should accept a window color in the window style", () => {
    // Arrange
    const input = { window: { background: "#1f1e1d" } };

    // Act
    const preset = checkPreset(input);

    // Assert
    expect(preset).toEqual(input);
  });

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
    expect(result).toThrow('layers.0.type: expected one of "window", "text", "image"');
  });

  test("should check a preset with the fields of the latest version", () => {
    // Arrange
    const input = { background: "#101010", backgroundImage: LOGO };

    // Act
    const result = () => checkPreset(input);

    // Assert
    expect(result).toThrow("backgroundImage: unknown field");
  });

  test("should give the path of an invalid value in the window style", () => {
    // Arrange
    const input = { window: { controls: "blue" } };

    // Act
    const result = () => checkPreset(input);

    // Assert
    expect(result).toThrow("window.controls: expected one of");
  });

  test("should reject a preset of a newer version", () => {
    // Arrange
    const input = { $schema: "https://tin.so/schema/preset/v4.json", theme: "nord" };

    // Act
    const result = () => checkPreset(input);

    // Assert
    expect(result).toThrow("$schema: This preset has version 4");
  });

  test("should name the preset in the error message", () => {
    // Arrange
    const input = { theme: "nord", padding: -1 };

    // Act
    const result = () => checkPreset(input);

    // Assert
    expect(result).toThrow(/^Invalid preset:\n {2}- padding/);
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

describe("presetJsonSchema", () => {
  test("should describe a preset with its URL as $id and without required fields", () => {
    // Act
    const schema = presetJsonSchema();

    // Assert
    expect(schema.$id).toBe("https://tin.so/schema/preset/v3.json");
    expect(schema.required).toEqual([]);
    expect(Object.keys(schema.properties as object)).toEqual([
      "$schema",
      "theme",
      "mode",
      "padding",
      "font",
      "lineNumbers",
      "direction",
      "gap",
      "aspectRatio",
      "width",
      "height",
      "background",
      "window",
      "layers",
    ]);
  });
});
