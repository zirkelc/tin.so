import { readdir, readFile } from "node:fs/promises";
import { describe, expect, onTestFinished, test } from "vite-plus/test";
import { layout } from "../src/layout.ts";
import { readImageSpec } from "../src/metadata.ts";
import { render, renderScene } from "../src/node.ts";
import { sceneFontFiles } from "../src/png.ts";
import { toSvg } from "../src/svg.ts";
import { AMBIENT_BACKGROUNDS } from "../src/ambient.ts";
import { BACKGROUNDS, themeBackground } from "../src/backgrounds.ts";
import { DEFAULT_THEME, getTheme, resolveMode, THEMES } from "../src/themes/index.ts";

/** Lets the default theme show windows without a frame for one test, as a theme that allows them */
function allowWindowsWithoutFrame() {
  const theme = getTheme(DEFAULT_THEME);
  theme.frameless = true;
  onTestFinished(() => {
    delete theme.frameless;
  });
}

const FIXTURES = new URL("./fixtures/", import.meta.url);
const fixtures = (await readdir(FIXTURES))
  .filter((file) => file.endsWith(".json"))
  .map((file) => file.replace(".json", ""));

async function readFixture(name: string): Promise<unknown> {
  return JSON.parse(await readFile(new URL(`${name}.json`, FIXTURES), "utf8"));
}

function pngSize(png: Uint8Array): { width: number; height: number } {
  const view = new DataView(png.buffer, png.byteOffset);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

describe("toSvg", () => {
  test.each(fixtures)("should render the fixture %s", async (name) => {
    // Arrange
    const scene = await layout(await readFixture(name));

    // Act
    const svg = toSvg(scene);

    // Assert
    await expect(svg).toMatchFileSnapshot(`./__snapshots__/${name}.svg`);
  });

  test("should escape markup in code and titles", async () => {
    // Arrange
    const scene = await layout({
      v: 1,
      windows: [{ panes: [{ title: "<a>.html", language: "text", code: "<b>&</b>" }] }],
    });

    // Act
    const svg = toSvg(scene);

    // Assert
    expect(svg).not.toContain("<b>");
    expect(svg).toContain("&#60;b&#62;&#38;&#60;/b&#62;");
    expect(svg).toContain("&#60;a&#62;.html");
  });

  test("should draw a line below the title bar of a window with panes side by side and no tabs", async () => {
    // Arrange
    const scene = await layout({
      v: 1,
      windows: [{ split: "row", panes: [{ code: "a" }, { code: "b" }] }],
    });
    const header = scene.windows[0]!.header!;

    // Act
    const svg = toSvg(scene);

    // Assert
    const y = String(header.y + header.height - 0.5);
    expect(svg).toContain(
      `<line x1="${header.x}" y1="${y}" x2="${header.x + header.width}" y2="${y}"`,
    );
  });

  test("should place every character on the cell grid", async () => {
    // Arrange
    const scene = await layout({
      v: 1,
      padding: 0,
      windows: [{ titleBar: false, panes: [{ language: "text", code: "a 日b" }] }],
    });

    // Act
    const svg = toSvg(scene);

    // Assert
    const cell = scene.text.cellWidth;
    const xs = [...svg.matchAll(/<text x="([^"]+)"[^>]*>([^<]+)<\/text>/g)].map((match) => [
      match[1],
      match[2],
    ]);
    const round = (value: number) => String(Math.round(value * 100) / 100);
    expect(xs).toEqual([
      [round(16), "a"],
      [round(16 + 2 * cell), "日"],
      [round(16 + 4 * cell), "b"],
    ]);
  });
});

describe("renderScene", () => {
  test("should render an image without windows", async () => {
    // Arrange
    const scene = await layout({ v: 1, width: 400, height: 300, windows: [] });

    // Act
    const png = await renderScene(scene, { scale: 1 });

    // Assert
    expect(pngSize(png)).toEqual({ width: 400, height: 300 });
  });

  test("should render the scene of a layout at its size", async () => {
    // Arrange
    const scene = await layout({ v: 1, windows: [{ panes: [{ title: "a.ts", code: "x" }] }] });

    // Act
    const png = await renderScene(scene, { scale: 1 });

    // Assert
    expect(pngSize(png)).toEqual({ width: scene.width, height: scene.height });
  });
});

