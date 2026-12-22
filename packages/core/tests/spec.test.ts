import { describe, expect, test } from "vite-plus/test";
import { SPEC_SCHEMA_URL } from "../src/json-schema.ts";
import { stampSpecVersion } from "../src/migrate.ts";
import {
  expandLineRanges,
  LATEST_SPEC_VERSION,
  migrateSpec,
  parseSpec,
  SPEC_LIMITS,
  SpecError,
} from "../src/spec.ts";
import { type Spec, type WindowSpec } from "../src/spec.ts";
import { RETIRED_THEMES, THEME_IDS } from "../src/themes/index.ts";
import PINNED_IDS from "./spec-ids-v1.json" with { type: "json" };

const PANE = { code: "x" };

// The first window of a parsed spec
function windowOf(spec: Spec): WindowSpec {
  return spec.layers.find((layer): layer is WindowSpec => layer.type === "window")!;
}

// The issues of a spec that must fail
function specIssues(input: unknown): Array<string> {
  try {
    parseSpec(input);
  } catch (caught) {
    if (caught instanceof SpecError) return caught.issues;
    throw caught;
  }
  throw new Error("expected a SpecError");
}

// A spec with one window and one pane with the given fields
function paneSpec(pane: Record<string, unknown>): unknown {
  return { v: 1, windows: [{ panes: [{ ...PANE, ...pane }] }] };
}

describe("parseSpec", () => {
  test("should accept a spec without windows", () => {
    // Arrange
    const input = { v: 1, width: 400, height: 300, windows: [] };

    // Act
    const spec = parseSpec(input);

    // Assert
    expect(spec.layers).toEqual([]);
  });

  test("should apply the defaults", () => {
    // Arrange
    const input = { v: 1, windows: [{ panes: [{ code: "x" }] }] };

    // Act
    const spec = parseSpec(input);

    // Assert
    expect(spec).toEqual({
      v: 3,
      theme: "github",
      mode: "dark",
      background: { opacity: 1 },
      padding: 64,
      direction: "column",
      gap: 24,
      layers: [
        {
          type: "window",
          frame: true,
          titleBar: true,
          controls: "gray",
          tabs: false,
          split: "row",
          panes: [
            {
              code: "x",
              language: "auto",
              icon: "auto",
              highlight: [],
              annotations: [],
              marks: [],
            },
          ],
        },
      ],
    });
  });

  test("should reject unknown keys", () => {
    // Arrange
    const input = { v: 1, windows: [{ panes: [{ code: "x", lang: "ts" }] }] };

    // Act
    const parse = () => parseSpec(input);

    // Assert
    expect(parse).toThrow(SpecError);
  });

  test("should list the valid values of an unknown theme", () => {
    // Arrange
    const input = { v: 1, theme: "zenburn", windows: [{ panes: [{ code: "x" }] }] };

    // Act
    let error: SpecError | undefined;
    try {
      parseSpec(input);
    } catch (caught) {
      error = caught as SpecError;
    }

    // Assert
    expect(error?.issues.length).toBe(1);
    expect(error?.issues[0]).toMatch(/^theme: expected one of .*"github"/);
    expect(error?.issues[0]).toMatch(/received "zenburn"\. Check the value, or update tin\.so/);
  });

  test("should reject a window without panes", () => {
    // Arrange
    const input = { v: 1, windows: [{ panes: [] }] };

    // Act
    const parse = () => parseSpec(input);

    // Assert
    expect(parse).toThrow(SpecError);
  });

  test("should reject an invalid line range", () => {
    // Arrange
    const input = { v: 1, windows: [{ panes: [{ code: "x", highlight: ["2..4"] }] }] };

    // Act
    const parse = () => parseSpec(input);

    // Assert
    expect(parse).toThrow(SpecError);
  });
});

describe("expandLineRanges", () => {
  test("should expand numbers and ranges", () => {
    // Arrange
    const ranges = [1, "3-5", "8"];

    // Act
    const lines = expandLineRanges(ranges);

    // Assert
    expect([...lines]).toEqual([1, 3, 4, 5, 8]);
  });

  test("should stop a range at the last line", () => {
    // Arrange
    const ranges = ["2-30000000"];

    // Act
    const lines = expandLineRanges(ranges, 4);

    // Assert
    expect([...lines]).toEqual([2, 3, 4]);
  });
});

describe("limits", () => {
  test.each([["0:1"], ["1:0"], ["1:200"], ["200:1"]])(
    "should reject the aspect ratio %s",
    (aspectRatio) => {
      // Arrange
      const input = { v: 1, aspectRatio, windows: [{ panes: [{ code: "x" }] }] };

      // Act
      const parse = () => parseSpec(input);

      // Assert
      expect(parse).toThrow(SpecError);
    },
  );

  test.each([["5-3"], ["1-30000000"], [30_000_000]])("should reject the highlight %s", (range) => {
    // Arrange
    const input = { v: 1, windows: [{ panes: [{ code: "x", highlight: [range] }] }] };

    // Act
    const parse = () => parseSpec(input);

    // Assert
    expect(parse).toThrow(SpecError);
  });
});

