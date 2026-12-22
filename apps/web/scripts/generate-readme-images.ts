/**
 * Writes the example images of the README to docs/images: each image is a spec that the renderer
 * draws, and the theme grid puts one small image of each theme next to the others.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import {
  AMBIENT_BACKGROUNDS,
  BACKGROUNDS,
  initPng,
  layout,
  loadFont,
  loadSceneFonts,
  render,
  svgToPng,
  THEMES,
  toSvg,
  UI_FONT,
} from "@tin.so/core/node";

const OUT = new URL("../../../docs/images/", import.meta.url);
const SCHEMA = "https://tin.so/schema/v3.json";

await initPng(() =>
  readFile(createRequire(import.meta.url).resolve("@resvg/resvg-wasm/index_bg.wasm")),
);
await mkdir(OUT, { recursive: true });

// Places an SVG in the outer one, in place of its own size. Its ids get a prefix, because the
// images of the renderer use the same ids for their gradients and clip paths.
let nestedCount = 0;
function nested(source: string, x: number, y: number, width: number, height: number): string {
  const prefix = `n${nestedCount++}-`;
  const svg = source
    .replace(/ id="([^"]+)"/g, ` id="${prefix}$1"`)
    .replace(/url\(#([^)]+)\)/g, `url(#${prefix}$1)`)
    .replace(/href="#([^"]+)"/g, `href="#${prefix}$1"`);
  const [root] = svg.match(/<svg[^>]*>/)!;
  const placed = root
    .replace(/ (width|height)="[^"]*"/g, "")
    .replace("<svg", `<svg x="${x}" y="${y}" width="${width}" height="${height}"`);
  return svg.replace(root, placed);
}

const schema = `import { z } from "zod";

export const User = z.object({
  id: z.string(),
  name: z.string(),
  email: z.email(),
});`;
const route = `import { User } from "./schema";

export async function GET(req: Request) {
  const user = await db.users.find(req.id);
  return Response.json(User.parse(user));
}`;

const retry = `export async function retry<T>(run: () => Promise<T>, tries = 3) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      if (attempt === tries) throw error;
      await sleep(2 ** attempt * 100);
    }
  }
}`;
const svgFile = async (name: string) =>
  `data:image/svg+xml;base64,${(await readFile(new URL(`../public/${name}`, import.meta.url))).toString("base64")}`;
const wordmark = await svgFile("logo-dark.svg");
const icon = await svgFile("logo.svg");

const SPECS: Record<string, object> = {
  // Two files in one window, a popover with the type of a word, and a highlighted line
  hero: {
    layers: [
      {
        type: "window",
        tabs: true,
        titleBar: false,
        panes: [
          { title: "schema.ts", code: schema },
          {
            title: "route.ts",
            code: route,
            highlight: [4],
            marks: [{ line: 4, match: "user", style: "underline" }],
            annotations: [
              {
                line: 4,
                match: "user",
                code: "const user: {\n  id: string;\n  name: string;\n  email: string;\n}",
              },
            ],
          },
        ],
      },
    ],
  },
  // A title and a subtitle above the window, and a name below it, in other fonts, sizes and colors
  texts: {
    theme: "tokyo-night",
    background: { color: BACKGROUNDS.find((preset) => preset.id === "obsidian")!.css },
    layers: [
      { type: "window", controls: "color", panes: [{ title: "retry.ts", code: retry }] },
      { type: "text", text: "Retry with backoff", size: 44, weight: 700, margin: { bottom: 8 } },
      {
        type: "text",
        text: "Three tries, and the wait doubles each time",
        size: 22,
        weight: 400,
        color: "#a9b1d6",
      },
      {
        type: "text",
        text: "@zirkelc",
        position: "bottom-right",
        font: "code",
        size: 18,
        weight: 500,
        color: "#7aa2f7",
      },
    ],
  },
  // A large faded copy of the icon behind the window, and a logo above it
  images: {
    theme: "nord",
    background: { color: "linear-gradient(135deg, #0f172a 0%, #1e3a5f 100%)" },
    layers: [
      { type: "image", src: icon, width: 200, x: 300, y: 180, opacity: 0.25 },
      {
        type: "window",
        controls: "color",
        panes: [
          {
            title: "main.go",
            code: `package main\n\nimport "fmt"\n\nfunc main() {\n\tfmt.Println("Hello, tin.so")\n}`,
          },
        ],
      },
      { type: "image", src: wordmark, height: 40, position: "top-left" },
    ],
  },
  // Line highlights, text styles, text colors and highlighter fills
  marks: {
    theme: "vscode",
    lineNumbers: true,
    layers: [
      {
        type: "window",
        panes: [
          {
            title: "pricing.ts",
            code: `export const plans = {\n  free: { price: 0, seats: 1 },\n  pro: { price: 12, seats: 5 },\n  team: { price: 30, seats: 20 },\n};\n\n// var total = plans.pro.price * seats;\nconst total = plans.pro.price * seats;`,
            highlight: [3],
            marks: [
              { line: 3, match: "pro", style: "strong" },
              { line: 3, match: "12", style: "strong", color: "#fcd34d" },
              { line: 7, match: "var total = plans.pro.price * seats;", style: "strikethrough" },
              { line: 8, match: "const", background: "#22c55e40" },
              { line: 8, match: "seats", style: "underline", color: "#f472b6" },
            ],
          },
        ],
      },
    ],
  },
  // A popover in light mode, as the hover card of an editor
  popover: {
    theme: "github",
    mode: "light",
    layers: [
      {
        type: "window",
        panes: [
          {
            title: "fetch.ts",
            code: `const response = await fetch("https://api.github.com/repos/zirkelc/tin.so");\nconst repo = await response.json();\nconsole.log(repo.stargazers_count);`,
            marks: [{ line: 1, match: "fetch", style: "underline" }],
            annotations: [
              {
                line: 1,
                match: "fetch",
                code: "function fetch(\n  input: RequestInfo | URL,\n  init?: RequestInit,\n): Promise<Response>",
              },
            ],
          },
        ],
      },
    ],
  },
  // Four window styles side by side, for a small to-do app, on glows of the theme colors: a title bar
  // with a title, a title bar with a tab, only a tab, and no title bar
  windows: {
    theme: "dracula",
    background: { color: "ambient-theme" },
    direction: "row",
    layers: [
      {
        type: "window",
        title: "db/schema.sql",
        panes: [
          {
            title: "schema.sql",
            code: `CREATE TABLE todos (\n  id    SERIAL PRIMARY KEY,\n  title TEXT NOT NULL,\n  done  BOOLEAN DEFAULT false\n);`,
          },
        ],
      },
      {
        type: "window",
        title: "api",
        controls: "color",
        tabs: true,
        panes: [
          {
            title: "todos.ts",
            code: `app.get("/todos", async (c) => {\n  const todos = await db.todos.findMany();\n  return c.json(todos);\n});`,
          },
        ],
      },
      {
        type: "window",
        tabs: true,
        titleBar: false,
        panes: [
          {
            title: "TodoList.tsx",
            code: `export function TodoList({ todos }: Props) {\n  return (\n    <ul>\n      {todos.map((todo) => (\n        <li key={todo.id}>{todo.title}</li>\n      ))}\n    </ul>\n  );\n}`,
          },
        ],
      },
      {
        type: "window",
        titleBar: false,
        panes: [
          {
            title: "todo.css",
            code: `.todo {\n  display: flex;\n  gap: 8px;\n  color: #f8f8f2;\n}\n\n.todo.done {\n  opacity: 0.5;\n}`,
          },
        ],
      },
    ],
  },
  // One window with three languages, each pane with the icon of its language
  code: {
    theme: "one-dark",
    layers: [
      {
        type: "window",
        tabs: true,
        titleBar: false,
        split: "row",
        panes: [
          {
            title: "main.rs",
            code: `fn main() {\n    let names = ["tin", "so"];\n    for name in names {\n        println!("{name}");\n    }\n}`,
          },
          {
            title: "app.py",
            code: `from dataclasses import dataclass\n\n@dataclass\nclass User:\n    name: str\n    admin: bool = False`,
          },
          {
            title: "query.sql",
            code: `SELECT name, email\nFROM users\nWHERE admin\nORDER BY name;`,
          },
        ],
      },
    ],
  },
  // An image for a post on X, with a gradient background
  social: {
    theme: "catppuccin",
    aspectRatio: "16:9",
    background: { color: "linear-gradient(135deg, #1e1b4b 0%, #7c3aed 55%, #f472b6 100%)" },
    layers: [
      {
        type: "window",
        controls: "color",
        panes: [
          {
            title: "fib.py",
            code: `from functools import cache\n\n@cache\ndef fib(n: int) -> int:\n    return n if n < 2 else fib(n - 1) + fib(n - 2)\n\nprint(fib(100))  # 354224848179261915075`,
          },
        ],
      },
    ],
  },
};

for (const [name, spec] of Object.entries(SPECS)) {
  const png = await render({ $schema: SCHEMA, ...spec }, { scale: 2, metadata: false });
  await writeFile(new URL(`${name}.png`, OUT), png);
}

// The themes: one small image of each theme, with its name below, in rows of 4
const snippet = `function greet(name: string) {\n  // Say hello\n  return \`Hello, \${name}!\`;\n}`;
const COLUMNS = 4;
const CELL_WIDTH = 440;
const LABEL = 44;
const cells: Array<{ svg: string; width: number; height: number; name: string }> = [];
const fonts = new Map<string, Uint8Array>();
for (const theme of THEMES) {
  const scene = await layout({
    $schema: SCHEMA,
    theme: theme.id,
    padding: 32,
    layers: [{ type: "window", panes: [{ title: "greet.ts", code: snippet }] }],
  });
  for (const [file, buffer] of await loadSceneFonts(scene, loadFont)) fonts.set(file, buffer);
  cells.push({ svg: toSvg(scene), width: scene.width, height: scene.height, name: theme.name });
}
fonts.set("inter/inter-500.ttf", await loadFont("inter/inter-500.ttf"));
const cellHeight = Math.max(...cells.map((cell) => (cell.height * CELL_WIDTH) / cell.width));
const GAP = 24;
const rows = Math.ceil(cells.length / COLUMNS);
const gridWidth = COLUMNS * CELL_WIDTH + (COLUMNS - 1) * GAP;
const gridHeight = rows * (cellHeight + LABEL) + (rows - 1) * GAP;

const grid = cells
  .map((cell, index) => {
    const x = (index % COLUMNS) * (CELL_WIDTH + GAP);
    const y = Math.floor(index / COLUMNS) * (cellHeight + LABEL + GAP);
    const height = (cell.height * CELL_WIDTH) / cell.width;
    return `${nested(cell.svg, x, y, CELL_WIDTH, height)}
<text x="${x + CELL_WIDTH / 2}" y="${y + height + 30}" text-anchor="middle" font-family="${UI_FONT.name}" font-size="20" font-weight="500" fill="#8b949e">${cell.name}</text>`;
  })
  .join("\n");
const themes = `<svg xmlns="http://www.w3.org/2000/svg" width="${gridWidth}" height="${gridHeight}" viewBox="0 0 ${gridWidth} ${gridHeight}">${grid}</svg>`;
await writeFile(new URL("themes.png", OUT), await svgToPng(themes, fonts.values(), { scale: 1 }));

// The backgrounds in groups, each with its name above it: the presets of each kind, in the order of
// the tabs of the editor, then the ambient backgrounds. A preset tile shows only the background, so
// its image has no window. An ambient background gets its colors from the code and the theme, so
// its tile shows a window with code. A thin border shows the light tiles on a light page.
const TILE_GAP = 8;
const PER_ROW = 16;
const TILE = 96;
const TILE_RATIO = 0.625;
const TILES_WIDTH = PER_ROW * TILE + (PER_ROW - 1) * TILE_GAP;
const GROUP_LABEL = 40;
const GROUP_GAP = 32;
const ambientSnippet = `export function greet(name: string) {\n  // Say hello\n  return \`Hello, \${name}!\`;\n}`;
const PRESET_GROUPS = [
  { name: "Gradient", kind: "gradient" },
  { name: "Mesh", kind: "mesh" },
  { name: "Solid", kind: "color" },
];
const GROUPS: Array<{ name: string; tiles: Array<{ spec: object }>; perRow: number }> = [
  ...PRESET_GROUPS.map(({ name, kind }) => ({
    name,
    perRow: PER_ROW,
    tiles: BACKGROUNDS.filter((preset) => preset.kind === kind).map((preset) => ({
      spec: { background: { color: preset.css }, width: 160, height: 100, padding: 0, layers: [] },
    })),
  })),
  {
    name: "Ambient",
    perRow: AMBIENT_BACKGROUNDS.length,
    tiles: AMBIENT_BACKGROUNDS.map((background) => ({
      spec: {
        theme: "dracula",
        background: { color: background },
        width: 480,
        height: 300,
        layers: [{ type: "window", panes: [{ title: "greet.ts", code: ambientSnippet }] }],
      },
    })),
  },
];
const parts: Array<string> = [];
let groupY = 0;
for (const [groupIndex, group] of GROUPS.entries()) {
  const width = (TILES_WIDTH - (group.perRow - 1) * TILE_GAP) / group.perRow;
  const height = width * TILE_RATIO;
  parts.push(
    `<text x="0" y="${groupY + 26}" font-family="${UI_FONT.name}" font-size="22" font-weight="500" fill="#8b949e">${group.name}</text>`,
  );
  const top = groupY + GROUP_LABEL;
  for (const [index, tile] of group.tiles.entries()) {
    const scene = await layout({ $schema: SCHEMA, ...tile.spec });
    for (const [file, buffer] of await loadSceneFonts(scene, loadFont)) fonts.set(file, buffer);
    const x = (index % group.perRow) * (width + TILE_GAP);
    const y = top + Math.floor(index / group.perRow) * (height + TILE_GAP);
    const id = `tile-${groupIndex}-${index}`;
    const svg = toSvg(scene);
    parts.push(
      `<clipPath id="${id}"><rect x="${x}" y="${y}" width="${width}" height="${height}" rx="8"/></clipPath><g clip-path="url(#${id})">${nested(svg, x, y, width, height)}</g><rect x="${x + 0.5}" y="${y + 0.5}" width="${width - 1}" height="${height - 1}" rx="7.5" fill="none" stroke="#8b949e" stroke-opacity="0.3"/>`,
    );
  }
  const rows = Math.ceil(group.tiles.length / group.perRow);
  groupY = top + rows * height + (rows - 1) * TILE_GAP + GROUP_GAP;
}
const tilesHeight = groupY - GROUP_GAP;
const backgrounds = `<svg xmlns="http://www.w3.org/2000/svg" width="${TILES_WIDTH}" height="${tilesHeight}" viewBox="0 0 ${TILES_WIDTH} ${tilesHeight}">${parts.join("")}</svg>`;
await writeFile(
  new URL("backgrounds.png", OUT),
  await svgToPng(backgrounds, fonts.values(), { scale: 1 }),
);

console.log(`Wrote ${Object.keys(SPECS).length + 2} images to docs/images`);
