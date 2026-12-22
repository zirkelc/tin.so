import { getSansFont, measureText, parseSpec, type SpecInput } from "@tin.so/core";
import { describe, expect, test } from "vite-plus/test";
import {
  addImage,
  imageToBackground,
  withBackground,
  replaceImage,
  alignItems,
  centerItems,
  distributeItems,
  moveItems,
  nudgeItems,
  duplicateLayer,
  moveLayerTo,
  orderLayers,
  followRefs,
  addText,
  moveText,
  updateText,
  canFitWindow,
  centerWindow,
  fitWindowToCode,
  fitToPadding,
  fitToRatio,
  fittedPadding,
  alignScene,
  followWindowSizes,
  stackLayer,
  stackLayers,
  clearMarks,
  type PaneInput,
  positionWindows,
  resetPositions,
  selectionLines,
  selectionParts,
  activeMarks,
  setHighlightColor,
  hasHighlightColor,
  removeHighlight,
  setLineNumbers,
  toggleHighlight,
  toggleMark,
  markColor,
  setMarkColor,
  withCode,
  withLanguage,
  withPopoverCode,
  addPopover,
  removePopover,
  withFormattedCode,
  alignWindows,
  distributeWindows,
  duplicateWindow,
  removeWindows,
  changeTextWords,
  resizeImage,
  snapBox,
  withAspectRatio,
  withoutMissingParts,
  copyItems,
  pasteItems,
  readCopiedItems,
} from "../src/spec-edits.ts";
import { imagesIn, textsIn, windowsIn } from "./layers-of.ts";

const CODE = "const a = 1;\n  const b = a + a;\n";

describe("selectionLines", () => {
  test("should give the first and the last line of a selection", () => {
    // Act
    const lines = selectionLines(CODE, 6, 20);

    // Assert
    expect(lines).toEqual([1, 2]);
  });

  test("should not include the line after a selection that ends with a line break", () => {
    // Act
    const lines = selectionLines(CODE, 0, 13);

    // Assert
    expect(lines).toEqual([1, 1]);
  });
});

describe("selectionParts", () => {
  test("should give the selected text of each line without the indentation", () => {
    // Act
    const parts = selectionParts(CODE, 6, 20);

    // Assert
    expect(parts).toEqual([
      { line: 1, match: "a = 1;", occurrence: 1 },
      { line: 2, match: "const", occurrence: 1 },
    ]);
  });

  test("should give the occurrence of a text that the line has twice", () => {
    // Arrange
    const start = CODE.lastIndexOf("a");

    // Act
    const parts = selectionParts(CODE, start, start + 1);

    // Assert
    expect(parts).toEqual([{ line: 2, match: "a", occurrence: 2 }]);
  });
});

describe("toggleMark", () => {
  const part = { line: 1, match: "a", occurrence: 1 };

  test("should add a mark", () => {
    // Act
    const pane = toggleMark({ code: CODE }, [part], "strong");

    // Assert
    expect(pane.marks).toEqual([{ ...part, style: "strong" }]);
  });

  test("should remove a mark that the part has", () => {
    // Arrange
    const marked = toggleMark({ code: CODE }, [part], "strong");

    // Act
    const pane = toggleMark(marked, [part], "strong");

    // Assert
    expect(pane.marks).toEqual([]);
  });
});

describe("setMarkColor", () => {
  const part = { line: 1, match: "a", occurrence: 1 };

  test("should add a mark with the color", () => {
    // Act
    const pane = setMarkColor({ code: CODE }, [part], "color", "#ff5c57");

    // Assert
    expect(pane.marks).toEqual([{ ...part, color: "#ff5c57" }]);
  });

  test("should replace the color, and keep the style of the mark", () => {
    // Arrange
    const pane: PaneInput = { code: CODE, marks: [{ ...part, style: "strong", color: "#000000" }] };

    // Act
    const result = setMarkColor(pane, [part], "color", "#ff5c57");

    // Assert
    expect(result.marks).toEqual([
      { ...part, style: "strong" },
      { ...part, color: "#ff5c57" },
    ]);
  });

  test("should remove the fill, and the mark that has nothing else", () => {
    // Arrange
    const pane = setMarkColor({ code: CODE }, [part], "background", "#ff5c5740");

    // Act
    const result = setMarkColor(pane, [part], "background", undefined);

    // Assert
    expect(result.marks).toEqual([]);
  });
});

describe("markColor", () => {
  const a = { line: 1, match: "a", occurrence: 1 };
  const b = { line: 2, match: "b", occurrence: 1 };

  test("should give the color that all parts have", () => {
    // Arrange
    const pane = setMarkColor({ code: CODE }, [a, b], "color", "#ff5c57");

    // Act
    const result = markColor(pane, [a, b], "color");

    // Assert
    expect(result).toBe("#ff5c57");
  });

  test("should give no color when the parts differ", () => {
    // Arrange
    const pane = setMarkColor({ code: CODE }, [a], "color", "#ff5c57");

    // Act
    const result = markColor(pane, [a, b], "color");

    // Assert
    expect(result).toBe(undefined);
  });
});

describe("clearMarks", () => {
  test("should remove only the marks that overlap the selection", () => {
    // Arrange
    const pane: PaneInput = {
      code: CODE,
      marks: [
        { line: 1, match: "const", style: "strong" },
        { line: 2, match: "b", style: "underline" },
      ],
    };

    // Act
    const result = clearMarks(pane, 0, 3);

    // Assert
    expect(result.marks).toEqual([{ line: 2, match: "b", style: "underline" }]);
  });
});

describe("withFormattedCode", () => {
  test("should set the formatted code when the code did not change", () => {
    // Arrange
    const pane = { code: "a=1" };

    // Act
    const result = withFormattedCode(pane, "a=1", "a = 1;");

    // Assert
    expect(result.code).toBe("a = 1;");
  });

  test("should move the highlights to the lines of their code when the format changes many lines", () => {
    // Arrange
    const input = [
      "const message = {",
      "  parts: [{",
      "    type: 'text',",
      "    meta: { openai: { cache: { mode: 'explicit' } } },",
      "  }],",
      "};",
      "send({ options: { mode: 'explicit' } });",
    ].join("\n");
    const formatted = [
      "const message = {",
      "  parts: [",
      "    {",
      '      type: "text",',
      "      meta: {",
      '        openai: { cache: { mode: "explicit" } },',
      "      },",
      "    },",
      "  ],",
      "};",
      'send({ options: { mode: "explicit" } });',
    ].join("\n");
    const pane = { code: input, highlight: [4, { lines: 7, color: "#2ea043" }] };

    // Act
    const result = withFormattedCode(pane, input, formatted);

    // Assert
    expect(result.highlight).toEqual([5, 6, 7, { lines: 11, color: "#2ea043" }]);
  });

  test("should move a popover and a mark to the lines of their code when the format changes many lines", () => {
    // Arrange
    const input = "const a = {\n  b: [{ c: 'x', d: { e: 'y' } }],\n};";
    const formatted =
      'const a = {\n  b: [\n    {\n      c: "x",\n      d: { e: "y" },\n    },\n  ],\n};';
    const pane = {
      code: input,
      annotations: [{ line: 2, match: "c", code: "string" }],
      marks: [{ line: 2, match: "e" }],
    };

    // Act
    const result = withFormattedCode(pane, input, formatted);

    // Assert
    expect(result.annotations?.[0]?.line).toBe(4);
    expect(result.marks).toEqual([{ line: 5, match: "e" }]);
  });

  test("should keep the code that the user changed while the formatter ran", () => {
    // Arrange
    const pane = { code: "a=1\nb=2" };

    // Act
    const result = withFormattedCode(pane, "a=1", "a = 1;");

    // Assert
    expect(result).toBe(pane);
  });
});

