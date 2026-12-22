import * as v from "valibot";
import { CODE_FONT_IDS, DEFAULT_TEXT_FONT, TEXT_FONT_IDS } from "./fonts/index.ts";
import { isKnownLanguage } from "./highlight/index.ts";
import { AUTO_ICON, ICON_IDS, NO_ICON } from "./icons/index.ts";
import { LATEST_SPEC_VERSION, schemaVersion, withoutExtensions } from "./migrate.ts";
import { v1ToV2 } from "./migrate-v2.ts";
import { v2ToV3 } from "./migrate-v3.ts";
import { AMBIENT_ENABLED, isAmbientBackground } from "./ambient.ts";
import { isCssBackground } from "./gradient.ts";
import { isImageSource, isImageUrl } from "./image.ts";
import { DEFAULT_THEME, RETIRED_THEMES, THEME_IDS } from "./themes/index.ts";

const LINE_RANGE = /^\d+(-\d+)?$/;
const RATIO = /^\d+(\.\d+)?:\d+(\.\d+)?$/;
// The largest line number of a highlight, so that a range cannot make millions of lines
const MAX_LINE = 100_000;
// The aspect ratio of the image is at most 10 times wider than high, or 10 times higher than wide
const MAX_RATIO = 10;

// Limits of the input, so that a spec cannot make the layout use much time or memory
export const SPEC_LIMITS = {
  // Characters of the code in a pane or in a popover
  codeLength: 100_000,
  windows: 50,
  panesPerWindow: 20,
  annotationsPerPane: 200,
  marksPerPane: 200,
  highlightsPerPane: 1_000,
  // Characters of a pane title or a window title
  titleLength: 200,
  // The largest distance of a position or an offset from 0, in px
  position: 8_192,
  // The largest width or height of the image, a window, a pane or a popover, in px
  size: 8_192,
  // The largest space between the edge of a popover and its code, in px
  popoverPadding: 64,
  texts: 20,
  // Characters of a text of the image
  textLength: 1_000,
  images: 20,
  // The largest layer order of version 1, and the smallest as a negative number
  z: 10_000,
} as const;

// A row higher or lower than the windows in the image of version 2, where the layer takes space
const ROW_POSITIONS = ["top", "bottom"] as const;
/** The places of a text or an image: a corner or the center of the top or the bottom edge */
export const LAYER_POSITIONS = [
  "top-left",
  "top-center",
  "top-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
] as const;
export const DEFAULT_LAYER_POSITION = "top-center";
/** The space around a text or an image, in px, on each side without its own value */
export const DEFAULT_LAYER_MARGIN = 24;
export const MARGIN_SIDES = ["top", "right", "bottom", "left"] as const;
export const TEXT_ALIGNS = ["left", "center", "right"] as const;
export const TEXT_WEIGHTS = [400, 500, 600, 700] as const;
// The height of a line of a text, as a factor of its size
export const TEXT_LINE_HEIGHT = 1.25;

// The space between the edge of a popover and its code at the left and right, when the spec does not
// set it. Above and below the code the space is smaller, because the line height adds space there.
export const POPOVER_PADDING = 18;
export const POPOVER_LINE_SPACE = 4;

/** The space between the edge of a popover and its code, from the padding of the spec */
export function popoverPadding(padding: number = POPOVER_PADDING): { x: number; y: number } {
  return { x: padding, y: Math.max(0, padding - POPOVER_LINE_SPACE) };
}

const LANGUAGE_HINT = 'Run "tin languages" to list the ids, or use "auto" or "text"';

/**
 * A range such as "3-5", with its start not after its end. A value in another format passes, so
 * that only the format check reports it.
 */
function isLineRange(range: string): boolean {
  if (!LINE_RANGE.test(range)) return true;
  const [start, end = start] = range.split("-").map(Number) as [number, number?];
  return start >= 1 && start <= end! && end! <= MAX_LINE;
}

// A value in another format passes, so that only the format check reports it
function isRatio(ratio: string): boolean {
  if (!RATIO.test(ratio)) return true;
  const [width, height] = ratio.split(":").map(Number) as [number, number];
  return width > 0 && height > 0 && width / height <= MAX_RATIO && height / width <= MAX_RATIO;
}

// A description goes into the JSON Schema, which agents read to write a spec
const describe = <SCHEMA extends v.GenericSchema>(schema: SCHEMA, description: string) =>
  v.pipe(schema, v.description(description));

const size = (min: number) =>
  v.optional(v.pipe(v.number(), v.minValue(min), v.maxValue(SPEC_LIMITS.size)));

// A position or an offset in px. A number schema refuses NaN, and the range refuses Infinity.
const position = () =>
  v.pipe(v.number(), v.minValue(-SPEC_LIMITS.position), v.maxValue(SPEC_LIMITS.position));

const code = () =>
  v.pipe(
    v.string(),
    v.maxLength(
      SPEC_LIMITS.codeLength,
      (issue) =>
        `The code has ${issue.received} characters, at most ${SPEC_LIMITS.codeLength.toLocaleString("en-US")}`,
    ),
  );

const title = () => v.pipe(v.string(), v.maxLength(SPEC_LIMITS.titleLength));

// "auto" infers the language. Other values must be a language that the highlighter knows.
const language = () =>
  v.pipe(
    v.string(),
    v.check(
      (language) => language === "auto" || isKnownLanguage(language),
      (issue) => `unknown language ${issue.received}. ${LANGUAGE_HINT}`,
    ),
  );

const list = <SCHEMA extends v.GenericSchema>(schema: SCHEMA, max: number, name: string) =>
  v.pipe(
    v.array(schema),
    v.maxLength(max, (issue) => `${issue.received} ${name}, at most ${max}`),
  );

// The order of a layer: a layer with a higher z is in front
const zOrder = () =>
  describe(
    v.optional(
      v.pipe(v.number(), v.integer(), v.minValue(-SPEC_LIMITS.z), v.maxValue(SPEC_LIMITS.z)),
    ),
    "Layer order: a layer with a higher z is in front (default: 0 for windows, 1 for images, 2 for texts). Layers with the same z keep the order windows, images, texts, and their order in the list",
  );

export const MARK_STYLES = ["strong", "emphasis", "underline", "strikethrough", "wavy"] as const;

// A hex color with 3, 4, 6 or 8 digits, as CSS and SVG read it
const HEX_COLOR = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

