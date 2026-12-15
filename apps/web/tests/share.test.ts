import { readFileSync } from "node:fs";
import { isKnownLanguage } from "@tin.so/core";
import { describe, expect, test } from "vite-plus/test";
import { readSharedSpec } from "../src/share.ts";

describe("readSharedSpec", () => {
  test("should put the shared text into one window", () => {
    // Arrange
    const url = "https://tin.so/?text=const%20a%20%3D%201%3B";

    // Act
    const spec = readSharedSpec(url);

    // Assert
    expect(spec?.layers).toEqual([{ type: "window", panes: [{ code: "const a = 1;" }] }]);
  });

  test("should use a shared title that is a file name as the pane title", () => {
    // Arrange
    const url = "https://tin.so/?title=main.py&text=print(1)";

    // Act
    const spec = readSharedSpec(url);

    // Assert
    expect(spec?.layers).toEqual([
      { type: "window", panes: [{ title: "main.py", code: "print(1)" }] },
    ]);
  });

  test("should ignore a shared title that is not a file name", () => {
    // Arrange
    const url = "https://tin.so/?title=My%20snippet&text=print(1)";

    // Act
    const spec = readSharedSpec(url);

    // Assert
    expect(spec?.layers).toEqual([{ type: "window", panes: [{ code: "print(1)" }] }]);
  });

  test("should return nothing for a URL without shared text", () => {
    // Act
    const spec = readSharedSpec("https://tin.so/?title=main.py");

    // Assert
    expect(spec).toBe(undefined);
  });
});

describe("file handlers of the manifest", () => {
  test("should let the installed app open code files of the known languages", () => {
    // Arrange
    const manifest = JSON.parse(
      readFileSync(new URL("../public/site.webmanifest", import.meta.url), "utf8"),
    );

    // Act
    const extensions: Array<string> = manifest.file_handlers[0].accept["text/plain"];

    // Assert
    expect(manifest.file_handlers[0].action).toBe("/");
    expect([".ts", ".py", ".rs", ".go", ".json"].every((name) => extensions.includes(name))).toBe(
      true,
    );
    expect(extensions.filter((name) => !isKnownLanguage(name.slice(1)))).toEqual([]);
  });
});