describe("withCode", () => {
  test("should move highlights, marks and popovers below a new line", () => {
    // Arrange
    const pane: PaneInput = {
      code: "a\nb\nc",
      highlight: [1, 3],
      marks: [{ line: 3, match: "c", style: "strong" }],
      annotations: [{ line: 3, match: "c", code: "C" }],
    };

    // Act
    const result = withCode(pane, "a\nnew\nb\nc");

    // Assert
    expect(result.highlight).toEqual([1, 4]);
    expect(result.marks![0]!.line).toBe(4);
    expect(result.annotations![0]!.line).toBe(4);
  });

  test("should keep a popover without a line as it is", () => {
    // Arrange
    const pane: PaneInput = { code: "a\nb", annotations: [{ x: 40, y: 20, code: "C" }] };

    // Act
    const result = withCode(pane, "new\na\nb");

    // Assert
    expect(result.annotations).toEqual([{ x: 40, y: 20, code: "C" }]);
  });

  test("should keep a highlight on its line when an earlier line is deleted", () => {
    // Arrange
    const pane: PaneInput = { code: "a\nb\nc\nd", highlight: [3] };

    // Act
    const result = withCode(pane, "b\nc\nd", 0);

    // Assert
    expect(result.highlight).toEqual([2]);
  });

  test("should remove the highlight and the marks of a deleted line", () => {
    // Arrange
    const pane: PaneInput = {
      code: "a\nb\nc",
      highlight: [2, 3],
      marks: [{ line: 2, match: "b", style: "strong" }],
      annotations: [{ line: 2, match: "b", code: "B" }],
    };

    // Act
    const result = withCode(pane, "a\nc", 2);

    // Assert
    expect(result.highlight).toEqual([2]);
    expect(result.marks).toEqual([]);
    expect(result.annotations![0]!.line).toBe(2);
  });

  test("should use the caret to find the deleted line among equal lines", () => {
    // Arrange
    const pane: PaneInput = { code: "x\nx\nx", highlight: [3] };

    // Act
    const result = withCode(pane, "x\nx", 0);

    // Assert
    expect(result.highlight).toEqual([2]);
  });

  test("should move a highlight down when a line break is typed at its start", () => {
    // Arrange
    const pane: PaneInput = { code: "a\nb", highlight: [2] };

    // Act
    const result = withCode(pane, "a\n\nb", 3);

    // Assert
    expect(result.highlight).toEqual([3]);
  });

  test("should keep a highlight when text in its line changes", () => {
    // Arrange
    const pane: PaneInput = { code: "a\nb\nc", highlight: [2] };

    // Act
    const result = withCode(pane, "a\nbb\nc", 4);

    // Assert
    expect(result.highlight).toEqual([2]);
  });

  test("should keep the highlight of a line that a backspace joins to the line above", () => {
    // Arrange
    const pane: PaneInput = { code: "a\nb\nc", highlight: [3] };

    // Act
    const result = withCode(pane, "a\nbc", 3);

    // Assert
    expect(result.highlight).toEqual([2]);
  });
});

describe("withoutMissingParts", () => {
  test("should keep the popovers that have no match", () => {
    // Arrange
    const annotations = [
      { line: 2, column: 4, code: "B" },
      { x: 10, y: 10, code: "C" },
    ];
    const spec: SpecInput = {
      layers: [{ type: "window", panes: [{ code: "a\nb", annotations }] }],
    };

    // Act
    const result = withoutMissingParts(spec);

    // Assert
    expect(windowsIn(result)[0]!.panes[0]!.annotations).toEqual(annotations);
  });

  test("should remove the marks and popovers whose text is not in their line", () => {
    // Arrange
    const spec = {
      layers: [
        {
          type: "window",
          panes: [
            {
              code: "a\nb",
              marks: [
                { line: 1, match: "a", style: "strong" as const },
                { line: 2, match: "x", style: "strong" as const },
              ],
              annotations: [{ line: 3, match: "a", code: "A" }],
            },
          ],
        },
      ],
    } satisfies SpecInput;

    // Act
    const result = withoutMissingParts(spec);

    // Assert
    const pane = windowsIn(result)[0]!.panes[0]!;
    expect(pane.marks).toEqual([{ line: 1, match: "a", style: "strong" }]);
    expect(pane.annotations).toEqual([]);
  });

  test("should remove the marks of a popover whose text is not in the popover code", () => {
    // Arrange
    const popover = {
      line: 1,
      match: "a",
      code: "type A",
      marks: [
        { line: 1, match: "A", color: "#ff0000" },
        { line: 1, match: "B", color: "#ff0000" },
      ],
    };
    const spec = {
      layers: [{ type: "window", panes: [{ code: "a", annotations: [popover] }] }],
    } satisfies SpecInput;

    // Act
    const result = withoutMissingParts(spec);

    // Assert
    const [kept] = windowsIn(result)[0]!.panes[0]!.annotations!;
    expect(kept!.marks).toEqual([{ line: 1, match: "A", color: "#ff0000" }]);
  });
});

describe("withPopoverCode", () => {
  test("should move the marks of the popover with their lines", () => {
    // Arrange
    const popover = {
      code: "type A = {\n  b: B;\n}",
      marks: [{ line: 2, match: "B", style: "strong" as const }],
    };

    // Act
    const result = withPopoverCode(popover, "// note\ntype A = {\n  b: B;\n}");

    // Assert
    expect(result.marks).toEqual([{ line: 3, match: "B", style: "strong" }]);
  });
});

describe("addPopover", () => {
  test("should add the popover below its anchor without a mark", () => {
    // Arrange
    const pane: PaneInput = { code: "const plans = 1;" };
    const part = { line: 1, match: "plans", occurrence: 1 };

    // Act
    const result = addPopover(pane, part);

    // Assert
    expect(result).toEqual({
      code: "const plans = 1;",
      annotations: [{ line: 1, column: 7, code: "plans" }],
    });
  });

  test("should add an empty popover below the start of a line without a selection", () => {
    // Arrange
    const pane: PaneInput = { code: "a\nb" };

    // Act
    const result = addPopover(pane, { line: 2 });

    // Assert
    expect(result).toEqual({ code: "a\nb", annotations: [{ line: 2, column: 1, code: "" }] });
  });
});

describe("removePopover", () => {
  test("should remove the popover and keep the marks of its anchor", () => {
    // Arrange
    const part = { line: 1, match: "plans", occurrence: 1 };
    const pane: PaneInput = {
      code: "const plans = 1;",
      marks: [
        { ...part, style: "underline" },
        { ...part, color: "#f43f5e" },
      ],
      annotations: [{ line: 1, column: 7, code: "plans" }],
    };

    // Act
    const result = removePopover(pane, 0);

    // Assert
    expect(result).toEqual({
      code: "const plans = 1;",
      marks: [
        { ...part, style: "underline" },
        { ...part, color: "#f43f5e" },
      ],
      annotations: [],
    });
  });
});

describe("positionWindows", () => {
  test("should give every window its place and the image its size", () => {
    // Arrange
    const spec = {
      aspectRatio: "16:9",
      layers: [{ type: "window", panes: [{ code: "a" }] }],
    } satisfies SpecInput;
    const scene = {
      width: 1_600,
      height: 900,
      windows: [
        { x: 100.4, y: 50.6, width: 300, height: 200, natural: { width: 300, height: 200 } },
      ],
    };

    // Act
    const result = positionWindows(spec, scene);

    // Assert
    expect(result.width).toBe(1_600);
    expect(result.height).toBeUndefined();
    expect(windowsIn(result)[0]).toEqual({ x: 100, y: 51, panes: [{ code: "a" }] });
  });

  test("should keep a valid spec when the spec has an aspect ratio and a height", () => {
    // Arrange
    const spec = {
      aspectRatio: "16:9",
      height: 900,
      layers: [{ type: "window", panes: [{ code: "a" }] }],
    } satisfies SpecInput;
    const scene = {
      width: 1_600,
      height: 900,
      windows: [{ x: 100, y: 50, width: 300, height: 200, natural: { width: 300, height: 200 } }],
    };

    // Act
    const result = positionWindows(spec, scene);

    // Assert
    expect([result.width, result.height]).toEqual([1_600, undefined]);
    expect(() => parseSpec(result)).not.toThrow();
  });

  test("should remove the places again", () => {
    // Arrange
    const spec = {
      width: 800,
      height: 600,
      layers: [{ type: "window", x: 1, y: 2, panes: [{ code: "a" }] }],
    } satisfies SpecInput;

    // Act
    const result = resetPositions(spec);

    // Assert
    expect(result).toEqual({ layers: [{ type: "window", panes: [{ code: "a" }] }] });
  });
});

