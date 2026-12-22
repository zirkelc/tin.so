import { spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import {
  addPngMetadata,
  createImageMetadata,
  DEFAULT_THEME,
  readImageSpec,
  readLink,
  PRESET_SCHEMA_URL,
  SPEC_SCHEMA_URL,
  specSchemaUrl,
  THEME_IDS,
} from "@tin.so/core";
import { beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { type Io, main } from "../src/main.ts";

vi.mock(import("node:child_process"));

const V1_SCHEMA_URL = specSchemaUrl(1);

type TestIo = Io & { output: () => string; errors: () => string };

// The layers of a type in a spec of version 2, without their type, in the order of the spec
function layersOf(spec: any, type: string): Array<any> {
  return spec.layers
    .filter((layer: any) => layer.type === type)
    .map(({ type: _type, ...layer }: any) => layer);
}

let cwd: string;

/** An Io for a test. Without stdin text, stdin is a terminal. With it, stdin is a pipe. */
function createIo(
  stdin?: string,
  system: { platform?: string; env?: Record<string, string>; color?: boolean } = {},
): TestIo {
  let stdout = "";
  let stderr = "";
  return {
    cwd,
    env: {
      TIN_APP_URL: "https://example.com/",
      XDG_CONFIG_HOME: join(cwd, "config"),
      ...system.env,
    },
    platform: system.platform ?? "darwin",
    color: system.color ?? false,
    stdinIsTTY: stdin === undefined,
    readStdin: async () => stdin ?? "",
    stdout: (text) => (stdout += text),
    stderr: (text) => (stderr += text),
    output: () => stdout,
    errors: () => stderr,
  };
}

function pngSize(png: Uint8Array): { width: number; height: number } {
  const view = new DataView(png.buffer, png.byteOffset);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

type ToolRun = { command: string; args: Array<string>; data: Buffer | undefined };

/**
 * Replaces the clipboard and browser tools with fakes. Only the installed tools start. Each one
 * records its arguments and the data that it gets on stdin or from the file in its arguments or
 * its environment.
 */
function fakeTools(installed: Array<string>): Array<ToolRun> {
  const runs: Array<ToolRun> = [];
  vi.mocked(spawn).mockImplementation(((command: string, args: Array<string>, options: any) => {
    const child = new EventEmitter() as any;
    child.stderr = null;
    child.stdin = null;
    const finish = (data: Buffer | undefined) => {
      runs.push({ command, args, data });
      child.emit("exit", 0, null);
    };
    if (!installed.includes(command)) {
      const error = Object.assign(new Error(`spawn ${command} ENOENT`), { code: "ENOENT" });
      setImmediate(() => child.emit("error", error));
    } else if (options.stdio[0] === "pipe") {
      child.stdin = {
        on: () => {},
        end: (data: Uint8Array) => setImmediate(() => finish(Buffer.from(data))),
      };
    } else {
      const file =
        options.env?.TIN_CLIPBOARD_FILE ?? (command === "osascript" ? args.at(-1) : undefined);
      setImmediate(() => finish(file ? readFileSync(file) : undefined));
    }
    return child;
  }) as any);
  return runs;
}

beforeEach(async () => {
  vi.mocked(spawn).mockReset();
  cwd = await mkdtemp(join(tmpdir(), "tin-cli-"));
  await writeFile(join(cwd, "main.ts"), 'import plans from "./plans.toml";\n');
  await writeFile(join(cwd, "plans.toml"), "[free]\nprice = 0\n");
});

describe("render", () => {
  test("should render code files as panes of one window", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(
      ["render", "main.ts", "plans.toml", "--tabs", "--controls", "color", "--json"],
      io,
    );

    // Assert
    expect(code).toBe(0);
    const result = JSON.parse(io.output());
    expect(result.file).toBe(join(cwd, "main.png"));
    const png = await readFile(result.file);
    expect(pngSize(png)).toEqual({ width: result.width, height: result.height });
    const spec = (await readLink(result.link)) as any;
    expect(layersOf(spec, "window").length).toBe(1);
    expect(layersOf(spec, "window")[0].tabs).toBe(true);
    expect(layersOf(spec, "window")[0].controls).toBe("color");
    expect(layersOf(spec, "window")[0].panes.map((pane: any) => pane.title)).toEqual([
      "main.ts",
      "plans.toml",
    ]);
  });

  test("should give the windows the color of --window-background", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["main.ts", "--window-background", "#1f1e1d", "--json"], io);

    // Assert
    expect(code).toBe(0);
    const spec = (await readLink(JSON.parse(io.output()).link)) as any;
    expect(layersOf(spec, "window")[0].background).toBe("#1f1e1d");
  });

  test("should leave out the trailing empty lines of a file, so that the editor link has the size of the image", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["main.ts", "--json"], io);

    // Assert
    expect(code).toBe(0);
    const spec = (await readLink(JSON.parse(io.output()).link)) as any;
    expect(layersOf(spec, "window")[0].panes[0].code).toBe('import plans from "./plans.toml";');
  });

  test("should leave out the trailing empty lines of code from stdin", async () => {
    // Arrange
    const io = createIo("x = 1\n\n");

    // Act
    const code = await main(["-", "--language", "python", "--json"], io);

    // Assert
    expect(code).toBe(0);
    const spec = (await readLink(JSON.parse(io.output()).link)) as any;
    expect(layersOf(spec, "window")[0].panes[0].code).toBe("x = 1");
  });

  test("should put each file in its own window", async () => {
    // Arrange
    const io = createIo();

    // Act
    await main(
      [
        "render",
        "main.ts",
        "plans.toml",
        "--windows",
        "--theme",
        "nord",
        "--aspect-ratio",
        "16:9",
        "--json",
      ],
      io,
    );

    // Assert
    const result = JSON.parse(io.output());
    expect(result.width / result.height).toBeCloseTo(16 / 9, 2);
    const spec = (await readLink(result.link)) as any;
    expect(spec.theme).toBe("nord");
    expect(layersOf(spec, "window").length).toBe(2);
  });

  test("should render a spec from stdin to an SVG", async () => {
    // Arrange
    const io = createIo(
      JSON.stringify({
        $schema: SPEC_SCHEMA_URL,
        layers: [{ type: "window", panes: [{ title: "a.py", code: "print(1)" }] }],
      }),
    );

    // Act
    const code = await main(["render", "-", "-o", "out.svg"], io);

    // Assert
    expect(code).toBe(0);
    const svg = await readFile(join(cwd, "out.svg"), "utf8");
    expect(svg.startsWith("<svg")).toBe(true);
    expect(io.output()).toContain("Edit: https://example.com/#spec=");
  });

  test("should warn about a setting that the theme ignores", async () => {
    // Arrange
    const io = createIo(
      JSON.stringify({
        $schema: SPEC_SCHEMA_URL,
        theme: "nord",
        layers: [{ type: "window", frame: false, panes: [{ code: "a" }] }],
      }),
    );

    // Act
    const code = await main(["render", "-", "-o", "out.svg"], io);

    // Assert
    expect(code).toBe(0);
    expect(io.errors()).toBe(
      "Warning: layers.0.frame: The theme Nord always shows the window, so the image ignores frame: false.\n",
    );
  });

  test("should let options override the spec", async () => {
    // Arrange
    await writeFile(
      join(cwd, "spec.json"),
      JSON.stringify({ v: 1, theme: "nord", windows: [{ panes: [{ code: "x" }] }] }),
    );
    const io = createIo();

    // Act
    await main(["render", "spec.json", "--theme", "dracula", "--no-background", "--json"], io);

    // Assert
    const result = JSON.parse(io.output());
    expect(result.file).toBe(join(cwd, "spec.png"));
    const spec = (await readLink(result.link)) as any;
    expect(spec.theme).toBe("dracula");
    expect(spec.background).toEqual({ opacity: 0 });
  });

  test("should put the heading above the windows", async () => {
    // Arrange
    const io = createIo();

    // Act
    await main(["render", "main.ts", "--heading", "Lambdas", "--json"], io);

    // Assert
    const spec = (await readLink(JSON.parse(io.output()).link)) as any;
    expect(layersOf(spec, "text")).toEqual([{ text: "Lambdas" }]);
  });

  test("should add the heading before the texts of a spec and keep the texts", async () => {
    // Arrange
    await writeFile(
      join(cwd, "spec.json"),
      JSON.stringify({
        v: 1,
        $schema: V1_SCHEMA_URL,
        texts: [
          { text: "tin.so", position: "bottom" },
          { text: "Old", size: 48, weight: 700 },
        ],
        windows: [{ panes: [{ code: "x" }] }],
      }),
    );
    const io = createIo();

    // Act
    await main(["render", "spec.json", "--heading", "Lambdas", "--json"], io);

    // Assert
    const spec = (await readLink(JSON.parse(io.output()).link)) as any;
    expect(layersOf(spec, "text")).toEqual([
      { text: "Lambdas" },
      { text: "tin.so", position: "bottom-center" },
      { text: "Old", size: 48, weight: 700 },
    ]);
  });

  test("should add the heading before the texts of a spec without a text at the top", async () => {
    // Arrange
    await writeFile(
      join(cwd, "spec.json"),
      JSON.stringify({
        v: 1,
        $schema: V1_SCHEMA_URL,
        texts: [{ text: "tin.so", position: "bottom" }],
        windows: [{ panes: [{ code: "x" }] }],
      }),
    );
    const io = createIo();

    // Act
    await main(["render", "spec.json", "--heading", "Lambdas", "--json"], io);

    // Assert
    const spec = (await readLink(JSON.parse(io.output()).link)) as any;
    expect(layersOf(spec, "text")).toEqual([
      { text: "Lambdas" },
      { text: "tin.so", position: "bottom-center" },
    ]);
  });

  test("should put the heading below the windows", async () => {
    // Arrange
    const io = createIo();

    // Act
    await main(
      [
        "render",
        "main.ts",
        "--heading",
        "Lambdas",
        "--heading-position",
        "bottom-center",
        "--json",
      ],
      io,
    );

    // Assert
    const spec = (await readLink(JSON.parse(io.output()).link)) as any;
    expect(layersOf(spec, "text")).toEqual([{ text: "Lambdas", position: "bottom-center" }]);
  });

  test("should add the heading below the windows before the texts of a spec", async () => {
    // Arrange
    await writeFile(
      join(cwd, "spec.json"),
      JSON.stringify({
        v: 1,
        $schema: V1_SCHEMA_URL,
        texts: [{ text: "Title" }, { text: "tin.so", position: "bottom", size: 20 }],
        windows: [{ panes: [{ code: "x" }] }],
      }),
    );
    const io = createIo();

    // Act
    await main(
      [
        "render",
        "spec.json",
        "--heading",
        "Lambdas",
        "--heading-position",
        "bottom-center",
        "--json",
      ],
      io,
    );

    // Assert
    const spec = (await readLink(JSON.parse(io.output()).link)) as any;
    expect(layersOf(spec, "text")).toEqual([
      { text: "Lambdas", position: "bottom-center" },
      { text: "Title" },
      { text: "tin.so", position: "bottom-center", size: 20 },
    ]);
  });

  test("should put the heading at the bottom right of the image with a margin", async () => {
    // Arrange
    const io = createIo();

    // Act
    await main(
      [
        "render",
        "main.ts",
        "--heading",
        "@me",
        "--heading-position",
        "bottom-right",
        "--heading-margin",
        "16",
        "--json",
      ],
      io,
    );

    // Assert
    const spec = (await readLink(JSON.parse(io.output()).link)) as any;
    expect(layersOf(spec, "text")).toEqual([{ text: "@me", position: "bottom-right", margin: 16 }]);
  });

  test("should reject a heading position without a heading", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["render", "main.ts", "--heading-position", "bottom-center"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toContain("--heading-position needs --heading");
  });

  test.each([
    ["#123456", "#123456"],
    ["#112233,#445566", "linear-gradient(140deg, #112233, #445566)"],
    [
      "radial-gradient(at 20% 20%, #7c3aed 0px, transparent 50%), #0b0820",
      "radial-gradient(at 20% 20%, #7c3aed 0px, transparent 50%), #0b0820",
    ],
    ["ambient-halo", "ambient-halo"],
    ["ambient-code", "ambient-code"],
  ])("should set the background %s", async (value, expected) => {
    // Arrange
    await writeFile(join(cwd, "a.ts"), "const a = 1;");
    const io = createIo();

    // Act
    await main(["render", "a.ts", "--background", value, "--json"], io);

    // Assert
    const result = JSON.parse(io.output());
    const spec = (await readLink(result.link)) as any;
    expect(spec.background).toEqual({ color: expected });
  });

  test("should make the image transparent with the background transparent", async () => {
    // Arrange
    await writeFile(join(cwd, "a.ts"), "const a = 1;");
    const io = createIo();

    // Act
    await main(["render", "a.ts", "--background", "transparent", "--json"], io);

    // Assert
    const spec = (await readLink(JSON.parse(io.output()).link)) as any;
    expect(spec.background).toEqual({ opacity: 0 });
  });

  test("should replace the background of a spec with the background of the theme", async () => {
    // Arrange
    await writeFile(
      join(cwd, "spec.json"),
      JSON.stringify({ v: 1, background: "#123456", windows: [{ panes: [{ code: "x" }] }] }),
    );
    const io = createIo();

    // Act
    await main(["render", "spec.json", "--background", "theme", "--json"], io);

    // Assert
    const spec = (await readLink(JSON.parse(io.output()).link)) as any;
    expect("background" in spec).toBe(false);
  });

  test("should set the opacity of the background", async () => {
    // Arrange
    await writeFile(join(cwd, "a.ts"), "const a = 1;");
    const io = createIo();

    // Act
    await main(["render", "a.ts", "--background-opacity", "0.5", "--json"], io);

    // Assert
    const result = JSON.parse(io.output());
    const spec = (await readLink(result.link)) as any;
    expect(spec.background).toEqual({ opacity: 0.5 });
  });

  test("should report a background that is not a color", async () => {
    // Arrange
    await writeFile(join(cwd, "a.ts"), "const a = 1;");
    const io = createIo();

    // Act
    const code = await main(["render", "a.ts", "--background", "red"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toContain('Unknown background "red"');
  });

  test("should report every issue of an invalid spec", async () => {
    // Arrange
    const io = createIo(
      JSON.stringify({
        $schema: SPEC_SCHEMA_URL,
        theme: "nope",
        layers: [{ type: "window", panes: [{ code: "x", color: "red" }] }],
      }),
    );

    // Act
    const code = await main(["render", "-"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toContain("theme: expected one of");
    expect(io.errors()).toContain("layers.0.panes.0.color");
  });

  test("should report a file that does not exist", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["render", "missing.ts"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toContain("missing.ts");
  });

  test("should report an unknown option", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["render", "main.ts", "--colour", "red"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toContain("--colour");
  });

  test.each(["0", "-1"])("should report a scale of %s", async (scale) => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["render", "main.ts", "--scale", scale], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toContain("--scale");
  });

  test("should not write the image over its input file", async () => {
    // Arrange
    const source = '<svg xmlns="http://www.w3.org/2000/svg"/>\n';
    await writeFile(join(cwd, "logo.svg"), source);
    const io = createIo();

    // Act
    const code = await main(["render", "logo.svg", "--format", "svg"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toContain("-o");
    expect(await readFile(join(cwd, "logo.svg"), "utf8")).toBe(source);
  });
});

describe("render metadata", () => {
  test("should write the spec into the image", async () => {
    // Arrange
    const io = createIo();

    // Act
    await main(["render", "main.ts", "--json"], io);

    // Assert
    const result = JSON.parse(io.output());
    const spec = (await readImageSpec(await readFile(result.file))) as any;
    expect(layersOf(spec, "window")[0].panes[0].title).toBe("main.ts");
  });

  test("should write no spec into the image with --no-metadata", async () => {
    // Arrange
    const io = createIo();

    // Act
    await main(["render", "main.ts", "--no-metadata", "--json"], io);

    // Assert
    const result = JSON.parse(io.output());
    const spec = await readImageSpec(await readFile(result.file));
    expect(spec).toBe(undefined);
  });

  test.each(["png", "svg"])("should render a %s of tin again with the options", async (format) => {
    // Arrange
    await main(["render", "main.ts", "--theme", "nord", "-o", `old.${format}`], createIo());
    const io = createIo();

    // Act
    const code = await main(
      ["render", `old.${format}`, "--theme", "dracula", "-o", "new.png", "--json"],
      io,
    );

    // Assert
    expect(code).toBe(0);
    const spec = (await readImageSpec(await readFile(join(cwd, "new.png")))) as any;
    expect(spec.theme).toBe("dracula");
    expect(layersOf(spec, "window")[0].panes[0].title).toBe("main.ts");
  });

  test("should name the output after an image input", async () => {
    // Arrange
    await main(["render", "main.ts", "-o", "old.png"], createIo());
    const io = createIo();

    // Act
    const code = await main(["old.png", "--format", "svg", "--json"], io);

    // Assert
    expect(code).toBe(0);
    expect(JSON.parse(io.output()).file).toBe(join(cwd, "old.svg"));
  });

  test("should reject a PNG together with other inputs", async () => {
    // Arrange
    await main(["render", "main.ts", "-o", "old.png"], createIo());
    const io = createIo();

    // Act
    const code = await main(["render", "old.png", "plans.toml", "-o", "new.png"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toContain("old.png");
  });

  test("should reject a PNG without a spec", async () => {
    // Arrange
    await main(["render", "main.ts", "--no-metadata", "-o", "plain.png"], createIo());
    const io = createIo();

    // Act
    const code = await main(["render", "plain.png", "-o", "new.png"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toContain("plain.png");
  });
});

describe("render --code", () => {
  test("should render code from stdin with the title as file name", async () => {
    // Arrange
    const io = createIo("const a = 1;\n");

    // Act
    const code = await main(
      ["render", "--code", "-", "--title", "main.ts", "--tabs", "--json"],
      io,
    );

    // Assert
    expect(code).toBe(0);
    const result = JSON.parse(io.output());
    expect(result.file).toBe(join(cwd, "main.png"));
    const png = await readFile(result.file);
    expect(pngSize(png)).toEqual({ width: result.width, height: result.height });
    const spec = (await readLink(result.link)) as any;
    expect(layersOf(spec, "window")).toEqual([
      { tabs: true, panes: [{ title: "main.ts", code: "const a = 1;" }] },
    ]);
  });

  test("should remove the empty lines at the start of code from stdin", async () => {
    // Arrange
    const io = createIo("\n  \n\r\n  const a = 1;\n");

    // Act
    const code = await main(["render", "--code", "-", "--json"], io);

    // Assert
    expect(code).toBe(0);
    const spec = (await readLink(JSON.parse(io.output()).link)) as any;
    expect(layersOf(spec, "window")[0].panes[0].code).toBe("  const a = 1;");
  });

  test("should set the language of code without a title", async () => {
    // Arrange
    const io = createIo("print(1)");

    // Act
    const code = await main(["render", "--code", "-", "--language", "python"], io);

    // Assert
    expect(code).toBe(0);
    const files = await readdir(cwd);
    expect(files.includes("tin.png")).toBe(true);
    expect(io.output()).toContain("Edit: https://example.com/#spec=");
  });

  test("should render the text of the option as code", async () => {
    // Arrange
    const io = createIo();

    // Act
    await main(["render", "--code", "x = 1", "--language", "py", "--json"], io);

    // Assert
    const result = JSON.parse(io.output());
    const spec = (await readLink(result.link)) as any;
    expect(layersOf(spec, "window")[0].panes).toEqual([{ language: "py", code: "x = 1" }]);
  });

  test("should read the text of --code - as code, also a spec", async () => {
    // Arrange
    const text = JSON.stringify({ $schema: SPEC_SCHEMA_URL, layers: [] });
    const io = createIo(text);

    // Act
    const code = await main(["--code", "-", "--json"], io);

    // Assert
    expect(code).toBe(0);
    const spec = (await readLink(JSON.parse(io.output()).link)) as any;
    expect(layersOf(spec, "window")[0].panes).toEqual([{ language: "json", code: text }]);
  });

  test("should reject --code together with input files", async () => {
    // Arrange
    const io = createIo("x");

    // Act
    const code = await main(["render", "main.ts", "--code", "-"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toContain("--code cannot be used with input files");
  });
});

describe("render --copy", () => {
  test("should copy the PNG to the clipboard on macOS and write no file", async () => {
    // Arrange
    const copies = fakeTools(["osascript"]);
    const io = createIo("const a = 1;", { platform: "darwin" });

    // Act
    const code = await main(["render", "--code", "-", "--title", "a.ts", "--copy", "--json"], io);

    // Assert
    expect(code).toBe(0);
    const result = JSON.parse(io.output());
    expect(result.file).toBe(null);
    expect(result.copied).toBe(true);
    expect(result.link.startsWith("https://example.com/#spec=")).toBe(true);
    expect((await readdir(cwd)).sort()).toEqual(["main.ts", "plans.toml"]);
    expect(copies.length).toBe(1);
    expect(copies[0]!.command).toBe("osascript");
    expect(pngSize(copies[0]!.data!)).toEqual({ width: result.width, height: result.height });
  });

  test("should write the file and copy the image with -o", async () => {
    // Arrange
    const copies = fakeTools(["powershell.exe"]);
    const io = createIo("", { platform: "win32" });

    // Act
    const code = await main(["render", "main.ts", "--copy", "-o", "out.png"], io);

    // Assert
    expect(code).toBe(0);
    const png = await readFile(join(cwd, "out.png"));
    expect(copies[0]!.data!.equals(png)).toBe(true);
    const lines = io.output().split("\n");
    expect(lines[0]!.startsWith(`Saved ${join(cwd, "out.png")}`)).toBe(true);
    expect(lines[1]!.startsWith("Copied the image to the clipboard")).toBe(true);
    expect(lines[2]!.startsWith("Edit: https://example.com/#spec=")).toBe(true);
  });

  test("should use xclip on Wayland when wl-copy is not installed", async () => {
    // Arrange
    const copies = fakeTools(["xclip"]);
    const io = createIo("", { platform: "linux", env: { WAYLAND_DISPLAY: "wayland-0" } });

    // Act
    const code = await main(["render", "main.ts", "--copy"], io);

    // Assert
    expect(code).toBe(0);
    const commands = vi.mocked(spawn).mock.calls.map((call) => call[0]);
    expect(commands).toEqual(["wl-copy", "xclip"]);
    expect(copies.map((copy) => copy.command)).toEqual(["xclip"]);
  });

  test("should fail when no clipboard tool is installed", async () => {
    // Arrange
    fakeTools([]);
    const io = createIo("", { platform: "linux" });

    // Act
    const code = await main(["render", "main.ts", "--copy"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toContain("install wl-clipboard (Wayland) or xclip (X11)");
  });

  test("should reject --copy for an SVG", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["render", "main.ts", "--copy", "-o", "out.svg"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toContain("--copy needs a PNG");
    expect(vi.mocked(spawn).mock.calls.length).toBe(0);
  });
});

describe("link", () => {
  test("should print a link for code from stdin", async () => {
    // Arrange
    const io = createIo("[free]\nprice = 0\n");

    // Act
    const code = await main(["link", "--code", "-", "--title", "plans.toml"], io);

    // Assert
    expect(code).toBe(0);
    const spec = (await readLink(io.output().trim())) as any;
    expect(layersOf(spec, "window")[0].panes).toEqual([
      { title: "plans.toml", code: "[free]\nprice = 0" },
    ]);
  });
});

describe("default command", () => {
  test("should render code files without the render command", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["main.ts", "plans.toml", "--json"], io);

    // Assert
    expect(code).toBe(0);
    const result = JSON.parse(io.output());
    expect(result.file).toBe(join(cwd, "main.png"));
    const spec = (await readLink(result.link)) as any;
    expect(layersOf(spec, "window")[0].panes.map((pane: any) => pane.title)).toEqual([
      "main.ts",
      "plans.toml",
    ]);
  });

  test("should render code from stdin without an input argument", async () => {
    // Arrange
    const io = createIo("const a = 1;\n");

    // Act
    const code = await main(["--title", "main.ts", "--json"], io);

    // Assert
    expect(code).toBe(0);
    const result = JSON.parse(io.output());
    expect(result.file).toBe(join(cwd, "main.png"));
    const spec = (await readLink(result.link)) as any;
    expect(layersOf(spec, "window")).toEqual([
      { panes: [{ title: "main.ts", code: "const a = 1;" }] },
    ]);
  });

  test("should accept options before the input", async () => {
    // Arrange
    const copies = fakeTools(["osascript"]);
    const io = createIo();

    // Act
    const code = await main(["--theme", "tokyo-night", "--copy", "main.ts", "--json"], io);

    // Assert
    expect(code).toBe(0);
    const result = JSON.parse(io.output());
    expect(result.copied).toBe(true);
    expect(copies.length).toBe(1);
    const spec = (await readLink(result.link)) as any;
    expect(spec.theme).toBe("tokyo-night");
    expect(layersOf(spec, "window")[0].panes[0].title).toBe("main.ts");
  });

  test("should run the command when a file has the name of the command", async () => {
    // Arrange
    await writeFile(join(cwd, "themes"), "dracula\n");
    const command = createIo();
    const file = createIo();

    // Act
    const commandCode = await main(["themes"], command);
    const fileCode = await main(["./themes", "--json"], file);

    // Assert
    expect(commandCode).toBe(0);
    const lines = command.output().split("\n");
    expect(lines.some((line) => line.startsWith("dracula "))).toBe(true);
    expect(fileCode).toBe(0);
    expect(JSON.parse(file.output()).file).toBe(join(cwd, "themes.png"));
  });

  test("should fail without input when stdin is a terminal", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["--theme", "tokyo-night"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toContain("No input.");
  });

  test("should reject --title for code files", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["main.ts", "--title", "a.ts"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toContain("--title and --language are for code from stdin or --code");
  });
});

describe("spec detection", () => {
  test("should read JSON on stdin with the tin $schema as a spec", async () => {
    // Arrange
    const hosted = createIo(
      JSON.stringify({
        $schema: SPEC_SCHEMA_URL,
        layers: [{ type: "window", panes: [{ code: "x" }] }],
      }),
    );
    const app = createIo(
      JSON.stringify({
        v: 1,
        $schema: "https://example.com/schema/v1.json",
        windows: [{ panes: [{ code: "y" }] }],
      }),
    );

    // Act
    await main(["--json"], hosted);
    await main(["--json"], app);

    // Assert
    const hostedSpec = (await readLink(JSON.parse(hosted.output()).link)) as any;
    const appSpec = (await readLink(JSON.parse(app.output()).link)) as any;
    expect(layersOf(hostedSpec, "window")[0].panes).toEqual([{ code: "x" }]);
    expect(layersOf(appSpec, "window")[0].panes).toEqual([{ code: "y" }]);
  });

  test("should read other JSON on stdin as code with the language json", async () => {
    // Arrange
    const text = '{\n  "name": "tin.so"\n}\n';
    const io = createIo(text);

    // Act
    const code = await main(["--json"], io);

    // Assert
    expect(code).toBe(0);
    const result = JSON.parse(io.output());
    expect(result.file).toBe(join(cwd, "tin.png"));
    const spec = (await readLink(result.link)) as any;
    expect(layersOf(spec, "window")[0].panes).toEqual([{ language: "json", code: text.trimEnd() }]);
  });

  test("should take the language of JSON on stdin from the title", async () => {
    // Arrange
    const io = createIo('{ "name": "tin.so" }');

    // Act
    await main(["--title", "package.json", "--json"], io);

    // Assert
    const spec = (await readLink(JSON.parse(io.output()).link)) as any;
    expect(layersOf(spec, "window")[0].panes).toEqual([
      { title: "package.json", code: '{ "name": "tin.so" }' },
    ]);
  });

  test("should read a spec on stdin without $schema as code and give a hint", async () => {
    // Arrange
    const io = createIo(JSON.stringify({ v: 1, windows: [{ panes: [{ code: "x" }] }] }));

    // Act
    const code = await main(["--json"], io);

    // Assert
    expect(code).toBe(0);
    const spec = (await readLink(JSON.parse(io.output()).link)) as any;
    expect(layersOf(spec, "window")[0].panes[0].language).toBe("json");
    expect(io.errors()).toContain("--spec");
  });

  test("should read a .json file with layers and without $schema as code and give a hint", async () => {
    // Arrange
    await writeFile(
      join(cwd, "spec.json"),
      JSON.stringify({ layers: [{ type: "window", panes: [{ code: "x" }] }] }),
    );
    const io = createIo();

    // Act
    const code = await main(["spec.json", "--json"], io);

    // Assert
    expect(code).toBe(0);
    const spec = (await readLink(JSON.parse(io.output()).link)) as any;
    expect(layersOf(spec, "window")[0].panes[0].title).toBe("spec.json");
    expect(io.errors()).toContain("--spec");
  });

  test("should read a .json file that is not a spec as code", async () => {
    // Arrange
    await writeFile(join(cwd, "package.json"), '{ "name": "tin.so" }\n');
    const io = createIo();

    // Act
    const code = await main(["package.json", "--json"], io);

    // Assert
    expect(code).toBe(0);
    const result = JSON.parse(io.output());
    expect(result.file).toBe(join(cwd, "package.png"));
    const spec = (await readLink(result.link)) as any;
    expect(layersOf(spec, "window")[0].panes).toEqual([
      { title: "package.json", code: '{ "name": "tin.so" }' },
    ]);
  });

  test("should read stdin and files as a spec with --spec", async () => {
    // Arrange
    const json = JSON.stringify({ v: 1, windows: [{ panes: [{ code: "x" }] }] });
    await writeFile(join(cwd, "spec.txt"), json);
    const stdin = createIo(json);
    const file = createIo();

    // Act
    await main(["--spec", "--json"], stdin);
    await main(["spec.txt", "--spec", "--json"], file);

    // Assert
    const stdinSpec = (await readLink(JSON.parse(stdin.output()).link)) as any;
    const fileSpec = (await readLink(JSON.parse(file.output()).link)) as any;
    expect(layersOf(stdinSpec, "window")[0].panes).toEqual([{ code: "x" }]);
    expect(layersOf(fileSpec, "window")[0].panes).toEqual([{ code: "x" }]);
  });

  test("should say that the input is not JSON with --spec", async () => {
    // Arrange
    const io = createIo("const a = 1;");

    // Act
    const code = await main(["--spec"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toContain("--spec needs a JSON spec, but stdin is not valid JSON");
  });

  test("should read a spec as code with --no-spec", async () => {
    // Arrange
    const json = JSON.stringify({ $schema: SPEC_SCHEMA_URL, layers: [] });
    await writeFile(join(cwd, "spec.json"), json);
    const stdin = createIo(json);
    const file = createIo();

    // Act
    await main(["--no-spec", "--json"], stdin);
    await main(["spec.json", "--no-spec", "--json"], file);

    // Assert
    const stdinSpec = (await readLink(JSON.parse(stdin.output()).link)) as any;
    const fileSpec = (await readLink(JSON.parse(file.output()).link)) as any;
    expect(layersOf(stdinSpec, "window")[0].panes).toEqual([{ language: "json", code: json }]);
    expect(layersOf(fileSpec, "window")[0].panes).toEqual([{ title: "spec.json", code: json }]);
  });
});

describe("link actions", () => {
  test("should copy the link text on macOS", async () => {
    // Arrange
    const runs = fakeTools(["pbcopy"]);
    const io = createIo(undefined, { platform: "darwin" });

    // Act
    const code = await main(["link", "main.ts", "--copy"], io);

    // Assert
    expect(code).toBe(0);
    const link = io.output().trim();
    expect(link.startsWith("https://example.com/#spec=")).toBe(true);
    expect(runs.length).toBe(1);
    expect(runs[0]!.command).toBe("pbcopy");
    expect(runs[0]!.data!.toString()).toBe(link);
    expect(io.errors()).toBe("Copied the link to the clipboard\n");
  });

  test("should copy the link text with xclip on Linux", async () => {
    // Arrange
    const runs = fakeTools(["xclip"]);
    const io = createIo(undefined, { platform: "linux" });

    // Act
    const code = await main(["link", "main.ts", "-c"], io);

    // Assert
    expect(code).toBe(0);
    expect(runs.length).toBe(1);
    expect(runs[0]!.args).toEqual(["-selection", "clipboard", "-in"]);
    expect(runs[0]!.data!.toString()).toBe(io.output().trim());
  });

  test("should open the link in the browser on macOS", async () => {
    // Arrange
    fakeTools(["open"]);
    const io = createIo(undefined, { platform: "darwin" });

    // Act
    const code = await main(["link", "main.ts", "--open"], io);

    // Assert
    expect(code).toBe(0);
    const [command, args] = vi.mocked(spawn).mock.calls[0]!;
    expect([command, args]).toEqual(["open", [io.output().trim()]]);
  });

  test("should open the link in the browser on Linux", async () => {
    // Arrange
    fakeTools(["xdg-open"]);
    const io = createIo(undefined, { platform: "linux" });

    // Act
    const code = await main(["link", "main.ts", "--open"], io);

    // Assert
    expect(code).toBe(0);
    const [command, args] = vi.mocked(spawn).mock.calls[0]!;
    expect([command, args]).toEqual(["xdg-open", [io.output().trim()]]);
  });

  test("should print the link and fail when the browser cannot open", async () => {
    // Arrange
    fakeTools([]);
    const io = createIo(undefined, { platform: "linux" });

    // Act
    const code = await main(["link", "main.ts", "--open"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.output().startsWith("https://example.com/#spec=")).toBe(true);
    expect(io.errors()).toBe("Cannot open the browser: xdg-open is not installed.\n");
  });

  test("should print the link and the actions as JSON", async () => {
    // Arrange
    fakeTools(["pbcopy"]);
    const plain = createIo();
    const copied = createIo();

    // Act
    await main(["link", "main.ts", "--json"], plain);
    await main(["link", "main.ts", "--copy", "--json"], copied);

    // Assert
    const result = JSON.parse(plain.output());
    expect(Object.keys(result)).toEqual(["link", "copied", "opened"]);
    expect(result.link.startsWith("https://example.com/#spec=")).toBe(true);
    expect([result.copied, result.opened]).toEqual([false, false]);
    expect(JSON.parse(copied.output()).copied).toBe(true);
    expect(copied.errors()).toBe("");
  });
});

describe("schema", () => {
  test("should print the JSON Schema of the spec", async () => {
    // Arrange
    const io = createIo();

    // Act
    await main(["schema"], io);

    // Assert
    const schema = JSON.parse(io.output());
    expect(schema.required).toEqual(["layers"]);
    expect(schema.additionalProperties).toBe(false);
  });

  test("should print the JSON Schema of a preset with --preset", async () => {
    // Arrange
    const io = createIo();

    // Act
    await main(["schema", "--preset"], io);

    // Assert
    const schema = JSON.parse(io.output());
    expect(schema.$id).toBe(PRESET_SCHEMA_URL);
  });
});

describe("skill", () => {
  test("should print the skill, then the commands that add it", async () => {
    // Arrange
    const io = createIo();

    // Act
    await main(["skill"], io);

    // Assert
    const output = io.output();
    expect(output.startsWith("---\nname: tin\n")).toBe(true);
    expect(output).toContain("  npx skills add zirkelc/tin.so\n");
    expect(output).toContain("  /plugin install tin --marketplace zirkelc/tin.so\n");
    expect(output).toContain("https://github.com/zirkelc/tin.so/tree/main/skills/tin");
    expect(output).toContain("~/.claude/skills/tin");
    expect(output).toContain("~/.agents/skills/tin");
  });

  test("should name each reference of the skill with the absolute path of its file", async () => {
    // Arrange
    const io = createIo();

    // Act
    await main(["skill"], io);

    // Assert
    const [, path] = io.output().match(/^- references\/spec\.md: (.+)$/m) ?? [];
    expect(isAbsolute(path!)).toBe(true);
    expect(path!.endsWith("/references/spec.md")).toBe(true);
    expect((await readFile(path!, "utf8")).startsWith("# The tin.so spec\n")).toBe(true);
  });

  test("should reject the removed print option", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["skill", "--print"], io);

    // Assert
    expect(code).toBe(1);
  });

  test("should list the skill command in the help", async () => {
    // Arrange
    const io = createIo();

    // Act
    await main(["--help"], io);

    // Assert
    expect(io.output()).toContain("Print the tin skill for coding agents and how to add it");
  });
});

describe("themes", () => {
  test("should list the modes of a theme", async () => {
    // Arrange
    const io = createIo();

    // Act
    await main(["themes"], io);

    // Assert
    const lines = io.output().split("\n");
    expect(
      lines
        .find((line) => line.startsWith("github "))
        ?.trim()
        .endsWith("dark/light"),
    ).toBe(true);
    expect(
      lines
        .find((line) => line.startsWith("nord "))
        ?.trim()
        .endsWith("dark/light"),
    ).toBe(true);
  });

  test("should list only the themes of code editors", async () => {
    // Arrange
    const io = createIo();

    // Act
    await main(["themes"], io);

    // Assert
    const ids = io
      .output()
      .trim()
      .split("\n")
      .map((line) => line.split(" ")[0]);
    expect(ids.includes("candy")).toBe(false);
    expect(ids.includes("dracula")).toBe(true);
  });
});

describe("help", () => {
  test("should show the usage of render first, then the commands with examples", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["--help"], io);

    // Assert
    expect(code).toBe(0);
    const output = io.output();
    expect(output).toContain("USAGE tin [OPTIONS] [INPUT]");
    expect(output.indexOf("--theme") < output.indexOf("COMMANDS")).toBe(true);
    expect(output).toContain("default command: `tin main.ts` is `tin render main.ts`");
    expect(output).toContain("pbpaste | tin --title main.ts --copy");
    expect(output).toContain("tin link main.ts --open");
    expect(output).toContain(`"$schema":"${SPEC_SCHEMA_URL}"`);
    expect(output).toContain("TIN_APP_URL");
  });

  test("should name the default theme and only existing themes", async () => {
    // Arrange
    const io = createIo();

    // Act
    await main(["--help"], io);

    // Assert
    const output = io.output();
    expect(output).toContain(`Theme (default: ${DEFAULT_THEME})`);
    const themes = [...output.matchAll(/--theme (\S+)/g)].map((match) => match[1]!);
    expect(themes.length).toBe(1);
    expect(themes.every((theme) => THEME_IDS.includes(theme))).toBe(true);
  });

  test("should show the root help without arguments", async () => {
    // Arrange
    const terminal = createIo();
    const emptyPipe = createIo("");

    // Act
    const terminalCode = await main([], terminal);
    const emptyPipeCode = await main([], emptyPipe);

    // Assert
    expect(terminalCode).toBe(0);
    expect(emptyPipeCode).toBe(0);
    expect(terminal.output()).toContain("USAGE tin [OPTIONS] [INPUT]");
    expect(emptyPipe.output()).toBe(terminal.output());
  });

  test("should show the root help with the help command", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["help"], io);

    // Assert
    expect(code).toBe(0);
    expect(io.output()).toContain("COMMANDS");
  });

  test("should show only the options of the command", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["link", "--help"], io);

    // Assert
    expect(code).toBe(0);
    expect(io.output()).toContain("USAGE tin link [OPTIONS] [INPUT]");
    expect(io.output()).toContain("--no-title-bar");
    expect(io.output()).toContain("-m, --mode=<dark|light>");
    expect(io.output()).toContain("--open");
    expect(io.output().includes("--output")).toBe(false);
    expect(io.output().includes("--format")).toBe(false);
  });

  test("should show the help of a command with the help command", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["help", "render"], io);

    // Assert
    expect(code).toBe(0);
    expect(io.output()).toContain("USAGE tin render [OPTIONS] [INPUT]");
    expect(io.output()).toContain("-c, --copy");
  });

  test("should show the help before it checks the options", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["render", "--colour", "-h"], io);

    // Assert
    expect(code).toBe(0);
    expect(io.output()).toContain("USAGE tin render");
  });
});