const hexColor = () => v.pipe(v.string(), v.regex(HEX_COLOR, 'Use a hex color such as "#ff5c57"'));

// A line number, or a range such as "3-5"
const lineOrRange = () =>
  v.union([
    v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(MAX_LINE)),
    v.pipe(
      v.string(),
      v.regex(LINE_RANGE, 'Use a line number or a range such as "3-5"'),
      v.check(isLineRange, `Use a range from a line to a later line, at most ${MAX_LINE}`),
    ),
  ]);

const MarkSchema = v.strictObject({
  line: describe(v.pipe(v.number(), v.integer(), v.minValue(1)), "Line of the text, from 1"),
  match: describe(v.pipe(v.string(), v.minLength(1)), "Text in the line to mark"),
  occurrence: describe(
    v.optional(v.pipe(v.number(), v.integer(), v.minValue(1)), 1),
    "Which occurrence of the match in the line, from 1",
  ),
  style: describe(
    v.optional(v.picklist(MARK_STYLES)),
    "strong (bold), emphasis (italic), underline, strikethrough, or wavy (a wavy line below the text, as an editor marks an error, in the error red of the theme or in the color of the mark)",
  ),
  color: describe(v.optional(hexColor()), 'Text color, as a hex color such as "#ff5c57"'),
  background: describe(
    v.optional(hexColor()),
    'Fill behind the text, as a hex color such as "#ffd60a" or "#ffd60a40" with alpha',
  ),
});

// A mark without a style and without colors changes nothing, so it is an error
const MarkWithEffectSchema = v.pipe(
  MarkSchema,
  v.check(
    (mark) => mark.style !== undefined || mark.color !== undefined || mark.background !== undefined,
    "A mark needs a style, a color or a background",
  ),
);

// The kinds of annotations. A popover is the only kind today, and later kinds get a new value.
export const ANNOTATION_TYPES = ["popover"] as const;

const AnnotationSchema = v.strictObject({
  type: describe(
    v.optional(v.picklist(ANNOTATION_TYPES), "popover"),
    "Kind of the annotation. popover is a card below the text, as the hover card of an editor",
  ),
  line: describe(
    v.optional(v.pipe(v.number(), v.integer(), v.minValue(1))),
    "Line that the popover is below, from 1. The popover moves with its line when the code changes. Without line, x and y place it",
  ),
  match: describe(
    v.optional(v.pipe(v.string(), v.minLength(1))),
    "Text in the line that the popover starts below. It must be in the line (default: the column)",
  ),
  column: describe(
    v.optional(v.pipe(v.number(), v.integer(), v.minValue(1))),
    "Column in the line that the popover starts below, from 1 (default: 1). match takes its place when it is set",
  ),
  occurrence: describe(
    v.optional(v.pipe(v.number(), v.integer(), v.minValue(1)), 1),
    "Which occurrence of the match in the line, from 1",
  ),
  code: describe(
    code(),
    `Content of the popover, for example a type. At most ${SPEC_LIMITS.codeLength} characters`,
  ),
  language: describe(
    v.optional(language()),
    'Language of the popover: a Shiki language id or alias, or "text" (default: the pane language). Run "tin languages" to list the ids',
  ),
  offsetX: describe(
    v.optional(position(), 0),
    `Moves the popover to the right (negative: to the left) from its place below the text, in px, from -${SPEC_LIMITS.position} to ${SPEC_LIMITS.position}`,
  ),
  offsetY: describe(
    v.optional(position(), 0),
    `Moves the popover down (negative: up) from its place below the text, in px, from -${SPEC_LIMITS.position} to ${SPEC_LIMITS.position}`,
  ),
  x: describe(
    v.optional(position()),
    `Fixed place of the popover from the left edge of the code area of its pane, in px, from -${SPEC_LIMITS.position} to ${SPEC_LIMITS.position}. With x or y, the popover stays at its place and does not move with its line. The image does not grow for it`,
  ),
  y: describe(
    v.optional(position()),
    `Fixed place of the popover from the top edge of the code area of its pane, in px, from -${SPEC_LIMITS.position} to ${SPEC_LIMITS.position}. With x or y, the popover stays at its place and does not move with its line. The image does not grow for it`,
  ),
  width: describe(size(40), "Width of the popover in px (default: fit the code)"),
  height: describe(size(32), "Height of the popover in px (default: fit the code)"),
  padding: describe(
    v.optional(v.pipe(v.number(), v.minValue(0), v.maxValue(SPEC_LIMITS.popoverPadding))),
    `Space between the edge of the popover and its code at the left and right, in px, from 0 to ${SPEC_LIMITS.popoverPadding} (default: ${POPOVER_PADDING}). Above and below the code the space is ${POPOVER_LINE_SPACE} px smaller, because the line height adds space there`,
  ),
  marks: describe(
    v.optional(list(MarkWithEffectSchema, SPEC_LIMITS.marksPerPane, "marks"), []),
    `Text styles and colors on parts of a line of the popover code, as in a pane. At most ${SPEC_LIMITS.marksPerPane}`,
  ),
  background: describe(
    v.optional(hexColor()),
    'Background of the popover, as a hex color such as "#1e1e2e" (default: the window background, a little lighter in dark mode and darker in light mode)',
  ),
});