describe("fitWindowToCode", () => {
  test("should give a window the width of its code when the code is narrower than a window in the flow", () => {
    // Arrange
    const spec = {
      padding: 32,
      layers: [{ type: "window", width: 404, panes: [{ code: "a" }] }],
    } satisfies SpecInput;
    const box = { frame: true, fit: { width: 397.5, height: 423 } };

    // Act
    const result = fitWindowToCode(spec, box, 0);

    // Assert
    expect(windowsIn(result)[0]).toEqual({ width: 398, panes: [{ code: "a" }] });
  });

  test("should not fit a window that has the width of its code", () => {
    // Arrange
    const spec = {
      padding: 32,
      layers: [{ type: "window", width: 398, panes: [{ code: "a" }] }],
    } satisfies SpecInput;
    const box = { frame: true, fit: { width: 397.5, height: 423 } };

    // Act
    const result = canFitWindow(spec, box, 0);

    // Assert
    expect(result).toBe(false);
  });
});

describe("centerWindow", () => {
  const scene = {
    width: 1_000,
    height: 600,
    windows: [{ x: 10, y: 20, width: 400, height: 200, natural: { width: 400, height: 200 } }],
  };

  test("should keep the size of a window that the layout made larger than its code", () => {
    // Arrange
    const spec = { layers: [{ type: "window", panes: [{ code: "a" }] }] } satisfies SpecInput;
    const stretched = {
      ...scene,
      windows: [{ x: 64, y: 64, width: 392, height: 200, natural: { width: 268, height: 200 } }],
    };

    // Act
    const result = centerWindow(spec, stretched, 0, "horizontal");

    // Assert
    expect(windowsIn(result)[0]).toEqual({ x: 304, y: 64, width: 392, panes: [{ code: "a" }] });
  });

  test("should center a window horizontally and keep its top", () => {
    // Arrange
    const spec = {
      width: 1_000,
      height: 600,
      layers: [{ type: "window", x: 10, y: 20, panes: [{ code: "a" }] }],
    } satisfies SpecInput;

    // Act
    const result = centerWindow(spec, scene, 0, "horizontal");

    // Assert
    expect(windowsIn(result)[0]).toEqual({ x: 300, y: 20, panes: [{ code: "a" }] });
  });

  test("should keep the size of an image that a moved window made larger", () => {
    // Arrange
    const spec = {
      width: 1_000,
      height: 600,
      layers: [{ type: "window", x: 10, y: 900, panes: [{ code: "a" }] }],
    } satisfies SpecInput;
    const tall = {
      width: 1_000,
      height: 1_200,
      windows: [{ x: 10, y: 900, width: 400, height: 200, natural: { width: 400, height: 200 } }],
    };

    // Act
    const result = centerWindow(spec, tall, 0, "vertical");

    // Assert
    expect(result.height).toBe(1_200);
    expect(windowsIn(result)[0]).toEqual({ x: 10, y: 500, panes: [{ code: "a" }] });
  });

  test("should not change a window that follows the padding and is already centered", () => {
    // Arrange
    const spec = { layers: [{ type: "window", panes: [{ code: "a" }] }] } satisfies SpecInput;
    const centered = {
      ...scene,
      windows: [{ x: 300, y: 200, width: 400, height: 200, natural: { width: 400, height: 200 } }],
    };

    // Act
    const result = centerWindow(spec, centered, 0, "horizontal");

    // Assert
    expect(result).toBe(spec);
  });

  test("should give a window that follows the padding a place before it centers it", () => {
    // Arrange
    const spec = { layers: [{ type: "window", panes: [{ code: "a" }] }] } satisfies SpecInput;

    // Act
    const result = centerWindow(spec, scene, 0, "vertical");

    // Assert
    expect(result.width).toBe(1_000);
    expect(windowsIn(result)[0]).toEqual({ x: 10, y: 200, panes: [{ code: "a" }] });
  });
});

const box = (x: number, y: number, width: number, height: number) => ({
  x,
  y,
  width,
  height,
  natural: { width, height },
});

describe("fitToPadding", () => {
  test("should fit the image to the windows with the padding and keep their arrangement", () => {
    // Arrange
    const spec = {
      width: 1_000,
      height: 800,
      layers: [
        { type: "window", x: 0, y: 300, panes: [{ code: "a" }] },
        { type: "window", x: 500, y: 400, panes: [{ code: "b" }] },
      ],
    } satisfies SpecInput;
    const scene = {
      width: 1_000,
      height: 800,
      windows: [box(0, 300, 400, 200), box(500, 400, 300, 300)],
    };

    // Act
    const result = fitToPadding(spec, scene, 32);

    // Assert
    expect(result.padding).toBe(32);
    expect({ width: result.width, height: result.height }).toEqual({ width: 864, height: 464 });
    expect(windowsIn(result).map((window) => [window.x, window.y])).toEqual([
      [32, 32],
      [532, 132],
    ]);
  });

  test("should grow the fitted image to the aspect ratio and center the windows", () => {
    // Arrange
    const spec = {
      aspectRatio: "1:1",
      width: 500,
      layers: [{ type: "window", x: 10, y: 10, panes: [{ code: "a" }] }],
    } satisfies SpecInput;
    const scene = { width: 500, height: 500, windows: [box(10, 10, 400, 200)] };

    // Act
    const result = fitToPadding(spec, scene, 50);

    // Assert
    expect(result.width).toBe(500);
    expect(result.height).toBeUndefined();
    expect(windowsIn(result)[0]).toEqual({ x: 50, y: 150, panes: [{ code: "a" }] });
  });
});

describe("fitToRatio", () => {
  test("should grow the image to the ratio around the windows and keep them in place", () => {
    // Arrange
    const spec = {
      width: 600,
      height: 400,
      layers: [{ type: "window", x: 100, y: 100, panes: [{ code: "a" }] }],
    } satisfies SpecInput;
    const scene = { width: 600, height: 400, windows: [box(100, 100, 400, 200)] };

    // Act
    const result = fitToRatio(spec, scene, "1:1");

    // Assert
    expect({ ratio: result.aspectRatio, width: result.width, height: result.height }).toEqual({
      ratio: "1:1",
      width: 600,
      height: undefined,
    });
    expect(windowsIn(result)[0]).toEqual({ x: 100, y: 200, panes: [{ code: "a" }] });
  });

  test("should keep the image size when the ratio goes back to auto", () => {
    // Arrange
    const spec = {
      aspectRatio: "1:1",
      width: 600,
      layers: [{ type: "window", x: 1, y: 2, panes: [{ code: "a" }] }],
    } satisfies SpecInput;
    const scene = { width: 600, height: 600, windows: [box(1, 2, 400, 200)] };

    // Act
    const result = fitToRatio(spec, scene, undefined);

    // Assert
    expect({ ratio: result.aspectRatio, width: result.width, height: result.height }).toEqual({
      ratio: undefined,
      width: 600,
      height: 600,
    });
  });
});

describe("withAspectRatio", () => {
  test("should drop the height of an image with a width and a height", () => {
    // Arrange
    const spec = {
      width: 800,
      height: 600,
      layers: [{ type: "window", panes: [{ code: "a" }] }],
    } satisfies SpecInput;

    // Act
    const result = withAspectRatio(spec, "16:9");

    // Assert
    expect([result.aspectRatio, result.width, result.height]).toEqual(["16:9", 800, undefined]);
    expect(() => parseSpec(result)).not.toThrow();
  });

  test("should keep the size when the ratio is removed", () => {
    // Arrange
    const spec = {
      aspectRatio: "16:9",
      width: 800,
      layers: [{ type: "window", panes: [{ code: "a" }] }],
    } satisfies SpecInput;

    // Act
    const result = withAspectRatio(spec, undefined);

    // Assert
    expect([result.aspectRatio, result.width, result.height]).toEqual([undefined, 800, undefined]);
  });
});

