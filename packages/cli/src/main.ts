import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  AMBIENT_BACKGROUNDS,
  AMBIENT_ENABLED,
  applyPreset,
  checkPreset,
  CODE_FONT_IDS,
  CODE_FONTS,
  createLink,
  IMAGE_TYPES,
  isImageUrl,
  loadImageUrls,
  DEFAULT_APP_URL,
  DEFAULT_THEME,
  isAmbientBackground,
  isCssBackground,
  isSpecSchemaUrl,
  LANGUAGE_IDS,
  layout,
  migrateSpec,
  pickPreset,
  type Preset,
  PRESET_GROUPS,
  type PresetGroup,
  presetGroups,
  readImageSpec,
  renderScene,
  type Scene,
  SPEC_SCHEMA_URL,
  SpecError,
  type SpecInput,
  presetJsonSchema,
  specJsonSchema,
  THEME_IDS,
  THEMES,
} from "@tin.so/core/node";
import {
  type ArgsDef,
  type CommandDef,
  defineCommand,
  type ParsedArgs,
  renderUsage,
  runCommand,
} from "citty";
import {
  checkOptions,
  closest,
  defineArgs,
  didYouMean,
  stripAnsi,
  UsageError,
  wantsHelp,
} from "./args.ts";
import packageJson from "../package.json" with { type: "json" };
import { BrowserError, openUrl } from "./browser.ts";
import { ClipboardError, copyImage, copyText } from "./clipboard.ts";

export { UsageError } from "./args.ts";

export type Io = {
  cwd: string;
  env: Record<string, string | undefined>;
  // The operating system, as in process.platform. It selects the clipboard and browser tools.
  platform: string;
  // False when the output is not a terminal. Help and errors then contain no color codes.
  color: boolean;
  // True when stdin is a terminal. Without input arguments, tin reads stdin only when it is not.
  stdinIsTTY: boolean;
  readStdin: () => Promise<string>;
  stdout: (text: string) => void;
  stderr: (text: string) => void;
};

// The points of the image edge for a heading and an image
const PLACES = [
  "top-left",
  "top-center",
  "top-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
] as const;

const CODE_ARGS = defineArgs({
  code: {
    type: "string",
    valueHint: "text | -",
    description: 'Plain code as text, or "-" for code from stdin. It is never read as a spec.',
  },
  title: {
    type: "string",
    valueHint: "name",
    description:
      "File name of the code from stdin or --code, also sets the language from its extension",
  },
  language: {
    type: "string",
    alias: "l",
    valueHint: "id",
    description:
      "Language of the code from stdin or --code (default: from --title, json for JSON, else plain text)",
  },
  spec: {
    type: "boolean",
    description: 'Read the input as a spec, also without "$schema" (default: detect)',
    negativeDescription: "Read the input as plain code, never as a spec",
  },
});

const OUTPUT_ARGS = defineArgs({
  output: {
    type: "string",
    alias: "o",
    valueHint: "path",
    description: "Output file (default: name of the input + .png)",
  },
  format: {
    type: "enum",
    alias: "f",
    options: ["png", "svg"],
    description: "Image format (default: from the output extension, else png)",
  },
  scale: {
    type: "string",
    alias: "s",
    valueHint: "n",
    description: "Pixel ratio of a PNG (default: 2)",
  },
  copy: {
    type: "boolean",
    alias: "c",
    description:
      "Copy the PNG to the clipboard. Writes no file unless -o is given. Uses osascript (macOS), wl-copy or xclip (Linux), PowerShell (Windows).",
  },
  metadata: {
    type: "boolean",
    description: "Write the spec and an editor link into the image file (default)",
    negativeDescription: "Do not write the spec and an editor link into the image file",
  },
  json: { type: "boolean", description: "Print the result as JSON" },
});

const LINK_OUTPUT_ARGS = defineArgs({
  copy: {
    type: "boolean",
    alias: "c",
    description:
      "Copy the link to the clipboard. Uses pbcopy (macOS), wl-copy or xclip (Linux), clip or PowerShell (Windows).",
  },
  open: {
    type: "boolean",
    description:
      "Open the link in the default browser. Uses open (macOS), xdg-open (Linux), start (Windows).",
  },
  json: { type: "boolean", description: "Print the result as JSON: { link, copied, opened }" },
});
// Image options also override the fields of a spec
const IMAGE_ARGS = defineArgs({
  theme: {
    type: "string",
    alias: "t",
    valueHint: "id",
    description: `Theme (default: ${DEFAULT_THEME}). Run tin themes for the list.`,
  },
  mode: {
    type: "enum",
    alias: "m",
    options: ["dark", "light"],
    description: "Color mode (default: dark)",
  },
  font: {
    type: "string",
    valueHint: "id",
    description:
      "Code font (default: the theme font, else JetBrains Mono). Run tin fonts for the list.",
  },
  padding: {
    type: "string",
    valueHint: "px",
    description: "Space around the windows (default: 64)",
  },
  background: {
    type: "string",
    valueHint: "css",
    description:
      'Background: "theme" (default), "transparent", a hex color, "#from,#to" for a gradient, a CSS gradient such as "linear-gradient(135deg, #2e1065, #a78bfa)", or an ambient background from the colors of the image: ambient-theme, ambient-code, ambient-blur, ambient-halo, ambient-spotlight, ambient-stage',
    negativeDescription: "Transparent background",
  },
  "background-opacity": {
    type: "string",
    valueHint: "0-1",
    description: "Opacity of the background, from 0 (transparent) to 1 (default)",
  },
  "line-numbers": { type: "boolean", description: "Show line numbers" },
  direction: {
    type: "enum",
    options: ["column", "row"],
    description: "Stack the windows below each other or side by side (default: column)",
  },
  "aspect-ratio": {
    type: "string",
    valueHint: "w:h",
    description: "Aspect ratio of the image, such as 16:9 for an X post",
  },
  heading: {
    type: "string",
    valueHint: "text",
    description:
      "A heading at a point of the image edge (default: top-center). In a spec, it is a new text before the texts of the spec",
  },
  "heading-position": {
    type: "enum",
    options: [...PLACES],
    description:
      "Put the heading at a point of the image edge, such as bottom-right for a handle (default: top-center). The windows stay out of its margin",
  },
  "heading-margin": {
    type: "string",
    valueHint: "px",
    description:
      "Space around the heading (default: 24): to the image edges, and to the windows, which move or make the image larger only when they would be inside it",
  },
  image: {
    type: "string",
    valueHint: "path",
    description:
      "An SVG, PNG or JPEG file at a point of the image edge (default: top-center), after the images of a spec. The path is relative to the current directory",
  },
  "image-position": {
    type: "enum",
    options: [...PLACES],
    description:
      "Put the image at a point of the image edge, such as bottom-right for a logo (default: top-center). The windows stay out of its margin. A heading at the same corner stands next to it",
  },
  "image-margin": {
    type: "string",
    valueHint: "px",
    description:
      "Space around the image (default: 24): to the image edges, and to the windows, which move or make the image larger only when they would be inside it",
  },
  "image-width": {
    type: "string",
    valueHint: "px",
    description:
      "Width of the image. Without --image-height, the height follows the aspect ratio of the image",
  },
  "image-height": {
    type: "string",
    valueHint: "px",
    description:
      "Height of the image. Without --image-width, the width follows the aspect ratio of the image",
  },
});