describe("input limits", () => {
  test.each([
    ["the code of a pane", paneSpec({ code: "x".repeat(100_001) })],
    [
      "the code of a popover",
      paneSpec({ annotations: [{ line: 1, match: "x", code: "x".repeat(100_001) }] }),
    ],
    ["the windows", { v: 1, windows: Array.from({ length: 51 }, () => ({ panes: [PANE] })) }],
    ["the panes", { v: 1, windows: [{ panes: Array.from({ length: 21 }, () => PANE) }] }],
    [
      "the annotations",
      paneSpec({
        annotations: Array.from({ length: 201 }, () => ({ line: 1, match: "x", code: "t" })),
      }),
    ],
    [
      "the marks",
      paneSpec({
        marks: Array.from({ length: 201 }, () => ({ line: 1, match: "x", style: "strong" })),
      }),
    ],
    ["the highlight entries", paneSpec({ highlight: Array.from({ length: 1_001 }, () => 1) })],
    ["the pane title", paneSpec({ title: "a".repeat(201) })],
    ["the window title", { v: 1, windows: [{ title: "a".repeat(201), panes: [PANE] }] }],
  ])("should reject too many characters or entries in %s", (_, input) => {
    // Act
    const issues = specIssues(input);

    // Assert
    expect(issues.length).toBe(1);
  });

  test("should accept the largest number of characters and entries", () => {
    // Arrange
    const input = {
      v: 1,
      windows: Array.from({ length: 50 }, () => ({
        title: "a".repeat(200),
        panes: Array.from({ length: 20 }, () => PANE),
      })),
    };

    // Act
    const spec = parseSpec(input);

    // Assert
    expect(spec.layers.length).toBe(50);
  });

  test("should say how long the code is", () => {
    // Act
    const issues = specIssues(paneSpec({ code: "x".repeat(100_001) }));

    // Assert
    expect(issues).toEqual([
      "windows.0.panes.0.code: The code has 100001 characters, at most 100,000",
    ]);
  });

  test.each([
    ["x", 8_193],
    ["x", -8_193],
    ["y", Number.POSITIVE_INFINITY],
    ["y", Number.NaN],
  ])("should reject the window position %s: %d", (field, value) => {
    // Arrange
    const input = { v: 1, windows: [{ [field]: value, panes: [PANE] }] };

    // Act
    const issues = specIssues(input);

    // Assert
    expect(issues.length).toBe(1);
  });

  test.each([
    ["offsetX", 1e6],
    ["offsetY", 1e6],
    ["offsetY", Number.NEGATIVE_INFINITY],
    ["offsetX", Number.NaN],
  ])("should reject the popover offset %s: %d", (field, value) => {
    // Arrange
    const input = paneSpec({ annotations: [{ line: 1, match: "x", code: "t", [field]: value }] });

    // Act
    const issues = specIssues(input);

    // Assert
    expect(issues.length).toBe(1);
  });

  test("should accept the farthest positions", () => {
    // Arrange
    const input = { v: 1, windows: [{ x: -8_192, y: 8_192, panes: [PANE] }] };

    // Act
    const spec = parseSpec(input);

    // Assert
    expect({ x: windowOf(spec).x, y: windowOf(spec).y }).toEqual({ x: -8_192, y: 8_192 });
  });
});

describe("aspect ratio with a size", () => {
  test.each([[{ width: 1_600 }], [{ height: 900 }]])(
    "should accept an aspect ratio with %o",
    (size) => {
      // Arrange
      const input = { v: 1, aspectRatio: "16:9", ...size, windows: [{ panes: [PANE] }] };

      // Act
      const spec = parseSpec(input);

      // Assert
      expect(spec.aspectRatio).toBe("16:9");
    },
  );

  test("should reject an aspect ratio with a width and a height", () => {
    // Arrange
    const input = {
      v: 1,
      aspectRatio: "16:9",
      width: 1_600,
      height: 900,
      windows: [{ panes: [PANE] }],
    };

    // Act
    const issues = specIssues(input);

    // Assert
    expect(issues).toEqual([
      "aspectRatio: Use aspectRatio with width or with height, not with both. Remove one of the three fields",
    ]);
  });

  test("should give one message for an aspect ratio in a bad format", () => {
    // Arrange
    const input = { v: 1, aspectRatio: "wide", windows: [{ panes: [PANE] }] };

    // Act
    const issues = specIssues(input);

    // Assert
    expect(issues).toEqual(['aspectRatio: Use a ratio such as "16:9"']);
  });

  test("should give one message for a highlight in a bad format", () => {
    // Act
    const issues = specIssues(paneSpec({ highlight: ["a-b"] }));

    // Assert
    expect(issues.length).toBe(1);
  });
});