describe("followWindowSizes", () => {
  test("should grow the image when a window gets larger and reaches past the edge", () => {
    // Arrange
    const spec = {
      width: 600,
      height: 400,
      layers: [{ type: "window", x: 100, y: 100, panes: [{ code: "a" }] }],
    } satisfies SpecInput;
    const before = { width: 600, height: 400, windows: [box(100, 100, 400, 200)] };
    const after = { width: 600, height: 400, windows: [box(100, 100, 520, 260)] };

    // Act
    const result = followWindowSizes(spec, before, after);

    // Assert
    expect({ width: result.width, height: result.height }).toEqual({ width: 720, height: 460 });
  });

  test("should grow the image only once when the window reaches past the edge by a fraction", () => {
    // Arrange
    const spec = {
      width: 600,
      height: 400,
      layers: [{ type: "window", x: 100, y: 100, panes: [{ code: "a" }] }],
    } satisfies SpecInput;
    const before = { width: 600, height: 400, windows: [box(100, 100, 400, 200)] };
    const after = { width: 600, height: 400, windows: [box(100, 100, 492.4, 200)] };
    const grown = followWindowSizes(spec, before, after);

    // Act
    const result = followWindowSizes(grown, before, { ...after, width: grown.width! });

    // Assert
    expect(result).toBe(grown);
  });

  test("should not grow the image when a window far from the edge gets larger", () => {
    // Arrange
    const spec = {
      width: 960,
      height: 540,
      layers: [{ type: "window", x: 104, y: 104, panes: [{ code: "a" }] }],
    } satisfies SpecInput;
    const before = { width: 960, height: 540, windows: [box(104, 104, 220, 80)] };
    const after = { width: 960, height: 540, windows: [box(104, 104, 360, 140)] };

    // Act
    const result = followWindowSizes(spec, before, after);

    // Assert
    expect(result).toBe(spec);
  });

  test("should shrink the image when a window near the edge gets smaller", () => {
    // Arrange
    const spec = {
      width: 720,
      height: 460,
      layers: [{ type: "window", x: 100, y: 100, panes: [{ code: "a" }] }],
    } satisfies SpecInput;
    const before = { width: 720, height: 460, windows: [box(100, 100, 520, 260)] };
    const after = { width: 720, height: 460, windows: [box(100, 100, 400, 200)] };

    // Act
    const result = followWindowSizes(spec, before, after);

    // Assert
    expect({ width: result.width, height: result.height }).toEqual({ width: 600, height: 400 });
  });

  test("should keep the distance of the other windows to the edge when a window gets smaller", () => {
    // Arrange
    const windows = [
      { x: 100, y: 100, panes: [{ code: "a" }] },
      { x: 300, y: 10, panes: [{ code: "b" }] },
    ];
    const spec = {
      width: 720,
      height: 460,
      layers: windows.map((window) => ({ type: "window" as const, ...window })),
    };
    const before = {
      width: 720,
      height: 460,
      windows: [box(100, 100, 520, 260), box(300, 10, 350, 40)],
    };
    const after = {
      width: 720,
      height: 460,
      windows: [box(100, 100, 400, 200), box(300, 10, 350, 40)],
    };

    // Act
    const result = followWindowSizes(spec, before, after);

    // Assert
    expect({ width: result.width, height: result.height }).toEqual({ width: 720, height: 400 });
  });

  test("should not grow the image for a window that only moved", () => {
    // Arrange
    const spec = {
      width: 600,
      height: 400,
      layers: [{ type: "window", x: 500, y: 100, panes: [{ code: "a" }] }],
    } satisfies SpecInput;
    const before = { width: 600, height: 400, windows: [box(100, 100, 400, 200)] };
    const after = { width: 600, height: 400, windows: [box(500, 100, 400, 200)] };

    // Act
    const result = followWindowSizes(spec, before, after);

    // Assert
    expect(result).toBe(spec);
  });
});

describe("fittedPadding", () => {
  test("should give the padding of windows that a padding fitted", () => {
    // Arrange
    const spec = {
      padding: 32,
      layers: [{ type: "window", x: 32, y: 32, panes: [{ code: "a" }] }],
    } satisfies SpecInput;
    const scene = { width: 464, height: 264, windows: [box(32, 32, 400, 200)] };

    // Act
    const padding = fittedPadding(spec, scene);

    // Assert
    expect(padding).toBe(32);
  });

  test("should give no padding after a window moved", () => {
    // Arrange
    const spec = {
      padding: 32,
      layers: [{ type: "window", x: 50, y: 32, panes: [{ code: "a" }] }],
    } satisfies SpecInput;
    const scene = { width: 464, height: 264, windows: [box(50, 32, 400, 200)] };

    // Act
    const padding = fittedPadding(spec, scene);

    // Assert
    expect(padding).toBeUndefined();
  });
});

describe("setLineNumbers", () => {
  test("should turn off the line numbers of all panes, also when the theme shows them", () => {
    // Arrange
    const spec = {
      layers: [{ type: "window", panes: [{ code: "a", lineNumbers: true }, { code: "b" }] }],
    } satisfies SpecInput;

    // Act
    const result = setLineNumbers(spec, false);

    // Assert
    expect(result).toEqual({
      lineNumbers: false,
      layers: [{ type: "window", panes: [{ code: "a" }, { code: "b" }] }],
    });
  });
});

describe("alignScene", () => {
  test("should give each window its box from before a layer change", () => {
    // Arrange
    const front = { type: "window" as const, panes: [{ code: "a" }] };
    const back = { type: "window" as const, panes: [{ code: "b" }] };
    const before = { width: 600, height: 400, windows: [box(0, 0, 100, 50), box(10, 10, 200, 80)] };

    // Act
    const result = alignScene(before, { layers: [front, back] }, { layers: [back, front] });

    // Assert
    expect(result.windows).toEqual([box(10, 10, 200, 80), box(0, 0, 100, 50)]);
  });

  test("should keep the boxes by index for windows that changed", () => {
    // Arrange
    const before = { width: 600, height: 400, windows: [box(0, 0, 100, 50)] };

    // Act
    const result = alignScene(
      before,
      { layers: [{ type: "window", panes: [{ code: "a" }] }] },
      { layers: [{ type: "window", panes: [{ code: "ab" }] }] },
    );

    // Assert
    expect(result.windows).toEqual([box(0, 0, 100, 50)]);
  });
});

describe("removeWindows", () => {
  test("should remove all windows of the indexes", () => {
    // Arrange
    const spec: SpecInput = {
      layers: [
        { type: "window", panes: [{ code: "a" }] },
        { type: "window", panes: [{ code: "b" }] },
        { type: "window", panes: [{ code: "c" }] },
      ],
    };

    // Act
    const result = removeWindows(spec, [0, 2]);

    // Assert
    expect(windowsIn(result)).toEqual([{ panes: [{ code: "b" }] }]);
  });
});

describe("duplicateWindow", () => {
  test("should put a moved copy in front of the window", () => {
    // Arrange
    const spec: SpecInput = {
      layers: [
        { type: "window", x: 10, y: 20, panes: [{ code: "a" }] },
        { type: "window", x: 0, y: 0, panes: [{ code: "b" }] },
      ],
    };

    // Act
    const result = duplicateWindow(spec, 0);

    // Assert
    expect(result.index).toBe(1);
    expect(windowsIn(result.spec)).toEqual([
      { x: 10, y: 20, panes: [{ code: "a" }] },
      { x: 34, y: 44, panes: [{ code: "a" }] },
      { x: 0, y: 0, panes: [{ code: "b" }] },
    ]);
  });

  test("should not share the panes of the copy with the window", () => {
    // Arrange
    const spec: SpecInput = { layers: [{ type: "window", panes: [{ code: "a" }] }] };

    // Act
    const result = duplicateWindow(spec, 0);

    // Assert
    expect(windowsIn(result.spec)[1]).toEqual({ panes: [{ code: "a" }] });
    expect(windowsIn(result.spec)[1]!.panes).not.toBe(windowsIn(spec)[0]!.panes);
  });
});

describe("alignWindows", () => {
  const spec: SpecInput = {
    layers: [
      { type: "window", x: 10, y: 10, panes: [{ code: "a" }] },
      { type: "window", x: 200, y: 100, panes: [{ code: "b" }] },
      { type: "window", x: 500, y: 300, panes: [{ code: "c" }] },
    ],
  };
  const scene = {
    width: 900,
    height: 600,
    windows: [box(10, 10, 100, 50), box(200, 100, 300, 100), box(500, 300, 100, 100)],
  };

  test("should align the right edges of the windows and keep the other windows", () => {
    // Act
    const result = alignWindows(spec, scene, [0, 1], "right");

    // Assert
    expect(windowsIn(result).map((window) => [window.x, window.y])).toEqual([
      [400, 10],
      [200, 100],
      [500, 300],
    ]);
  });

  test("should align the middles of the windows", () => {
    // Act
    const result = alignWindows(spec, scene, [0, 1], "middle");

    // Assert
    expect(windowsIn(result).map((window) => [window.x, window.y])).toEqual([
      [10, 80],
      [200, 55],
      [500, 300],
    ]);
  });
});