describe("render", () => {
  test("should render code with control characters", async () => {
    // Arrange
    const spec = { v: 1, windows: [{ panes: [{ code: "\u001b[31mred\u001b[0m\fnext\u0000" }] }] };

    // Act
    const png = render(spec);

    // Assert
    await expect(png).resolves.toBeInstanceOf(Uint8Array);
  });

  test("should render a PNG at the scale", async () => {
    // Arrange
    const spec = { ...((await readFixture("split-toml")) as object), theme: "github" };
    const scene = await layout(spec);

    // Act
    const png = await render(spec, { scale: 2 });

    // Assert
    expect(pngSize(png)).toEqual({ width: scene.width * 2, height: scene.height * 2 });
  });

  test("should embed the fonts in an SVG", async () => {
    // Arrange
    const spec = { v: 1, windows: [{ panes: [{ title: "a.ts", code: "x" }] }] };

    // Act
    const svg = new TextDecoder().decode(await render(spec, { format: "svg" }));

    // Assert
    const faces = [
      ...svg.matchAll(/@font-face\{font-family:(ci-[a-z-]+);font-weight:(\d+);font-style:(\w+)/g),
    ].map((match) => match.slice(1).join(" "));
    expect(faces).toEqual([
      "ci-jetbrains-mono 500 normal",
      "ci-jetbrains-mono 700 normal",
      "ci-jetbrains-mono 500 italic",
      "ci-inter 400 normal",
      "ci-inter 500 normal",
    ]);
  });

  test("should reject an invalid spec", async () => {
    // Act
    const result = render({ v: 1, windows: [{ panes: [] }] });

    // Assert
    await expect(result).rejects.toThrow();
  });
});

describe("metadata", () => {
  const spec = {
    v: 1,
    theme: "github",
    windows: [{ panes: [{ title: "a.ts", code: "<b>&</b>" }] }],
  };

  test("should round trip the spec in a PNG", async () => {
    // Arrange
    const png = await render(spec, { scale: 1 });

    // Act
    const read = await readImageSpec(png);

    // Assert
    expect(read).toEqual(spec);
  });

  test("should round trip the spec in an SVG", async () => {
    // Arrange
    const svg = await render(spec, { format: "svg", appUrl: "https://example.com/" });

    // Act
    const read = await readImageSpec(new TextDecoder().decode(svg));

    // Assert
    expect(read).toEqual(spec);
    expect(new TextDecoder().decode(svg)).toContain('source="https://example.com/"');
  });

  test("should write no metadata when it is off", async () => {
    // Arrange
    const options = [{ metadata: false }, { metadata: false, format: "svg" }] as const;

    // Act
    const images = await Promise.all(options.map((option) => render(spec, option)));

    // Assert
    const specs = await Promise.all(images.map((image) => readImageSpec(image)));
    expect(specs).toEqual([undefined, undefined]);
  });

  test("should write no metadata for a scene without its spec", async () => {
    // Arrange
    const scene = await layout(spec);

    // Act
    const png = await renderScene(scene, { scale: 1 });

    // Assert
    expect(await readImageSpec(png)).toBe(undefined);
  });
});

describe("window-less", () => {
  test("should draw the code without window, shadow and border", async () => {
    // Arrange
    allowWindowsWithoutFrame();
    const scene = await layout({ v: 1, windows: [{ frame: false, panes: [{ code: "x" }] }] });

    // Act
    const svg = toSvg(scene);

    // Assert
    expect(svg).not.toContain('clip-path="url(#window-0)"');
    expect(svg).not.toContain("shadow-0");
    expect(svg).toContain(">x</text>");
  });
});

describe("window controls", () => {
  test.each([
    ["gray", ["rgba(255, 255, 255, 0.2)", "rgba(255, 255, 255, 0.2)", "rgba(255, 255, 255, 0.2)"]],
    ["color", ["#ff5f57", "#febc2e", "#28c840"]],
  ])("should draw %s window controls", async (controls, expected) => {
    // Arrange
    const scene = await layout({ v: 1, windows: [{ controls, panes: [{ code: "x" }] }] });

    // Act
    const svg = toSvg(scene);

    // Assert
    const fills = [...svg.matchAll(/<circle [^>]*fill="([^"]+)"/g)].map((match) => match[1]);
    expect(fills).toEqual(expected);
  });
});

describe("marks", () => {
  test("should draw bold text and lines for underline and strikethrough", async () => {
    // Arrange
    const scene = await layout({
      v: 1,
      windows: [
        {
          panes: [
            {
              language: "text",
              code: "a b c",
              marks: [
                { line: 1, match: "a", style: "strong" },
                { line: 1, match: "b", style: "underline" },
                { line: 1, match: "c", style: "strikethrough" },
              ],
            },
          ],
        },
      ],
    });

    // Act
    const svg = toSvg(scene);

    // Assert
    expect(svg).toMatch(/font-weight="700"[^>]*>a<\/text>/);
    const lines = [...svg.matchAll(/<rect [^>]*height="1"[^>]*\/>/g)];
    expect(lines.length).toBe(2);
  });

  test("should draw an underline over code of several colors in the text color of the theme", async () => {
    // Arrange
    const code = "const [count, setCount] = useState(0);";
    const scene = await layout({
      v: 1,
      windows: [
        {
          panes: [
            {
              language: "typescript",
              code,
              marks: [{ line: 1, match: code, style: "underline" }],
            },
          ],
        },
      ],
    });

    // Act
    const svg = toSvg(scene);

    // Assert
    const fills = new Set(
      [...svg.matchAll(/<rect [^>]*height="1"[^>]*fill="([^"]+)"/g)].map((match) => match[1]),
    );
    expect([...fills]).toEqual([scene.syntax.foreground]);
  });
});

describe("mark colors", () => {
  test("should draw the fill of a mark behind its text, in the text color of the mark", async () => {
    // Arrange
    const scene = await layout({
      v: 1,
      windows: [
        {
          panes: [
            {
              language: "text",
              code: "a b",
              marks: [{ line: 1, match: "b", color: "#ff0000", background: "#00ff00" }],
            },
          ],
        },
      ],
    });

    // Act
    const svg = toSvg(scene);

    // Assert
    const fill = svg.indexOf('fill="#00ff00"');
    const text = svg.search(/fill="#ff0000"[^>]*>b<\/text>/);
    expect(fill).toBeGreaterThan(-1);
    expect(text).toBeGreaterThan(fill);
  });
});

describe("clipped panes", () => {
  test("should cut off the code of a pane that is smaller than its code", async () => {
    // Arrange
    const scene = await layout({
      v: 1,
      windows: [{ panes: [{ code: "a very long line of code", size: 40 }, { code: "x" }] }],
    });

    // Act
    const svg = toSvg(scene);

    // Assert
    expect(svg).toContain('<clipPath id="pane-0-0">');
    expect(svg).not.toContain('<clipPath id="pane-0-1">');
  });
});

describe("theme frames", () => {
  test("should fill the window of an editor theme with the background of its mode", async () => {
    // Arrange
    const spec = { v: 1, theme: "solarized", windows: [{ panes: [{ code: "x" }] }] };

    // Act
    const dark = await layout({ ...spec, mode: "dark" });
    const light = await layout({ ...spec, mode: "light" });

    // Assert
    expect(dark.frame.background).toBe("#002b36");
    expect(light.frame.background).toBe("#fdf6e3");
    expect(light.frame.divider).toBe("#ddd6c1");
    expect(toSvg(dark)).toContain('fill="#002b36"');
  });

  test.each([
    { theme: "dracula", background: "#fffbeb", keyword: "#a3144d" },
    { theme: "tokyo-night", background: "#e6e7ed", keyword: "#65359d" },
  ])(
    "should use the official light variant of $theme in light mode",
    async ({ theme, background, keyword }) => {
      // Act
      const scene = await layout({
        v: 1,
        theme,
        mode: "light",
        windows: [{ panes: [{ code: "if (x) {}", language: "ts" }] }],
      });
      const svg = toSvg(scene);

      // Assert
      expect(scene.mode).toBe("light");
      expect(scene.frame.background).toBe(background);
      expect(svg.toLowerCase()).toContain(`fill="${keyword}"`);
    },
  );

  test("should color the code of the Vercel theme with the Vercel colors", async () => {
    // Arrange
    const spec = {
      v: 1,
      theme: "vercel",
      windows: [{ panes: [{ code: 'const a = "b";', language: "ts" }] }],
    };

    // Act
    const dark = toSvg(await layout({ ...spec, mode: "dark" })).toLowerCase();
    const light = toSvg(await layout({ ...spec, mode: "light" })).toLowerCase();

    // Assert
    expect(dark).toContain('fill="#ff4d8d"');
    expect(dark).toContain('fill="#00ca50"');
    expect(light).toContain('fill="#c41562"');
    expect(light).toContain('fill="#107d32"');
  });

  test("should draw grid lines through the image along a window without a frame in the Vercel theme", async () => {
    // Arrange
    const scene = await layout({
      v: 1,
      theme: "vercel",
      mode: "dark",
      windows: [{ frame: false, panes: [{ code: "x" }] }],
    });
    const window = scene.windows[0]!;

    // Act
    const svg = toSvg(scene);

    // Assert
    expect(scene.warnings).toEqual([]);
    expect(window.frame).toBe(false);
    const left = window.x + 0.5;
    expect(svg).toContain(
      `<line x1="${left}" y1="0" x2="${left}" y2="${scene.height}" stroke="#1a1a1a"/>`,
    );
  });

  test("should draw a window with a frame in the Vercel theme without grid lines", async () => {
    // Arrange
    const scene = await layout({
      v: 1,
      theme: "vercel",
      mode: "dark",
      windows: [{ panes: [{ code: "x" }] }],
    });

    // Act
    const svg = toSvg(scene);

    // Assert
    expect(svg.includes('stroke="#1a1a1a"')).toBe(false);
    expect(svg).toContain('fill="#0a0a0a"');
  });

  test("should draw the shadow of a window without a blur filter", async () => {
    // Arrange
    const scene = await layout({ v: 1, windows: [{ panes: [{ title: "a.ts", code: "x" }] }] });

    // Act
    const svg = toSvg(scene);

    // Assert
    expect(svg.includes("feGaussianBlur")).toBe(false);
  });

  const cases = THEMES.flatMap((theme) =>
    (["dark", "light"] as const).map((mode) => [theme.id, mode] as const),
  );

  test.each(cases)(
    "should draw the frame of %s in %s mode with unique ids",
    async (theme, mode) => {
      // Arrange
      const pane = { title: "main.ts", language: "typescript", code: "const a = 1;" };
      const scene = await layout({
        v: 1,
        theme,
        mode,
        windows: [
          { panes: [pane] },
          { tabs: true, titleBar: false, panes: [pane, pane] },
          { frame: false, panes: [pane] },
        ],
      });

      // Act
      const svg = toSvg(scene);

      // Assert
      const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
      expect(new Set(ids).size).toBe(ids.length);
    },
  );
});

describe("background image", () => {
  test("should cover the whole image with the background image, behind the windows", async () => {
    // Arrange
    const src = "data:image/png;base64,iVBORw0KGgo=";
    const scene = await layout({
      v: 1,
      width: 800,
      height: 400,
      backgroundImage: src,
      windows: [{ panes: [{ code: "const a = 1;" }] }],
    });

    // Act
    const svg = toSvg(scene);

    // Assert
    expect(svg).toContain(
      `<image x="0" y="0" width="800" height="400" preserveAspectRatio="xMidYMid slice" href="${src}"/>`,
    );
    expect(svg.indexOf(src) < svg.indexOf("const")).toBe(true);
  });

  test("should draw only the fill for a background image from a URL", async () => {
    // Arrange
    const scene = await layout({
      v: 1,
      backgroundImage: "https://example.com/photo.jpg",
      windows: [{ panes: [{ code: "const a = 1;" }] }],
    });

    // Act
    const svg = toSvg(scene);

    // Assert
    expect(svg).not.toContain("<image");
  });
});

describe("background colors", () => {
  const popover = { line: 1, match: "a", code: "const a: number" };

  test("should fill a window with its own background color", async () => {
    // Arrange
    const scene = await layout({
      v: 1,
      windows: [
        { background: "#123456", panes: [{ code: "const a = 1;" }] },
        { panes: [{ code: "b" }] },
      ],
    });

    // Act
    const svg = toSvg(scene);

    // Assert
    expect([...svg.matchAll(/fill="#123456"/g)].length).toBe(1);
  });

  test("should fill a popover with its own background color", async () => {
    // Arrange
    const scene = await layout({
      v: 1,
      windows: [
        { panes: [{ code: "const a = 1;", annotations: [{ ...popover, background: "#334455" }] }] },
      ],
    });

    // Act
    const svg = toSvg(scene);

    // Assert
    expect(svg).toContain('fill="#334455" stroke=');
  });

  test("should give a popover the background of its window, raised", async () => {
    // Arrange
    const scene = await layout({
      v: 1,
      windows: [
        { background: "#000000", panes: [{ code: "const a = 1;", annotations: [popover] }] },
      ],
    });

    // Act
    const svg = toSvg(scene);

    // Assert
    expect(svg).toContain('fill="rgb(20, 20, 20)" stroke=');
  });

  test("should make a popover lighter than the window in dark mode and darker in light mode", async () => {
    // Arrange
    const spec = {
      v: 1,
      theme: "solarized",
      windows: [{ panes: [{ code: "const a = 1;", annotations: [popover] }] }],
    };

    // Act
    const dark = toSvg(await layout({ ...spec, mode: "dark" })).toLowerCase();
    const light = toSvg(await layout({ ...spec, mode: "light" })).toLowerCase();

    // Assert
    expect(dark).toContain('fill="rgb(20, 60, 70)" stroke=');
    expect(light).toContain('fill="rgb(243, 236, 218)" stroke=');
  });
});

describe("image background", () => {
  const windows = [
    { panes: [{ code: "const a = 1;", annotations: [{ line: 1, match: "a", code: "number" }] }] },
  ];

  test("should fill the image with a solid color in place of the theme gradient", async () => {
    // Arrange
    const scene = await layout({ v: 1, background: "#123456", windows });

    // Act
    const svg = toSvg(scene);

    // Assert
    expect(scene.frame.backdrop).toEqual({ from: "#123456", to: "#123456" });
    expect(svg).toContain(
      `<rect x="0" y="0" width="${scene.width}" height="${scene.height}" fill="#123456"/>`,
    );
  });

  test("should draw a linear gradient along the line of its CSS angle", async () => {
    // Arrange
    const scene = await layout({
      v: 1,
      background: "linear-gradient(90deg, #112233 25%, #445566)",
      width: 400,
      height: 200,
      windows,
    });

    // Act
    const svg = toSvg(scene);

    // Assert
    expect(svg).toContain(
      '<linearGradient id="frame-background-linear" gradientUnits="userSpaceOnUse" x1="0" y1="100" x2="400" y2="100"><stop offset="0.25" stop-color="#112233"/><stop offset="1" stop-color="#445566"/></linearGradient>',
    );
  });

  test("should spread the stops without a position between their neighbors", async () => {
    // Arrange
    const scene = await layout({
      v: 1,
      background: "linear-gradient(90deg, #111111, #222222, #333333 80%, #444444)",
      windows,
    });

    // Act
    const svg = toSvg(scene);

    // Assert
    const offsets = [...svg.matchAll(/<stop offset="([\d.]+)" stop-color="#[1-4]{6}"/g)].map(
      (match) => Number(match[1]),
    );
    expect(offsets).toEqual([0, 0.4, 0.8, 1]);
  });

  test("should point a gradient to a corner so that its middle goes through the other corners", async () => {
    // Arrange
    const scene = await layout({
      v: 1,
      background: "linear-gradient(to right top, #112233, #445566)",
      width: 400,
      height: 200,
      windows,
    });

    // Act
    const svg = toSvg(scene);

    // Assert
    expect(svg).toContain('x1="120" y1="260" x2="280" y2="-60"');
  });

  test("should fade to transparent in the color of the next stop, as a browser does", async () => {
    // Arrange
    const scene = await layout({
      v: 1,
      background: "radial-gradient(at 0% 0%, #7c3aed 0px, transparent 50%), #0b0820",
      width: 400,
      height: 200,
      windows,
    });

    // Act
    const svg = toSvg(scene);

    // Assert
    expect(svg).toContain(
      '<radialGradient id="frame-background-radial" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="565.69" gradientTransform="translate(0 0) scale(1 0.5)"><stop offset="0" stop-color="#7c3aed"/><stop offset="0.5" stop-color="#7c3aed" stop-opacity="0"/></radialGradient>',
    );
    expect(svg.indexOf('fill="#0b0820"')).toBeLessThan(
      svg.indexOf('fill="url(#frame-background-radial)"'),
    );
  });

  test("should draw the background with its opacity", async () => {
    // Arrange
    const scene = await layout({ v: 1, background: "#123456", backgroundOpacity: 0.4, windows });

    // Act
    const svg = toSvg(scene);

    // Assert
    expect(svg).toContain(
      `<g opacity="0.4"><rect x="0" y="0" width="${scene.width}" height="${scene.height}" fill="#123456"/></g>`,
    );
  });

  test.each(
    THEMES.flatMap((theme) =>
      (["dark", "light"] as const)
        .filter((mode) => resolveMode(theme, mode) === mode)
        .map((mode) => [theme.id, mode] as const),
    ),
  )("should have a background preset for the theme %s in the mode %s", (id, mode) => {
    // Arrange
    const theme = THEMES.find((theme) => theme.id === id)!;

    // Act
    const preset = themeBackground(theme, mode);

    // Assert
    expect(preset).toBeDefined();
  });

  test.each([
    ["catppuccin", "dark", "lavender"],
    ["dracula", "dark", "dracula"],
    ["one-dark", "light", "ocean"],
    ["vscode", "light", "azure"],
    ["solarized", "light", "lemon"],
    ["github", "light", "strawberry"],
    ["dracula", "light", "flamingo"],
  ] as const)("should give the theme %s in the mode %s the background %s", (id, mode, preset) => {
    // Arrange
    const theme = THEMES.find((theme) => theme.id === id)!;

    // Act
    const result = themeBackground(theme, mode);

    // Assert
    expect(result?.id).toBe(preset);
  });

  test.each([{ theme: "vscode", mode: "dark", base: "#0d1117", glow: "#1f6feb" }] as const)(
    "should draw the background preset of the theme $theme in the mode $mode by default",
    async ({ theme, mode, base, glow }) => {
      // Arrange
      const scene = await layout({ v: 1, theme, mode, windows });

      // Act
      const svg = toSvg(scene);

      // Assert
      expect(scene.frame.backdrop).toEqual({ from: base, to: base });
      expect(svg).toContain(`stop-color="${glow}"`);
    },
  );

  test("should draw the Copilot background for the GitHub theme in the dark mode by default", async () => {
    // Arrange
    const scene = await layout({ v: 1, theme: "github", mode: "dark", windows });

    // Act
    const svg = toSvg(scene);

    // Assert
    expect(svg).toContain('stop-color="#2b1764"');
    expect(svg).toContain('stop-color="#8957e5"');
  });

  test("should order the gradients by hue, from light to dark in each hue", () => {
    // Act
    const ids = BACKGROUNDS.filter((preset) => preset.kind === "gradient").map(
      (preset) => preset.id,
    );

    // Assert
    expect(ids).toEqual([
      "pewter",
      "smoke",
      "obsidian",
      "eclipse",
      "strawberry",
      "coral",
      "merlot",
      "peach",
      "wildfire",
      "ember",
      "honey",
      "bronze",
      "lemon",
      "sunflower",
      "mustard",
      "pistachio",
      "lime-soda",
      "moss",
      "sage",
      "emerald",
      "jade",
      "mint",
      "lagoon",
      "aurora",
      "aqua",
      "turquoise",
      "deep-sea",
      "ice",
      "azure",
      "primer",
      "nordic",
      "periwinkle",
      "ocean",
      "twilight",
      "lavender",
      "violet-pop",
      "copilot",
      "dracula",
      "plum",
      "flamingo",
      "dusk",
    ]);
  });

  test("should give the neutral colors two rows, dark and light, from dark to light", () => {
    // Act
    const neutrals = BACKGROUNDS.filter((preset) => preset.kind === "color")
      .slice(0, 12)
      .map((preset) => `${preset.id} ${preset.css}`);

    // Assert
    expect(neutrals).toEqual([
      "black #000000",
      "jet #0e0e0e",
      "onyx #111113",
      "charcoal #18181b",
      "iron #27272a",
      "graphite #3f3f46",
      "steel #71717a",
      "gray #a1a1aa",
      "ash #d4d4d8",
      "silver #e4e4e7",
      "snow #f4f4f5",
      "white #ffffff",
    ]);
  });

  test("should order the meshes by hue, from light to dark in each hue", () => {
    // Act
    const ids = BACKGROUNDS.filter((preset) => preset.kind === "mesh").map((preset) => preset.id);

    // Assert
    expect(ids).toEqual([
      "mesh-magma",
      "mesh-apricot",
      "mesh-citrus",
      "mesh-meadow",
      "mesh-forest",
      "mesh-tide",
      "mesh-glacier",
      "mesh-midnight",
      "mesh-lilac",
      "mesh-orchid",
      "mesh-nebula",
      "mesh-petal",
    ]);
  });

  test("should leave the image transparent at the opacity 0", async () => {
    // Act
    const scene = await layout({ v: 1, backgroundOpacity: 0, windows });

    // Assert
    expect(scene.background).toBe(false);
  });
});

describe("ambient backgrounds", () => {
  const windows = [
    { panes: [{ language: "typescript", code: 'const greeting = "hello world";' }] },
  ];

  test.each([
    {
      mode: "dark",
      css: "radial-gradient(ellipse 70% 90% at 15% 20%, #a9544f 0%, transparent 100%), radial-gradient(ellipse 70% 90% at 85% 80%, #6e8fab 0%, transparent 100%), radial-gradient(ellipse 60% 70% at 80% 15%, #776193 0%, transparent 100%), #080b0f",
    },
    {
      mode: "light",
      css: "radial-gradient(ellipse 70% 90% at 15% 20%, #dc6c74 0%, transparent 100%), radial-gradient(ellipse 70% 90% at 85% 80%, #5c759a 0%, transparent 100%), radial-gradient(ellipse 60% 70% at 80% 15%, #b69ae9 0%, transparent 100%), #f5f5f5",
    },
  ] as const)(
    "should make soft glows of the theme colors in the mode $mode",
    async ({ mode, css }) => {
      // Arrange
      const expected = await layout({ v: 1, theme: "github", mode, background: css, windows });

      // Act
      const scene = await layout({
        v: 1,
        theme: "github",
        mode,
        background: "ambient-theme",
        windows,
      });

      // Assert
      expect(scene.customBackground).toEqual(expected.customBackground);
    },
  );

  test("should list the ambient backgrounds of the code first, then the halos", () => {
    // Assert
    expect(AMBIENT_BACKGROUNDS).toEqual([
      "ambient-theme",
      "ambient-code",
      "ambient-blur",
      "ambient-halo",
      "ambient-spotlight",
      "ambient-stage",
    ]);
  });

  test.each([
    {
      background: "ambient-halo",
      css: "radial-gradient(at 50% 0%, #d96961 0px, transparent 60%), #080b0f",
    },
    {
      background: "ambient-spotlight",
      css: "radial-gradient(ellipse 60% 62% at 50% 50%, #d96961 0%, #663534 55%, transparent 100%), #080b0f",
    },
    {
      background: "ambient-stage",
      css: "radial-gradient(ellipse 48% 95% at 50% 0%, #d96961 0%, #663534 50%, transparent 100%), radial-gradient(ellipse 60% 40% at 50% 100%, #663534 0%, transparent 100%), #080b0f",
    },
  ] as const)(
    "should make a halo of the main theme color for $background",
    async ({ background, css }) => {
      // Arrange
      const expected = await layout({ v: 1, theme: "github", background: css, windows });

      // Act
      const scene = await layout({ v: 1, theme: "github", background, windows });

      // Assert
      expect(scene.customBackground).toEqual(expected.customBackground);
    },
  );

  test("should put the color that the code uses most in the first corner", async () => {
    // Arrange
    const code = 'const a = "a long string with many characters";';

    // Act
    const scene = await layout({
      v: 1,
      theme: "github",
      background: "ambient-code",
      windows: [{ panes: [{ language: "typescript", code }] }],
    });
    const svg = toSvg(scene);

    // Assert
    // The string color #a5d6ff of the theme, 35 % of the way to the dark base
    expect(svg).toContain('stop-color="#6e8fab"');
    expect(scene.frame.backdrop).toEqual({ from: "#080b0f", to: "#080b0f" });
  });

  test("should draw a blurred copy of the code behind the window", async () => {
    // Act
    const scene = await layout({ v: 1, theme: "github", background: "ambient-blur", windows });
    const svg = toSvg(scene);

    // Assert
    expect(scene.ambientBlur).toBe(true);
    expect(svg).toContain('<g filter="url(#ambient-blur)">');
    expect(svg.indexOf("ambient-blur)")).toBeLessThan(svg.indexOf("greeting"));
  });

  test("should thicken the glyphs of the blurred copy with a stroke in their color, not with a filter", async () => {
    // Act
    const scene = await layout({ v: 1, theme: "github", background: "ambient-blur", windows });
    const svg = toSvg(scene);

    // Assert
    const copy = svg.slice(svg.indexOf('<g filter="url(#ambient-blur)">'), svg.indexOf("greeting"));
    const texts = copy.match(/<text [^>]*>/g) ?? [];
    expect(texts.length > 0).toBe(true);
    for (const text of texts) {
      const fill = text.match(/ fill="([^"]+)"/)![1];
      expect(text).toContain(` stroke="${fill}"`);
    }
    expect(svg).not.toContain("feMorphology");
  });

  test("should let the blur of a window with one line spread over the whole image", async () => {
    // Arrange
    const oneLine = [{ panes: [{ code: "const sizes = [12, 16, 24];", language: "typescript" }] }];

    // Act
    const scene = await layout({
      v: 1,
      theme: "github",
      background: "ambient-blur",
      windows: oneLine,
    });
    const svg = toSvg(scene);

    // Assert
    const filter = svg.match(/<filter id="ambient-blur"[^>]*>/)![0];
    expect(filter).toContain(
      `filterUnits="userSpaceOnUse" x="0" y="0" width="${scene.width}" height="${scene.height}"`,
    );
  });

  test("should make the blurred copy larger around the middle of the code lines, not of the window with its title bar", async () => {
    // Arrange
    const oneLine = [{ panes: [{ code: "const sizes = [12, 16, 24];", language: "typescript" }] }];

    // Act
    const scene = await layout({
      v: 1,
      theme: "github",
      background: "ambient-blur",
      windows: oneLine,
    });
    const svg = toSvg(scene);

    // Assert
    const [window] = scene.windows;
    const [pane] = window!.panes;
    const middle = pane!.code.y + pane!.codeTop + scene.text.lineHeight / 2;
    const [, y] = svg
      .match(/<g filter="url\(#ambient-blur\)"><g transform="translate\(([\d.]+) ([\d.]+)\)/)!
      .slice(1);
    expect(Number(y)).toBe(Math.round(middle * 100) / 100);
  });

  test("should draw no blurred copy for the other backgrounds", async () => {
    // Act
    const scene = await layout({ v: 1, theme: "github", windows });
    const svg = toSvg(scene);

    // Assert
    expect(scene.ambientBlur).toBe(false);
    expect(svg).not.toContain("ambient-blur");
  });
});

describe("highlight colors", () => {
  test("should tint a highlighted line in its color and draw a bar in the full color", async () => {
    // Arrange
    const scene = await layout({
      v: 1,
      windows: [
        {
          panes: [
            {
              language: "text",
              code: "a\nb\nc",
              highlight: [1, { lines: "2-3", color: "#388bfd" }],
            },
          ],
        },
      ],
    });

    // Act
    const svg = toSvg(scene);

    // Assert
    const tints = [...svg.matchAll(/<rect [^>]*fill="#388bfd" fill-opacity="0.16"[^>]*\/>/g)];
    const bars = [...svg.matchAll(/<rect [^>]*width="3"[^>]*fill="#388bfd"\/>/g)];
    expect(tints.length).toBe(2);
    expect(bars.length).toBe(2);
    expect(svg.includes(`fill="${scene.frame.highlight}"`)).toBe(true);
  });
});

describe("wavy marks", () => {
  test("should draw a wavy line below the text in the error color, and keep the text color", async () => {
    // Arrange
    const scene = await layout({
      v: 1,
      theme: "github",
      windows: [
        {
          panes: [
            {
              language: "text",
              code: "save(user);",
              marks: [{ line: 1, match: "save(user)", style: "wavy" }],
            },
          ],
        },
      ],
    });

    // Act
    const svg = toSvg(scene);

    // Assert
    expect(svg).toMatch(/<path [^>]*d="M[^"]+q[^"]+"[^>]*stroke="#ff7b72"/);
    expect(svg).toMatch(new RegExp(`fill="${scene.syntax.foreground}"[^>]*>save\\(user\\)</text>`));
  });

  test("should draw the wavy line in the color of the mark", async () => {
    // Arrange
    const scene = await layout({
      v: 1,
      windows: [
        {
          panes: [
            {
              language: "text",
              code: "save(user);",
              marks: [{ line: 1, match: "save", style: "wavy", color: "#d29922" }],
            },
          ],
        },
      ],
    });

    // Act
    const svg = toSvg(scene);

    // Assert
    expect(svg).toMatch(/<path [^>]*stroke="#d29922"/);
  });
});

describe("ansi", () => {
  test("should color terminal output with the terminal colors of the theme", async () => {
    // Arrange
    const scene = await layout({
      v: 1,
      theme: "github",
      windows: [
        {
          panes: [
            {
              language: "ansi",
              code: "\u001b[31merror\u001b[0m \u001b[1mbold\u001b[0m \u001b[41m bg \u001b[0m",
            },
          ],
        },
      ],
    });

    // Act
    const svg = toSvg(scene);

    // Assert
    expect(svg).toMatch(/fill="#ff7b72"[^>]*>error<\/text>/);
    expect(svg).toMatch(/font-weight="700"[^>]*>bold<\/text>/);
    expect(svg.includes("\u001b")).toBe(false);
    expect(svg).toMatch(/<rect [^>]*fill="#ff7b72"\/>/);
  });

  test("should end a color at a reset without a number, as git writes it", async () => {
    // Arrange
    const spec = {
      v: 1,
      theme: "github",
      windows: [{ panes: [{ language: "ansi", code: "\u001b[36m@@ -1 +1 @@\u001b[m context" }] }],
    };

    // Act
    const scene = await layout(spec);

    // Assert
    const [hunk, context] = scene.windows[0]!.panes[0]!.lines[0]!;
    expect(hunk!.color).toBe("#39c5cf");
    expect(context!.content).toBe(" context");
    expect(context!.color).toBe(scene.syntax.foreground);
  });

  test("should read code with escape codes as terminal output when the language is auto", async () => {
    // Arrange
    const spec = { v: 1, windows: [{ panes: [{ code: "\u001b[32mok\u001b[0m" }] }] };

    // Act
    const scene = await layout(spec);

    // Assert
    const pane = scene.windows[0]!.panes[0]!;
    expect(pane.language).toBe("ansi");
    expect(pane.lines[0]!.map((token) => token.content).join("")).toBe("ok");
  });

  test("should mark the visible text of terminal output", async () => {
    // Arrange
    const spec = {
      v: 1,
      windows: [
        {
          panes: [
            {
              language: "ansi",
              code: "\u001b[31m× rule\u001b[0m: message",
              marks: [{ line: 1, match: "rule: mess", style: "strong" as const }],
            },
          ],
        },
      ],
    };

    // Act
    const scene = await layout(spec);

    // Assert
    const bold = scene.windows[0]!.panes[0]!.lines[0]!.filter((token) => token.bold);
    expect(bold.map((token) => token.content).join("")).toBe("rule: mess");
  });
});

describe("solid title bar", () => {
  test("should fill the title bar and draw a line below it", async () => {
    // Arrange
    const spec = { v: 1, windows: [{ titleBar: "solid" as const, panes: [{ code: "x" }] }] };
    const plain = { v: 1, windows: [{ panes: [{ code: "x" }] }] };

    // Act
    const svg = toSvg(await layout(spec));
    const before = toSvg(await layout(plain));

    // Assert
    expect(svg).toMatch(/<rect [^>]*fill="rgba\(255, 255, 255, 0.04\)"\/>/);
    expect([...svg.matchAll(/<line /g)].length).toBe(1);
    expect([...before.matchAll(/<line /g)].length).toBe(0);
  });

  test("should give the title the same space above and below in the bar", async () => {
    // Arrange
    const spec = { v: 1, windows: [{ titleBar: "solid" as const, panes: [{ code: "x" }] }] };

    // Act
    const scene = await layout(spec);

    // Assert
    const { header, titleBar } = scene.windows[0]!;
    const above = titleBar!.title.y - header!.y;
    const below = header!.y + header!.height - (titleBar!.title.y + titleBar!.title.height);
    expect(below).toBe(above);
  });
});

describe("texts", () => {
  const spec = {
    v: 1,
    texts: [{ text: "Lambdas & <more>", font: "geist", weight: 700, opacity: 0.5 }],
    windows: [{ panes: [{ code: "x" }] }],
  };

  test("should draw a text in its font and weight", async () => {
    // Arrange
    const scene = await layout(spec);

    // Act
    const svg = toSvg(scene);

    // Assert
    const element = /<text [^>]*>Lambdas &#38; &#60;more&#62;<\/text>/.exec(svg)?.[0] ?? "";
    expect(element).toContain('font-family="ci-geist, Geist"');
    expect(element).toContain('font-weight="700"');
    expect(element).toContain('fill-opacity="0.5"');
  });

  test("should load the faces of the text fonts for the PNG", async () => {
    // Arrange
    const scene = await layout(spec);

    // Act
    const files = sceneFontFiles(scene);

    // Assert
    expect(files.includes("geist/geist-700.ttf")).toBe(true);
  });
});

describe("image layers and order", () => {
  const LOGO = `data:image/svg+xml;base64,${btoa('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="40" height="20" fill="#ff0000"/></svg>')}`;

  test("should draw an image layer with its size and opacity", async () => {
    // Arrange
    const scene = await layout({
      v: 1,
      images: [{ src: LOGO, x: 10, y: 12, height: 10, opacity: 0.5 }],
      windows: [{ panes: [{ code: "x" }] }],
    });

    // Act
    const svg = toSvg(scene);

    // Assert
    expect(svg).toContain(
      `<image x="10" y="12" width="20" height="10" opacity="0.5" preserveAspectRatio="none" href="${LOGO}"/>`,
    );
  });

  test("should draw a placeholder for an image without data", async () => {
    // Arrange
    const scene = await layout({
      v: 1,
      images: [
        { x: 10, y: 12, width: 40, height: 20 },
        { src: "https://example.com/logo.png", x: 60, y: 12, width: 40, height: 20 },
      ],
      windows: [{ panes: [{ code: "x" }] }],
    });

    // Act
    const svg = toSvg(scene);

    // Assert
    expect(svg).not.toContain("<image");
    expect(svg).toContain(
      `<rect x="10" y="12" width="40" height="20" rx="4" fill="#80808026" stroke="#808080" stroke-opacity="0.6" stroke-dasharray="4 3"/>`,
    );
    expect(svg).toContain(`<rect x="60" y="12" width="40" height="20" rx="4"`);
  });

  test("should draw a square placeholder for an image without data and without a size", async () => {
    // Arrange
    const scene = await layout({
      v: 1,
      images: [{ x: 0, y: 0, width: 30 }],
      windows: [{ panes: [{ code: "x" }] }],
    });

    // Assert
    expect(scene.images[0]).toMatchObject({ width: 30, height: 30 });
  });

  test("should draw a text with a lower z behind the windows", async () => {
    // Arrange
    const scene = await layout({
      v: 1,
      texts: [{ text: "Behind", z: -1 }],
      windows: [{ panes: [{ code: "x" }] }],
    });

    // Act
    const svg = toSvg(scene);

    // Assert
    expect(svg.indexOf(">Behind</text>") < svg.indexOf('clip-path="url(#window-0)"')).toBe(true);
  });

  test("should draw a popover in front of the later windows that do not overlap its window", async () => {
    // Arrange
    const scene = await layout({
      v: 1,
      windows: [
        { panes: [{ code: "x", annotations: [{ line: 1, code: "type X" }] }] },
        { panes: [{ code: "y" }] },
      ],
    });

    // Act
    const svg = toSvg(scene);

    // Assert
    const popover = svg.indexOf('filter="url(#popover-shadow)"');
    expect(popover > svg.indexOf('clip-path="url(#window-1)"')).toBe(true);
  });

  test("should draw a popover directly above its window, behind a later window that overlaps it", async () => {
    // Arrange
    const scene = await layout({
      v: 1,
      width: 800,
      height: 600,
      windows: [
        { x: 40, y: 40, panes: [{ code: "x", annotations: [{ line: 1, code: "type X" }] }] },
        { x: 60, y: 60, panes: [{ code: "y" }] },
      ],
    });

    // Act
    const svg = toSvg(scene);

    // Assert
    const popover = svg.indexOf('filter="url(#popover-shadow)"');
    expect(popover > svg.indexOf('clip-path="url(#window-0)"')).toBe(true);
    expect(popover < svg.indexOf('clip-path="url(#window-1)"')).toBe(true);
  });
});