const PaneSchema = v.strictObject({
  title: describe(
    v.optional(title()),
    `File name in the header, also used to infer the language. At most ${SPEC_LIMITS.titleLength} characters`,
  ),
  language: describe(
    v.optional(language(), "auto"),
    'Shiki language id or alias, "text", "ansi" for terminal output with its color codes, or "auto" to infer it from the title (code with color codes is "ansi"). Run "tin languages" to list the ids. An unknown language is an error',
  ),
  code: describe(
    code(),
    `The code of the pane. At most ${SPEC_LIMITS.codeLength} characters. The image is at most ${SPEC_LIMITS.size} px wide and high`,
  ),
  highlight: describe(
    v.optional(
      list(
        v.union([
          lineOrRange(),
          v.strictObject({
            lines: describe(lineOrRange(), 'A line number or a range such as "3-5"'),
            color: describe(
              v.optional(hexColor()),
              'Color of the highlight, as a hex color such as "#388bfd": a tint of it over the lines and a bar in it at the left edge (default: the highlight of the theme)',
            ),
          }),
        ]),
        SPEC_LIMITS.highlightsPerPane,
        "highlight entries",
      ),
      [],
    ),
    `Lines to highlight: line numbers from 1, ranges such as "3-5" with the start not after the end, or objects such as { "lines": "3-5", "color": "#f85149" } with their own color. Lines are at most ${MAX_LINE}, and a pane has at most ${SPEC_LIMITS.highlightsPerPane} entries`,
  ),
  icon: describe(
    v.optional(v.picklist([AUTO_ICON, NO_ICON, ...ICON_IDS]), AUTO_ICON),
    'Icon in the tab: "auto" for the icon of the language, "file", "none", or an icon id',
  ),
  lineNumbers: describe(v.optional(v.boolean()), "Show line numbers (default: the spec value)"),
  annotations: describe(
    v.optional(list(AnnotationSchema, SPEC_LIMITS.annotationsPerPane, "annotations"), []),
    `Popovers below a text, as the hover card of an editor. At most ${SPEC_LIMITS.annotationsPerPane}`,
  ),
  marks: describe(
    v.optional(list(MarkWithEffectSchema, SPEC_LIMITS.marksPerPane, "marks"), []),
    `Text styles and colors on parts of a line: bold, italic, underline or strikethrough, a text color and a fill. At most ${SPEC_LIMITS.marksPerPane}`,
  ),
  size: describe(
    size(24),
    "Width of the pane in a row split, or height in a column split, in px (default: fit the code)",
  ),
});

const windowFields = {
  frame: describe(
    v.optional(v.boolean(), true),
    "Draw the window. false puts the code directly on the background, without title bar and tabs, for a theme that allows it. The editor themes always show the window",
  ),
  titleBar: describe(
    v.optional(v.union([v.boolean(), v.literal("solid")]), true),
    'A title bar with the window controls and the title. true makes it transparent, in the color of the code. "solid" gives it its own color, a little lighter in dark mode and darker in light mode, and a line below it',
  ),
  tabs: describe(
    v.optional(v.boolean(), false),
    "A tab with an icon and the pane title above each pane, below the title bar",
  ),
  background: describe(
    v.optional(hexColor()),
    'Background of the window in place of the theme color, as a hex color such as "#1e1e2e". The frames of some company themes keep their own window',
  ),
  controls: describe(
    v.optional(v.picklist(["gray", "color"]), "gray"),
    "Window controls in the title bar: gray, or red, yellow and green as in macOS",
  ),
  title: describe(
    v.optional(title()),
    "Title in the title bar (default: the title of a single pane without tabs)",
  ),
  split: describe(
    v.optional(v.picklist(["row", "column"]), "row"),
    "Panes side by side (row) or below each other (column)",
  ),
  width: describe(size(48), "Width of the window in px (default: fit the panes)"),
  height: describe(size(48), "Height of the window in px (default: fit the panes)"),
  x: describe(
    v.optional(position()),
    `Left edge of the window in the image, in px, from -${SPEC_LIMITS.position} to ${SPEC_LIMITS.position}. Give x and y together: a window with both does not follow direction, gap and padding`,
  ),
  y: describe(
    v.optional(position()),
    `Top edge of the window in the image, in px, from -${SPEC_LIMITS.position} to ${SPEC_LIMITS.position}`,
  ),
  panes: describe(
    v.pipe(list(PaneSchema, SPEC_LIMITS.panesPerWindow, "panes"), v.minLength(1)),
    `The panes of the window, each with its code. From 1 to ${SPEC_LIMITS.panesPerWindow}`,
  ),
};

const WindowSchemaV1 = v.strictObject({ ...windowFields, z: zOrder() });

const POSITION_DESCRIPTION =
  'Place of the layer: a row higher ("top") or lower ("bottom") than the windows that follow direction and gap, in the image. The layer does not cover the windows: the image grows for the layer, and the layers of one position stack in their order, the first nearest to the edge for top and nearest to the windows for bottom. Without such windows, the layer is at that edge of the image, inside the padding. x and y give the layer a fixed place instead';

const imageSource = () =>
  v.pipe(
    v.string(),
    v.check(
      (src) => isImageSource(src) || isImageUrl(src),
      'Use an https URL of an image, or a data URL of an SVG, PNG or JPEG image in base64, such as "data:image/svg+xml;base64,PHN2Zy..."',
    ),
  );

const imageFields = {
  src: describe(
    v.optional(imageSource()),
    'The image: an https URL of an SVG, PNG or JPEG image, or a data URL in base64 ("data:image/svg+xml;base64,...", "data:image/png;base64,..." or "data:image/jpeg;base64,..."). The renderer loads a URL before it draws the image. An image without a source, or with a URL that does not load, shows a placeholder of its size. A link holds only URLs, so an image from a data URL shows a placeholder when the link opens. The CLI also takes a path to a local file',
  ),
  width: describe(
    size(1),
    "Width in px (default: from the height and the aspect ratio of the image, else the width of the image)",
  ),
  height: describe(
    size(1),
    "Height in px (default: from the width and the aspect ratio of the image, else the height of the image)",
  ),
  position: describe(v.optional(v.picklist(ROW_POSITIONS), "top"), POSITION_DESCRIPTION),
  align: describe(
    v.optional(v.picklist(["left", "center", "right"]), "center"),
    "Alignment of an image in its row higher or lower than the windows: at their left edge, center or right edge",
  ),
  offset: describe(
    v.optional(v.pipe(v.number(), v.minValue(0), v.maxValue(256)), 24),
    "Space in px between the image and the windows, or the next layer in the same direction",
  ),
  x: describe(
    v.optional(position()),
    `Left edge of the image layer, in px, from -${SPEC_LIMITS.position} to ${SPEC_LIMITS.position}. Give x and y together: a layer with both stays at its place, and the image does not grow for it`,
  ),
  y: describe(v.optional(position()), "Top edge of the image layer, in px"),
  opacity: describe(
    v.optional(v.pipe(v.number(), v.minValue(0), v.maxValue(1)), 1),
    "Opacity of the image, from 0 (transparent) to 1",
  ),
};

const ImageSchemaV1 = v.strictObject({ ...imageFields, z: zOrder() });