describe("distributeWindows", () => {
  test("should put the same space between the windows", () => {
    // Arrange
    const spec: SpecInput = {
      layers: [
        { type: "window", x: 0, y: 0, panes: [{ code: "a" }] },
        { type: "window", x: 500, y: 0, panes: [{ code: "b" }] },
        { type: "window", x: 120, y: 0, panes: [{ code: "c" }] },
      ],
    };
    const scene = {
      width: 900,
      height: 600,
      windows: [box(0, 0, 100, 50), box(500, 0, 100, 50), box(120, 0, 200, 50)],
    };

    // Act
    const result = distributeWindows(spec, scene, [0, 1, 2], "horizontal");

    // Assert
    expect(windowsIn(result).map((window) => window.x)).toEqual([0, 500, 200]);
  });
});

describe("snapBox", () => {
  const image = { width: 1_000, height: 800 };
  const other = { x: 100, y: 100, width: 200, height: 100 };

  test("should snap the left edge to the left edge of another window", () => {
    // Arrange
    const box = { x: 104, y: 280, width: 150, height: 100 };

    // Act
    const result = snapBox(box, [other], image, 8);

    // Assert
    expect(result).toEqual({
      dx: -4,
      dy: 0,
      guides: [{ axis: "vertical", kind: "window", at: 100, from: 100, to: 380 }],
    });
  });

  test("should snap the center to the center of the image", () => {
    // Arrange
    const box = { x: 447, y: 600, width: 100, height: 100 };

    // Act
    const result = snapBox(box, [], image, 8);

    // Assert
    expect(result).toEqual({
      dx: 3,
      dy: 0,
      guides: [{ axis: "vertical", kind: "center", at: 500, from: 0, to: 800 }],
    });
  });

  test("should show one line where a window center is on the image center", () => {
    // Arrange
    const centered = { x: 400, y: 100, width: 200, height: 100 };
    const box = { x: 402, y: 300, width: 200, height: 100 };

    // Act
    const result = snapBox(box, [centered], image, 8, { x: [0.5], y: [] });

    // Assert
    expect(result.guides).toEqual([
      { axis: "vertical", kind: "center", at: 500, from: 0, to: 800 },
    ]);
  });

  test("should not snap when no line is near", () => {
    // Arrange
    const box = { x: 600, y: 500, width: 100, height: 100 };

    // Act
    const result = snapBox(box, [other], image, 8);

    // Assert
    expect(result).toEqual({ dx: 0, dy: 0, guides: [] });
  });

  test("should snap only the given sides", () => {
    // Arrange
    const box = { x: 98, y: 500, width: 205, height: 100 };

    // Act
    const result = snapBox(box, [other], image, 8, { x: [1], y: [] });

    // Assert
    expect(result).toEqual({
      dx: -3,
      dy: 0,
      guides: [{ axis: "vertical", kind: "window", at: 300, from: 100, to: 600 }],
    });
  });
});

describe("resizeImage", () => {
  // A window of 400 x 200 in the center of an image with the default padding of 64
  const scene = { width: 528, height: 328, windows: [box(64, 64, 400, 200)] };
  const spec: SpecInput = { layers: [{ type: "window", panes: [{ code: "x" }] }] };

  test("should set the width and the height of the corner", () => {
    // Act
    const result = resizeImage(spec, scene, { width: 800, height: 600 });

    // Assert
    expect([result.width, result.height]).toEqual([800, 600]);
  });

  test("should keep the windows and the padding in the image", () => {
    // Act
    const result = resizeImage(spec, scene, { width: 100, height: 100 });

    // Assert
    expect([result.width, result.height]).toEqual([528, 328]);
  });

  test("should set only the dragged side with an aspect ratio", () => {
    // Arrange
    const ratio: SpecInput = { ...spec, aspectRatio: "16:9", height: 400 };

    // Act
    const result = resizeImage(ratio, scene, { width: 1_600, height: 500 });

    // Assert
    expect([result.width, result.height, result.aspectRatio]).toEqual([1_600, undefined, "16:9"]);
  });

  test("should keep the windows in the image with an aspect ratio", () => {
    // Arrange
    const ratio: SpecInput = { ...spec, aspectRatio: "1:1" };

    // Act
    const result = resizeImage(ratio, scene, { height: 100 });

    // Assert
    expect([result.width, result.height]).toEqual([undefined, 528]);
  });

  test("should keep a window of the free layout at its place", () => {
    // Arrange
    const free: SpecInput = { layers: [{ type: "window", x: 300, y: 64, panes: [{ code: "x" }] }] };
    const moved = { width: 800, height: 400, windows: [box(300, 64, 400, 200)] };

    // Act
    const result = resizeImage(free, moved, { width: 100 });

    // Assert
    expect(result.width).toBe(764);
  });
});

describe("copyItems", () => {
  test("should copy the windows as a spec that can be read again", () => {
    // Arrange
    const spec: SpecInput = {
      theme: "mono",
      layers: [
        { type: "window", panes: [{ title: "a.ts", code: "a" }] },
        { type: "window", panes: [{ title: "b.ts", code: "b" }] },
      ],
    };

    // Act
    const result = readCopiedItems(copyItems(spec, [{ kind: "window", index: 1 }]));

    // Assert
    expect(result).toEqual({ layers: [{ type: "window", panes: [{ title: "b.ts", code: "b" }] }] });
  });

  test("should copy the windows, texts and images of a group in the order of the spec", () => {
    // Arrange
    const LOGO = "data:image/svg+xml;base64,PHN2Zy8+";
    const spec: SpecInput = {
      layers: [
        { type: "window", panes: [{ code: "a" }] },
        { type: "window", panes: [{ code: "b" }] },
        { type: "image", src: LOGO, width: 20 },
        { type: "text", text: "One" },
        { type: "text", text: "Two" },
      ],
    };

    // Act
    const result = readCopiedItems(
      copyItems(spec, [
        { kind: "text", index: 1 },
        { kind: "image", index: 0 },
        { kind: "window", index: 0 },
        { kind: "text", index: 0 },
      ]),
    );

    // Assert
    expect(result).toEqual({
      layers: [
        { type: "window", panes: [{ code: "a" }] },
        { type: "image", src: LOGO, width: 20 },
        { type: "text", text: "One" },
        { type: "text", text: "Two" },
      ],
    });
  });
});

describe("readCopiedItems", () => {
  test.each([
    "const a = 1;",
    "{}",
    "[1]",
    '{"windows":[]}',
    '{"windows":[{"panes":[]}]}',
    '{"texts":[{"text":""}]}',
    '{"texts":[{"text":"Hi"}],"windows":[{"panes":[]}]}',
    '{"texts":[{"text":"T"}],"windows":[{"panes":[{"code":"a"}]}]}',
  ])("should read nothing from %s", (text) => {
    // Act
    const result = readCopiedItems(text);

    // Assert
    expect(result).toBe(undefined);
  });
});

describe("pasteItems", () => {
  const pasted = [{ x: 100, y: 50, panes: [{ code: "p" }] }];

  test("should add the windows without places to the normal layout", () => {
    // Arrange
    const spec: SpecInput = { layers: [{ type: "window", panes: [{ code: "a" }] }] };

    // Act
    const result = pasteItems(spec, {
      layers: pasted.map((layer) => ({ type: "window" as const, ...layer })),
    });

    // Assert
    expect(windowsIn(result.spec)[1]).toEqual({ panes: [{ code: "p" }] });
    expect(result.refs).toEqual([{ kind: "window", index: 1 }]);
  });

  test("should put the windows next to their old places in the free layout", () => {
    // Arrange
    const spec: SpecInput = { layers: [{ type: "window", x: 0, y: 0, panes: [{ code: "a" }] }] };

    // Act
    const result = pasteItems(spec, {
      layers: [
        ...pasted.map((layer) => ({ type: "window" as const, ...layer })),
        { type: "window", panes: [{ code: "q" }] },
      ],
    });

    // Assert
    expect(windowsIn(result.spec).map((window) => [window.x, window.y])).toEqual([
      [0, 0],
      [124, 74],
      [88, 88],
    ]);
    expect(result.refs).toEqual([
      { kind: "window", index: 1 },
      { kind: "window", index: 2 },
    ]);
  });

  test("should paste a text with a place a little below and right of it", () => {
    // Arrange
    const window = { panes: [{ code: "a" }] };
    const copied = copyItems(
      {
        layers: [
          { type: "window" as const, ...window },
          { type: "text", text: "Hi", x: 10, y: 20 },
        ],
      },
      [{ kind: "text", index: 0 }],
    );

    // Act
    const result = pasteItems(
      { layers: [{ type: "window" as const, ...window }] },
      readCopiedItems(copied)!,
    );

    // Assert
    expect(textsIn(result.spec)).toEqual([{ text: "Hi", x: 34, y: 44 }]);
    expect(result.refs).toEqual([{ kind: "text", index: 0 }]);
  });

  test("should paste a group of windows, texts and images in front of the layers of the spec", () => {
    // Arrange
    const LOGO = "data:image/svg+xml;base64,PHN2Zy8+";
    const spec: SpecInput = {
      layers: [
        { type: "window", x: 0, y: 0, panes: [{ code: "a" }] },
        { type: "text", text: "Title", x: 0, y: 0 },
      ],
    };

    // Act
    const result = pasteItems(spec, {
      layers: [
        { type: "window", x: 10, y: 10, panes: [{ code: "b" }] },
        { type: "image", src: LOGO, x: 5, y: 5 },
        { type: "text", text: "Hi", x: 50, y: 60 },
      ],
    });

    // Assert
    expect(windowsIn(result.spec)[1]).toEqual({ x: 34, y: 34, panes: [{ code: "b" }] });
    expect(textsIn(result.spec)).toEqual([
      { text: "Title", x: 0, y: 0 },
      { text: "Hi", x: 74, y: 84 },
    ]);
    expect(imagesIn(result.spec)).toEqual([{ src: LOGO, x: 29, y: 29 }]);
    expect(result.spec.layers.map((layer) => layer.type)).toEqual([
      "window",
      "text",
      "window",
      "image",
      "text",
    ]);
    expect(result.refs).toEqual([
      { kind: "window", index: 1 },
      { kind: "image", index: 0 },
      { kind: "text", index: 1 },
    ]);
  });
});