// Window options apply to code files and --code. A spec sets them per window.
const WINDOW_ARGS = defineArgs({
  tabs: { type: "boolean", description: "Show a tab with icon and file name above each pane" },
  "title-bar": {
    type: "boolean",
    description: "Show the title bar with the window controls (default)",
    negativeDescription: "Hide the title bar with the window controls",
  },
  frame: {
    type: "boolean",
    description: "Put the code in a window (default)",
    negativeDescription:
      "No window: the code goes directly on the background, for a theme that allows it, such as vercel. The editor themes always show the window",
  },
  controls: {
    type: "enum",
    options: ["gray", "color"],
    description: "Colors of the window controls (default: gray)",
  },
  "window-background": {
    type: "string",
    valueHint: "color",
    description:
      'Color of the windows, as a hex color such as "#1e1e2e" (default: the color of the theme)',
  },
  split: {
    type: "enum",
    options: ["row", "column"],
    description: "Put the panes side by side or below each other (default: row)",
  },
  windows: {
    type: "boolean",
    description: "Put each file in its own window, not in one split window",
  },
});

const PRESET_ARG = defineArgs({
  preset: {
    type: "string",
    valueHint: "name",
    description:
      "Apply a saved preset before the other options (default: the default preset). Run tin preset list for the list.",
    negativeDescription: "Use no preset, also not the default preset",
  },
});

const INPUT_ARG = defineArgs({
  input: {
    type: "positional",
    required: false,
    valueHint: "file... | -",
    description:
      'Code files (one pane per file), a spec file, an image that tin made, or "-" for stdin. Without input, tin reads stdin. A file with the name of a command needs a path, such as ./themes.',
  },
});

const SOURCE_ARGS = { ...INPUT_ARG, ...CODE_ARGS, ...IMAGE_ARGS, ...WINDOW_ARGS, ...PRESET_ARG };
const RENDER_ARGS = { ...SOURCE_ARGS, ...OUTPUT_ARGS };
const LINK_ARGS = { ...SOURCE_ARGS, ...LINK_OUTPUT_ARGS };

type SourceValues = Partial<ParsedArgs<typeof SOURCE_ARGS>>;
type RenderValues = Partial<ParsedArgs<typeof RENDER_ARGS>>;
type LinkValues = Partial<ParsedArgs<typeof LINK_ARGS>>;

const SCHEMA_ARGS = defineArgs({
  preset: {
    type: "boolean",
    description: "Print the JSON Schema of a preset (preset.json) in place of the spec",
  },
});

const PRESET_COMMAND_ARGS = defineArgs({
  action: {
    type: "positional",
    required: false,
    valueHint: "save | list | show | default | remove",
    description: "What to do with the presets",
  },
  name: { type: "positional", required: false, valueHint: "name", description: "The preset name" },
  input: {
    type: "positional",
    required: false,
    valueHint: "file",
    description:
      'For save: a spec file, an image that tin made, or "-" for a spec on stdin, with the settings of the preset. Without it, the options give the settings.',
  },
  spec: CODE_ARGS.spec,
  ...IMAGE_ARGS,
  ...WINDOW_ARGS,
  only: {
    type: "string",
    valueHint: "groups",
    description: `For save: keep only these groups, separated by commas: ${PRESET_GROUPS.join(", ")}`,
  },
  clear: { type: "boolean", description: "For default: use no default preset" },
});

type PresetValues = Partial<ParsedArgs<typeof PRESET_COMMAND_ARGS>> & SourceValues;

const EXAMPLE_SPEC = JSON.stringify({
  $schema: SPEC_SCHEMA_URL,
  layers: [{ type: "window", panes: [{ title: "a.py", code: "print(1)" }] }],
});

const EXAMPLES = `Examples:
  tin main.ts
  tin main.ts plans.toml --tabs --no-title-bar -o plans.png
  tin worker.ts main.ts --windows --theme tokyo-night
  pbpaste | tin --title main.ts --copy
  cat query.sql | tin --language sql -o query.png
  tin --code 'x = 1' --language python
  echo '${EXAMPLE_SPEC}' | tin -o a.png
  tin auth.png --mode light -o auth-light.png
  tin link main.ts --open
`;

const LINK_EXAMPLES = `Examples:
  tin link main.ts plans.toml --tabs
  tin link main.ts --open
  pbpaste | tin link --title main.ts --copy
`;

const DETECTION_NOTE = `Input:
  Text on stdin is a spec only when it is a JSON object whose "$schema" is the URL of the
  spec schema ("$id" in tin schema: ${SPEC_SCHEMA_URL}).
  Other text, also other JSON, is plain code. The same rule applies to a .json file. A
  PNG or SVG that tin made gives its spec, and the options change it. --spec and
  --no-spec skip the detection. tin changes a spec of an older version into the latest
  version for the link and the image.
`;

const APP_URL_NOTE = `Set TIN_APP_URL to change the web editor of the links (default: ${DEFAULT_APP_URL}).\n`;

const NO_INPUT =
  "No input. Give code files, pipe code or a spec to stdin, or use --code.\nRun tin --help for the options.";

function appUrl(io: Io): string {
  return io.env.TIN_APP_URL ?? DEFAULT_APP_URL;
}

function toNumber(value: string | undefined, name: string): number | undefined {
  if (value === undefined) return undefined;
  const number = Number(value);
  if (!Number.isFinite(number))
    throw new UsageError(`--${name} must be a number, received "${value}"`);
  return number;
}

function checkChoice(
  value: string | undefined,
  choices: Array<string>,
  name: string,
  list: string,
) {
  if (value === undefined || choices.includes(value)) return;
  throw new UsageError(
    `Unknown ${name} "${value}"${didYouMean(value, choices)}\nRun tin ${list} for the list.`,
  );
}

const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/**
 * The background of a spec of the latest version with the background options. "theme" removes the
 * color of the background, so that the image gets the background of the theme. A transparent image
 * has the opacity 0. Options that are not given leave the background as it is.
 */