const textFields = {
  text: describe(
    v.pipe(v.string(), v.minLength(1), v.maxLength(SPEC_LIMITS.textLength)),
    `The text, such as a title, a name or a handle. A line break starts a new line. At most ${SPEC_LIMITS.textLength} characters`,
  ),
  position: describe(v.optional(v.picklist(ROW_POSITIONS), "top"), POSITION_DESCRIPTION),
  align: describe(
    v.optional(v.picklist(TEXT_ALIGNS), "center"),
    "Alignment of the text: at the left edge, the center or the right edge of the windows, or of the image without windows that follow direction and gap. With x, the alignment of the lines in the text box",
  ),
  offset: describe(
    v.optional(v.pipe(v.number(), v.minValue(0), v.maxValue(256)), 24),
    "Space in px between the text and the windows, or the next layer in the same direction",
  ),
  x: describe(
    v.optional(position()),
    `Left edge of the text in the image, in px, from -${SPEC_LIMITS.position} to ${SPEC_LIMITS.position}. Give x and y together: a text with both stays at its place, and the image does not grow for it`,
  ),
  y: describe(
    v.optional(position()),
    `Top edge of the text in the image, in px, from -${SPEC_LIMITS.position} to ${SPEC_LIMITS.position}`,
  ),
  font: describe(
    v.optional(v.picklist(TEXT_FONT_IDS), DEFAULT_TEXT_FONT),
    'Font of the text: "inter", "geist", or "code" for the code font of the image',
  ),
  size: describe(
    v.optional(v.pipe(v.number(), v.minValue(8), v.maxValue(256)), 32),
    "Font size in px, from 8 to 256",
  ),
  weight: describe(
    v.optional(v.picklist(TEXT_WEIGHTS), 600),
    "Font weight: 400, 500, 600 or 700. A code font has 400 or 500 and 700, and takes the nearest",
  ),
  color: describe(
    v.optional(hexColor()),
    'Color of the text, as a hex color such as "#ffffff" (default: white in dark mode, near black in light mode)',
  ),
  opacity: describe(
    v.optional(v.pipe(v.number(), v.minValue(0), v.maxValue(1)), 1),
    "Opacity of the text, from 0 (transparent) to 1",
  ),
};

const TextSchemaV1 = v.strictObject({ ...textFields, z: zOrder() });

const POSITION_V3_DESCRIPTION =
  'Place of the layer in the image: a corner ("top-left", "top-right", "bottom-left", "bottom-right") or the center of the top or the bottom edge ("top-center", "bottom-center"). The margin to the image edges places the layer. The other sides of the margin keep the windows away: the windows move, and an image without a set size grows, when a window would be inside the margin. Layers at one corner stand side by side, the first nearest to the corner. Layers at a center stack in their order. Between two layers at one place, only the larger of the two margins counts. Without position, x and y: "top-center". Do not use position together with x and y';

const MARGIN_DESCRIPTION = `Space around the layer in px, from 0 to 256: one number for all four sides, or an object with top, right, bottom and left (default: ${DEFAULT_LAYER_MARGIN} on each side). The sides at the image edges give the distance to the edges. The other sides keep the windows away. Between two layers at one position, only the larger of their two margins counts`;

const marginValue = () => v.pipe(v.number(), v.minValue(0), v.maxValue(256));

const margin = () =>
  describe(
    v.optional(
      v.union([
        marginValue(),
        v.strictObject(
          Object.fromEntries(
            MARGIN_SIDES.map((side) => [side, v.optional(marginValue())]),
          ) as Record<
            (typeof MARGIN_SIDES)[number],
            v.OptionalSchema<ReturnType<typeof marginValue>, undefined>
          >,
        ),
      ]),
    ),
    MARGIN_DESCRIPTION,
  );

const layerPosition = () =>
  describe(v.optional(v.picklist(LAYER_POSITIONS)), POSITION_V3_DESCRIPTION);

const {
  position: _imagePosition,
  align: _imageAlign,
  offset: _imageOffset,
  ...imageCommon
} = imageFields;

const imageFieldsV3 = {
  ...imageCommon,
  position: layerPosition(),
  margin: margin(),
  x: describe(
    v.optional(position()),
    `Left edge of the image layer, in px, from -${SPEC_LIMITS.position} to ${SPEC_LIMITS.position}, for a free place in place of position. Give x and y together: a layer with both stays at its place, does not move the windows, and the image does not grow for it`,
  ),
};

const {
  position: _textPosition,
  align: _textAlign,
  offset: _textOffset,
  ...textCommon
} = textFields;

const textFieldsV3 = {
  ...textCommon,
  position: layerPosition(),
  margin: margin(),
  align: describe(
    v.optional(v.picklist(TEXT_ALIGNS)),
    "Alignment of the lines in the text box: left, center or right (default: the side of position, such as right for bottom-right, else center)",
  ),
  x: describe(
    v.optional(position()),
    `Left edge of the text in the image, in px, from -${SPEC_LIMITS.position} to ${SPEC_LIMITS.position}, for a free place in place of position. Give x and y together: a text with both stays at its place, does not move the windows, and the image does not grow for it`,
  ),
};

/**
 * Versions of the spec format.
 *
 * - Increase v only for a breaking change: a field that changes its meaning, gets a new name or
 *   goes away, a changed default, a value that a list no longer has (a theme, font, icon or
 *   language id), or a smaller limit. Specs leave out the defaults, so a new default changes old
 *   images. A new optional field, a new value or a larger limit does not increase v, because older
 *   specs stay valid.
 * - The version is v, or the version of the $schema URL (/schema/v<number>.json) without v. When
 *   both are there, they must be the same. A spec without both is version 1 when it has the windows
 *   list of version 1, else the latest version. Links and image metadata always hold v, so only
 *   specs that a person or an agent writes have neither.
 * - Keys that start with "x-" are for other tools. The renderer ignores them in every object.
 * - For a new version, add its schema (with v as a required literal of the new number) to
 *   SPEC_SCHEMAS, a function that changes a valid spec input of the version before into the new
 *   version to MIGRATIONS, and increase LATEST_SPEC_VERSION (in migrate.ts). The schema of the latest version is
 *   SpecSchema, and the types below come from it.
 */
export { LATEST_SPEC_VERSION };

const SCHEMA_URL_DESCRIPTION =
  "URL of the JSON Schema of the spec, so that an editor can check the spec and complete its fields. Its path names the version, such as /schema/v3.json, which counts as v. The CLI also uses it to tell a spec from other JSON";