describe("withLanguage", () => {
  const EXAMPLES = {
    python: { title: "main.py", code: 'print("hi")' },
    rust: { title: "main.rs", code: 'fn main() {\n    println!("hi");\n}' },
    dotenv: { title: ".env", code: "PORT=3000" },
  };

  test("should replace an example with the example of the new language", () => {
    // Arrange
    const pane: PaneInput = {
      title: "main.py",
      code: 'print("hi")',
      highlight: [1],
      marks: [{ line: 1, match: "print", style: "strong" }],
    };

    // Act
    const result = withLanguage(pane, "rust", EXAMPLES);

    // Assert
    expect(result).toEqual({ title: "main.rs", code: EXAMPLES.rust.code, language: undefined });
  });

  test("should keep the language when no file name gives it", () => {
    // Arrange
    const pane: PaneInput = { code: "" };

    // Act
    const result = withLanguage(pane, "dotenv", EXAMPLES);

    // Assert
    expect(result).toEqual({ title: ".env", code: "PORT=3000", language: "dotenv" });
  });

  test("should replace the code of the default image", () => {
    // Arrange
    const pane: PaneInput = { title: "main.ts", code: "const a = 1;" };

    // Act
    const result = withLanguage(pane, "python", EXAMPLES, ["const a = 1;"]);

    // Assert
    expect(result.code).toBe('print("hi")');
  });

  test("should keep code that the user wrote", () => {
    // Arrange
    const pane: PaneInput = { title: "main.py", code: "x = 1", highlight: [1] };

    // Act
    const result = withLanguage(pane, "rust", EXAMPLES);

    // Assert
    expect(result).toEqual({ title: "main.py", code: "x = 1", highlight: [1], language: "rust" });
  });
});

describe("highlight colors", () => {
  test("should keep the colors of the other lines when it toggles a line", () => {
    // Act
    const pane = toggleHighlight(
      { code: CODE, highlight: [{ lines: "1-2", color: "#f85149" }] },
      3,
    );

    // Assert
    expect(pane.highlight).toEqual([{ lines: "1-2", color: "#f85149" }, 3]);
  });

  test("should give the lines a color and highlight them", () => {
    // Act
    const pane = setHighlightColor({ code: "a\nb\nc\nd", highlight: [1] }, 2, 3, "#388bfd");

    // Assert
    expect(pane.highlight).toEqual([1, { lines: "2-3", color: "#388bfd" }]);
  });

  test("should give the lines the color of the theme again without a color", () => {
    // Act
    const pane = setHighlightColor(
      { code: "a\nb", highlight: [{ lines: "1-2", color: "#388bfd" }] },
      1,
      1,
      undefined,
    );

    // Assert
    expect(pane.highlight).toEqual([1, { lines: 2, color: "#388bfd" }]);
  });

  test("should say whether all lines have the highlight of the color", () => {
    // Arrange
    const pane = { code: "a\nb\nc", highlight: [{ lines: "1-2", color: "#388bfd" }, 3] };

    // Act
    const blue = hasHighlightColor(pane, 1, 2, "#388bfd");
    const mixedAsTheme = hasHighlightColor(pane, 2, 3, undefined);
    const theme = hasHighlightColor(pane, 3, 3, undefined);

    // Assert
    expect(blue).toBe(true);
    expect(mixedAsTheme).toBe(false);
    expect(theme).toBe(true);
  });

  test("should remove the highlight of the lines and keep the others", () => {
    // Act
    const pane = removeHighlight(
      { code: "a\nb\nc", highlight: [{ lines: "1-3", color: "#388bfd" }] },
      2,
      2,
    );

    // Assert
    expect(pane.highlight).toEqual([
      { lines: 1, color: "#388bfd" },
      { lines: 3, color: "#388bfd" },
    ]);
  });

  test("should move a colored highlight with its line", () => {
    // Arrange
    const pane: PaneInput = { code: "a\nb", highlight: [{ lines: 2, color: "#f85149" }] };

    // Act
    const result = withCode(pane, "new\na\nb");

    // Assert
    expect(result.highlight).toEqual([{ lines: 3, color: "#f85149" }]);
  });
});

describe("activeMarks", () => {
  test("should report every mark style, also wavy", () => {
    // Arrange
    const part = { line: 1, match: "save", occurrence: 1 };
    const pane = { code: "save(user);", marks: [{ ...part, style: "wavy" as const }] };

    // Act
    const styles = activeMarks(pane, [part]);

    // Assert
    expect([...styles]).toEqual(["wavy"]);
  });
});

describe("changeTextWords", () => {
  const font = getSansFont("inter");
  const boxOf = (text: string, x: number) => ({
    x,
    width: measureText(text, 32, font, 600),
    font,
    size: 32,
    weight: 600,
  });

  test("should keep the center of a centered text with a place", () => {
    // Arrange
    const spec: SpecInput = { layers: [{ type: "text", text: "Title", x: 100, y: 20 }] };
    const box = boxOf("Title", 100);

    // Act
    const result = changeTextWords(spec, { index: 0, text: "Lambdas", box });

    // Assert
    const center = 100 + box.width / 2;
    const width = measureText("Lambdas", 32, font, 600);
    expect(textsIn(result)).toEqual([
      { text: "Lambdas", x: Math.round(center - width / 2), y: 20 },
    ]);
  });

  test("should keep the right edge of a right-aligned text and the left edge of a left-aligned text", () => {
    // Arrange
    const spec: SpecInput = {
      layers: [
        { type: "text", text: "Title", x: 100, y: 20, align: "right" },
        { type: "text", text: "Title", x: 100, y: 80, align: "left" },
      ],
    };
    const box = boxOf("Title", 100);
    const width = measureText("Lambdas", 32, font, 600);

    // Act
    const right = changeTextWords(spec, { index: 0, text: "Lambdas", box });
    const left = changeTextWords(spec, { index: 1, text: "Lambdas", box });

    // Assert
    expect(textsIn(right)?.[0]?.x).toBe(Math.round(100 + box.width - width));
    expect(textsIn(left)?.[1]?.x).toBe(100);
  });

  test("should only change the words of a text without a place", () => {
    // Arrange
    const spec: SpecInput = { layers: [{ type: "text", text: "Title" }] };

    // Act
    const result = changeTextWords(spec, { index: 0, text: "Lambdas", box: boxOf("Title", 300) });

    // Assert
    expect(textsIn(result)).toEqual([{ text: "Lambdas" }]);
  });
});