describe("version", () => {
  const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

  test("should print the version of the package for --version", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["--version"], io);

    // Assert
    expect(code).toBe(0);
    expect(io.output()).toBe(`${version}\n`);
  });

  test("should print the version for -v", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["-v"], io);

    // Assert
    expect(code).toBe(0);
    expect(io.output()).toBe(`${version}\n`);
  });

  test("should name the version option in the help", async () => {
    // Arrange
    const io = createIo();

    // Act
    await main(["--help"], io);

    // Assert
    expect(io.output()).toContain("tin --version");
  });
});

describe("arguments", () => {
  test("should suggest the closest option for an unknown option", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["render", "main.ts", "--them", "nord"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toBe(
      "Unknown option --them for render, did you mean --theme?\nRun tin render --help for the options.\n",
    );
  });

  test("should reject an option of another command", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["themes", "--tabs"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toContain(
      "Unknown option --tabs for themes: it is an option of render, link",
    );
    expect(io.output()).toBe("");
  });

  test("should reject the options of render for link", async () => {
    // Arrange
    const options = [["-o", "a.png"], ["--format", "svg"], ["--scale", "3"], ["--no-metadata"]];

    // Act
    const runs = await Promise.all(
      options.map(async (option) => {
        const io = createIo();
        const code = await main(["link", "main.ts", ...option], io);
        return { code, errors: io.errors() };
      }),
    );

    // Assert
    expect(runs.map((run) => run.code)).toEqual([1, 1, 1, 1]);
    expect(runs.map((run) => run.errors.split("\n")[0])).toEqual([
      "Unknown option -o for link: it is an option of render",
      "Unknown option --format for link: it is an option of render",
      "Unknown option --scale for link: it is an option of render",
      "Unknown option --no-metadata for link: it is an option of render",
    ]);
  });

  test("should reject an unknown short option", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["render", "main.ts", "-x"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toContain("Unknown option -x for render");
  });

  test("should reject an invalid value of an enum option", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["render", "main.ts", "--mode", "dim"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toContain(
      "Invalid value for argument: --mode (dim). Expected one of: dark, light.",
    );
  });

  test("should suggest the closest theme for an unknown theme", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["render", "main.ts", "--theme", "draculo"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toContain('Unknown theme "draculo", did you mean dracula?');
  });

  test("should reject an option without its value", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["render", "main.ts", "-o"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toBe("Option -o needs a value\n");
  });

  test("should suggest the closest command for an unknown command", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["rendr", "main.ts"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toContain('Unknown command or file "rendr", did you mean render?');
  });

  test("should turn off the title bar and the frame with the negative options", async () => {
    // Arrange
    const io = createIo();

    // Act
    await main(["link", "main.ts", "--no-title-bar", "--no-frame", "--split", "column"], io);

    // Assert
    const spec = (await readLink(io.output().trim())) as any;
    expect(layersOf(spec, "window")[0].titleBar).toBe(false);
    expect(layersOf(spec, "window")[0].frame).toBe(false);
    expect(layersOf(spec, "window")[0].split).toBe("column");
  });
});