const BACKGROUND_DESCRIPTION =
  'Background of the image: a color such as "#1e1e2e", or a CSS gradient such as "linear-gradient(135deg, #2e1065, #a78bfa)" (default: the background of the theme in the mode). A gradient can be linear-gradient or radial-gradient, with layers separated by commas and a color as the last layer, such as "radial-gradient(at 20% 20%, #7c3aed 0px, transparent 50%), #0b0820". For a transparent image, set backgroundOpacity to 0. Ambient backgrounds take their colors from the image: "ambient-theme" (soft glows of the theme colors), "ambient-code" (soft glows of the colors that the code uses most), "ambient-halo" (a round glow of the main theme color from the top center), "ambient-spotlight" (a glow in the middle, behind the windows), "ambient-stage" (a beam of light from the top), "ambient-blur" (a blurred copy of the code behind the window)';

const BACKGROUND_IMAGE_DESCRIPTION =
  'A picture over the background: an https URL of an SVG, PNG or JPEG image, or a data URL in base64 ("data:image/jpeg;base64,...", "data:image/png;base64,..." or "data:image/svg+xml;base64,..."). It fills the whole image and keeps its aspect ratio, so its edges can be cut off. backgroundOpacity also applies to it. A URL that does not load and a data URL in a link show only the background. The CLI also takes a path to a local file';

const backgroundCss = () =>
  v.pipe(
    v.string(),
    v.check(
      (css) => isCssBackground(css) || (AMBIENT_ENABLED && isAmbientBackground(css)),
      'Use a hex color such as "#1e1e2e", or a CSS gradient such as "linear-gradient(135deg, #2e1065, #a78bfa)". Gradients are linear-gradient and radial-gradient, with hex, rgb(), rgba() or transparent colors, several layers separated by commas, and a color as the last layer',
    ),
  );

// The fields of the image of versions 1 and 2
const imageSettings = {
  theme: describe(v.optional(v.picklist(THEME_IDS), DEFAULT_THEME), "Theme of a code editor"),
  mode: describe(
    v.optional(v.picklist(["dark", "light"]), "dark"),
    "Color mode. A theme with only one mode ignores it",
  ),
  background: describe(v.optional(backgroundCss()), BACKGROUND_DESCRIPTION),
  backgroundOpacity: describe(
    v.optional(v.pipe(v.number(), v.minValue(0), v.maxValue(1)), 1),
    "Opacity of the image background, from 0 (transparent) to 1",
  ),
  backgroundImage: describe(v.optional(imageSource()), BACKGROUND_IMAGE_DESCRIPTION),
  padding: describe(
    v.optional(v.pipe(v.number(), v.minValue(0), v.maxValue(256)), 64),
    "Space around the windows in px. Popovers can reach into it, up to the edge of the image",
  ),
  font: describe(
    v.optional(v.picklist(CODE_FONT_IDS)),
    "Code font (default: the font of the theme, else JetBrains Mono)",
  ),
  lineNumbers: describe(v.optional(v.boolean()), "Show line numbers in all panes"),
  direction: describe(
    v.optional(v.picklist(["column", "row"]), "column"),
    "Windows below each other (column) or side by side (row)",
  ),
  gap: describe(
    v.optional(v.pipe(v.number(), v.minValue(0), v.maxValue(256)), 24),
    "Space between the windows in px",
  ),
  aspectRatio: describe(
    v.optional(
      v.pipe(
        v.string(),
        v.regex(RATIO, 'Use a ratio such as "16:9"'),
        v.check(isRatio, `Use a ratio from 1:${MAX_RATIO} to ${MAX_RATIO}:1`),
      ),
    ),
    `Aspect ratio of the image as "width:height", such as "16:9", from 1:${MAX_RATIO} to ${MAX_RATIO}:1. Without width and height, the image grows in one direction to the ratio and centers the windows. With width, the height is width / ratio. With height, the width is height * ratio. Do not use it together with both width and height. The image is at most ${SPEC_LIMITS.size} px wide and high`,
  ),
  width: describe(
    size(16),
    `Width of the image in px, at most ${SPEC_LIMITS.size} (default: fit the windows and the padding). With aspectRatio, it also gives the height. The image cuts off windows outside of it`,
  ),
  height: describe(
    size(16),
    `Height of the image in px, at most ${SPEC_LIMITS.size} (default: fit the windows and the padding). With aspectRatio, it also gives the width. The image cuts off windows outside of it`,
  ),
};

const {
  background: _background,
  backgroundOpacity: _backgroundOpacity,
  backgroundImage: _backgroundImage,
  ...imageCommonSettings
} = imageSettings;

// The fields of the image of version 3, with one object for the background
const imageSettingsV3 = {
  ...imageCommonSettings,
  background: describe(
    v.optional(
      v.strictObject({
        color: describe(
          v.optional(backgroundCss()),
          BACKGROUND_DESCRIPTION.replace(
            "For a transparent image, set backgroundOpacity to 0. ",
            "For a transparent image, set opacity to 0. ",
          ),
        ),
        image: describe(
          v.optional(imageSource()),
          BACKGROUND_IMAGE_DESCRIPTION.replace(
            "backgroundOpacity also applies to it",
            "opacity also applies to it",
          ),
        ),
        opacity: describe(
          v.optional(v.pipe(v.number(), v.minValue(0), v.maxValue(1)), 1),
          "Opacity of the color and the picture, from 0 (transparent) to 1",
        ),
      }),
      {},
    ),
    'Background of the image: { "color": "#1e1e2e" }, a picture over it, and their opacity. Without it, the image has the background of the theme',
  ),
};

// A width, a height and an aspect ratio together give two sizes for one image
const SIZE_ISSUE =
  "Use aspectRatio with width or with height, not with both. Remove one of the three fields";

const SpecV1Schema = v.pipe(
  v.strictObject({
    $schema: describe(v.optional(v.pipe(v.string(), v.url())), SCHEMA_URL_DESCRIPTION),
    v: describe(
      v.optional(v.literal(1), 1),
      "Version of the spec format: 1. Without v, the version of the $schema URL counts",
    ),
    ...imageSettings,
    texts: describe(
      v.optional(list(TextSchemaV1, SPEC_LIMITS.texts, "texts"), []),
      `Texts of the image, such as a title at the top of the image or a name at the bottom. A text with x and y that covers a window is in front of it by default (see z). At most ${SPEC_LIMITS.texts}`,
    ),
    images: describe(
      v.optional(list(ImageSchemaV1, SPEC_LIMITS.images, "images"), []),
      `Images of the image, such as a logo: SVG, PNG or JPEG. At most ${SPEC_LIMITS.images}`,
    ),
    windows: describe(
      list(WindowSchemaV1, SPEC_LIMITS.windows, "windows"),
      `The windows of the image, painted in this order, so that the last window is in front. At most ${SPEC_LIMITS.windows}. An image without windows shows only its background, texts and images`,
    ),
  }),
  v.forward(
    v.partialCheck(
      [["aspectRatio"], ["width"], ["height"]],
      (spec) =>
        spec.aspectRatio === undefined || spec.width === undefined || spec.height === undefined,
      SIZE_ISSUE,
    ),
    ["aspectRatio"],
  ),
);