describe("texts", () => {
  const window = { panes: [{ code: "a" }] };
  const sceneWindow = {
    x: 64,
    y: 120,
    width: 300,
    height: 200,
    natural: { width: 300, height: 200 },
  };
  const textBox = (x: number, y: number) => ({ x, y, width: 100, height: 40 });

  test("should keep the texts at the image edge when the windows get their places", () => {
    // Arrange
    const spec = {
      layers: [
        { type: "window" as const, ...window },
        { type: "text", text: "Title" },
        { type: "text", text: "Free", x: 5, y: 6 },
      ],
    } satisfies SpecInput;
    const scene = {
      width: 428,
      height: 384,
      windows: [sceneWindow],
      texts: [textBox(164.4, 40.6), textBox(5, 6)],
    };

    // Act
    const result = positionWindows(spec, scene);

    // Assert
    expect(textsIn(result)).toEqual([{ text: "Title" }, { text: "Free", x: 5, y: 6 }]);
    expect([result.width, result.height]).toEqual([428, 384]);
  });

  test("should keep an image at the image edge when the windows get their places", () => {
    // Arrange
    const spec = {
      layers: [
        { type: "window" as const, ...window },
        { type: "image", src: "data:image/png;base64,AA", height: 40 },
      ],
    } satisfies SpecInput;
    const scene = {
      width: 428,
      height: 384,
      windows: [sceneWindow],
      images: [textBox(164.4, 40.6)],
    };

    // Act
    const result = positionWindows(spec, scene);

    // Assert
    expect(imagesIn(result)).toEqual([{ src: "data:image/png;base64,AA", height: 40 }]);
  });

  test("should move a text, give the windows their places and keep the other texts at the edge", () => {
    // Arrange
    const spec = {
      layers: [
        { type: "window" as const, ...window },
        { type: "text", text: "Title" },
        { type: "text", text: "Name", position: "bottom-center" as const },
      ],
    } satisfies SpecInput;
    const scene = {
      width: 428,
      height: 444,
      windows: [sceneWindow],
      texts: [textBox(164, 40), textBox(164, 344)],
    };

    // Act
    const result = moveText(spec, scene, 0, { x: 20.6, y: 10.2 });

    // Assert
    expect(textsIn(result)).toEqual([
      { text: "Title", x: 21, y: 10 },
      { text: "Name", position: "bottom-center" },
    ]);
    expect(windowsIn(result)[0]).toEqual({ ...window, x: 64, y: 120 });
    expect([result.width, result.height]).toEqual([428, 444]);
  });

  test("should add a title in the middle of the space above the windows", () => {
    // Arrange
    const spec = { layers: [{ type: "window" as const, ...window }] } satisfies SpecInput;
    const width = measureText("Title", 32, getSansFont("inter"), 600);

    // Act
    const result = addText(spec, { width: 428, height: 384, windows: [sceneWindow] });

    // Assert
    expect(result.index).toBe(0);
    expect(textsIn(result.spec)).toEqual([
      { text: "Title", x: Math.round((428 - width) / 2), y: 40 },
    ]);
  });

  test("should add a text in the middle of the image when the spec has a text", () => {
    // Arrange
    const spec = {
      layers: [
        { type: "window" as const, ...window },
        { type: "text", text: "Title", x: 10, y: 10 },
      ],
    } satisfies SpecInput;
    const width = measureText("Text", 32, getSansFont("inter"), 600);

    // Act
    const result = addText(spec, { width: 428, height: 384, windows: [sceneWindow] });

    // Assert
    expect(textsIn(result.spec)![1]).toEqual({
      text: "Text",
      x: Math.round((428 - width) / 2),
      y: 172,
    });
  });

  test("should remove a text", () => {
    // Arrange
    const spec = {
      layers: [
        { type: "window" as const, ...window },
        { type: "text", text: "One" },
        { type: "text", text: "Two" },
      ],
    } satisfies SpecInput;

    // Act
    const result = updateText(spec, 0, () => undefined);

    // Assert
    expect(textsIn(result)).toEqual([{ text: "Two" }]);
  });

  test("should remove the texts field with the last text", () => {
    // Arrange
    const spec = {
      layers: [
        { type: "window" as const, ...window },
        { type: "text", text: "One" },
      ],
    } satisfies SpecInput;

    // Act
    const result = updateText(spec, 0, () => undefined);

    // Assert
    expect("texts" in result).toBe(false);
  });
});

describe("image layers", () => {
  const window = { panes: [{ code: "a" }] };
  const sceneWindow = {
    x: 64,
    y: 120,
    width: 300,
    height: 200,
    natural: { width: 300, height: 200 },
  };
  const LOGO = "data:image/svg+xml;base64,PHN2Zy8+";

  test("should add an image at most 64 px high", () => {
    // Arrange
    const spec = { layers: [{ type: "window" as const, ...window }] } satisfies SpecInput;

    // Act
    const result = addImage(spec, LOGO, { width: 400, height: 200 }, { x: 200, y: 100 });

    // Assert
    expect(result.index).toBe(0);
    expect(imagesIn(result.spec)).toEqual([{ src: LOGO, height: 64, x: 136, y: 68 }]);
  });

  test("should add a dropped image with its center at the drop point", () => {
    // Arrange
    const spec = { layers: [{ type: "window" as const, ...window }] } satisfies SpecInput;

    // Act
    const result = addImage(spec, LOGO, { width: 40, height: 20 }, { x: 100, y: 50 });

    // Assert
    expect(imagesIn(result.spec)).toEqual([{ src: LOGO, height: 20, x: 80, y: 40 }]);
  });

  test("should move an image above the windows and give the windows their places", () => {
    // Arrange
    const spec = {
      layers: [
        { type: "window" as const, ...window },
        { type: "image", src: LOGO, position: "top-left" as const },
      ],
    } satisfies SpecInput;
    const scene = {
      width: 428,
      height: 444,
      windows: [sceneWindow],
      images: [{ x: 194, y: 64, width: 40, height: 20 }],
    };

    // Act
    const result = moveLayerTo(spec, scene, { kind: "image", index: 0 }, { x: 10, y: 12 });

    // Assert
    expect(imagesIn(result)).toEqual([{ src: LOGO, x: 10, y: 12 }]);
    expect(windowsIn(result)[0]).toEqual({ ...window, x: 64, y: 120 });
  });

  test("should take an image off its point of the image edge and drop its margin when it moves", () => {
    // Arrange
    const spec = {
      layers: [
        { type: "window" as const, ...window },
        { type: "image", src: LOGO, position: "bottom-right" as const, margin: 8 },
      ],
    } satisfies SpecInput;
    const scene = {
      width: 428,
      height: 444,
      windows: [sceneWindow],
      images: [{ x: 364, y: 400, width: 40, height: 20 }],
    };

    // Act
    const result = moveItems(spec, scene, [{ kind: "image", index: 0 }], { dx: -354, dy: -388 });

    // Assert
    expect(imagesIn(result)).toEqual([{ src: LOGO, x: 10, y: 12 }]);
  });

  test("should duplicate a layer a little below and right of it", () => {
    // Arrange
    const spec = {
      layers: [
        { type: "window" as const, ...window },
        { type: "text", text: "Title" },
      ],
    } satisfies SpecInput;
    const scene = {
      width: 428,
      height: 444,
      windows: [sceneWindow],
      texts: [{ x: 100, y: 40, width: 80, height: 40 }],
    };

    // Act
    const result = duplicateLayer(spec, scene, { kind: "text", index: 0 });

    // Assert
    expect(result.index).toBe(1);
    expect(textsIn(result.spec)![1]).toEqual({ text: "Title", x: 124, y: 64 });
  });
});

describe("replaceImage", () => {
  const LOGO = "data:image/svg+xml;base64,PHN2Zy8+";
  const NEW = "data:image/png;base64,AAAA";
  const scene = {
    width: 800,
    height: 600,
    windows: [],
    images: [{ x: 10, y: 20, width: 90, height: 30 }],
  };

  test("should keep the place and the height of the image and take the new source", () => {
    // Arrange
    const spec = {
      layers: [{ type: "image", src: LOGO, x: 10, y: 20, height: 30 }],
    } satisfies SpecInput;

    // Act
    const result = replaceImage(spec, scene, 0, NEW);

    // Assert
    expect(imagesIn(result)).toEqual([{ src: NEW, x: 10, y: 20, height: 30 }]);
  });

  test("should take the image out of its preset, which no longer has its picture", () => {
    // Arrange
    const spec = {
      layers: [{ type: "image", src: LOGO, height: 30, "x-preset": "brand" }],
    } as unknown as SpecInput;

    // Act
    const result = replaceImage(spec, scene, 0, NEW);

    // Assert
    expect(imagesIn(result)).toEqual([{ src: NEW, height: 30 }]);
  });

  test("should keep only the width when the image has a width, so that the new ratio applies", () => {
    // Arrange
    const spec = {
      layers: [{ type: "image", src: LOGO, x: 10, y: 20, width: 90, height: 30 }],
    } satisfies SpecInput;

    // Act
    const result = replaceImage(spec, scene, 0, NEW);

    // Assert
    expect(imagesIn(result)).toEqual([{ src: NEW, x: 10, y: 20, width: 90 }]);
  });

  test("should give an image without a size its shown height", () => {
    // Arrange
    const spec = { layers: [{ type: "image", src: LOGO }] } satisfies SpecInput;

    // Act
    const result = replaceImage(spec, scene, 0, NEW);

    // Assert
    expect(imagesIn(result)).toEqual([{ src: NEW, height: 30 }]);
  });
});