function withBackground(
  background: Record<string, unknown> | undefined,
  values: SourceValues,
): Record<string, unknown> | undefined {
  // --no-background gives false
  const value = values.background as string | boolean | undefined;
  const opacity = toNumber(values["background-opacity"], "background-opacity");
  const transparent = value === false || value === "transparent";
  const color = backgroundColor(value);
  if (color === undefined && opacity === undefined && !transparent) return background;
  const { color: current, ...rest } = background ?? {};
  const changed = {
    ...rest,
    ...(color === undefined ? current !== undefined && { color: current } : color && { color }),
    ...((opacity !== undefined || transparent) && { opacity: opacity ?? 0 }),
  };
  return Object.keys(changed).length > 0 ? changed : undefined;
}

// The background color of the option: null for the background of the theme, undefined without one
function backgroundColor(value: string | boolean | undefined): string | null | undefined {
  if (value === undefined || typeof value === "boolean" || value === "transparent")
    return undefined;
  if (value === "theme") return null;
  if (isCssBackground(value) || (AMBIENT_ENABLED && isAmbientBackground(value))) return value;
  const colors = value.split(",").map((color) => color.trim());
  if (colors.length === 2 && colors.every((color) => HEX.test(color)))
    return `linear-gradient(140deg, ${colors[0]}, ${colors[1]})`;
  throw new UsageError(
    `Unknown background "${value}". Use theme, transparent, a hex color such as #1e1e2e, #from,#to for a gradient, a CSS gradient such as "linear-gradient(135deg, #2e1065, #a78bfa)", or an ambient background: ${AMBIENT_BACKGROUNDS.join(", ")}.`,
  );
}

/**
 * Top-level spec fields from the options. Options that are not given leave the spec as it is. A
 * field with the value null removes the field of the spec.
 */
function specOverrides(values: SourceValues): Record<string, unknown> {
  checkChoice(values.theme, THEME_IDS, "theme", "themes");
  checkChoice(values.font, CODE_FONT_IDS, "font", "fonts");
  const overrides: Record<string, unknown> = {
    theme: values.theme,
    mode: values.mode,
    font: values.font,
    padding: toNumber(values.padding, "padding"),
    direction: values.direction,
    aspectRatio: values["aspect-ratio"],
    lineNumbers: values["line-numbers"],
  };
  return Object.fromEntries(Object.entries(overrides).filter(([, value]) => value !== undefined));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The parsed JSON of the text, or undefined when the text is not JSON */
function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * JSON is a spec only with the "$schema" of a tin spec. JSON that has a layers list, or the windows
 * list of version 1, is probably a spec without it, so tin says how to render it as a spec.
 */
function hintMissingSchema(json: unknown, source: string, io: Io): void {
  if (!isRecord(json) || !(Array.isArray(json.layers) || Array.isArray(json.windows))) return;
  io.stderr(
    `The JSON of ${source} has "layers" or "windows" but not the "$schema" of a tin spec, so tin renders it as code.\nTo render it as a spec, add "$schema": "${SPEC_SCHEMA_URL}" or use --spec.\n`,
  );
}

function hasSpecSchema(json: unknown, io: Io): boolean {
  return isRecord(json) && isSpecSchemaUrl(json.$schema, appUrl(io));
}

/** Parses the text of an input that --spec marks as a spec */
function parseSpecText(text: string, source: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new UsageError(
      `--spec needs a JSON spec, but ${source} is not valid JSON: ${(error as Error).message}`,
    );
  }
}

async function readStdin(io: Io): Promise<string> {
  const text = await io.readStdin();
  if (text.trim() === "") throw new UsageError(`Stdin is empty. ${NO_INPUT}`);
  // Command output often starts with empty lines, which give extra space below the title bar
  return text.replace(/^(?:[ \t]*\r?\n)+/, "");
}

/** The window fields from the options. Options that are not given are not in it. */
function windowOptions(values: SourceValues): Record<string, unknown> {
  const window: Record<string, unknown> = {
    tabs: values.tabs,
    titleBar: values["title-bar"],
    frame: values.frame,
    controls: values.controls,
    background: values["window-background"],
    split: values.split,
  };
  return Object.fromEntries(Object.entries(window).filter(([, value]) => value !== undefined));
}

function windowFromOptions(values: SourceValues, panes: Array<unknown>): Record<string, unknown> {
  return { type: "window", ...windowOptions(values), panes };
}

/** A spec, the name of its output file, and the directory that its image paths start from */
/**
 * A spec and where it comes from. `dir` is the folder that its image paths are relative to.
 * `embedded` is true for a spec from the metadata of an image, which can come from another person
 * and so must not read local files.
 */
type Source = { spec: unknown; name: string; dir?: string; embedded?: boolean };

// The media types of the image files that an image layer can show
const IMAGE_FILE_TYPES: Record<string, string> = {
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
};

/** A data URL from an image path, or the value as it is when it is not a path */
async function imageSource(value: unknown, dir: string | null, path: string): Promise<unknown> {
  if (typeof value !== "string" || value.startsWith("data:") || isImageUrl(value)) return value;
  if (dir === null)
    throw new UsageError(
      `${path}: ${value} is a file path in the spec of an image. A spec from an image reads no files. Give the image as a data URL.`,
    );
  const type = IMAGE_FILE_TYPES[extname(value).toLowerCase()];
  if (!type)
    throw new UsageError(
      `${path}: ${value} is not an SVG, PNG or JPEG file. Use a .svg, .png, .jpg or .jpeg file.`,
    );
  let bytes: Buffer;
  try {
    bytes = await readFile(resolve(dir, value));
  } catch {
    throw new UsageError(`${path}: cannot read the image file ${resolve(dir, value)}`);
  }
  return `data:${type};base64,${bytes.toString("base64")}`;
}

/** The data URL of an image on the web. The CLI is no browser, so every server can give it. */
async function fetchImage(url: string): Promise<string> {
  let response: Response;
  try {
    response = await fetch(url);
  } catch (error) {
    throw new UsageError(`Cannot load the image ${url}: ${(error as Error).message}`);
  }
  if (!response.ok) throw new UsageError(`Cannot load the image ${url} (HTTP ${response.status})`);
  const type = (response.headers.get("content-type") ?? "").split(";")[0]!.trim();
  if (!(IMAGE_TYPES as ReadonlyArray<string>).includes(type))
    throw new UsageError(
      `The image ${url} is not an SVG, PNG or JPEG image (${type || "no content type"}).`,
    );
  const bytes = Buffer.from(await response.arrayBuffer());
  return `data:${type};base64,${bytes.toString("base64")}`;
}

/**
 * Applies a change to the image layers of a spec: the layers of type image of version 2, or the
 * images of version 1. Each change gets the path of its layer in the spec.
 */