describe("language", () => {
  test("should reject an unknown language and say how to find the ids", () => {
    // Act
    const issues = specIssues(paneSpec({ language: "pythonn" }));

    // Assert
    expect(issues).toEqual([
      'windows.0.panes.0.language: unknown language "pythonn". Run "tin languages" to list the ids, or use "auto" or "text"',
    ]);
  });

  test("should reject an unknown language of a popover", () => {
    // Arrange
    const input = paneSpec({
      annotations: [{ line: 1, match: "x", code: "t", language: "typescriptt" }],
    });

    // Act
    const issues = specIssues(input);

    // Assert
    expect(issues.length).toBe(1);
    expect(issues[0]).toMatch(/^windows\.0\.panes\.0\.annotations\.0\.language: unknown language/);
  });

  test.each([["auto"], ["text"], ["plaintext"], ["ts"], ["TypeScript"], ["py"], ["mjs"], ["txt"]])(
    "should accept the language %s",
    (language) => {
      // Act
      const spec = parseSpec(paneSpec({ language }));

      // Assert
      expect(windowOf(spec).panes[0]!.language).toBe(language);
    },
  );
});

describe("issue messages", () => {
  test("should name an unknown field", () => {
    // Act
    const issues = specIssues(paneSpec({ lang: "ts" }));

    // Assert
    expect(issues).toEqual([
      "windows.0.panes.0.lang: unknown field. Check the name, or update tin.so, because a newer version can support it",
    ]);
  });

  test("should name a missing required field", () => {
    // Act
    const issues = specIssues({ v: 1, windows: [{ panes: [{ title: "a.ts" }] }] });

    // Assert
    expect(issues).toEqual(["windows.0.panes.0.code: required field missing"]);
  });
});

describe("spec version", () => {
  test("should read a spec with windows and without a version as the latest version", () => {
    // Act
    const issues = specIssues({ windows: [{ panes: [PANE] }] });

    // Assert
    expect(issues).toEqual([
      "layers: required field missing",
      'windows: unknown field. Version 2 puts windows, texts and images into layers, each with its type. A spec of version 1 needs "v": 1',
    ]);
  });

  test("should change version 1 into the latest version", () => {
    // Act
    const spec = parseSpec({ v: 1, windows: [{ panes: [PANE] }] });

    // Assert
    expect(spec.v).toBe(3);
  });

  test("should support version 3 as the latest version", () => {
    // Assert
    expect(LATEST_SPEC_VERSION).toBe(3);
  });

  test("should ask for an update for a newer version", () => {
    // Act
    const issues = specIssues({ v: 4, layers: [] });

    // Assert
    expect(issues).toEqual([
      "v: This spec has version 4, but this tin.so supports up to version 3. Update tin.so.",
    ]);
  });

  test.each([[0], [-1], [1.5], ["1"], [null], [Number.NaN]])(
    "should reject the version %s",
    (version) => {
      // Act
      const issues = specIssues({ v: version, windows: [{ panes: [PANE] }] });

      // Assert
      expect(issues.length).toBe(1);
      expect(issues[0]).toMatch(/^v: the version must be a whole number from 1, received /);
    },
  );
});

describe("mark colors", () => {
  const withMark = (mark: Record<string, unknown>) => ({
    v: 1,
    windows: [{ panes: [{ code: "a", marks: [{ line: 1, match: "a", ...mark }] }] }],
  });

  test.each([
    { color: "#ff0000" },
    { background: "#0af" },
    { style: "strong", color: "#ff000080" },
  ])("should accept the mark %o", (mark) => {
    // Act
    const result = parseSpec(withMark(mark));

    // Assert
    expect(windowOf(result).panes[0]!.marks.length).toBe(1);
  });

  test.each([{}, { color: "red" }, { background: "#12345" }])(
    "should reject the mark %o",
    (mark) => {
      // Act
      const result = () => parseSpec(withMark(mark));

      // Assert
      expect(result).toThrow(SpecError);
    },
  );
});

describe("$schema", () => {
  test("should accept the URL of the JSON Schema and keep it", () => {
    // Act
    const result = parseSpec({ $schema: SPEC_SCHEMA_URL, layers: [] });

    // Assert
    expect(result.$schema).toBe(SPEC_SCHEMA_URL);
  });
});

describe("version from $schema", () => {
  const schemaUrl = (version: number) => `https://tin.so/schema/v${version}.json`;

  test("should read the version of the $schema URL without v", () => {
    // Act
    const spec = parseSpec({ v: 1, $schema: schemaUrl(1), windows: [{ panes: [PANE] }] });

    // Assert
    expect(spec.v).toBe(3);
    expect(spec.$schema).toBe(schemaUrl(3));
  });

  test("should ask for an update for a newer version in the $schema URL", () => {
    // Act
    const issues = specIssues({ $schema: schemaUrl(4), layers: [] });

    // Assert
    expect(issues).toEqual([
      "$schema: This spec has version 4, but this tin.so supports up to version 3. Update tin.so.",
    ]);
  });

  test("should reject a v that is not the version of the $schema URL", () => {
    // Act
    const issues = specIssues({ $schema: schemaUrl(2), v: 1, windows: [{ panes: [PANE] }] });

    // Assert
    expect(issues).toEqual([
      "v: the spec has version 1, but its $schema URL names version 2. Make them the same, or remove one",
    ]);
  });

  test("should read a $schema URL without a version as the latest version", () => {
    // Act
    const issues = specIssues({
      $schema: "https://example.com/spec.json",
      windows: [{ panes: [PANE] }],
    });

    // Assert
    expect(issues).toEqual([
      "layers: required field missing",
      'windows: unknown field. Version 2 puts windows, texts and images into layers, each with its type. A spec of version 1 needs "v": 1',
    ]);
  });

  test("should stamp the version of the $schema URL", () => {
    // Act
    const result = stampSpecVersion({ $schema: schemaUrl(2), windows: [] });

    // Assert
    expect(result).toEqual({ v: 2, $schema: schemaUrl(2), windows: [] });
  });
});