/** The types of the layers of an image */
export const LAYER_TYPES = ["window", "text", "image"] as const;

const layerType = <TYPE extends (typeof LAYER_TYPES)[number]>(type: TYPE, description: string) =>
  describe(v.literal(type), description);

// A layer has a fixed place with both x and y, and follows the layout without both
const PLACE_ISSUE = "give both x and y, or neither";
const hasPlace = (layer: { x?: number; y?: number }) =>
  (layer.x === undefined) === (layer.y === undefined);

// A layer with a position must not also have a fixed place
const POSITION_ISSUE =
  "give position or x and y, not both: position places the layer at an edge of the image, x and y at a free place";

const typeIssue = (issue: { received: string }) =>
  `expected one of ${LAYER_TYPES.map((type) => `"${type}"`).join(", ")}, received ${issue.received}. Check the type, or update tin.so, because a newer version can support it`;

const windowLayer = () =>
  v.pipe(
    v.strictObject({ type: layerType("window", "A window with panes of code"), ...windowFields }),
    v.check((layer) => hasPlace(layer), PLACE_ISSUE),
  );

const LayerSchemaV2 = v.variant(
  "type",
  [
    windowLayer(),
    v.pipe(
      v.strictObject({
        type: layerType("text", "A text, such as a title or a name"),
        ...textFields,
      }),
      v.check((layer) => hasPlace(layer), PLACE_ISSUE),
    ),
    v.pipe(
      v.strictObject({
        type: layerType("image", "An image, such as a logo: SVG, PNG or JPEG"),
        ...imageFields,
      }),
      v.check((layer) => hasPlace(layer), PLACE_ISSUE),
    ),
  ],
  typeIssue,
);

// A layer with a fixed place has no position
const hasOnePlace = (layer: { position?: string; x?: number }) =>
  layer.position === undefined || layer.x === undefined;

const LayerSchema = v.variant(
  "type",
  [
    windowLayer(),
    v.pipe(
      v.strictObject({
        type: layerType("text", "A text, such as a title or a name"),
        ...textFieldsV3,
      }),
      v.check((layer) => hasPlace(layer), PLACE_ISSUE),
      v.check((layer) => hasOnePlace(layer), POSITION_ISSUE),
    ),
    v.pipe(
      v.strictObject({
        type: layerType("image", "An image, such as a logo: SVG, PNG or JPEG"),
        ...imageFieldsV3,
      }),
      v.check((layer) => hasPlace(layer), PLACE_ISSUE),
      v.check((layer) => hasOnePlace(layer), POSITION_ISSUE),
    ),
  ],
  typeIssue,
);

// The most layers of each type
const TYPE_LIMITS = [
  ["window", SPEC_LIMITS.windows, "windows"],
  ["text", SPEC_LIMITS.texts, "texts"],
  ["image", SPEC_LIMITS.images, "images"],
] as const;

const SpecV2Schema = v.pipe(
  v.strictObject({
    $schema: describe(v.optional(v.pipe(v.string(), v.url())), SCHEMA_URL_DESCRIPTION),
    v: describe(
      v.optional(v.literal(2), 2),
      "Version of the spec format: 2. Without v, the version of the $schema URL counts. A spec with layers and without both is version 2",
    ),
    ...imageSettings,
    layers: describe(
      v.pipe(
        v.array(LayerSchemaV2),
        v.rawCheck(({ dataset, addIssue }) => {
          if (!dataset.typed) return;
          for (const [type, max, name] of TYPE_LIMITS) {
            const count = dataset.value.filter((layer) => layer.type === type).length;
            if (count > max) addIssue({ message: `${count} ${name}, at most ${max}` });
          }
        }),
      ),
      `The windows, texts and images of the image, each with its type. The list is the paint order: the first layer is at the back, and the last layer is in front. Windows without x and y follow direction and gap in the order of the list, and texts and images with a position stack in the order of the list. At most ${SPEC_LIMITS.windows} windows, ${SPEC_LIMITS.texts} texts and ${SPEC_LIMITS.images} images. An image without windows shows only its background, texts and images`,
    ),
  }),
  v.forward(
    v.partialCheck(
      [["aspectRatio"], ["width"], ["height"]],
      (spec) =>
        spec.aspectRatio === undefined || spec.width === undefined || spec.height === undefined,
      SIZE_ISSUE,
    ),
    ["aspectRatio"],
  ),
);

const SpecV3Schema = v.pipe(
  v.strictObject({
    $schema: describe(v.optional(v.pipe(v.string(), v.url())), SCHEMA_URL_DESCRIPTION),
    v: describe(
      v.optional(v.literal(3), 3),
      "Version of the spec format: 3. Without v, the version of the $schema URL counts. A spec with layers and without both is the latest version",
    ),
    ...imageSettingsV3,
    layers: describe(
      v.pipe(
        v.array(LayerSchema),
        v.rawCheck(({ dataset, addIssue }) => {
          if (!dataset.typed) return;
          for (const [type, max, name] of TYPE_LIMITS) {
            const count = dataset.value.filter((layer) => layer.type === type).length;
            if (count > max) addIssue({ message: `${count} ${name}, at most ${max}` });
          }
        }),
      ),
      `The windows, texts and images of the image, each with its type. The list is the paint order: the first layer is at the back, and the last layer is in front. Windows without x and y follow direction and gap in the order of the list, and texts and images at one position stand side by side or stack in the order of the list. At most ${SPEC_LIMITS.windows} windows, ${SPEC_LIMITS.texts} texts and ${SPEC_LIMITS.images} images. An image without windows shows only its background, texts and images`,
    ),
  }),
  v.forward(
    v.partialCheck(
      [["aspectRatio"], ["width"], ["height"]],
      (spec) =>
        spec.aspectRatio === undefined || spec.width === undefined || spec.height === undefined,
      SIZE_ISSUE,
    ),
    ["aspectRatio"],
  ),
);

/** The schema of the latest spec version */
export const SpecSchema = SpecV3Schema;