async function mapImageLayers(
  spec: unknown,
  change: (image: Record<string, unknown>, path: string) => Promise<Record<string, unknown>>,
): Promise<unknown> {
  if (!isRecord(spec)) return spec;
  const list = Array.isArray(spec.layers) ? "layers" : "images";
  const layers = spec[list];
  if (!Array.isArray(layers)) return spec;
  const isImage = (layer: unknown): layer is Record<string, unknown> =>
    isRecord(layer) && (list === "images" || layer.type === "image");
  return {
    ...spec,
    [list]: await Promise.all(
      layers.map((layer, index) => (isImage(layer) ? change(layer, `${list}.${index}`) : layer)),
    ),
  };
}

/**
 * The spec with the image paths of its image layers and of its background picture as data URLs.
 * The background picture is the image of the background, or backgroundImage before version 3.
 */
async function withImageFiles(spec: unknown, dir: string | null): Promise<unknown> {
  const layers = await mapImageLayers(spec, async (image, path) => ({
    ...image,
    src: await imageSource(image.src, dir, `${path}.src`),
  }));
  if (!isRecord(layers)) return layers;
  const { background } = layers;
  if (isRecord(background) && background.image !== undefined)
    return {
      ...layers,
      background: {
        ...background,
        image: await imageSource(background.image, dir, "background.image"),
      },
    };
  if (layers.backgroundImage === undefined) return layers;
  return {
    ...layers,
    backgroundImage: await imageSource(layers.backgroundImage, dir, "backgroundImage"),
  };
}

/**
 * Code without its trailing empty lines and spaces. The renderer leaves them out, but the web
 * editor keeps them so that the user can type there, so a link with them opens a larger image.
 */
function withoutTrailingLines(code: string): string {
  return code.replace(/\s+$/, "");
}

async function specFromFiles(files: Array<string>, values: SourceValues, io: Io): Promise<Source> {
  // A PNG is never code, and only one input can give the spec of the image
  const png = files.find((file) => extname(file).toLowerCase() === ".png");
  if (png)
    throw new UsageError(
      `${png} is an image. To render an image that tin made again, give it as the only input.`,
    );
  const panes = await Promise.all(
    files.map(async (file) => ({
      title: basename(file),
      code: withoutTrailingLines(await readFile(resolve(io.cwd, file), "utf8")),
    })),
  );
  const spec = {
    layers: values.windows
      ? panes.map((pane) => windowFromOptions(values, [pane]))
      : [windowFromOptions(values, panes)],
  };
  return { spec, name: basename(files[0]!, extname(files[0]!)) };
}

/**
 * A spec with one window and one pane for plain code. Code that is a JSON object or array gets
 * the language json when no title or language is given.
 */
function specFromCode(code: string, values: SourceValues): Source {
  const parsed =
    values.title === undefined && values.language === undefined ? parseJson(code) : undefined;
  const isJson = typeof parsed === "object" && parsed !== null;
  const language = values.language ?? (isJson ? "json" : undefined);
  const pane = {
    ...(values.title !== undefined && { title: values.title }),
    ...(language !== undefined && { language }),
    code: withoutTrailingLines(code),
  };
  const name = values.title ? basename(values.title, extname(values.title)) : "tin";
  return { spec: { layers: [windowFromOptions(values, [pane])] }, name };
}

/** Reads stdin as a spec or as plain code, from the options or from the "$schema" of the JSON */
async function specFromStdin(values: SourceValues, io: Io): Promise<Source> {
  const text = await readStdin(io);
  if (values.spec === true) return { spec: parseSpecText(text, "stdin"), name: "tin" };
  const codeOptions = values.title !== undefined || values.language !== undefined;
  if (values.spec === false || codeOptions) return specFromCode(text, values);
  const json = parseJson(text);
  if (hasSpecSchema(json, io)) return { spec: json, name: "tin" };
  hintMissingSchema(json, "stdin", io);
  return specFromCode(text, values);
}

/**
 * Reads the spec that tin wrote into a PNG or an SVG. A PNG without a spec is an error, but an SVG
 * without a spec is code, such as a logo.
 */
async function specFromImage(file: string, name: string, io: Io): Promise<Source | null> {
  const spec = await readImageSpec(await readFile(resolve(io.cwd, file)));
  if (spec !== undefined) return { spec, name, embedded: true };
  if (extname(file).toLowerCase() === ".svg") return null;
  throw new UsageError(
    `${file} has no tin spec. tin renders only a PNG that it made with metadata again.`,
  );
}

/**
 * Reads one file as a spec when --spec says so, when it is JSON that looks like a spec, or when it
 * is an image with a spec
 */
async function specFromFile(file: string, values: SourceValues, io: Io): Promise<Source | null> {
  if (values.spec === false) return null;
  const name = basename(file, extname(file));
  if ([".png", ".svg"].includes(extname(file).toLowerCase())) return specFromImage(file, name, io);
  if (values.spec === undefined && extname(file) !== ".json") return null;
  const text = await readFile(resolve(io.cwd, file), "utf8");
  if (values.spec === true)
    return { spec: parseSpecText(text, file), name, dir: dirname(resolve(io.cwd, file)) };
  const json = parseJson(text);
  if (hasSpecSchema(json, io)) return { spec: json, name, dir: dirname(resolve(io.cwd, file)) };
  hintMissingSchema(json, file, io);
  return null;
}

async function readSource(values: SourceValues, io: Io): Promise<Source> {
  const positionals = values._ ?? [];
  const codeOptions = values.title !== undefined || values.language !== undefined;
  if (values.spec === true && values.code !== undefined)
    throw new UsageError("--spec cannot be used with --code, which gives plain code");
  if (values.spec === true && codeOptions)
    throw new UsageError("--title and --language are for plain code, not for a spec");

  if (values.code !== undefined) {
    if (positionals.length > 0)
      throw new UsageError(
        `--code cannot be used with input files or a spec, received "${positionals.join(" ")}"`,
      );
    return specFromCode(values.code === "-" ? await readStdin(io) : values.code, values);
  }

  if (positionals.length === 0 || (positionals.length === 1 && positionals[0] === "-")) {
    if (positionals.length === 0 && io.stdinIsTTY) throw new UsageError(NO_INPUT);
    return specFromStdin(values, io);
  }
  if (positionals.includes("-"))
    throw new UsageError('"-" reads stdin and cannot be used together with input files');
  if (codeOptions)
    throw new UsageError(
      "--title and --language are for code from stdin or --code. A file gets them from its name.",
    );
  if (positionals.length === 1) {
    const spec = await specFromFile(positionals[0]!, values, io);
    if (spec) return spec;
  } else if (values.spec === true) {
    throw new UsageError(`--spec takes one input, received ${positionals.length} files`);
  }
  return specFromFiles(positionals, values, io);
}