describe("extension keys", () => {
  test("should ignore the keys that start with x- in every object", () => {
    // Arrange
    const input = {
      v: 1,
      "x-editor": { zoom: 2 },
      windows: [
        {
          "x-id": "w1",
          panes: [
            {
              code: "a",
              "x-note": "keep",
              marks: [{ line: 1, match: "a", style: "strong", "x-by": "me" }],
              annotations: [{ line: 1, match: "a", code: "A", "x-pinned": true }],
            },
          ],
        },
      ],
    };

    // Act
    const spec = parseSpec(input);

    // Assert
    const pane = windowOf(spec).panes[0]!;
    expect(Object.keys(spec).some((key) => key.startsWith("x-"))).toBe(false);
    expect(Object.keys(pane).some((key) => key.startsWith("x-"))).toBe(false);
    expect(pane.marks[0]).toEqual({ line: 1, match: "a", occurrence: 1, style: "strong" });
    expect(pane.annotations[0]!.code).toBe("A");
  });
});

describe("annotation type", () => {
  test("should make an annotation without a type a popover", () => {
    // Act
    const spec = parseSpec(
      paneSpec({ code: "a", annotations: [{ line: 1, match: "a", code: "A" }] }),
    );

    // Assert
    expect(windowOf(spec).panes[0]!.annotations[0]!.type).toBe("popover");
  });

  test("should reject an unknown annotation type", () => {
    // Act
    const issues = specIssues(
      paneSpec({ code: "a", annotations: [{ type: "arrow", line: 1, match: "a", code: "A" }] }),
    );

    // Assert
    expect(issues.length).toBe(1);
    expect(issues[0]).toMatch(
      /^windows\.0\.panes\.0\.annotations\.0\.type: expected one of "popover"/,
    );
  });
});

/**
 * Specs in links and images use these ids, so each id that a version accepted must stay valid.
 * A dependency update that removes an id fails here: keep the old id as an alias instead. New ids
 * go into the list when they are added.
 */
describe("pinned ids", () => {
  test.each(PINNED_IDS.themes)("should accept the theme %s", (theme) => {
    // Act
    const spec = parseSpec({ v: 1, theme, windows: [{ panes: [PANE] }] });

    // Assert
    expect(spec.theme).toBe(RETIRED_THEMES[theme] ?? theme);
  });

  test.each([
    ["material", "nord"],
    ["rose-pine", "catppuccin"],
    ["synthwave-84", "dracula"],
  ])("should open the retired theme %s as %s", (theme, replacement) => {
    // Act
    const spec = parseSpec({ v: 1, theme, windows: [{ panes: [PANE] }] });

    // Assert
    expect(spec.theme).toBe(replacement);
    expect(THEME_IDS.includes(theme)).toBe(false);
  });

  test.each(PINNED_IDS.fonts)("should accept the font %s", (font) => {
    // Act
    const spec = parseSpec({ v: 1, font, windows: [{ panes: [PANE] }] });

    // Assert
    expect(spec.font).toBe(font);
  });

  test.each(PINNED_IDS.icons)("should accept the icon %s", (icon) => {
    // Act
    const spec = parseSpec(paneSpec({ icon }));

    // Assert
    expect(windowOf(spec).panes[0]!.icon).toBe(icon);
  });

  test("should accept all pinned languages", () => {
    // Act
    const rejected = PINNED_IDS.languages.filter((language) => {
      try {
        parseSpec(paneSpec({ language }));
        return false;
      } catch {
        return true;
      }
    });

    // Assert
    expect(rejected).toEqual([]);
  });
});