describe("nudgeItems", () => {
  const scene = { width: 800, height: 600, windows: [], texts: [{ x: 0, y: 0 }] };

  test("should move a placed item from its place in the spec, not from an older scene", () => {
    // Arrange
    const spec = { layers: [{ type: "text", text: "T", x: 12, y: 30 }] } satisfies SpecInput;

    // Act
    const result = nudgeItems(spec, scene, [{ kind: "text", index: 0 }], { dx: 1, dy: -10 });

    // Assert
    expect(textsIn(result)).toEqual([{ text: "T", x: 13, y: 20 }]);
  });
});

describe("layer order", () => {
  const LOGO = "data:image/svg+xml;base64,PHN2Zy8+";
  const A = { type: "window" as const, title: "A", panes: [{ code: "a" }] };
  const B = { type: "window" as const, title: "B", panes: [{ code: "b" }] };
  const I = { type: "image" as const, src: LOGO };
  const T = { type: "text" as const, text: "T" };
  const spec: SpecInput = { layers: [A, B, I, T] };
  const order = [
    { kind: "window", index: 0 },
    { kind: "window", index: 1 },
    { kind: "image", index: 0 },
    { kind: "text", index: 0 },
  ] as const;

  test("should put the layers in the order of the references", () => {
    // Act
    const result = orderLayers(spec, [order[3], order[0], order[2], order[1]]);

    // Assert
    expect(result.layers).toEqual([T, A, I, B]);
  });

  test("should bring a window in front of a text and an image", () => {
    // Act
    const result = stackLayer(spec, order, order[0], "front");

    // Assert
    expect(result.layers).toEqual([B, I, T, A]);
  });

  test("should move a layer one step backward and keep the order of the others", () => {
    // Act
    const result = stackLayer(spec, order, order[3], "backward");

    // Assert
    expect(result.layers).toEqual([A, B, T, I]);
  });

  test("should bring a group to the front and keep its order inside the group", () => {
    // Act
    const result = stackLayers(spec, order, [order[1], order[0]], "front");

    // Assert
    expect(result.layers).toEqual([I, T, A, B]);
  });

  test("should move each layer of a group one step forward past the next other layer", () => {
    // Act
    const result = stackLayers(spec, order, [order[0], order[2]], "forward");

    // Assert
    expect(result.layers).toEqual([B, A, T, I]);
  });

  test("should give the selected layers their indexes after a new order", () => {
    // Arrange
    const next = stackLayer(spec, order, order[0], "front");

    // Act
    const refs = followRefs(spec, next, [order[0], order[1]]);

    // Assert
    expect(refs).toEqual([
      { kind: "window", index: 1 },
      { kind: "window", index: 0 },
    ]);
  });
});

describe("groups of windows, texts and images", () => {
  const window = { panes: [{ code: "a" }] };
  const LOGO = "data:image/svg+xml;base64,PHN2Zy8+";
  const scene = {
    width: 600,
    height: 400,
    windows: [{ x: 100, y: 100, width: 300, height: 200, natural: { width: 300, height: 200 } }],
    texts: [{ x: 50, y: 20, width: 100, height: 40 }],
    images: [{ x: 450, y: 330, width: 40, height: 20 }],
  };
  const spec = {
    layers: [
      { type: "window" as const, ...window },
      { type: "image", src: LOGO, x: 450, y: 330 },
      { type: "text", text: "Title", x: 50, y: 20 },
    ],
  } satisfies SpecInput;
  const all = [
    { kind: "window" as const, index: 0 },
    { kind: "text" as const, index: 0 },
    { kind: "image" as const, index: 0 },
  ];

  test("should align windows, texts and images at the left edge of their box", () => {
    // Act
    const result = alignItems(spec, scene, all, "left");

    // Assert
    expect(windowsIn(result)[0]!.x).toBe(50);
    expect(textsIn(result)![0]!.x).toBe(50);
    expect(imagesIn(result)![0]!.x).toBe(50);
  });

  test("should center a group in the image and keep the places in the group", () => {
    // Act
    const result = centerItems(spec, scene, all.slice(1), "horizontal");

    // Assert
    // The box of the text and the image is 50 to 490, 440 wide, so it moves 30 px to the right
    expect(textsIn(result)![0]!.x).toBe(80);
    expect(imagesIn(result)![0]!.x).toBe(480);
    expect(windowsIn(result)[0]!.x).toBe(100);
  });

  test("should center one text vertically in the image", () => {
    // Act
    const result = centerItems(spec, scene, [{ kind: "text", index: 0 }], "vertical");

    // Assert
    expect(textsIn(result)![0]!.y).toBe(180);
  });

  test("should put the same space between windows, texts and images", () => {
    // Act
    const result = distributeItems(spec, scene, all, "vertical");

    // Assert
    // From the top: text 20-60, window, image 330-350. The space is (330 - 60 - 200) / 2 = 35.
    expect(windowsIn(result)[0]!.y).toBe(95);
    expect([textsIn(result)![0]!.y, imagesIn(result)![0]!.y]).toEqual([20, 330]);
  });

  test("should move windows, texts and images together", () => {
    // Act
    const result = moveItems(spec, scene, all, { dx: 10, dy: -5 });

    // Assert
    expect([windowsIn(result)[0]!.x, windowsIn(result)[0]!.y]).toEqual([110, 95]);
    expect([textsIn(result)![0]!.x, textsIn(result)![0]!.y]).toEqual([60, 15]);
    expect([imagesIn(result)![0]!.x, imagesIn(result)![0]!.y]).toEqual([460, 325]);
  });
});

describe("withBackground", () => {
  const PICTURE = "data:image/png;base64,AAAA";

  test("should remove the mark of a preset when the picture changes", () => {
    // Arrange
    const spec = {
      background: { image: PICTURE, opacity: 0.5, "x-preset": "brand" },
      layers: [],
    } as SpecInput;

    // Act
    const result = withBackground(spec, { image: "https://example.com/a.png" });

    // Assert
    expect(result.background).toEqual({ image: "https://example.com/a.png", opacity: 0.5 });
  });

  test("should keep the mark of a preset when only the color changes", () => {
    // Arrange
    const spec = { background: { image: PICTURE, "x-preset": "brand" }, layers: [] } as SpecInput;

    // Act
    const result = withBackground(spec, { color: "#101010" });

    // Assert
    expect(result.background).toEqual({ image: PICTURE, "x-preset": "brand", color: "#101010" });
  });

  test("should remove a background without fields", () => {
    // Arrange
    const spec: SpecInput = { background: { opacity: 0.5 }, layers: [] };

    // Act
    const result = withBackground(spec, { opacity: 1 });

    // Assert
    expect("background" in result).toBe(false);
  });
});

describe("imageToBackground", () => {
  test("should make the image of a layer the background image and remove the layer", () => {
    // Arrange
    const src = "data:image/png;base64,iVBORw0KGgo=";
    const spec: SpecInput = {
      layers: [
        { type: "window", panes: [{ code: "a" }] },
        { type: "image", src: "data:image/png;base64,AAAA", x: 0, y: 0 },
        { type: "image", src, x: 10, y: 20 },
      ],
    };

    // Act
    const result = imageToBackground(spec, 1);

    // Assert
    expect(result.background?.image).toBe(src);
    expect(result.layers).toEqual(spec.layers.slice(0, 2));
  });

  test("should keep a placeholder, which has no image, as a layer", () => {
    // Arrange
    const spec: SpecInput = {
      layers: [
        { type: "window", panes: [{ code: "a" }] },
        { type: "image", x: 0, y: 0, width: 40, height: 20 },
      ],
    };

    // Act
    const result = imageToBackground(spec, 0);

    // Assert
    expect(result).toBe(spec);
  });
});