type Place = (typeof PLACES)[number];

// The fields that place a new layer, without the fields that have their default value
function layerAt({ place, margin }: { place?: Place; margin?: number }): {
  position?: Place;
  margin?: number;
} {
  return {
    ...(place !== undefined && place !== "top-center" && { position: place }),
    ...(margin !== undefined && { margin }),
  };
}

// The index of the first layer of a type, or the end of the list without such a layer
function firstOf(layers: Array<unknown>, type: string): number {
  const index = layers.findIndex((layer) => isRecord(layer) && layer.type === type);
  return index === -1 ? layers.length : index;
}

// The layers with a new layer at an index
function insertAt(layers: Array<unknown>, index: number, layer: unknown): Array<unknown> {
  return [...layers.slice(0, index), layer, ...layers.slice(index)];
}

/**
 * The layers of a spec with the heading as a new text before the texts of the spec, so that it is
 * the first text of its stack. The texts of the spec stay.
 */
function withHeading({
  layers,
  heading,
  place,
  margin,
}: {
  layers: Array<unknown>;
  heading: string;
  place?: Place;
  margin?: number;
}): Array<unknown> {
  return insertAt(layers, firstOf(layers, "text"), {
    type: "text",
    text: heading,
    ...layerAt({ place, margin }),
  });
}

/**
 * The layers of a spec with a new image after the images of the spec, or before its texts without
 * an image. The image is then the last image of its stack, before the texts.
 */
function withImage(layers: Array<unknown>, image: Record<string, unknown>): Array<unknown> {
  const last = layers.findLastIndex((layer) => isRecord(layer) && layer.type === "image");
  const index = last === -1 ? firstOf(layers, "text") : last + 1;
  return insertAt(layers, index, { type: "image", ...image });
}

/** The spec with the image settings of the options. A null option removes the setting. */
function withOverrides(
  spec: Record<string, unknown>,
  values: SourceValues,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries({ ...spec, ...specOverrides(values) }).filter(([, value]) => value !== null),
  );
}

/** A spec of the latest version with the background options */
function withBackgroundOptions(
  spec: Record<string, unknown>,
  values: SourceValues,
): Record<string, unknown> {
  const background = withBackground(
    isRecord(spec.background) ? spec.background : undefined,
    values,
  );
  const { background: _background, ...rest } = spec;
  return background === undefined ? rest : { ...rest, background };
}

async function buildSpec(values: SourceValues, io: Io) {
  const source = await readSource(values, io);
  const { name } = source;
  const spec = await withImageFiles(source.spec, source.embedded ? null : (source.dir ?? io.cwd));
  for (const option of ["heading-position", "heading-margin"] as const)
    if (values[option] !== undefined && values.heading === undefined)
      throw new UsageError(`--${option} needs --heading, the text of the heading`);
  for (const option of ["image-position", "image-margin", "image-width", "image-height"] as const)
    if (values[option] !== undefined && values.image === undefined)
      throw new UsageError(`--${option} needs --image, the path of the image file`);
  // The options replace the image settings before the check, so that an option fixes an invalid
  // value of the spec. A null option removes the setting. Then a spec of an older version changes
  // into the latest version, so the link and the image get it.
  const overridden = withOverrides(spec as Record<string, unknown>, values);
  let merged = withBackgroundOptions(migrateSpec(overridden) as Record<string, unknown>, values);
  // The preset comes after the spec, and the options come after the preset
  const selected = await selectedPreset(values, io);
  if (selected) {
    const { name: presetName, preset } = selected;
    const applied = applyPreset({ spec: merged as SpecInput, preset, name: presetName });
    const window = windowOptions(values);
    merged = withBackgroundOptions(
      withOverrides(
        {
          ...applied,
          layers: applied.layers.map((layer) =>
            layer.type === "window" ? { ...layer, ...window } : layer,
          ),
        },
        values,
      ),
      values,
    );
  }
  const layers = merged.layers as Array<unknown>;
  if (values.heading !== undefined)
    merged.layers = withHeading({
      layers,
      heading: values.heading,
      place: values["heading-position"],
      margin: toNumber(values["heading-margin"], "heading-margin"),
    });
  if (values.image !== undefined) {
    const src = await imageSource(values.image, io.cwd, "--image");
    const width = toNumber(values["image-width"], "image-width");
    const height = toNumber(values["image-height"], "image-height");
    merged.layers = withImage(merged.layers as Array<unknown>, {
      src,
      ...layerAt({
        place: values["image-position"],
        margin: toNumber(values["image-margin"], "image-margin"),
      }),
      ...(width !== undefined && { width }),
      ...(height !== undefined && { height }),
    });
  }
  return { spec: merged, name };
}