describe("image background", () => {
  test.each([
    ["#123456"],
    ["#0af"],
    ["rgba(10, 20, 30, 0.5)"],
    ["linear-gradient(135deg, #2e1065 0%, #6d28d9 55%, #a78bfa 100%)"],
    ["linear-gradient(to right top, #4c1d95, #7c3aed, #c026d3)"],
    ["linear-gradient(0.25turn, rgb(1 2 3 / 50%), transparent)"],
    ["radial-gradient(circle at top left, #fff, #000 120px)"],
    [
      "radial-gradient(at 20% 20%, #7c3aed 0px, transparent 50%), radial-gradient(at 80% 10%, #db2777 0px, transparent 50%), #0b0820",
    ],
    ["ambient-blur"],
    ["ambient-code"],
    ["ambient-theme"],
    ["ambient-halo"],
    ["ambient-spotlight"],
    ["ambient-stage"],
  ])("should accept the background %j", (background) => {
    // Act
    const spec = parseSpec({ v: 1, background, windows: [{ panes: [PANE] }] });

    // Assert
    expect(spec.background.color).toBe(background);
  });

  test.each([
    ["red"],
    ["ambient"],
    ["ambient-halo-top"],
    ["ambient-halo-bottom"],
    [true],
    [false],
    [{ from: "#123456", to: "#abcdef" }],
    ["linear-gradient(#123456)"],
    ["linear-gradient(to middle, #123456, #abcdef)"],
    ["#123456, linear-gradient(#123456, #abcdef)"],
    ["conic-gradient(#123456, #abcdef)"],
    ["linear-gradient(#123456, #abcdef"],
    ["radial-gradient(at 20% 20%, #123456 10, #abcdef)"],
  ])("should reject the background %j", (background) => {
    // Act
    const issues = specIssues({ v: 1, background, windows: [{ panes: [PANE] }] });

    // Assert
    expect(issues.length).toBe(1);
  });

  test.each([[0], [0.5], [1]])("should accept the background opacity %j", (backgroundOpacity) => {
    // Act
    const spec = parseSpec({ v: 1, backgroundOpacity, windows: [{ panes: [PANE] }] });

    // Assert
    expect(spec.background.opacity).toBe(backgroundOpacity);
  });

  test.each([[-0.1], [1.5], ["1"]])(
    "should reject the background opacity %j",
    (backgroundOpacity) => {
      // Act
      const issues = specIssues({ v: 1, backgroundOpacity, windows: [{ panes: [PANE] }] });

      // Assert
      expect(issues.length).toBe(1);
    },
  );
});

describe("background image", () => {
  const PNG = "data:image/png;base64,iVBORw0KGgo=";

  test("should accept an image as a data URL", () => {
    // Act
    const spec = parseSpec({ v: 1, backgroundImage: PNG, windows: [{ panes: [PANE] }] });

    // Assert
    expect(spec.background.image).toBe(PNG);
  });

  test("should accept an image from an https URL", () => {
    // Act
    const spec = parseSpec({
      v: 1,
      backgroundImage: "https://example.com/photo.jpg",
      windows: [{ panes: [PANE] }],
    });

    // Assert
    expect(spec.background.image).toBe("https://example.com/photo.jpg");
  });
});

describe("removed themes", () => {
  test("should reject a theme that was removed", () => {
    // Act
    const issues = specIssues({ v: 1, theme: "candy", windows: [{ panes: [PANE] }] });

    // Assert
    expect(issues.length).toBe(1);
  });
});

describe("highlight entries with a color", () => {
  test("should accept a line or a range with a color", () => {
    // Act
    const spec = parseSpec({
      v: 1,
      windows: [
        { panes: [{ code: "x", highlight: [{ lines: 1, color: "#388bfd" }, { lines: "2-3" }] }] },
      ],
    });

    // Assert
    expect(windowOf(spec).panes[0]!.highlight).toEqual([
      { lines: 1, color: "#388bfd" },
      { lines: "2-3" },
    ]);
  });

  test("should reject a color that is not hex", () => {
    // Act
    const issues = specIssues({
      v: 1,
      windows: [{ panes: [{ code: "x", highlight: [{ lines: 1, color: "blue" }] }] }],
    });

    // Assert
    expect(issues.length).toBe(1);
    expect(issues[0]!.startsWith("windows.0.panes.0.highlight.0")).toBe(true);
  });

  test("should expand the lines of an entry with a color", () => {
    // Act
    const lines = expandLineRanges([{ lines: "2-3", color: "#388bfd" }, 5]);

    // Assert
    expect([...lines]).toEqual([2, 3, 5]);
  });
});

describe("new values", () => {
  test("should accept the mark style wavy, the language ansi and a solid title bar", () => {
    // Act
    const spec = parseSpec({
      v: 1,
      windows: [
        {
          titleBar: "solid",
          panes: [{ code: "x", language: "ansi", marks: [{ line: 1, match: "x", style: "wavy" }] }],
        },
      ],
    });

    // Assert
    const window = windowOf(spec);
    expect(window.titleBar).toBe("solid");
    expect(window.panes[0]!.language).toBe("ansi");
    expect(window.panes[0]!.marks[0]!.style).toBe("wavy");
  });
});