const PRESET_SCHEMA_URL_DESCRIPTION =
  "URL of the JSON Schema of the preset, so that an editor can check the preset and complete its fields. Its path names the spec version of the fields, such as /schema/preset/v3.json. A preset without it is of the latest version";

// The fields of a window that the window style of a preset sets
const { frame, titleBar, tabs, controls, background: windowBackground } = windowFields;

/**
 * The schema of a preset of version 3: image settings to apply to other images. It has the image
 * fields of a spec, the style of all windows, and layers to add. All fields are optional.
 */
const PresetV3Schema = v.pipe(
  v.strictObject({
    $schema: describe(v.optional(v.pipe(v.string(), v.url())), PRESET_SCHEMA_URL_DESCRIPTION),
    ...imageSettingsV3,
    window: describe(
      v.optional(v.strictObject({ frame, titleBar, tabs, controls, background: windowBackground })),
      "The style of each window of the image: frame, title bar, tabs, controls and window color",
    ),
    layers: describe(
      v.optional(
        v.pipe(
          v.array(LayerSchema),
          v.rawCheck(({ dataset, addIssue }) => {
            if (!dataset.typed) return;
            for (const [type, max, name] of TYPE_LIMITS) {
              const count = dataset.value.filter((layer) => layer.type === type).length;
              if (count > max) addIssue({ message: `${count} ${name}, at most ${max}` });
            }
          }),
        ),
      ),
      "Windows, texts and images that the preset adds to the image, in the order of the spec layers. They replace the layers of an earlier preset",
    ),
  }),
  v.forward(
    v.partialCheck(
      [["aspectRatio"], ["width"], ["height"]],
      (preset) =>
        preset.aspectRatio === undefined ||
        preset.width === undefined ||
        preset.height === undefined,
      SIZE_ISSUE,
    ),
    ["aspectRatio"],
  ),
);

/** The schema of a preset of the latest version */
export const PresetSchema = PresetV3Schema;

/** The preset schema of each spec version that has one, by its number */
export const PRESET_SCHEMAS: Record<number, v.GenericSchema> = { 3: PresetV3Schema };

/**
 * Validates a preset with the schema of the latest version, after it removes the keys of other
 * tools. Throws a PresetError that lists every issue.
 */
export function validatePreset(input: unknown): void {
  const version = presetSchemaVersion(input);
  if (version !== undefined && version !== LATEST_SPEC_VERSION)
    throw new PresetError([
      `$schema: This preset has version ${version}, but this tin.so reads presets of version ${LATEST_SPEC_VERSION}. ${version > LATEST_SPEC_VERSION ? "Update tin.so." : "Change the preset into the fields of the latest version."}`,
    ]);
  const result = v.safeParse(PresetSchema, withCurrentTheme(withoutExtensions(input)));
  if (!result.success) throw new PresetError(result.issues.map(formatIssue));
}

// The path of a preset schema URL ends with the version, such as /schema/preset/v3.json
const PRESET_SCHEMA_VERSION = /\/schema\/preset\/v(\d+)\.json$/;

// The version that the $schema URL of a preset names, or undefined without such a URL
function presetSchemaVersion(input: unknown): number | undefined {
  if (typeof input !== "object" || input === null || !("$schema" in input)) return undefined;
  const url = (input as { $schema: unknown }).$schema;
  if (typeof url !== "string" || !URL.canParse(url)) return undefined;
  const match = PRESET_SCHEMA_VERSION.exec(new URL(url).pathname);
  return match ? Number(match[1]) : undefined;
}

/** The schema of each version, by its number */
export const SPEC_SCHEMAS: Record<number, v.GenericSchema> = {
  1: SpecV1Schema,
  2: SpecV2Schema,
  3: SpecV3Schema,
};

// Changes a valid spec input of a version into the next version, by the number of the version before
const MIGRATIONS: Record<number, (spec: Record<string, unknown>) => Record<string, unknown>> = {
  1: v1ToV2,
  2: v2ToV3,
};

/** The spec as a user writes it, with optional fields */
export type SpecInput = v.InferInput<typeof SpecSchema>;

/** The spec with all defaults applied */
export type Spec = v.InferOutput<typeof SpecSchema>;
export type LayerSpec = Spec["layers"][number];
export type LayerType = LayerSpec["type"];
export type WindowSpec = Extract<LayerSpec, { type: "window" }>;
export type PaneSpec = WindowSpec["panes"][number];
export type AnnotationSpec = PaneSpec["annotations"][number];
export type MarkSpec = PaneSpec["marks"][number];
export type MarkStyle = MarkSpec["style"];
export type TextSpec = Extract<LayerSpec, { type: "text" }>;
export type ImageSpec = Extract<LayerSpec, { type: "image" }>;
export type LayerInput = SpecInput["layers"][number];
export type WindowInput = Extract<LayerInput, { type: "window" }>;
export type TextInput = Extract<LayerInput, { type: "text" }>;
export type ImageInput = Extract<LayerInput, { type: "image" }>;
export type LayerPosition = (typeof LAYER_POSITIONS)[number];
export type MarginInput = NonNullable<TextInput["margin"]>;
export type BackgroundSpec = Spec["background"];

// The message of an error with issues: a heading and one issue per line
function issuesMessage(heading: string, issues: Array<string>): string {
  return `${heading}\n${issues.map((issue) => `  - ${issue}`).join("\n")}`;
}

export class SpecError extends Error {
  readonly issues: Array<string>;

  constructor(issues: Array<string>) {
    super(issuesMessage("Invalid spec:", issues));
    this.name = "SpecError";
    this.issues = issues;
  }
}

/** A SpecError of a preset, whose message names the preset and not a spec */
export class PresetError extends SpecError {
  constructor(issues: Array<string>) {
    super(issues);
    this.name = "PresetError";
    this.message = issuesMessage("Invalid preset:", issues);
  }
}

// The hints for an unknown field that is a field of the other spec version, by its path
const VERSION_HINTS: Array<[RegExp, string]> = [
  [
    /^(windows|texts|images)$/,
    'Version 2 puts windows, texts and images into layers, each with its type. A spec of version 1 needs "v": 1',
  ],
  [/^layers\.\d+\.z$/, "Version 2 has no z: a later layer in layers is in front"],
  [/^layers$/, "layers is in version 2 and later: use the $schema URL of version 3, or remove v"],
  [
    /^layers\.\d+\.offset$/,
    "Version 3 has margin in place of offset: the space around the layer, to the image edges and to the windows",
  ],
  [/^layers\.\d+\.align$/, "Version 3 places an image with position only, such as bottom-right"],
  [
    /^(backgroundImage|backgroundOpacity)$/,
    'Version 3 puts the background into one object: "background": { "color": "#1e1e2e", "image": "...", "opacity": 1 }',
  ],
];