async function renderCommand(values: RenderValues, io: Io) {
  const { spec, name } = await buildSpec(values, io);
  const format =
    values.format ?? (values.output && extname(values.output) === ".svg" ? "svg" : "png");
  if (values.copy && format !== "png")
    throw new UsageError(`--copy needs a PNG image, received the format "${format}"`);
  const scale = toNumber(values.scale, "scale") ?? 2;
  if (scale <= 0) throw new UsageError(`--scale must be larger than 0, received "${values.scale}"`);
  // With --copy and no -o, the image goes only to the clipboard
  const output =
    values.copy && !values.output ? null : resolve(io.cwd, values.output ?? `${name}.${format}`);
  // The default output has the name of the first input, so an input such as logo.svg must not get lost
  const inputs = (values._ ?? []).map((input) => resolve(io.cwd, input));
  if (output && !values.output && inputs.includes(output))
    throw new UsageError(
      `The image would replace its input file ${output}. Use -o to give another output file.`,
    );

  // The image gets the data of the images from URLs, and the link keeps the URLs
  const scene = await layout(await loadImageUrls(spec, fetchImage));
  warn(scene, io);
  const image = await renderScene(scene, {
    format,
    scale,
    spec,
    appUrl: appUrl(io),
    ...(values.metadata === false && { metadata: false }),
  });
  if (output) await writeFile(output, image);
  if (values.copy) await copyImage(image, { platform: io.platform, env: io.env });
  const link = await createLink(spec, appUrl(io));

  const factor = format === "png" ? scale : 1;
  const result = {
    file: output,
    format,
    width: scene.width * factor,
    height: scene.height * factor,
    copied: values.copy === true,
    link,
  };
  if (values.json) {
    io.stdout(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }
  const size = `${result.width}×${result.height}`;
  if (output) io.stdout(`Saved ${output} (${size})\n`);
  if (values.copy) io.stdout(`Copied the image to the clipboard (${size})\n`);
  io.stdout(`Edit: ${link}\n`);
}

/** Writes the settings of the spec that the image ignores to stderr */
function warn(scene: Scene, io: Io) {
  for (const warning of scene.warnings) io.stderr(`Warning: ${warning.path}: ${warning.message}\n`);
}

/**
 * Prints the editor link. Without --json, stdout gets the link before the copy and the open, so
 * the link is in the output also when one of them fails. The notes about them go to stderr, so
 * that stdout has only the link.
 */
async function linkCommand(values: LinkValues, io: Io) {
  const { spec } = await buildSpec(values, io);
  warn(await layout(spec), io);
  const link = await createLink(spec, appUrl(io));
  if (!values.json) io.stdout(`${link}\n`);
  if (values.copy) {
    await copyText(link, { platform: io.platform, env: io.env });
    if (!values.json) io.stderr("Copied the link to the clipboard\n");
  }
  if (values.open) {
    await openUrl(link, { platform: io.platform });
    if (!values.json) io.stderr("Opened the link in the browser\n");
  }
  if (values.json) {
    const result = { link, copied: values.copy === true, opened: values.open === true };
    io.stdout(`${JSON.stringify(result, null, 2)}\n`);
  }
}

// A preset name is also the name of its folder
const PRESET_NAME = /^[a-z0-9][a-z0-9-]*$/;

/** The config folder of tin: $XDG_CONFIG_HOME/tin, else ~/.config/tin */
function configDir(io: Io): string {
  return join(io.env.XDG_CONFIG_HOME ?? join(io.env.HOME ?? homedir(), ".config"), "tin");
}

function presetsDir(io: Io): string {
  return join(configDir(io), "presets");
}

type Config = { preset?: string };

async function readConfig(io: Io): Promise<Config> {
  try {
    const config = JSON.parse(await readFile(join(configDir(io), "config.json"), "utf8"));
    return isRecord(config) ? config : {};
  } catch {
    return {};
  }
}

async function writeConfig(config: Config, io: Io) {
  await mkdir(configDir(io), { recursive: true });
  await writeFile(join(configDir(io), "config.json"), `${JSON.stringify(config, null, 2)}\n`);
}

/** The names of the saved presets, in alphabetical order */
async function presetNames(io: Io): Promise<Array<string>> {
  try {
    const entries = await readdir(presetsDir(io), { withFileTypes: true });
    const names = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
    return names.filter((name) => existsSync(join(presetsDir(io), name, "preset.json"))).sort();
  } catch {
    return [];
  }
}

async function checkPresetName(name: string | undefined, io: Io): Promise<string> {
  if (name === undefined) throw new UsageError("Give the name of the preset, such as brand");
  const names = await presetNames(io);
  if (!names.includes(name))
    throw new UsageError(
      `Unknown preset "${name}"${didYouMean(name, names)}\nRun tin preset list for the list.`,
    );
  return name;
}

/** Reads a saved preset. Its picture paths are relative to its folder and become data URLs. */
async function readPreset(name: string, io: Io): Promise<Preset> {
  const dir = join(presetsDir(io), await checkPresetName(name, io));
  const text = await readFile(join(dir, "preset.json"), "utf8");
  const json = parseJson(text);
  if (json === undefined) throw new UsageError(`The preset ${name} is not valid JSON: ${dir}`);
  return checkPreset(await withImageFiles(json, dir));
}

// The value of --no-preset. A new preset must not get the settings of the default preset.
const NO_PRESET = false as unknown as string;

/** The preset of --preset, else the default preset. --no-preset gives none. */
async function selectedPreset(
  values: SourceValues,
  io: Io,
): Promise<{ name: string; preset: Preset } | undefined> {
  if (values.preset === NO_PRESET) return undefined;
  const name = values.preset ?? (await readConfig(io)).preset;
  if (name === undefined) return undefined;
  return { name, preset: await readPreset(name, io) };
}

// The file extensions of the media types of pictures
const IMAGE_EXTENSIONS: Record<string, string> = {
  "image/svg+xml": "svg",
  "image/png": "png",
  "image/jpeg": "jpg",
};

/**
 * Writes a picture of a data URL into the preset folder and returns its file name. A picture from
 * a URL stays a URL.
 */
async function writePicture(src: unknown, dir: string, name: string): Promise<unknown> {
  const match = typeof src === "string" ? /^data:([^;,]+);base64,(.*)$/.exec(src) : null;
  const extension = match ? IMAGE_EXTENSIONS[match[1]!] : undefined;
  if (!match || !extension) return src;
  const file = `${name}.${extension}`;
  await writeFile(join(dir, file), Buffer.from(match[2]!, "base64"));
  return file;
}

function readGroups(only: string | undefined): ReadonlyArray<PresetGroup> {
  if (only === undefined) return PRESET_GROUPS;
  const groups = only.split(",").map((group) => group.trim());
  for (const group of groups)
    if (!(PRESET_GROUPS as ReadonlyArray<string>).includes(group))
      throw new UsageError(
        `Unknown group "${group}" in --only${didYouMean(group, [...PRESET_GROUPS])}\nThe groups are ${PRESET_GROUPS.join(", ")}.`,
      );
  return groups as Array<PresetGroup>;
}

/**
 * Saves a preset from an input and the options, or from the options alone. A preset with the same
 * name is replaced. The pictures go into the preset folder as files.
 */
async function savePreset(
  name: string | undefined,
  inputs: Array<string>,
  values: PresetValues,
  io: Io,
) {
  if (name === undefined || !PRESET_NAME.test(name))
    throw new UsageError(
      `Give a preset name of lowercase letters, digits and dashes, such as brand${name === undefined ? "" : `, received "${name}"`}`,
    );
  // Without an input, the spec has only the options, with an empty window for the window options.
  // Stdin is an input only as "-", because agents and scripts run without a terminal.
  const source: SourceValues =
    inputs.length > 0
      ? { ...values, _: inputs, preset: NO_PRESET }
      : { ...values, _: [], code: "", preset: NO_PRESET };
  const { spec } = await buildSpec(source, io);
  // Without --only, the theme and the mode go into the preset only when they are given, because
  // each spec has the default theme and mode
  const groups = values.only
    ? readGroups(values.only)
    : PRESET_GROUPS.filter(
        (group) =>
          (group !== "theme" && group !== "mode") || (isRecord(spec) && spec[group] !== undefined),
      );
  // A preset of the CLI keeps the texts and images, but not the windows, which hold the code
  const layers = (spec as SpecInput).layers.flatMap((layer, index) =>
    layer.type === "window" ? [] : [index],
  );
  const preset = pickPreset({ spec: spec as SpecInput, groups, layers });
  if (Object.keys(preset).length === 0)
    throw new UsageError(
      `The preset ${name} has no settings. Give options such as --theme or --background, or an input with settings for the groups ${groups.join(", ")}.`,
    );
  const dir = join(presetsDir(io), name);
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  if (preset.background?.image !== undefined)
    preset.background = {
      ...preset.background,
      image: (await writePicture(preset.background.image, dir, "background")) as string,
    };
  if (preset.layers) {
    let count = 0;
    preset.layers = await Promise.all(
      preset.layers.map(async (layer) =>
        layer.type === "image"
          ? { ...layer, src: (await writePicture(layer.src, dir, `image-${++count}`)) as string }
          : layer,
      ),
    );
  }
  await writeFile(join(dir, "preset.json"), `${JSON.stringify(preset, null, 2)}\n`);
  io.stdout(`Saved the preset ${name} (${presetGroups(preset).join(", ")}) in ${dir}\n`);
}

async function listPresets(io: Io) {
  const names = await presetNames(io);
  if (names.length === 0) {
    io.stdout("No presets. Save one with tin preset save <name> and options such as --theme.\n");
    return;
  }
  const { preset: fallback } = await readConfig(io);
  const width = Math.max(...names.map((name) => name.length)) + 2;
  for (const name of names) {
    const mark = name === fallback ? "  (default)" : "";
    // One invalid preset, for example of an older format, does not hide the other presets
    let preset: Preset;
    try {
      preset = await readPreset(name, io);
    } catch (error) {
      if (!(error instanceof SpecError || error instanceof UsageError)) throw error;
      const details =
        error instanceof SpecError
          ? error.issues.map((issue) => `  - ${issue}`)
          : [`  ${error.message}`];
      io.stderr(`The preset ${name} is not valid:\n${details.join("\n")}\n`);
      io.stdout(`${name.padEnd(width)}invalid: run tin preset show ${name}${mark}\n`);
      continue;
    }
    io.stdout(`${name.padEnd(width)}${presetGroups(preset).join(", ")}${mark}\n`);
  }
}

async function defaultPreset(name: string | undefined, values: PresetValues, io: Io) {
  const config = await readConfig(io);
  if (values.clear) {
    const { preset: _preset, ...rest } = config;
    await writeConfig(rest, io);
    io.stdout("No default preset\n");
    return;
  }
  if (name === undefined) {
    io.stdout(config.preset ? `${config.preset}\n` : "No default preset\n");
    return;
  }
  await writeConfig({ ...config, preset: await checkPresetName(name, io) }, io);
  io.stdout(`The default preset is ${name}. Use --no-preset to render without it.\n`);
}

async function removePreset(name: string | undefined, io: Io) {
  const checked = await checkPresetName(name, io);
  await rm(join(presetsDir(io), checked), { recursive: true, force: true });
  const config = await readConfig(io);
  if (config.preset === checked) {
    const { preset: _preset, ...rest } = config;
    await writeConfig(rest, io);
  }
  io.stdout(`Removed the preset ${checked}\n`);
}

const PRESET_ACTIONS = ["save", "list", "show", "default", "remove"];

async function presetCommand(values: PresetValues, io: Io) {
  const [action, name, ...inputs] = values._ ?? [];
  if (action === "save") return savePreset(name, inputs, values, io);
  if (action === "list") return listPresets(io);
  if (action === "show")
    return io.stdout(
      await readFile(join(presetsDir(io), await checkPresetName(name, io), "preset.json"), "utf8"),
    );
  if (action === "default") return defaultPreset(name, values, io);
  if (action === "remove") return removePreset(name, io);
  throw new UsageError(
    action === undefined
      ? `Give an action: ${PRESET_ACTIONS.join(", ")}\nRun tin preset --help for the options.`
      : `Unknown action "${action}"${didYouMean(action, PRESET_ACTIONS)}\nThe actions are ${PRESET_ACTIONS.join(", ")}.`,
  );
}

const PRESET_EXAMPLES = `Examples:
  tin preset save brand --theme dracula --background "#2e1065,#a78bfa" --heading @me --heading-position bottom-right
  tin preset save launch launch.png --only theme,background,layers
  tin main.ts --preset brand
  tin preset default brand
  tin preset list

Groups for --only: ${PRESET_GROUPS.join(", ")}. Without --only, a preset keeps every group that has a
value. The pictures of a preset are files in its folder: ${"$"}XDG_CONFIG_HOME/tin/presets/<name>, else
~/.config/tin/presets/<name>. Texts and images that a preset adds to an image are replaced when a
preset applies again, so a second apply adds no second logo. The "$schema" of preset.json is the URL
of the preset schema, which tin schema --preset prints.
`;

const SKILL_URL = "https://github.com/zirkelc/tin.so/tree/main/skills/tin";

/**
 * The folder of the skill: the copy in the package, or the skill folder of the repository when
 * the CLI runs from its sources
 */
const SKILL_DIRS = [
  new URL("../skill/", import.meta.url),
  new URL("../../../skills/tin/", import.meta.url),
];

async function skillCommand(io: Io) {
  const dir = SKILL_DIRS.find((candidate) => existsSync(new URL("SKILL.md", candidate)));
  if (!dir) throw new UsageError(`The skill is not in this package. Get it from ${SKILL_URL}`);
  const skill = await readFile(new URL("SKILL.md", dir), "utf8");
  // The links in the skill are relative, so the note gives the absolute path of each file
  const references = (await readdir(new URL("references/", dir)))
    .filter((file) => file.endsWith(".md"))
    .map((file) => `- references/${file}: ${fileURLToPath(new URL(`references/${file}`, dir))}`);
  io.stdout(
    `${skill}\n---\n\nThe references of this skill are in these files:\n\n${references.join("\n")}\n\n---\n\n${SKILL_TEXT}`,
  );
}

const SKILL_TEXT = `Add this skill to your agent with the skills CLI, for Claude Code, Codex, Cursor and other agents:

  npx skills add zirkelc/tin.so

In Claude Code, you can install the skill as a plugin:

  /plugin install tin --marketplace zirkelc/tin.so

Or copy the folder ${SKILL_URL}
into the skills folder of your agent: ~/.claude/skills/tin for Claude Code, or
~/.agents/skills/tin for the agents that read .agents/skills.
Use .claude/skills or .agents/skills in a project to add it only there.
`;

// The context data of each command is the Io of the run
const COMMANDS = {
  render: defineCommand({
    meta: {
      name: "render",
      description:
        "Render code files, code from stdin or a spec to a PNG or SVG (default command: `tin main.ts` is `tin render main.ts`)",
    },
    args: RENDER_ARGS,
    run: ({ args, data }) => renderCommand(args, data),
  }),
  link: defineCommand({
    meta: {
      name: "link",
      description:
        "Print a link that opens the image in the web editor, without an image. It can copy or open the link.",
    },
    args: LINK_ARGS,
    run: ({ args, data }) => linkCommand(args, data),
  }),
  preset: defineCommand({
    meta: {
      name: "preset",
      description:
        "Save, list, show, remove and set the default of presets: image settings for --preset",
    },
    args: PRESET_COMMAND_ARGS,
    run: ({ args, data }) => presetCommand(args as PresetValues, data),
  }),
  themes: defineCommand({
    meta: { name: "themes", description: "List the themes" },
    run: ({ data }) => {
      const idWidth = Math.max(...THEMES.map((theme) => theme.id.length)) + 2;
      const nameWidth = Math.max(...THEMES.map((theme) => theme.name.length)) + 2;
      for (const theme of THEMES) {
        const modes = Object.keys(theme.syntax).join("/");
        data.stdout(`${theme.id.padEnd(idWidth)}${theme.name.padEnd(nameWidth)}${modes}\n`);
      }
    },
  }),
  languages: defineCommand({
    meta: { name: "languages", description: "List the languages" },
    run: ({ data }) => data.stdout(`${LANGUAGE_IDS.join("\n")}\n`),
  }),
  fonts: defineCommand({
    meta: { name: "fonts", description: "List the fonts" },
    run: ({ data }) => {
      for (const font of CODE_FONTS) data.stdout(`${font.id.padEnd(18)}${font.name}\n`);
    },
  }),
  schema: defineCommand({
    meta: { name: "schema", description: "Print the JSON Schema of the spec, or of a preset" },
    args: SCHEMA_ARGS,
    run: ({ args, data }) =>
      data.stdout(
        `${JSON.stringify(args.preset ? presetJsonSchema() : specJsonSchema(), null, 2)}\n`,
      ),
  }),
  skill: defineCommand({
    meta: { name: "skill", description: "Print the tin skill for coding agents and how to add it" },
    run: ({ data }) => skillCommand(data),
  }),
  // The router in main shows the help, so this command only gives the entry in the list
  help: defineCommand({
    meta: { name: "help", description: "Show the help of tin, or of a command: tin help link" },
  }),
} satisfies Record<string, CommandDef<any>>;

type CommandName = keyof typeof COMMANDS;

// The root help shows the usage of render, because render is the default command
const ROOT = defineCommand({
  meta: {
    name: "tin",
    description:
      "Renders code images from code files, code on stdin or a JSON spec, without a browser",
  },
  args: RENDER_ARGS,
});

function isCommand(name: string | undefined): name is CommandName {
  return name !== undefined && Object.hasOwn(COMMANDS, name);
}

function commandList(): string {
  const names = Object.keys(COMMANDS);
  const width = Math.max(...names.map((name) => name.length)) + 4;
  const lines = Object.entries(COMMANDS).map(
    ([name, command]) =>
      `  ${name.padEnd(width)}${(command.meta as { description: string }).description}`,
  );
  return `COMMANDS\n\n${lines.join("\n")}\n\nUse tin <command> --help for more information about a command.\nUse tin --version (or -v) to print the version of tin.\n`;
}

async function help(name: CommandName | undefined): Promise<string> {
  if (!name || name === "help")
    return `${await renderUsage(ROOT)}\n\n${commandList()}\n${EXAMPLES}\n${DETECTION_NOTE}\n${APP_URL_NOTE}`;
  const usage = await renderUsage(COMMANDS[name], ROOT);
  if (name === "render") return `${usage}\n${EXAMPLES}\n${DETECTION_NOTE}\n${APP_URL_NOTE}`;
  if (name === "link") return `${usage}\n${LINK_EXAMPLES}\n${DETECTION_NOTE}\n${APP_URL_NOTE}`;
  if (name === "preset") return `${usage}\n${PRESET_EXAMPLES}`;
  return `${usage}\n`;
}

/**
 * A first argument that is not a file and is close to a command name is a typo of the command,
 * not a file that does not exist.
 */
function checkCommandTypo(arg: string, io: Io) {
  if (arg.startsWith("-") || existsSync(resolve(io.cwd, arg))) return;
  const command = closest(arg, Object.keys(COMMANDS));
  if (command)
    throw new UsageError(
      `Unknown command or file "${arg}", did you mean ${command}?\nRun tin --help for the commands.`,
    );
}

/** Reads stdin only once, so that the router and the command can both use it */
function onceStdin(io: Io): Io {
  let stdin: Promise<string> | undefined;
  return { ...io, readStdin: () => (stdin ??= io.readStdin()) };
}

/**
 * Runs the CLI and returns the exit code. A first argument that is a command name runs that
 * command, also when a file with that name exists. All other arguments go to render.
 */
export async function main(args: Array<string>, systemIo: Io): Promise<number> {
  const io = onceStdin(systemIo);
  const plain = (text: string) => (io.color ? text : stripAnsi(text));
  const [first] = args;
  const explicit = isCommand(first);
  const name: CommandName = explicit ? first : "render";
  const rest = explicit ? args.slice(1) : args;
  try {
    if (args.length === 1 && (first === "--version" || first === "-v")) {
      io.stdout(`${packageJson.version}\n`);
      return 0;
    }
    if (name === "help") {
      const topic = rest[0];
      io.stdout(plain(await help(isCommand(topic) ? topic : undefined)));
      return 0;
    }
    if (wantsHelp(rest)) {
      io.stdout(plain(await help(explicit ? name : undefined)));
      return 0;
    }
    // tin without arguments and without code on stdin shows the help
    if (args.length === 0 && (io.stdinIsTTY || (await io.readStdin()).trim() === "")) {
      io.stdout(plain(await help(undefined)));
      return 0;
    }
    if (!explicit && first !== undefined) checkCommandTypo(first, io);
    const others = Object.entries(COMMANDS)
      .filter(([other]) => other !== name)
      .map(([other, command]) => ({ name: other, args: (command.args ?? {}) as ArgsDef }));
    checkOptions(rest, { name, args: (COMMANDS[name].args ?? {}) as ArgsDef }, others);
    await runCommand(COMMANDS[name], { rawArgs: rest, data: io });
    return 0;
  } catch (error) {
    if (
      error instanceof SpecError ||
      error instanceof UsageError ||
      error instanceof ClipboardError ||
      error instanceof BrowserError
    ) {
      io.stderr(`${error.message}\n`);
      return 1;
    }
    // Errors of the argument parser, for example an invalid value of an enum option
    if (error instanceof Error && error.name === "CLIError") {
      io.stderr(plain(`${error.message}\nRun tin ${name} --help for the options.\n`));
      return 1;
    }
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      io.stderr(`${error.message}\n`);
      return 1;
    }
    throw error;
  }
}