describe("texts", () => {
  test("should apply the defaults of a text", () => {
    // Act
    const spec = parseSpec({ v: 1, texts: [{ text: "Lambdas" }], windows: [{ panes: [PANE] }] });

    // Assert
    expect(spec.layers.filter((layer) => layer.type === "text")).toEqual([
      {
        type: "text",
        text: "Lambdas",
        font: "inter",
        size: 32,
        weight: 600,
        opacity: 1,
      },
    ]);
  });

  test.each([
    [{ text: "" }, "texts.0.text"],
    [{ text: "x", font: "comic-sans" }, "texts.0.font"],
    [{ text: "x", weight: 450 }, "texts.0.weight"],
    [{ text: "x", size: 2 }, "texts.0.size"],
    [{ text: "x", color: "white" }, "texts.0.color"],
  ])("should reject the text %j", (text, path) => {
    // Act
    const parse = () => parseSpec({ v: 1, texts: [text], windows: [{ panes: [PANE] }] });

    // Assert
    expect(parse).toThrow(path);
  });

  test("should reject more texts than the limit", () => {
    // Arrange
    const texts = Array.from({ length: SPEC_LIMITS.texts + 1 }, () => ({ text: "x" }));

    // Act
    const parse = () => parseSpec({ v: 1, texts, windows: [{ panes: [PANE] }] });

    // Assert
    expect(parse).toThrow(`${SPEC_LIMITS.texts + 1} texts, at most ${SPEC_LIMITS.texts}`);
  });
});

describe("images", () => {
  const LOGO = `data:image/svg+xml;base64,${btoa('<svg width="1" height="1"/>')}`;

  test("should apply the defaults of an image", () => {
    // Act
    const spec = parseSpec({ v: 1, images: [{ src: LOGO }], windows: [{ panes: [PANE] }] });

    // Assert
    expect(spec.layers.filter((layer) => layer.type === "image")).toEqual([
      { type: "image", src: LOGO, opacity: 1 },
    ]);
  });

  test.each([
    [{ src: "http://example.com/a.png" }, "images.0.src"],
    [{ src: LOGO, height: 0 }, "images.0.height"],
    [{ src: LOGO, position: "middle" }, "images.0.position"],
  ])("should reject the image %j", (image, path) => {
    // Act
    const parse = () => parseSpec({ v: 1, images: [image], windows: [{ panes: [PANE] }] });

    // Assert
    expect(parse).toThrow(path);
  });

  test("should accept an image from an https URL", () => {
    // Act
    const spec = parseSpec({
      v: 1,
      images: [{ src: "https://example.com/logo.png" }],
      windows: [{ panes: [PANE] }],
    });

    // Assert
    expect(spec.layers.find((layer) => layer.type === "image")).toMatchObject({
      src: "https://example.com/logo.png",
    });
  });

  test("should accept an image without a source, which shows a placeholder", () => {
    // Act
    const spec = parseSpec({
      v: 1,
      images: [{ width: 40, height: 20 }],
      windows: [{ panes: [PANE] }],
    });

    // Assert
    expect(spec.layers.find((layer) => layer.type === "image")).toEqual({
      type: "image",
      width: 40,
      height: 20,
      opacity: 1,
    });
  });

  test("should accept a data URL of any length", () => {
    // Arrange
    const src = `data:image/png;base64,${"A".repeat(400_000)}`;

    // Act
    const spec = parseSpec({ v: 1, images: [{ src, width: 1 }], windows: [{ panes: [PANE] }] });

    // Assert
    expect(spec.layers.find((layer) => layer.type === "image")).toMatchObject({ src });
  });

  test("should accept a layer order on a window of version 1", () => {
    // Act
    const spec = parseSpec({ v: 1, windows: [{ panes: [PANE], z: 3 }] });

    // Assert
    expect("z" in windowOf(spec)).toBe(false);
  });
});

describe("layers", () => {
  const LOGO = `data:image/svg+xml;base64,${btoa('<svg width="1" height="1"/>')}`;

  test("should apply the defaults of each layer type", () => {
    // Arrange
    const input = {
      v: 3,
      layers: [
        { type: "window", panes: [PANE] },
        { type: "image", src: LOGO },
        { type: "text", text: "Title" },
      ],
    };

    // Act
    const spec = parseSpec(input);

    // Assert
    expect(spec.layers).toEqual([
      {
        type: "window",
        frame: true,
        titleBar: true,
        controls: "gray",
        tabs: false,
        split: "row",
        panes: [
          { code: "x", language: "auto", icon: "auto", highlight: [], annotations: [], marks: [] },
        ],
      },
      { type: "image", src: LOGO, opacity: 1 },
      {
        type: "text",
        text: "Title",
        font: "inter",
        size: 32,
        weight: 600,
        opacity: 1,
      },
    ]);
  });

  test("should read a spec with layers and without a version as the latest version", () => {
    // Act
    const spec = parseSpec({ layers: [{ type: "window", panes: [PANE] }] });

    // Assert
    expect(spec.v).toBe(3);
  });

  test("should reject a layer without a type", () => {
    // Act
    const issues = specIssues({ v: 2, layers: [{ panes: [PANE] }] });

    // Assert
    expect(issues.length).toBe(1);
    expect(issues[0]).toMatch(/^layers\.0\.type: /);
  });

  test("should reject a layer order in version 2", () => {
    // Act
    const issues = specIssues({ v: 2, layers: [{ type: "window", panes: [PANE], z: 1 }] });

    // Assert
    expect(issues.length).toBe(1);
    expect(issues[0]).toMatch(/^layers\.0\.z: unknown field/);
  });

  test("should reject more windows than the limit", () => {
    // Arrange
    const layers = Array.from({ length: SPEC_LIMITS.windows + 1 }, () => ({
      type: "window",
      panes: [PANE],
    }));

    // Act
    const issues = specIssues({ v: 2, layers });

    // Assert
    expect(issues).toEqual([
      `layers: ${SPEC_LIMITS.windows + 1} windows, at most ${SPEC_LIMITS.windows}`,
    ]);
  });
});