describe("colors", () => {
  /** Loads the CLI again with an environment where the argument parser uses colors */
  async function loadWithColors() {
    vi.stubEnv("TEST", "");
    vi.stubEnv("CI", "");
    vi.stubEnv("NO_COLOR", "");
    vi.stubEnv("TERM", "xterm-256color");
    vi.resetModules();
    const module = await import("../src/main.ts");
    vi.unstubAllEnvs();
    return module.main;
  }
  const ESC = String.fromCharCode(27);

  test("should strip the color codes from the help when color is off", async () => {
    // Arrange
    const run = await loadWithColors();
    const colored = createIo("", { color: true });
    const io = createIo("", { color: false });

    // Act
    await run(["render", "--help"], colored);
    await run(["render", "--help"], io);

    // Assert
    expect(colored.output().includes(ESC)).toBe(true);
    expect(io.output().includes(ESC)).toBe(false);
    expect(io.output()).toContain("-f, --format=<png|svg>");
  });

  test("should strip the color codes from errors when color is off", async () => {
    // Arrange
    const run = await loadWithColors();
    const io = createIo("", { color: false });

    // Act
    const code = await run(["render", "main.ts", "--format", "gif"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors().includes(ESC)).toBe(false);
    expect(io.errors()).toContain("--format (gif). Expected one of: png, svg.");
  });
});

describe("images", () => {
  const LOGO_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"/>';
  const LOGO_URL = `data:image/svg+xml;base64,${Buffer.from(LOGO_SVG).toString("base64")}`;

  async function writeSpec(spec: Record<string, unknown>) {
    await mkdir(join(cwd, "specs", "assets"), { recursive: true });
    await writeFile(join(cwd, "specs", "assets", "logo.svg"), LOGO_SVG);
    await writeFile(
      join(cwd, "specs", "spec.json"),
      JSON.stringify({
        v: 1,
        $schema: V1_SCHEMA_URL,
        windows: [{ panes: [{ code: "x" }] }],
        ...spec,
      }),
    );
  }

  test("should read an image of a spec from a path next to the spec", async () => {
    // Arrange
    await writeSpec({ v: 1, images: [{ src: "assets/logo.svg" }] });
    const io = createIo();

    // Act
    const code = await main(["specs/spec.json", "-o", "out.svg"], io);

    // Assert
    expect(code).toBe(0);
    const svg = await readFile(join(cwd, "out.svg"), "utf8");
    expect(svg).toContain(`width="40" height="20" preserveAspectRatio="none" href="${LOGO_URL}"`);
  });

  test("should read the background image of a spec from a path next to the spec", async () => {
    // Arrange
    await writeSpec({ backgroundImage: "assets/logo.svg" });
    const io = createIo();

    // Act
    const code = await main(["specs/spec.json", "-o", "out.svg"], io);

    // Assert
    expect(code).toBe(0);
    const svg = await readFile(join(cwd, "out.svg"), "utf8");
    expect(svg).toContain(`preserveAspectRatio="xMidYMid slice" href="${LOGO_URL}"`);
  });

  test("should load an image from an https URL to render it, and keep the URL in the link", async () => {
    // Arrange
    const url = "https://example.com/logo.svg";
    const fetch = vi.fn(
      async (_url: string) =>
        new Response(LOGO_SVG, { headers: { "content-type": "image/svg+xml" } }),
    );
    vi.stubGlobal("fetch", fetch);
    await writeSpec({ v: 1, images: [{ src: url }] });
    const io = createIo();

    // Act
    const code = await main(["specs/spec.json", "-o", "out.svg", "--json"], io);

    // Assert
    expect(code).toBe(0);
    expect(fetch.mock.calls[0]?.[0]).toBe(url);
    const svg = await readFile(join(cwd, "out.svg"), "utf8");
    expect(svg).toContain(`href="${LOGO_URL}"`);
    const spec = (await readLink(JSON.parse(io.output()).link)) as any;
    expect(layersOf(spec, "image")).toEqual([{ src: url }]);
  });

  test("should fail for an image URL that does not load", async () => {
    // Arrange
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("Not found", { status: 404 })),
    );
    await writeSpec({ backgroundImage: "https://example.com/photo.jpg" });
    const io = createIo();

    // Act
    const code = await main(["specs/spec.json", "-o", "out.svg"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toContain("Cannot load the image https://example.com/photo.jpg (HTTP 404)");
  });

  test("should not read an image path from the spec of a shared image", async () => {
    // Arrange
    await writeSpec({});
    await main(["render", "main.ts", "--no-metadata", "-o", "plain.png"], createIo());
    const spec = {
      v: 1,
      windows: [{ panes: [{ code: "x" }] }],
      images: [{ src: join(cwd, "specs", "assets", "logo.svg") }],
    };
    const png = await addPngMetadata(
      await readFile(join(cwd, "plain.png")),
      await createImageMetadata(spec),
    );
    await writeFile(join(cwd, "shared.png"), png);
    const io = createIo();

    // Act
    const code = await main(["shared.png", "-o", "new.png"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toContain("images.0.src");
  });

  test("should put an image file above the windows", async () => {
    // Arrange
    await writeSpec({});
    const io = createIo();

    // Act
    const code = await main(["main.ts", "--image", "specs/assets/logo.svg", "--json"], io);

    // Assert
    expect(code).toBe(0);
    const spec = (await readLink(JSON.parse(io.output()).link)) as any;
    expect(layersOf(spec, "image")).toEqual([{ width: 40, height: 20 }]);
  });

  test("should add an image file below the windows after the images of a spec", async () => {
    // Arrange
    await writeSpec({ v: 1, images: [{ src: "assets/logo.svg", width: 80 }] });
    const io = createIo();

    // Act
    const code = await main(
      [
        "specs/spec.json",
        "--image",
        "specs/assets/logo.svg",
        "--image-position",
        "bottom-center",
        "--json",
      ],
      io,
    );

    // Assert
    expect(code).toBe(0);
    const spec = (await readLink(JSON.parse(io.output()).link)) as any;
    expect(layersOf(spec, "image")).toEqual([
      { width: 80, height: 40 },
      { position: "bottom-center", width: 40, height: 20 },
    ]);
  });

  test("should give an image file a margin", async () => {
    // Arrange
    await writeSpec({});
    const io = createIo();

    // Act
    const code = await main(
      ["main.ts", "--image", "specs/assets/logo.svg", "--image-margin", "8", "--json"],
      io,
    );

    // Assert
    expect(code).toBe(0);
    const spec = (await readLink(JSON.parse(io.output()).link)) as any;
    expect(layersOf(spec, "image")).toEqual([{ margin: 8, width: 40, height: 20 }]);
  });

  test("should reject an image margin without an image", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["main.ts", "--image-margin", "8"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toContain("--image-margin needs --image");
  });

  test("should put an image file at the top left of the windows", async () => {
    // Arrange
    await writeSpec({});
    const io = createIo();

    // Act
    const code = await main(
      ["main.ts", "--image", "specs/assets/logo.svg", "--image-position", "top-left", "--json"],
      io,
    );

    // Assert
    expect(code).toBe(0);
    const spec = (await readLink(JSON.parse(io.output()).link)) as any;
    expect(layersOf(spec, "image")).toEqual([{ position: "top-left", width: 40, height: 20 }]);
  });

  test("should give an image file a width", async () => {
    // Arrange
    await writeSpec({});
    const io = createIo();

    // Act
    const code = await main(
      ["main.ts", "--image", "specs/assets/logo.svg", "--image-width", "120", "--json"],
      io,
    );

    // Assert
    expect(code).toBe(0);
    const spec = (await readLink(JSON.parse(io.output()).link)) as any;
    expect(layersOf(spec, "image")).toEqual([{ width: 120, height: 60 }]);
  });

  test("should give an image file a width and a height", async () => {
    // Arrange
    await writeSpec({});
    const io = createIo();

    // Act
    const code = await main(
      [
        "main.ts",
        "--image",
        "specs/assets/logo.svg",
        "--image-width",
        "120",
        "--image-height",
        "40",
        "--json",
      ],
      io,
    );

    // Assert
    expect(code).toBe(0);
    const spec = (await readLink(JSON.parse(io.output()).link)) as any;
    expect(layersOf(spec, "image")).toEqual([{ width: 120, height: 40 }]);
  });

  test("should reject an image size without an image", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["main.ts", "--image-height", "40"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toContain("--image-height needs --image");
  });

  test("should reject an image width that is not a number", async () => {
    // Arrange
    await writeSpec({});
    const io = createIo();

    // Act
    const code = await main(
      ["main.ts", "--image", "specs/assets/logo.svg", "--image-width", "wide"],
      io,
    );

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toContain('--image-width must be a number, received "wide"');
  });

  test("should put an image file at the top center of the windows", async () => {
    // Arrange
    await writeSpec({});
    const io = createIo();

    // Act
    const code = await main(
      ["main.ts", "--image", "specs/assets/logo.svg", "--image-position", "top-center", "--json"],
      io,
    );

    // Assert
    expect(code).toBe(0);
    const spec = (await readLink(JSON.parse(io.output()).link)) as any;
    expect(layersOf(spec, "image")).toEqual([{ width: 40, height: 20 }]);
  });

  test("should reject a place without a side", async () => {
    // Arrange
    await writeSpec({});
    const io = createIo();

    // Act
    const code = await main(
      ["main.ts", "--image", "specs/assets/logo.svg", "--image-position", "top"],
      io,
    );

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toContain("--image-position (top)");
  });

  test("should reject an image position without an image", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["main.ts", "--image-position", "bottom-center"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toContain("--image-position needs --image");
  });

  test("should reject an image file that is not SVG, PNG or JPEG", async () => {
    // Arrange
    await writeSpec({ v: 1, images: [{ src: "assets/logo.gif" }] });
    const io = createIo();

    // Act
    const code = await main(["specs/spec.json"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toBe(
      "images.0.src: assets/logo.gif is not an SVG, PNG or JPEG file. Use a .svg, .png, .jpg or .jpeg file.\n",
    );
  });
});

describe("spec versions", () => {
  // The type and the text or the first pane title of each layer, in the order of the spec
  const names = (spec: any): Array<string> =>
    spec.layers.map(
      (layer: any) => `${layer.type}:${layer.text ?? layer.panes?.[0]?.code ?? layer.width}`,
    );

  test("should write a spec of version 1 as the latest version into the link", async () => {
    // Arrange
    await writeFile(
      join(cwd, "spec.json"),
      JSON.stringify({ v: 1, $schema: V1_SCHEMA_URL, windows: [{ panes: [{ code: "x" }] }] }),
    );
    const io = createIo();

    // Act
    const code = await main(["spec.json", "--json"], io);

    // Assert
    expect(code).toBe(0);
    const spec = (await readLink(JSON.parse(io.output()).link)) as any;
    expect(spec.v).toBe(3);
    expect(spec.windows).toBe(undefined);
    expect(spec.layers).toEqual([{ type: "window", panes: [{ code: "x" }] }]);
  });

  test("should replace an invalid value of a spec of version 1 with the option", async () => {
    // Arrange
    await writeFile(
      join(cwd, "spec.json"),
      JSON.stringify({
        v: 1,
        $schema: V1_SCHEMA_URL,
        theme: "nope",
        windows: [{ panes: [{ code: "x" }] }],
      }),
    );
    const io = createIo();

    // Act
    const code = await main(["spec.json", "--theme", "dracula", "--json"], io);

    // Assert
    expect(code).toBe(0);
    const spec = (await readLink(JSON.parse(io.output()).link)) as any;
    expect(spec.theme).toBe("dracula");
    expect(spec.layers).toEqual([{ type: "window", panes: [{ code: "x" }] }]);
  });

  test("should put the heading after the images and before the texts of a spec", async () => {
    // Arrange
    await writeFile(
      join(cwd, "spec.json"),
      JSON.stringify({
        $schema: SPEC_SCHEMA_URL,
        layers: [
          { type: "window", panes: [{ code: "w" }] },
          {
            type: "image",
            src: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI0IiBoZWlnaHQ9IjIiLz4=",
            width: 9,
          },
          { type: "text", text: "T" },
        ],
      }),
    );
    const io = createIo();

    // Act
    await main(["spec.json", "--heading", "H", "--json"], io);

    // Assert
    const spec = (await readLink(JSON.parse(io.output()).link)) as any;
    expect(names(spec)).toEqual(["window:w", "image:9", "text:H", "text:T"]);
  });

  test("should put an image file after the images and before the texts of a spec", async () => {
    // Arrange
    await writeFile(
      join(cwd, "logo.svg"),
      '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="2"/>',
    );
    await writeFile(
      join(cwd, "spec.json"),
      JSON.stringify({
        $schema: SPEC_SCHEMA_URL,
        layers: [
          { type: "text", text: "T" },
          { type: "window", panes: [{ code: "w" }] },
        ],
      }),
    );
    const io = createIo();

    // Act
    await main(["spec.json", "--image", "logo.svg", "--image-width", "7", "--json"], io);

    // Assert
    const spec = (await readLink(JSON.parse(io.output()).link)) as any;
    expect(names(spec)).toEqual(["image:7", "text:T", "window:w"]);
  });
});

describe("presets", () => {
  const LOGO_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"/>';
  const LOGO_URL = `data:image/svg+xml;base64,${Buffer.from(LOGO_SVG).toString("base64")}`;
  const presetDir = (name: string) => join(cwd, "config", "tin", "presets", name);

  // Runs the CLI and returns the spec of the link in its JSON output
  async function renderSpec(args: Array<string>): Promise<any> {
    const io = createIo();
    const code = await main([...args, "--json"], io);
    expect(io.errors()).toBe("");
    expect(code).toBe(0);
    return readLink(JSON.parse(io.output()).link);
  }

  async function savePreset(args: Array<string>) {
    const io = createIo();
    const code = await main(["preset", "save", ...args], io);
    expect(io.errors()).toBe("");
    expect(code).toBe(0);
  }

  test("should save a preset from options and apply it with --preset", async () => {
    // Arrange
    await savePreset([
      "brand",
      "--theme",
      "nord",
      "--heading",
      "@me",
      "--heading-position",
      "bottom-right",
    ]);

    // Act
    const spec = await renderSpec(["main.ts", "--preset", "brand"]);

    // Assert
    expect(spec.theme).toBe("nord");
    expect(layersOf(spec, "text")).toEqual([
      { text: "@me", position: "bottom-right", "x-preset": "brand" },
    ]);
  });

  test("should save a preset from options when stdin is not a terminal", async () => {
    // Arrange
    const io = createIo("");

    // Act
    const code = await main(["preset", "save", "brand", "--theme", "nord"], io);

    // Assert
    expect(io.errors()).toBe("");
    expect(code).toBe(0);
    expect(JSON.parse(await readFile(join(presetDir("brand"), "preset.json"), "utf8"))).toEqual({
      $schema: PRESET_SCHEMA_URL,
      theme: "nord",
    });
  });

  test("should save the window color in the window style", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(
      ["preset", "save", "brand", "--window-background", "#1f1e1d", "--only", "window"],
      io,
    );

    // Assert
    expect(io.errors()).toBe("");
    expect(code).toBe(0);
    expect(JSON.parse(await readFile(join(presetDir("brand"), "preset.json"), "utf8"))).toEqual({
      $schema: PRESET_SCHEMA_URL,
      window: { background: "#1f1e1d" },
    });
  });

  test("should save the mode without the theme", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["preset", "save", "light", "--mode", "light"], io);

    // Assert
    expect(code).toBe(0);
    expect(JSON.parse(await readFile(join(presetDir("light"), "preset.json"), "utf8"))).toEqual({
      $schema: PRESET_SCHEMA_URL,
      mode: "light",
    });
  });

  test("should save only the groups of the given options", async () => {
    // Arrange
    const io = createIo();

    // Act
    const code = await main(["preset", "save", "brand", "--heading", "@me"], io);

    // Assert
    expect(code).toBe(0);
    expect(JSON.parse(await readFile(join(presetDir("brand"), "preset.json"), "utf8"))).toEqual({
      $schema: PRESET_SCHEMA_URL,
      layers: [{ type: "text", text: "@me" }],
    });
  });

  test("should keep the texts and images of an input, but not its windows", async () => {
    // Arrange
    await writeFile(
      join(cwd, "spec.json"),
      JSON.stringify({
        $schema: SPEC_SCHEMA_URL,
        layers: [
          { type: "window", panes: [{ code: "x" }] },
          { type: "text", text: "@me" },
        ],
      }),
    );

    // Act
    await savePreset(["brand", "spec.json", "--only", "layers"]);

    // Assert
    expect(JSON.parse(await readFile(join(presetDir("brand"), "preset.json"), "utf8"))).toEqual({
      $schema: PRESET_SCHEMA_URL,
      layers: [{ type: "text", text: "@me" }],
    });
  });

  test("should copy the pictures of a preset into its folder", async () => {
    // Arrange
    await mkdir(join(cwd, "specs"), { recursive: true });
    await writeFile(join(cwd, "specs", "logo.svg"), LOGO_SVG);
    await writeFile(
      join(cwd, "specs", "spec.json"),
      JSON.stringify({
        $schema: SPEC_SCHEMA_URL,
        theme: "nord",
        background: { image: "logo.svg" },
        layers: [{ type: "window", panes: [{ code: "x" }] }],
      }),
    );

    // Act
    await savePreset(["photo", "specs/spec.json", "--only", "background"]);
    const io = createIo();
    const code = await main(["main.ts", "--preset", "photo", "-o", "out.svg"], io);

    // Assert
    expect(code).toBe(0);
    expect(JSON.parse(await readFile(join(presetDir("photo"), "preset.json"), "utf8"))).toEqual({
      $schema: PRESET_SCHEMA_URL,
      background: { image: "background.svg" },
    });
    expect(await readFile(join(presetDir("photo"), "background.svg"), "utf8")).toBe(LOGO_SVG);
    expect(await readFile(join(cwd, "out.svg"), "utf8")).toContain(`href="${LOGO_URL}"`);
  });

  test("should let the options win over the preset", async () => {
    // Arrange
    await savePreset(["brand", "--theme", "nord", "--controls", "color"]);

    // Act
    const spec = await renderSpec([
      "main.ts",
      "--preset",
      "brand",
      "--mode",
      "light",
      "--controls",
      "gray",
    ]);

    // Assert
    expect(spec.theme).toBe("nord");
    expect(spec.mode).toBe("light");
    expect(layersOf(spec, "window")[0].controls).toBe("gray");
  });

  test("should apply the default preset, and no preset with --no-preset", async () => {
    // Arrange
    await savePreset(["brand", "--theme", "nord"]);
    await main(["preset", "default", "brand"], createIo());

    // Act
    const withDefault = await renderSpec(["main.ts"]);
    const without = await renderSpec(["main.ts", "--no-preset"]);

    // Assert
    expect(withDefault.theme).toBe("nord");
    expect(without.theme).toBe(undefined);
  });

  test("should not add the texts of a preset again to an image that was made with it", async () => {
    // Arrange
    await savePreset(["brand", "--heading", "@me"]);
    await main(["main.ts", "--preset", "brand", "-o", "first.png"], createIo());

    // Act
    const spec = await renderSpec(["first.png", "--preset", "brand", "-o", "second.png"]);

    // Assert
    expect(layersOf(spec, "text").map((text) => text.text)).toEqual(["@me"]);
  });

  test("should list the presets with their groups and the default, and remove a preset", async () => {
    // Arrange
    await savePreset(["brand", "--theme", "nord", "--heading", "@me"]);
    await savePreset(["docs", "--mode", "light", "--padding", "32"]);
    await main(["preset", "default", "brand"], createIo());
    const list = createIo();
    const removed = createIo();

    // Act
    await main(["preset", "list"], list);
    await main(["preset", "remove", "brand"], createIo());
    await main(["preset", "list"], removed);

    // Assert
    expect(list.output()).toBe("brand  theme, layers  (default)\ndocs   mode, spacing\n");
    expect(removed.output()).toBe("docs  mode, spacing\n");
  });

  test("should list an invalid preset with its errors and go on with the other presets", async () => {
    // Arrange
    await savePreset(["brand", "--theme", "nord"]);
    await mkdir(presetDir("old"), { recursive: true });
    await writeFile(join(presetDir("old"), "preset.json"), JSON.stringify({ background: 1 }));
    const io = createIo();

    // Act
    const code = await main(["preset", "list"], io);

    // Assert
    expect(code).toBe(0);
    expect(io.output()).toBe("brand  theme\nold    invalid: run tin preset show old\n");
    expect(io.errors()).toContain("The preset old is not valid:");
  });

  test("should fail for an unknown preset and name the closest preset", async () => {
    // Arrange
    await savePreset(["brand", "--theme", "nord"]);
    const io = createIo();

    // Act
    const code = await main(["main.ts", "--preset", "brnd"], io);

    // Assert
    expect(code).toBe(1);
    expect(io.errors()).toBe(
      'Unknown preset "brnd", did you mean brand?\nRun tin preset list for the list.\n',
    );
  });
});