// The hints for a wrong value of a field that changed in version 3, by its path
const VALUE_HINTS: Array<[RegExp, string]> = [
  [
    /^layers\.\d+\.position$/,
    'In version 3, position is a place of the image, such as "top-center" or "bottom-right"',
  ],
  [/^background$/, 'In version 3, background is an object, such as { "color": "#1e1e2e" }'],
];

function formatIssue(issue: v.BaseIssue<unknown>): string {
  const path = v.getDotPath(issue) ?? "(root)";
  if (issue.type === "strict_object" && issue.expected === "never") {
    const hint = VERSION_HINTS.find(([pattern]) => pattern.test(path))?.[1];
    if (hint) return `${path}: unknown field. ${hint}`;
    return `${path}: unknown field. Check the name, or update tin.so, because a newer version can support it`;
  }
  if (issue.type === "strict_object" && issue.input === undefined)
    return `${path}: required field missing`;
  const valueHint = VALUE_HINTS.find(([pattern]) => pattern.test(path))?.[1];
  if (issue.type === "picklist" && issue.expected)
    return `${path}: expected one of ${issue.expected}, received ${issue.received}. ${valueHint ?? "Check the value, or update tin.so, because a newer version can support it"}`;
  if (valueHint) return `${path}: ${issue.message}. ${valueHint}`;
  return `${path}: ${issue.message}`;
}

/**
 * The version of a spec input: v, or the version of the $schema URL without v. A spec without
 * both is of the latest version.
 */
function readVersion(input: unknown): number {
  const fromSchema = schemaVersion(input);
  const field =
    typeof input === "object" && input !== null && "v" in input
      ? (input as { v: unknown }).v
      : undefined;
  if (field === undefined) {
    const version = fromSchema ?? LATEST_SPEC_VERSION;
    if (version < 1)
      throw new SpecError([`$schema: the URL names version ${version}, but versions start at 1`]);
    return checkSupported(version, "$schema");
  }
  if (typeof field !== "number" || !Number.isInteger(field) || field < 1)
    throw new SpecError([
      `v: the version must be a whole number from 1, received ${typeof field === "number" ? field : (JSON.stringify(field) ?? typeof field)}`,
    ]);
  if (fromSchema !== undefined && fromSchema !== field)
    throw new SpecError([
      `v: the spec has version ${field}, but its $schema URL names version ${fromSchema}. Make them the same, or remove one`,
    ]);
  return checkSupported(field, "v");
}

function checkSupported(version: number, path: string): number {
  if (version > LATEST_SPEC_VERSION)
    throw new SpecError([
      `${path}: This spec has version ${version}, but this tin.so supports up to version ${LATEST_SPEC_VERSION}. Update tin.so.`,
    ]);
  return version;
}

// A spec that names a retired theme opens with the theme that takes its place
function withCurrentTheme(input: unknown): unknown {
  if (typeof input !== "object" || input === null || !("theme" in input)) return input;
  const { theme } = input as { theme: unknown };
  if (typeof theme !== "string" || !Object.hasOwn(RETIRED_THEMES, theme)) return input;
  return { ...input, theme: RETIRED_THEMES[theme] };
}

// Validates an input with a schema. Throws a SpecError that lists every issue.
function validate(schema: v.GenericSchema, input: unknown): unknown {
  const result = v.safeParse(schema, input);
  if (!result.success) throw new SpecError(result.issues.map(formatIssue));
  return result.output;
}

// Changes a valid spec input of a version into the latest version
function migrate(version: number, input: unknown): unknown {
  let spec = input as Record<string, unknown>;
  for (let from = version; from < LATEST_SPEC_VERSION; from++) spec = MIGRATIONS[from]!(spec);
  return spec;
}

/**
 * Validates a spec and applies the defaults. It first removes the keys of other tools, then
 * validates the spec with the schema of its version and changes it to the latest version. Throws a
 * SpecError that lists every issue, with the paths of the version of the spec.
 */
export function parseSpec(input: unknown): Spec {
  const cleaned = withCurrentTheme(withoutExtensions(input));
  const version = readVersion(cleaned);
  if (version === LATEST_SPEC_VERSION) return validate(SpecSchema, cleaned) as Spec;
  validate(SPEC_SCHEMAS[version]!, cleaned);
  return validate(SpecSchema, migrate(version, cleaned)) as Spec;
}

/**
 * Changes a spec input of an older version into the latest version, as a user writes it: without
 * the defaults, and with the keys of other tools. A spec of the latest version stays the same
 * object. Throws a SpecError for an invalid spec, with the paths of its version.
 */
export function migrateSpec(input: unknown): SpecInput {
  const version = readVersion(withoutExtensions(input));
  validate(SPEC_SCHEMAS[version]!, withCurrentTheme(withoutExtensions(input)));
  if (version === LATEST_SPEC_VERSION) return input as SpecInput;
  return migrate(version, input) as SpecInput;
}

export type HighlightEntry = PaneSpec["highlight"][number];

/**
 * The color of each highlighted line, from highlight entries such as [2, "4-6", { lines: 8,
 * color: "#f85149" }], up to the last line. A line without its own color maps to undefined. A
 * later entry wins over an earlier one.
 */
export function highlightColors(
  entries: Array<HighlightEntry>,
  lastLine: number = MAX_LINE,
): Map<number, string | undefined> {
  const colors = new Map<number, string | undefined>();
  for (const entry of entries) {
    const range = typeof entry === "object" ? entry.lines : entry;
    const color = typeof entry === "object" ? entry.color : undefined;
    if (typeof range === "number") {
      colors.set(range, color);
      continue;
    }
    const [start, end = start] = range.split("-").map(Number) as [number, number?];
    for (let line = start; line <= Math.min(end!, lastLine); line++) colors.set(line, color);
  }
  return colors;
}

/** Expands highlight entries such as [2, "4-6"] to a set of line numbers, up to the last line */
export function expandLineRanges(
  entries: Array<HighlightEntry>,
  lastLine: number = MAX_LINE,
): Set<number> {
  return new Set(highlightColors(entries, lastLine).keys());
}