describe("layer places", () => {
  test("should reject a layer with x and without y", () => {
    // Arrange
    const input = { v: 2, layers: [{ type: "text", text: "Title", x: 10 }] };

    // Act
    const result = () => parseSpec(input);

    // Assert
    expect(result).toThrow("layers.0: give both x and y, or neither");
  });

  test("should give a text of version 1 with only y the x 0", () => {
    // Arrange
    const input = { v: 1, windows: [{ panes: [PANE] }], texts: [{ text: "Title", y: 24 }] };

    // Act
    const spec = migrateSpec(input);

    // Assert
    expect(spec.layers[1]).toEqual({ type: "text", text: "Title", x: 0, y: 24 });
  });

  test("should give a window of version 1 with only x the padding as y", () => {
    // Arrange
    const input = { v: 1, padding: 32, windows: [{ x: 100, panes: [PANE] }] };

    // Act
    const spec = migrateSpec(input);

    // Assert
    expect(spec.layers[0]).toEqual({ type: "window", x: 100, y: 32, panes: [PANE] });
  });
});

describe("layer position and margin", () => {
  test("should reject a layer with a position and with x and y", () => {
    // Arrange
    const input = {
      v: 3,
      layers: [{ type: "text", text: "Title", position: "bottom-right", x: 10, y: 10 }],
    };

    // Act
    const issues = specIssues(input);

    // Assert
    expect(issues.length).toBe(1);
    expect(issues[0]).toMatch(/^layers\.0: give position or x and y, not both/);
  });

  test.each([[0], [40], [{ top: 8 }], [{ top: 8, right: 0, bottom: 16, left: 4 }]])(
    "should accept the margin %j",
    (margin) => {
      // Act
      const spec = parseSpec({ v: 3, layers: [{ type: "image", width: 10, margin }] });

      // Assert
      expect(spec.layers[0]).toMatchObject({ margin });
    },
  );

  test.each([[-1], [{ middle: 8 }], ["24"]])("should reject the margin %j", (margin) => {
    // Act
    const issues = specIssues({ v: 3, layers: [{ type: "image", width: 10, margin }] });

    // Assert
    expect(issues.length).toBe(1);
    expect(issues[0]).toMatch(/^layers\.0\.margin/);
  });

  test("should explain the position of version 2 in a spec of version 3", () => {
    // Act
    const issues = specIssues({ v: 3, layers: [{ type: "text", text: "T", position: "top" }] });

    // Assert
    expect(issues.length).toBe(1);
    expect(issues[0]).toMatch(/such as "top-center" or "bottom-right"$/);
  });

  test("should explain the offset of version 2 in a spec of version 3", () => {
    // Act
    const issues = specIssues({ v: 3, layers: [{ type: "text", text: "T", offset: 8 }] });

    // Assert
    expect(issues).toEqual([
      "layers.0.offset: unknown field. Version 3 has margin in place of offset: the space around the layer, to the image edges and to the windows",
    ]);
  });

  test("should explain a background picture of version 2 in a spec of version 3", () => {
    // Act
    const issues = specIssues({ v: 3, backgroundImage: "https://example.com/a.png", layers: [] });

    // Assert
    expect(issues.length).toBe(1);
    expect(issues[0]).toMatch(/^backgroundImage: unknown field. Version 3 puts the background/);
  });
});

describe("fields of the other version", () => {
  test("should explain the lists of version 1 in a spec of version 2", () => {
    // Arrange
    const input = { v: 2, layers: [], texts: [{ text: "Title" }] };

    // Act
    const issues = specIssues(input);

    // Assert
    expect(issues).toEqual([
      'texts: unknown field. Version 2 puts windows, texts and images into layers, each with its type. A spec of version 1 needs "v": 1',
    ]);
  });

  test("should explain z in a spec of version 2", () => {
    // Arrange
    const input = { v: 2, layers: [{ type: "text", text: "Title", z: 1 }] };

    // Act
    const issues = specIssues(input);

    // Assert
    expect(issues).toEqual([
      "layers.0.z: unknown field. Version 2 has no z: a later layer in layers is in front",
    ]);
  });

  test("should explain layers in a spec of version 1", () => {
    // Arrange
    const input = { v: 1, windows: [{ panes: [PANE] }], layers: [] };

    // Act
    const issues = specIssues(input);

    // Assert
    expect(issues).toEqual([
      "layers: unknown field. layers is in version 2 and later: use the $schema URL of version 3, or remove v",
    ]);
  });
});

describe("migrateSpec", () => {
  // The type and the first title or text of each layer, in the order of the list
  const names = (spec: any): Array<string> =>
    spec.layers.map(
      (layer: any) => `${layer.type}:${layer.title ?? layer.text ?? layer.panes?.[0]?.title}`,
    );

  test("should put windows, images and texts into layers in their paint order", () => {
    // Arrange
    const input = {
      v: 1,
      texts: [{ text: "T" }],
      images: [{ src: "data:image/svg+xml;base64,PHN2Zy8+", width: 1 }],
      windows: [
        { title: "A", panes: [PANE] },
        { title: "B", panes: [PANE] },
      ],
    };

    // Act
    const spec = migrateSpec(input);

    // Assert
    expect(spec.layers.map((layer: any) => layer.type)).toEqual([
      "window",
      "window",
      "image",
      "text",
    ]);
    expect(names(spec).slice(0, 2)).toEqual(["window:A", "window:B"]);
  });

  test("should put a layer with a lower z behind the others", () => {
    // Arrange
    const input = {
      v: 1,
      texts: [{ text: "T", x: 0, y: 0, z: -1 }],
      windows: [{ title: "A", panes: [PANE] }],
    };

    // Act
    const spec = migrateSpec(input);

    // Assert
    expect(names(spec)).toEqual(["text:T", "window:A"]);
    expect(spec.layers[0]).toEqual({ type: "text", text: "T", x: 0, y: 0 });
  });

  test("should keep the order of the windows that follow direction and gap", () => {
    // Arrange
    const input = {
      v: 1,
      texts: [{ text: "T", x: 0, y: 0, z: 1 }],
      windows: [
        { title: "A", panes: [PANE], z: 2 },
        { title: "B", panes: [PANE] },
      ],
    };

    // Act
    const spec = migrateSpec(input);

    // Assert
    expect(names(spec)).toEqual(["window:A", "text:T", "window:B"]);
  });

  test("should keep the order of the texts and images above the windows", () => {
    // Arrange
    const input = {
      v: 1,
      images: [{ src: "data:image/svg+xml;base64,PHN2Zy8+", width: 1 }],
      texts: [{ text: "T", z: -1 }],
      windows: [{ title: "A", panes: [PANE] }],
    };

    // Act
    const spec = migrateSpec(input);

    // Assert
    expect(names(spec)).toEqual(["image:undefined", "window:A", "text:T"]);
  });

  test("should keep the keys of other tools", () => {
    // Arrange
    const input = { v: 1, "x-editor": { zoom: 2 }, windows: [{ "x-id": "w1", panes: [PANE] }] };

    // Act
    const spec = migrateSpec(input) as Record<string, any>;

    // Assert
    expect(spec["x-editor"]).toEqual({ zoom: 2 });
    expect(spec.layers[0]["x-id"]).toBe("w1");
  });

  test("should name the latest version in the version and in the $schema URL", () => {
    // Arrange
    const input = { v: 1, $schema: "https://tin.so/schema/v1.json", windows: [{ panes: [PANE] }] };

    // Act
    const spec = migrateSpec(input);

    // Assert
    expect(spec.$schema).toBe("https://tin.so/schema/v3.json");
    expect(spec.v).toBe(3);
  });

  test("should return a spec of the latest version as it is", () => {
    // Arrange
    const input = { v: 3, "x-note": "a", layers: [{ type: "window", panes: [PANE] }] };

    // Act
    const spec = migrateSpec(input);

    // Assert
    expect(spec).toBe(input);
  });

  test("should put the position and the align of version 2 into one point", () => {
    // Arrange
    const input = {
      v: 2,
      layers: [
        { type: "text", text: "A", position: "bottom", align: "right", offset: 40 },
        { type: "image", width: 10, align: "left" },
        { type: "text", text: "B" },
      ],
    };

    // Act
    const spec = migrateSpec(input);

    // Assert
    expect(spec.layers).toEqual([
      { type: "text", text: "A", position: "bottom-right" },
      { type: "image", width: 10, position: "top-left" },
      { type: "text", text: "B" },
    ]);
  });

  test("should keep x, y and the line alignment of a free text of version 2", () => {
    // Arrange
    const input = {
      v: 2,
      layers: [{ type: "text", text: "A", x: 5, y: 6, position: "bottom", align: "right" }],
    };

    // Act
    const spec = migrateSpec(input);

    // Assert
    expect(spec.layers).toEqual([{ type: "text", text: "A", x: 5, y: 6, align: "right" }]);
  });

  test("should put the background fields of version 2 into one object", () => {
    // Arrange
    const input = {
      v: 2,
      background: "#123456",
      backgroundImage: "https://example.com/a.png",
      backgroundOpacity: 0.5,
      layers: [],
    };

    // Act
    const spec = migrateSpec(input);

    // Assert
    expect(spec.background).toEqual({
      color: "#123456",
      image: "https://example.com/a.png",
      opacity: 0.5,
    });
    expect("backgroundImage" in spec).toBe(false);
  });

  test("should throw the issues of an invalid spec of version 1 with their paths", () => {
    // Act
    const migrate = () => migrateSpec({ v: 1, windows: [{ panes: [{ code: "x", lang: "ts" }] }] });

    // Assert
    expect(migrate).toThrow("windows.0.panes.0.lang: unknown field");
  });
});
