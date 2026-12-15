import { eastAsianWidth } from "get-east-asian-width";
import {
  CODE_TEXT_FONT,
  type CodeFont,
  DEFAULT_CODE_FONT,
  type Font,
  getCodeFont,
  getSansFont,
  measureCodeText,
  measureText,
  measureUiText,
  nearestFace,
} from "./fonts/index.ts";
import { type Icon, resolveIcon } from "./icons/index.ts";
import { imageSize, isImageSource } from "./image.ts";
import { type Frame, getFrame } from "./frames/index.ts";
import { MAC_HEADER, WINDOW_RADIUS } from "./sizes.ts";
import {
  errorColor,
  highlight,
  type HighlightedLine,
  inferLanguage,
  languageName,
  resolveLanguage,
} from "./highlight/index.ts";
import {
  ambientBase,
  codeAmbientCss,
  haloAmbientCss,
  isHaloBackground,
  isAmbientBackground,
  themeAmbientCss,
} from "./ambient.ts";
import { themeBackground } from "./backgrounds.ts";
import { backgroundBaseColor, type CssBackground, parseBackground } from "./gradient.ts";
import {
  type AnnotationSpec,
  highlightColors,
  type MarkSpec,
  parseSpec,
  type PaneSpec,
  popoverPadding,
  type Spec,
  SPEC_LIMITS,
  SpecError,
  type LayerPosition,
  TEXT_LINE_HEIGHT,
  type ImageSpec,
  type TextSpec,
  type WindowSpec,
} from "./spec.ts";
import {
  type FrameColors,
  getFrameColors,
  getSyntax,
  getTheme,
  type Mode,
  resolveMode,
  type Syntax,
  type Theme,
} from "./themes/index.ts";

// Sizes in CSS pixels
export const FONT_SIZE = 14;
export const LINE_HEIGHT = 21;
const LETTER_SPACING = 0.1;
const TAB_SIZE = 2;
const EDITOR_PADDING = 16;
// The space above the first line below a title bar or a tab. Less than the padding, because the
// space below the title is part of the bar, and the line box has empty space above the letters.
const CODE_TOP_BELOW_BAR = 10;
const LINE_NUMBER_GUTTER = 48;
const LINE_NUMBER_GUTTER_LARGE = 56;
const MIN_FRAME_WIDTH = 520;

export { MAC_HEADER, WINDOW_RADIUS };
export const TAB_HEADER = { height: 40, paddingX: 16, icon: 14, iconGap: 8, titleSize: 13 };
const DIVIDER = 1;

// The popover of an annotation, as in the hover cards of an editor
export const POPOVER = {
  fontSize: 13,
  lineHeight: 20,
  radius: 12,
  offset: 6,
};

export type Rect = { x: number; y: number; width: number; height: number };

export type TextMetrics = {
  fontSize: number;
  lineHeight: number;
  cellWidth: number;
  /** Distance from the top of a line to the baseline */
  baseline: number;
};

export type AnnotationBox = {
  /** The text that the annotation points to */
  anchor: { x: number; y: number; width: number };
  box: Rect;
  lines: Array<HighlightedLine>;
  /** The space between the edge of the popover and its code */
  padding: { x: number; y: number };
  /** true when the popover is smaller than its code, so that it must cut the code off */
  clipped: boolean;
  /** The background of the popover from the spec */
  background?: string;
  /** true for a popover with a fixed place in the pane, which does not change the image size */
  fixed?: true;
};

export type PaneBox = Rect & {
  title?: string;
  language: string;
  /** The icon in the tab, or undefined for no icon */
  icon?: Icon;
  /** The tab header of the pane, only in a window with tabs */
  tab?: Rect;
  /** The code area, below the tab header */
  code: Rect;
  /** Distance from the left edge of the code area to the first column */
  gutter: number;
  /** Distance from the top edge of the code area to the top of the first line */
  codeTop: number;
  lineNumbers: boolean;
  /** The highlighted lines, each with its own color or undefined for the highlight of the theme */
  highlighted: Map<number, string | undefined>;
  lines: Array<HighlightedLine>;
  annotations: Array<AnnotationBox>;
  /** true when the code is larger than the pane, so that the pane must cut it off */
  clipped: boolean;
};

/** The places of the parts of a title bar, from the title bar style of the frame */
export type TitleBarBox = {
  /** The box of the three window controls, when the title bar has them */
  controls?: Rect;
  /** The box of the title text */
  title: Rect;
  align: "center" | "left";
  font: "ui" | "code";
  fontSize: number;
  fontWeight: number;
  letterSpacing: number;
  /** The name of the language at the right, with the right edge of its text */
  language?: { text: string; x: number; y: number; size: number };
};

export type WindowBox = Rect & {
  /** false for a window-less pane group: only the code, without background, border and headers */
  frame: boolean;
  /** Corner radius of the window, from the frame of the theme */
  radius: number;
  title?: string;
  controls: "gray" | "color";
  /** The background of the window from the spec, in place of the theme color */
  background?: string;
  /** The size that fits the panes. The layout can make a window larger to fill the image. */
  natural: { width: number; height: number };
  /** The size that fits the code, without the sizes that the spec sets for the window and its panes */
  fit: { width: number; height: number };
  /** The title bar with the window controls, only in a window with a title bar */
  header?: Rect;
  /** The title bar has its own color and a line below it */
  solidTitleBar?: boolean;
  titleBar?: TitleBarBox;
  panes: Array<PaneBox>;
  dividers: Array<{ x1: number; y1: number; x2: number; y2: number }>;
};

/** A setting of the spec that the image ignores, with the reason */
export type SpecWarning = {
  /** The path of the setting in the spec, such as "layers.0.frame" */
  path: string;
  message: string;
};

/** A text of the image, such as a title, with the box of all its lines */
export type TextBox = Rect & {
  lines: Array<string>;
  font: Font;
  /** The weight of the face that draws the text */
  weight: number;
  size: number;
  lineHeight: number;
  color: string;
  opacity: number;
  align: TextSpec["align"];
};

/** An image layer, such as a logo. An image without data (src) shows a placeholder. */
export type ImageBox = Rect & { src: string | undefined; opacity: number };

export type Scene = {
  width: number;
  height: number;
  theme: Theme;
  mode: Mode;
  syntax: Syntax;
  /** The color of errors in the editor of the theme, for wavy lines */
  errorColor: string;
  frame: FrameColors;
  /** false for a transparent image */
  background: boolean;
  /** The opacity of the background, from 0 to 1 */
  backgroundOpacity: number;
  /** The color or gradient of the image: the one of the spec, or the background preset of the theme */
  customBackground: CssBackground | undefined;
  /** A data URL of a picture that covers the background */
  backgroundImage: string | undefined;
  /** Draw a blurred copy of the code of each window behind it, over the background color */
  ambientBlur: boolean;
  font: CodeFont;
  text: TextMetrics;
  popoverText: TextMetrics;
  windows: Array<WindowBox>;
  /** The texts of the image, in the order of the spec */
  texts: Array<TextBox>;
  /** The image layers, in the order of the spec */
  images: Array<ImageBox>;
  /** The windows, images and texts in the order that paints them, from the back to the front */
  layers: Array<{ kind: "window" | "image" | "text"; index: number }>;
  /** The settings of the spec that the image ignores */
  warnings: Array<SpecWarning>;
};

/** Number of terminal cells of a character: 2 for wide characters such as CJK and most emoji */
export function cellCount(char: string): number {
  return eastAsianWidth(char.codePointAt(0)!);
}

export type LayoutOptions = {
  /**
   * Keeps the empty lines at the end of the code. An editor needs them, so that a new line shows
   * at once. Without it, the code loses them, as a file loses its last line break.
   */
  keepTrailingLines?: boolean;
};

/**
 * Characters that no code font has a glyph for, with a look-alike that the default font has.
 * Test runners such as vitest draw their separator lines with the horizontal line extension.
 */
const GLYPH_SUBSTITUTES: Record<string, string> = { "\u23af": "\u2500" };
const GLYPH_SUBSTITUTE_PATTERN = new RegExp(`[${Object.keys(GLYPH_SUBSTITUTES).join("")}]`, "g");

/**
 * Replaces tabs with spaces up to the next tab stop, replaces characters that the fonts cannot
 * draw, and removes trailing empty lines unless kept
 */
export function normalizeCode(code: string, options: LayoutOptions = {}): string {
  const lines = code
    .replace(/\r\n?/g, "\n")
    .replace(GLYPH_SUBSTITUTE_PATTERN, (char) => GLYPH_SUBSTITUTES[char]!);
  return (options.keepTrailingLines ? lines : lines.replace(/\s+$/, ""))
    .split("\n")
    .map((line) => {
      let result = "";
      let column = 0;
      for (const char of line) {
        if (char === "\t") {
          const spaces = TAB_SIZE - (column % TAB_SIZE);
          result += " ".repeat(spaces);
          column += spaces;
        } else {
          result += char;
          column += cellCount(char);
        }
      }
      return result;
    })
    .join("\n");
}

function lineCells(line: HighlightedLine): number {
  let cells = 0;
  for (const token of line) for (const char of token.content) cells += cellCount(char);
  return cells;
}

function lineText(line: HighlightedLine): string {
  return line.map((token) => token.content).join("");
}

function textCells(text: string): number {
  let cells = 0;
  for (const char of text) cells += cellCount(char);
  return cells;
}

function textMetrics(font: CodeFont, fontSize: number, lineHeight: number): TextMetrics {
  const { unitsPerEm, ascender, descender, advance } = font.metrics;
  const scale = fontSize / unitsPerEm;
  return {
    fontSize,
    lineHeight,
    cellWidth: advance * scale + LETTER_SPACING * (fontSize / FONT_SIZE),
    // CSS centers the font box (ascender to descender) inside the line box
    baseline: (lineHeight - (ascender - descender) * scale) / 2 + ascender * scale,
  };
}

function resolveFont({ spec, theme }: { spec: Spec; theme: Theme }): CodeFont {
  return getCodeFont(spec.font ?? theme.font ?? DEFAULT_CODE_FONT);
}

type Size = { width: number; height: number };

type AnnotationDraft = {
  /** The anchor below a line, or the fixed place in the code area of the pane */
  at: { line: number; column: number; cells: number } | { place: { x: number; y: number } };
  lines: Array<HighlightedLine>;
  /** The size that fits the code */
  natural: Size;
  size: Size;
  offset: { x: number; y: number };
  padding: { x: number; y: number };
  background?: string;
};

type PaneDraft = Omit<PaneBox, keyof Rect | "code" | "tab" | "annotations" | "clipped"> & {
  natural: Size;
  /** The size along the split of the window, when the spec sets it */
  size?: number;
  codeSize: Size;
  tabbed: boolean;
  annotations: Array<AnnotationDraft>;
};

type SceneBase = Omit<
  Scene,
  "windows" | "texts" | "images" | "layers" | "width" | "height" | "warnings"
>;

type WindowDraft = {
  spec: WindowSpec;
  frame: Frame;
  title?: string;
  headerHeight: number;
  panes: Array<PaneDraft>;
  natural: Size;
  fit: Size;
};

/** Finds the start of a match in a line, as an index in the line text */
function findMatch(
  lines: Array<HighlightedLine>,
  target: { line: number; match: string; occurrence: number },
  path: string,
): { text: string; index: number } {
  const line = lines[target.line - 1];
  if (!line) throw new SpecError([`${path}.line: the pane has no line ${target.line}`]);

  const text = lineText(line);
  let index = -1;
  for (let found = 0; found < target.occurrence; found++) {
    index = text.indexOf(target.match, index + 1);
    if (index === -1) {
      throw new SpecError([
        `${path}.match: "${target.match}" (occurrence ${target.occurrence}) is not in line ${target.line}: ${text.trim()}`,
      ]);
    }
  }
  return { text, index };
}

const MARK_FLAGS = {
  strong: "bold",
  emphasis: "italic",
  underline: "underline",
  strikethrough: "strikethrough",
  wavy: "wavy",
} as const;

/** Splits the tokens at the edges of the marks and sets the style and the colors of the marked tokens */
function applyMarks(
  lines: Array<HighlightedLine>,
  marks: Array<MarkSpec>,
  path: string,
): Array<HighlightedLine> {
  const ranges = marks.map((mark, index) => {
    const { index: start } = findMatch(lines, mark, `${path}.marks.${index}`);
    return { ...mark, start, end: start + mark.match.length };
  });

  return lines.map((line, lineIndex) => {
    const own = ranges.filter((range) => range.line === lineIndex + 1);
    if (own.length === 0) return line;

    const result: HighlightedLine = [];
    let offset = 0;
    for (const token of line) {
      const end = offset + token.content.length;
      const cuts = new Set([offset, end]);
      for (const range of own) {
        if (range.start > offset && range.start < end) cuts.add(range.start);
        if (range.end > offset && range.end < end) cuts.add(range.end);
      }
      const points = [...cuts].sort((a, b) => a - b);
      for (let i = 0; i < points.length - 1; i++) {
        const from = points[i]!;
        const to = points[i + 1]!;
        const part = { ...token, content: token.content.slice(from - offset, to - offset) };
        // A later mark wins over an earlier one for the colors
        for (const range of own) {
          if (range.start > from || range.end < to) continue;
          if (range.style) part[MARK_FLAGS[range.style]] = true;
          if (range.color) part.color = part.markColor = range.color;
          if (range.background) part.background = range.background;
        }
        result.push(part);
      }
      offset = end;
    }
    return result;
  });
}

/**
 * Where a popover goes: below its match or column in its line, or at its fixed place. A popover
 * with x or y, or without a line, has a fixed place, which is the top left of the code area by default.
 */
function annotationAnchor(
  annotation: AnnotationSpec,
  lines: Array<HighlightedLine>,
  path: string,
): AnnotationDraft["at"] {
  const { line } = annotation;
  if (annotation.x !== undefined || annotation.y !== undefined || line === undefined) {
    return { place: { x: annotation.x ?? 0, y: annotation.y ?? 0 } };
  }
  if (annotation.match !== undefined) {
    const { text, index } = findMatch(
      lines,
      { ...annotation, line, match: annotation.match },
      path,
    );
    return { line, column: textCells(text.slice(0, index)), cells: textCells(annotation.match) };
  }
  if (!lines[line - 1]) throw new SpecError([`${path}.line: the pane has no line ${line}`]);
  return { line, column: (annotation.column ?? 1) - 1, cells: 0 };
}

async function draftAnnotation(
  annotation: AnnotationSpec,
  lines: Array<HighlightedLine>,
  paneLanguage: string,
  path: string,
  scene: SceneBase,
): Promise<AnnotationDraft> {
  const at = annotationAnchor(annotation, lines, path);

  const language = annotation.language ? resolveLanguage(annotation.language) : paneLanguage;
  const popoverLines = applyMarks(
    await highlight(
      normalizeCode(annotation.code),
      language,
      scene.theme,
      scene.mode,
      scene.syntax,
    ),
    annotation.marks,
    path,
  );
  const columns = Math.max(0, ...popoverLines.map(lineCells));
  const padding = popoverPadding(annotation.padding);
  const natural = {
    width: padding.x * 2 + columns * scene.popoverText.cellWidth,
    height: padding.y * 2 + popoverLines.length * POPOVER.lineHeight,
  };

  return {
    at,
    lines: popoverLines,
    natural,
    size: { width: annotation.width ?? natural.width, height: annotation.height ?? natural.height },
    offset: { x: annotation.offsetX, y: annotation.offsetY },
    padding,
    ...(annotation.background && { background: annotation.background }),
  };
}

async function draftPane(
  pane: PaneSpec,
  window: WindowSpec,
  spec: Spec,
  path: string,
  scene: SceneBase,
  options: LayoutOptions,
  // The pane is directly below the title bar of its window
  belowTitleBar: boolean,
): Promise<PaneDraft> {
  const language =
    pane.language === "auto"
      ? inferLanguage(pane.title, pane.code)
      : resolveLanguage(pane.language);
  const lines = applyMarks(
    await highlight(
      normalizeCode(pane.code, options),
      language,
      scene.theme,
      scene.mode,
      scene.syntax,
    ),
    pane.marks,
    path,
  );
  const lineNumbers = pane.lineNumbers ?? spec.lineNumbers ?? false;
  const gutter = lineNumbers
    ? lines.length >= 100
      ? LINE_NUMBER_GUTTER_LARGE
      : LINE_NUMBER_GUTTER
    : EDITOR_PADDING;
  const columns = Math.max(0, ...lines.map(lineCells));
  const annotations = await Promise.all(
    pane.annotations.map((annotation, index) =>
      draftAnnotation(annotation, lines, language, `${path}.annotations.${index}`, scene),
    ),
  );

  const tabbed = window.frame && window.tabs;
  const codeTop = tabbed || belowTitleBar ? CODE_TOP_BELOW_BAR : EDITOR_PADDING;
  const codeSize = {
    width: gutter + columns * scene.text.cellWidth + EDITOR_PADDING,
    height: codeTop + EDITOR_PADDING + lines.length * LINE_HEIGHT,
  };

  const icon = resolveIcon(pane.icon, language);
  const tabWidth =
    TAB_HEADER.paddingX * 2 +
    (icon ? TAB_HEADER.icon + TAB_HEADER.iconGap : 0) +
    measureUiText(pane.title ?? "", TAB_HEADER.titleSize);
  const natural = {
    width: Math.max(codeSize.width, tabbed ? tabWidth : 0),
    height: codeSize.height + (tabbed ? TAB_HEADER.height : 0),
  };

  return {
    title: pane.title,
    language,
    gutter,
    codeTop,
    lineNumbers,
    highlighted: highlightColors(pane.highlight, lines.length),
    lines,
    natural,
    size: pane.size,
    codeSize,
    tabbed,
    icon,
    annotations,
  };
}

/** The size of a pane along the split of its window */
function paneExtent(pane: PaneDraft, split: WindowSpec["split"], count: number): number {
  const natural = split === "row" ? pane.natural.width : pane.natural.height;
  // A size divides the window between panes, so the only pane of a window has the size of its code
  return count > 1 ? (pane.size ?? natural) : natural;
}

// Width of the three window controls with the space between them
const CONTROLS_WIDTH = MAC_HEADER.control * 3 + MAC_HEADER.controlGap * 2;
// Space between the title and the language in a title bar
const TITLE_GAP = 12;

function headerHeightOf(frame: Frame): number {
  const bar = frame.titleBar;
  return bar.paddingTop + bar.rowHeight + bar.paddingBottom;
}

function draftWindow(
  window: WindowSpec,
  panes: Array<PaneDraft>,
  frame: Frame,
  font: CodeFont,
): WindowDraft {
  // A single pane without a tab gives its title to the window
  const titleBar = window.frame && window.titleBar;
  const title = window.title ?? (panes.length === 1 && !window.tabs ? panes[0]!.title : undefined);
  const headerHeight = titleBar ? headerHeightOf(frame) : 0;
  const inset = window.frame ? frame.inset : 0;
  const dividers = (panes.length - 1) * DIVIDER;
  // The size of the panes, with the pane sizes of the spec or with the size of their code only
  const body = (extents: Array<number>): Size =>
    window.split === "row"
      ? {
          width: extents.reduce((sum, extent) => sum + extent, 0) + dividers,
          height: Math.max(...panes.map((pane) => pane.natural.height)),
        }
      : {
          width: Math.max(...panes.map((pane) => pane.natural.width)),
          height: extents.reduce((sum, extent) => sum + extent, 0) + dividers,
        };
  const along = (pane: PaneDraft) =>
    window.split === "row" ? pane.natural.width : pane.natural.height;

  let titleWidth = 0;
  if (titleBar && title) {
    const bar = frame.titleBar;
    const controls = bar.controls ? CONTROLS_WIDTH : 0;
    const text =
      bar.font === "code"
        ? measureCodeText(title, bar.fontSize, font) + bar.letterSpacing * title.length
        : measureUiText(title, bar.fontSize);
    const language = bar.language
      ? measureUiText(languageName(panes[0]!.language), bar.languageSize) + TITLE_GAP
      : 0;
    titleWidth =
      bar.align === "center"
        ? bar.paddingX * 2 + controls * 2 + text + 24
        : bar.paddingX * 2 + (controls ? controls + bar.titleGap : 0) + text + language;
  }
  const outer = (size: Size): Size => ({
    width: Math.max(size.width, titleWidth) + inset * 2,
    height: size.height + headerHeight + inset * 2,
  });
  const sized = outer(body(panes.map((pane) => paneExtent(pane, window.split, panes.length))));
  const fit = outer(body(panes.map(along)));

  return {
    spec: window,
    frame,
    title,
    headerHeight,
    panes,
    natural: { width: window.width ?? sized.width, height: window.height ?? sized.height },
    fit,
  };
}

/** The places of the controls, the title and the language in a title bar */
function placeTitleBar(header: Rect, frame: Frame, language: string): TitleBarBox {
  const bar = frame.titleBar;
  const row = { y: header.y + bar.paddingTop, height: bar.rowHeight };
  const controls = bar.controls
    ? { x: header.x + bar.paddingX, ...row, width: CONTROLS_WIDTH }
    : undefined;
  const style = {
    align: bar.align,
    font: bar.font,
    fontSize: bar.fontSize,
    fontWeight: bar.fontWeight,
    letterSpacing: bar.letterSpacing,
  };
  const name = languageName(language);
  const languageBox = bar.language
    ? {
        text: name,
        x: header.x + header.width - bar.paddingX,
        y: row.y + row.height / 2,
        size: bar.languageSize,
      }
    : undefined;
  const languageWidth = languageBox ? measureUiText(name, bar.languageSize) + TITLE_GAP : 0;

  let title: Rect;
  if (bar.align === "center") {
    const side = bar.paddingX + (controls ? CONTROLS_WIDTH : 0);
    title = { x: header.x + side, ...row, width: Math.max(0, header.width - side * 2) };
  } else {
    const left = bar.paddingX + (controls ? CONTROLS_WIDTH + bar.titleGap : 0);
    title = {
      x: header.x + left,
      ...row,
      width: Math.max(0, header.width - left - bar.paddingX - languageWidth),
    };
  }
  return {
    ...(controls && { controls }),
    title,
    ...style,
    ...(languageBox && { language: languageBox }),
  };
}

function placePane(pane: PaneDraft, rect: Rect, text: TextMetrics): PaneBox {
  const tabHeight = pane.tabbed ? TAB_HEADER.height : 0;
  const { natural: _natural, size: _size, codeSize, tabbed: _tabbed, annotations, ...rest } = pane;
  const code = {
    x: rect.x,
    y: rect.y + tabHeight,
    width: rect.width,
    height: Math.max(0, rect.height - tabHeight),
  };

  return {
    ...rest,
    ...rect,
    ...(pane.tabbed && { tab: { x: rect.x, y: rect.y, width: rect.width, height: tabHeight } }),
    code,
    clipped: code.width < codeSize.width || code.height < codeSize.height,
    // The popover starts below the anchor, aligned with its first character. A popover with a
    // fixed place has its anchor at its own top left corner.
    annotations: annotations.map((annotation) => {
      const { at } = annotation;
      const anchor =
        "place" in at
          ? { x: code.x + at.place.x, y: code.y + at.place.y, width: 0 }
          : {
              x: code.x + pane.gutter + at.column * text.cellWidth,
              y: code.y + pane.codeTop + at.line * text.lineHeight,
              width: at.cells * text.cellWidth,
            };
      const box =
        "place" in at
          ? { x: anchor.x, y: anchor.y }
          : {
              x: anchor.x + annotation.offset.x,
              y: anchor.y + POPOVER.offset + annotation.offset.y,
            };
      return {
        anchor,
        box: { ...box, ...annotation.size },
        lines: annotation.lines,
        padding: annotation.padding,
        ...(annotation.background && { background: annotation.background }),
        ...("place" in at && { fixed: true as const }),
        clipped:
          annotation.size.width < annotation.natural.width ||
          annotation.size.height < annotation.natural.height,
      };
    }),
  };
}

/** Places a window and stretches its panes to fill the given size. The last pane takes the extra space. */
function placeWindow(draft: WindowDraft, rect: Rect, text: TextMetrics): WindowBox {
  const { spec, panes, headerHeight, frame } = draft;
  const outer = rect;
  // The panes and the title bar are inside the inset of the frame
  const inset = spec.frame ? frame.inset : 0;
  rect = {
    x: outer.x + inset,
    y: outer.y + inset,
    width: Math.max(0, outer.width - inset * 2),
    height: Math.max(0, outer.height - inset * 2),
  };
  const top = rect.y + headerHeight;
  const bodyHeight = Math.max(0, rect.height - headerHeight);
  const boxes: Array<PaneBox> = [];
  const dividers: WindowBox["dividers"] = [];

  let offset = 0;
  panes.forEach((pane, index) => {
    const last = index === panes.length - 1;
    const extent = paneExtent(pane, spec.split, panes.length);
    if (spec.split === "row") {
      const width = last ? Math.max(0, rect.width - offset) : extent;
      boxes.push(placePane(pane, { x: rect.x + offset, y: top, width, height: bodyHeight }, text));
      offset += width;
      if (!last) {
        dividers.push({
          x1: rect.x + offset + DIVIDER / 2,
          y1: top,
          x2: rect.x + offset + DIVIDER / 2,
          y2: rect.y + rect.height,
        });
        offset += DIVIDER;
      }
    } else {
      const height = last ? Math.max(0, bodyHeight - offset) : extent;
      boxes.push(placePane(pane, { x: rect.x, y: top + offset, width: rect.width, height }, text));
      offset += height;
      if (!last) {
        dividers.push({
          x1: rect.x,
          y1: top + offset + DIVIDER / 2,
          x2: rect.x + rect.width,
          y2: top + offset + DIVIDER / 2,
        });
        offset += DIVIDER;
      }
    }
  });

  const header =
    headerHeight > 0
      ? { x: rect.x, y: rect.y, width: rect.width, height: headerHeight }
      : undefined;
  return {
    ...outer,
    frame: spec.frame,
    radius: spec.frame ? frame.radius : 0,
    title: draft.title,
    controls: spec.controls,
    ...(spec.background && { background: spec.background }),
    natural: draft.natural,
    fit: draft.fit,
    ...(header && { header, titleBar: placeTitleBar(header, frame, panes[0]!.language) }),
    ...(header && spec.titleBar === "solid" && { solidTitleBar: true }),
    panes: boxes,
    dividers,
  };
}

/**
 * The smallest width of a window with a frame that follows direction and gap, so that a window
 * with little code still gives an image of a usable size
 */
export function minWindowWidth(padding: number): number {
  return Math.max(0, MIN_FRAME_WIDTH - padding * 2);
}

/** Places the windows that follow direction and gap, from the origin */
function placeFlow(
  drafts: Array<WindowDraft>,
  spec: Spec,
  origin: number,
  text: TextMetrics,
): Array<WindowBox> {
  if (drafts.length === 0) return [];
  const minWidth = minWindowWidth(spec.padding);
  const windows: Array<WindowBox> = [];

  if (spec.direction === "column") {
    // Stacked windows share one width, unless a window sets its own. The minimum width is for the
    // frame, so a window without a frame keeps the width of its code and the padding on all sides.
    const shares = (draft: WindowDraft) => draft.spec.width === undefined && draft.spec.frame;
    const width = Math.max(minWidth, ...drafts.filter(shares).map((d) => d.natural.width));
    let y = origin;
    for (const draft of drafts) {
      const rect = {
        x: origin,
        y,
        width: shares(draft) ? width : draft.natural.width,
        height: draft.natural.height,
      };
      windows.push(placeWindow(draft, rect, text));
      y += draft.natural.height + spec.gap;
    }
  } else {
    // Windows side by side share one height, unless a window sets its own
    const height = Math.max(
      ...drafts.map((draft) => (draft.spec.height === undefined ? draft.natural.height : 0)),
    );
    const naturalWidth =
      drafts.reduce((sum, draft) => sum + draft.natural.width, 0) + spec.gap * (drafts.length - 1);
    const extra = Math.max(0, minWidth - naturalWidth);
    let x = origin;
    drafts.forEach((draft, index) => {
      const stretch =
        index === drafts.length - 1 && draft.spec.width === undefined && draft.spec.frame;
      const width = draft.natural.width + (stretch ? extra : 0);
      const rect = { x, y: origin, width, height: draft.spec.height ?? height };
      windows.push(placeWindow(draft, rect, text));
      x += width + spec.gap;
    });
  }
  return windows;
}

/** The right and bottom edge of the windows and of their popovers */
function extent(windows: Array<WindowBox>): { right: number; bottom: number } {
  const boxes: Array<Rect> = windows.flatMap((window) => [
    window,
    ...window.panes.flatMap((pane) => pane.annotations.map((annotation) => annotation.box)),
  ]);
  return {
    right: Math.max(0, ...boxes.map((box) => box.x + box.width)),
    bottom: Math.max(0, ...boxes.map((box) => box.y + box.height)),
  };
}

/** The edges of the windows and of their popovers */
function bounds(windows: Array<WindowBox>): {
  left: number;
  top: number;
  right: number;
  bottom: number;
} {
  const boxes: Array<Rect> = windows.flatMap((window) => [
    window,
    ...window.panes.flatMap((pane) => pane.annotations.map((annotation) => annotation.box)),
  ]);
  if (boxes.length === 0) return { left: 0, top: 0, right: 0, bottom: 0 };
  return {
    left: Math.min(...boxes.map((box) => box.x)),
    top: Math.min(...boxes.map((box) => box.y)),
    right: Math.max(...boxes.map((box) => box.x + box.width)),
    bottom: Math.max(...boxes.map((box) => box.y + box.height)),
  };
}

/** The right and bottom edge of an extent together with more boxes */
function withRects(
  edges: { right: number; bottom: number },
  boxes: Array<Rect>,
): { right: number; bottom: number } {
  return {
    right: Math.max(edges.right, ...boxes.map((box) => box.x + box.width)),
    bottom: Math.max(edges.bottom, ...boxes.map((box) => box.y + box.height)),
  };
}

/** The edges of bounds together with more boxes */
function withBounds(
  edges: { left: number; top: number; right: number; bottom: number },
  boxes: Array<Rect>,
): { left: number; top: number; right: number; bottom: number } {
  if (boxes.length === 0) return edges;
  return {
    left: Math.min(edges.left, ...boxes.map((box) => box.x)),
    top: Math.min(edges.top, ...boxes.map((box) => box.y)),
    right: Math.max(edges.right, ...boxes.map((box) => box.x + box.width)),
    bottom: Math.max(edges.bottom, ...boxes.map((box) => box.y + box.height)),
  };
}

function withoutFixedPopovers(window: WindowBox): WindowBox {
  return {
    ...window,
    panes: window.panes.map((pane) => ({
      ...pane,
      annotations: pane.annotations.filter((annotation) => !annotation.fixed),
    })),
  };
}

function withoutPopovers(window: WindowBox): WindowBox {
  return { ...window, panes: window.panes.map((pane) => ({ ...pane, annotations: [] })) };
}

function shiftRect<RECT extends Rect>(rect: RECT, dx: number, dy: number): RECT {
  return { ...rect, x: rect.x + dx, y: rect.y + dy };
}

function shiftTitleBar(bar: TitleBarBox, dx: number, dy: number): TitleBarBox {
  return {
    ...bar,
    ...(bar.controls && { controls: shiftRect(bar.controls, dx, dy) }),
    title: shiftRect(bar.title, dx, dy),
    ...(bar.language && {
      language: { ...bar.language, x: bar.language.x + dx, y: bar.language.y + dy },
    }),
  };
}

function shiftWindow(window: WindowBox, dx: number, dy: number): WindowBox {
  if (dx === 0 && dy === 0) return window;
  return {
    ...shiftRect(window, dx, dy),
    ...(window.header && { header: shiftRect(window.header, dx, dy) }),
    ...(window.titleBar && { titleBar: shiftTitleBar(window.titleBar, dx, dy) }),
    dividers: window.dividers.map((line) => ({
      x1: line.x1 + dx,
      y1: line.y1 + dy,
      x2: line.x2 + dx,
      y2: line.y2 + dy,
    })),
    panes: window.panes.map((pane) => ({
      ...shiftRect(pane, dx, dy),
      ...(pane.tab && { tab: shiftRect(pane.tab, dx, dy) }),
      code: shiftRect(pane.code, dx, dy),
      annotations: pane.annotations.map((annotation) => ({
        ...annotation,
        anchor: { ...annotation.anchor, x: annotation.anchor.x + dx, y: annotation.anchor.y + dy },
        box: shiftRect(annotation.box, dx, dy),
      })),
    })),
  };
}

// The color of a text without its own color, by the mode
const TEXT_COLOR: Record<Mode, string> = { dark: "#ffffff", light: "#0a0a0a" };

/** The box of a text: its lines in a font, and the place of the text */
function textBox(
  text: {
    text: string;
    font: string;
    weight: number;
    size: number;
    color?: string;
    opacity: number;
    align: TextSpec["align"];
  },
  base: SceneBase,
): TextBox {
  const font = text.font === CODE_TEXT_FONT ? base.font : getSansFont(text.font);
  const weight = nearestFace(font, text.weight).weight;
  const lines = text.text.split(/\r?\n/);
  const lineHeight = text.size * TEXT_LINE_HEIGHT;
  const width = Math.max(...lines.map((line) => measureText(line, text.size, font, weight)));
  return {
    x: 0,
    y: 0,
    width,
    height: lines.length * lineHeight,
    lines,
    font,
    weight,
    size: text.size,
    lineHeight,
    color: text.color ?? TEXT_COLOR[base.mode],
    opacity: text.opacity,
    align: text.align,
  };
}

// The side of the placeholder of an image that has neither data nor a size
const PLACEHOLDER_SIZE = 64;

/** The data of an image that the renderer can draw: a data URL, not the URL of an image on the web */
function imageData(src: string | undefined): string | undefined {
  return src !== undefined && isImageSource(src) ? src : undefined;
}

/**
 * The size of an image layer from its width or height and the aspect ratio of the image. A
 * placeholder is square, unless the spec sets both sides.
 */
function imageBoxSize(
  src: string | undefined,
  set: { width?: number; height?: number },
  path: string,
): { width: number; height: number } {
  if (set.width !== undefined && set.height !== undefined)
    return { width: set.width, height: set.height };
  if (src === undefined) {
    const side = set.width ?? set.height ?? PLACEHOLDER_SIZE;
    return { width: side, height: side };
  }
  const natural = imageSize(src);
  if (!natural || natural.width <= 0 || natural.height <= 0)
    throw new SpecError([
      `${path}: The image has no size. Give it a width or a height, or give the SVG a width, a height or a viewBox.`,
    ]);
  const ratio = natural.width / natural.height;
  if (set.width !== undefined) return { width: set.width, height: set.width / ratio };
  if (set.height !== undefined) return { width: set.height * ratio, height: set.height };
  return natural;
}

type LayerKind = "window" | "image" | "text";

/** A text or an image before the layout places it, with the fields that place it */
type LayerDraft = {
  kind: "text" | "image";
  index: number;
  position: LayerPosition;
  align: TextSpec["align"];
  offset: number;
  x?: number;
  y?: number;
  box: TextBox | ImageBox;
};

/** A layer above or below the windows, where it takes space */
function inFlow(draft: LayerDraft): boolean {
  return draft.x === undefined && draft.y === undefined;
}

/** The left edge of a layer with an alignment between two edges */
function alignedX(draft: LayerDraft, left: number, right: number): number {
  const { width } = draft.box;
  if (draft.align === "left") return left;
  if (draft.align === "right") return right - width;
  return (left + right) / 2 - width / 2;
}

/**
 * Places the layers of the top and the bottom from the edges of a block: the top layers stack
 * down from the top edge, and the bottom layers from the bottom edge, each after its offset.
 */
function stackLayers<BOX extends Rect>(
  drafts: Array<LayerDraft>,
  edges: { top: number; bottom: number; left: number; right: number },
): Array<BOX> {
  let top = edges.top;
  let bottom = edges.bottom;
  return drafts.map((draft) => {
    const x = alignedX(draft, edges.left, edges.right);
    if (draft.position === "top") {
      const placed = { ...draft.box, x, y: top };
      top += draft.box.height + draft.offset;
      return placed as unknown as BOX;
    }
    const placed = { ...draft.box, x, y: bottom + draft.offset };
    bottom = placed.y + draft.box.height;
    return placed as unknown as BOX;
  });
}

/**
 * The height of the layers at the edges of an image without windows between them. The offset of a
 * layer is its space to the windows, so only the larger offset stays between the top and the bottom
 * layers, and none at the edges of the image.
 */
function edgeStackHeight(drafts: Array<LayerDraft>): number {
  const top = drafts.filter((draft) => draft.position === "top");
  const bottom = drafts.filter((draft) => draft.position === "bottom");
  const lastTop = top.at(-1)?.offset ?? 0;
  const firstBottom = bottom[0]?.offset ?? 0;
  const between = top.length > 0 && bottom.length > 0 ? Math.max(lastTop, firstBottom) : 0;
  return stackHeight(top) - lastTop + stackHeight(bottom) - firstBottom + between;
}

/** The height of the layers of a position, with the offset of each layer */
function stackHeight(drafts: Array<LayerDraft>): number {
  return drafts.reduce((sum, draft) => sum + draft.box.height + draft.offset, 0);
}

/**
 * Each layer of the spec, in its order, with its kind and its index among the layers of its kind.
 * The order of the spec is the order that paints the layers, from the back to the front.
 */
function layerRefs(spec: Spec): Array<{ kind: LayerKind; index: number; path: string }> {
  const counts: Record<LayerKind, number> = { window: 0, image: 0, text: 0 };
  return spec.layers.map((layer, place) => ({
    kind: layer.type,
    index: counts[layer.type]++,
    path: `layers.${place}`,
  }));
}

// The largest width and height of the image, as the spec allows for a set size
const MAX_IMAGE_SIZE = SPEC_LIMITS.size;

function parseRatio(ratio: string): number {
  const [width, height] = ratio.split(":").map(Number) as [number, number];
  return width / height;
}

/** Throws when the image is too large to render */
function checkImageSize(width: number, height: number): void {
  const issues: Array<string> = [];
  if (Math.ceil(width) > MAX_IMAGE_SIZE)
    issues.push(
      `The image is ${Math.ceil(width)} px wide, at most ${MAX_IMAGE_SIZE} px. Shorten the code or set a width.`,
    );
  if (Math.ceil(height) > MAX_IMAGE_SIZE)
    issues.push(
      `The image is ${Math.ceil(height)} px high, at most ${MAX_IMAGE_SIZE} px. Use fewer lines or set a height.`,
    );
  if (issues.length > 0) throw new SpecError(issues);
}

/** Validates the spec, highlights the code and places every element of the image */
export async function layout(input: unknown, options: LayoutOptions = {}): Promise<Scene> {
  const parsed = parseSpec(input);
  const theme = getTheme(parsed.theme);
  // A theme without windows that have no frame shows the window of each window
  const warnings: Array<SpecWarning> = [];
  const spec = {
    ...parsed,
    layers: parsed.layers.map((layer, index) => {
      if (layer.type !== "window" || layer.frame || theme.frameless) return layer;
      warnings.push({
        path: `layers.${index}.frame`,
        message: `The theme ${theme.name} always shows the window, so the image ignores frame: false.`,
      });
      return { ...layer, frame: true };
    }),
  };
  const mode = resolveMode(theme, spec.mode);
  const font = resolveFont({ spec, theme });
  const frame = getFrame(theme);
  // Without a background in the spec, the image gets the background preset of the theme for the mode
  const css = spec.background ?? themeBackground(theme, mode)?.css;
  const syntax = getSyntax(theme, mode);
  const windowColor = getFrameColors(theme, mode).background;
  // An ambient background starts as its base color. The code mesh needs the highlighted code first.
  const ambient = css !== undefined && isAmbientBackground(css) ? css : undefined;
  const custom =
    ambient === "ambient-theme"
      ? parseBackground(themeAmbientCss(syntax, windowColor, mode))
      : ambient && isHaloBackground(ambient)
        ? parseBackground(haloAmbientCss(syntax, windowColor, mode, ambient))
        : ambient
          ? parseBackground(ambientBase(windowColor, mode))
          : css
            ? parseBackground(css)
            : undefined;
  const baseColor = custom && backgroundBaseColor(custom);

  const base: SceneBase = {
    theme,
    mode,
    syntax,
    errorColor: await errorColor(theme, mode),
    frame: {
      ...getFrameColors(theme, mode),
      ...(baseColor && { backdrop: { from: baseColor, to: baseColor } }),
    },
    background: spec.backgroundOpacity > 0,
    backgroundOpacity: spec.backgroundOpacity,
    customBackground: custom,
    backgroundImage: imageData(spec.backgroundImage),
    ambientBlur: ambient === "ambient-blur",
    font,
    text: textMetrics(font, FONT_SIZE, LINE_HEIGHT),
    popoverText: textMetrics(font, POPOVER.fontSize, POPOVER.lineHeight),
  };

  const refs = layerRefs(spec);
  const pathOf = (kind: LayerKind, index: number) =>
    refs.find((ref) => ref.kind === kind && ref.index === index)!.path;
  const windowSpecs = spec.layers.filter((layer): layer is WindowSpec => layer.type === "window");
  const drafts = await Promise.all(
    windowSpecs.map(async (window, windowIndex) =>
      draftWindow(
        window,
        await Promise.all(
          window.panes.map((pane, paneIndex) =>
            draftPane(
              pane,
              window,
              spec,
              `${pathOf("window", windowIndex)}.panes.${paneIndex}`,
              base,
              options,
              window.frame &&
                window.titleBar !== false &&
                (window.split === "row" || paneIndex === 0),
            ),
          ),
        ),
        frame,
        font,
      ),
    ),
  );

  // A window with a position stays there. The other windows follow direction and gap.
  const positioned = (draft: WindowDraft) =>
    draft.spec.x !== undefined || draft.spec.y !== undefined;
  let flow = placeFlow(
    drafts.filter((draft) => !positioned(draft)),
    spec,
    spec.padding,
    base.text,
  );

  // The texts and images above and below the windows of the flow move the windows down, and the
  // image grows for them. Without windows in the flow, they are at the edges of the image.
  const imageSpecs = spec.layers.filter((layer): layer is ImageSpec => layer.type === "image");
  const textSpecs = spec.layers.filter((layer): layer is TextSpec => layer.type === "text");
  const layerDrafts = refs.flatMap(({ kind, index }): Array<LayerDraft> => {
    if (kind === "window") return [];
    if (kind === "image") {
      const image = imageSpecs[index]!;
      return [
        {
          kind: "image",
          index,
          position: image.position,
          align: image.align,
          offset: image.offset,
          x: image.x,
          y: image.y,
          box: {
            x: image.x ?? 0,
            y: image.y ?? 0,
            ...imageBoxSize(imageData(image.src), image, pathOf("image", index)),
            src: imageData(image.src),
            opacity: image.opacity,
          },
        },
      ];
    }
    const text = textSpecs[index]!;
    return [
      {
        kind: "text",
        index,
        position: text.position,
        align: text.align,
        offset: text.offset,
        x: text.x,
        y: text.y,
        box: { ...textBox(text, base), x: text.x ?? 0, y: text.y ?? 0 },
      },
    ];
  });
  // The texts and images of one position stack in their order in the spec
  const anchored = layerDrafts.filter(inFlow);
  let stacked: Array<Rect> = [];
  if (flow.length > 0 && anchored.length > 0) {
    const above = stackHeight(anchored.filter((draft) => draft.position === "top"));
    flow = flow.map((window) => shiftWindow(window, 0, above));
    // The layers align at the edges of the windows. Below the windows, they start below the
    // popovers that go out of their window, so that they do not cover them.
    const own = bounds(flow.map(withoutPopovers));
    const reach = bounds(flow.map(withoutFixedPopovers));
    stacked = stackLayers(anchored, {
      ...own,
      top: own.top - above,
      bottom: Math.max(own.bottom, reach.bottom),
    });
    // A layer wider than the windows must keep the padding at the left
    const left = Math.min(...stacked.map((box) => box.x));
    if (left < spec.padding) {
      const dx = spec.padding - left;
      flow = flow.map((window) => shiftWindow(window, dx, 0));
      stacked = stacked.map((box) => shiftRect(box, dx, 0));
    }
  }
  const fixed = new Map(
    drafts.flatMap((draft, index) => {
      if (!positioned(draft)) return [];
      const rect = {
        x: draft.spec.x ?? spec.padding,
        y: draft.spec.y ?? spec.padding,
        ...draft.natural,
      };
      return [[index, placeWindow(draft, rect, base.text)] as const];
    }),
  );

  // The padding is around the windows. Popovers can reach into it and outside of their window,
  // and the image grows only when a popover below its line would leave it. A popover with a fixed
  // place never changes the image, which cuts off what of it is outside.
  const placed = [...flow, ...fixed.values()];
  const windowsExtent = withRects(extent(placed.map(withoutPopovers)), stacked);
  const allExtent = withRects(extent(placed.map(withoutFixedPopovers)), stacked);
  const natural = {
    width: Math.max(windowsExtent.right + spec.padding, allExtent.right),
    height: Math.max(windowsExtent.bottom + spec.padding, allExtent.bottom),
  };
  // Without windows that follow direction and gap, the layers at the edges stack inside the
  // padding, so that the image fits them and has the padding on each side
  if (flow.length === 0) {
    natural.width = Math.max(
      natural.width,
      2 * spec.padding + Math.max(0, ...anchored.map((draft) => draft.box.width)),
    );
    natural.height = Math.max(natural.height, 2 * spec.padding + edgeStackHeight(anchored));
  }

  // A set size is the size of the image, and the image cuts off what is outside of it
  let width = spec.width ?? natural.width;
  let height = spec.height ?? natural.height;
  // The spec validation refuses an aspect ratio together with both a width and a height
  if (spec.aspectRatio) {
    const ratio = parseRatio(spec.aspectRatio);
    if (spec.width !== undefined) height = width / ratio;
    else if (spec.height !== undefined) width = height * ratio;
    else {
      // Without a set size, the windows must fit before the image grows to the ratio
      checkImageSize(width, height);
      if (width / height < ratio) width = height * ratio;
      else height = width / ratio;
    }
    // A ratio far from the shape of the windows must not make an image too large to render
    if (Math.ceil(width) > MAX_IMAGE_SIZE || Math.ceil(height) > MAX_IMAGE_SIZE)
      throw new SpecError([
        `aspectRatio: The ratio ${spec.aspectRatio} makes an image of ${Math.ceil(width)} x ${Math.ceil(height)} px, at most ${MAX_IMAGE_SIZE} px on each side. Use a ratio nearer to the shape of the windows, or a smaller width or height.`,
      ]);
  }
  checkImageSize(width, height);

  // The windows that follow direction and gap stay centered when the image size or ratio changes.
  // Their popovers do not count for the center, so a window stays in place while its popover moves.
  // The windows move only as far as needed to keep their padding and the popovers below their
  // lines in the image.
  const own = withBounds(bounds(flow.map(withoutPopovers)), stacked);
  const all = withBounds(bounds(flow.map(withoutFixedPopovers)), stacked);
  const center = (
    size: number,
    naturalSize: number,
    windowsEnd: number,
    edges: { start: number; end: number; popoverStart: number; popoverEnd: number },
  ) => {
    const min = Math.max(spec.padding - edges.start, -edges.popoverStart);
    const max = Math.min(size - spec.padding - edges.end, size - edges.popoverEnd);
    if (min > max) return (size - naturalSize) / 2;
    return Math.min(max, Math.max(min, (size - windowsEnd - spec.padding) / 2));
  };
  const dx = center(width, natural.width, windowsExtent.right, {
    start: own.left,
    end: own.right,
    popoverStart: all.left,
    popoverEnd: all.right,
  });
  const dy = center(height, natural.height, windowsExtent.bottom, {
    start: own.top,
    end: own.bottom,
    popoverStart: all.top,
    popoverEnd: all.bottom,
  });
  const shifted = flow.map((window) => shiftWindow(window, dx, dy));
  const windows = drafts.map((_, index) => fixed.get(index) ?? shifted.shift()!);

  // The layers at the edges of the image, when no window follows direction and gap
  const edgeLayers =
    flow.length === 0
      ? stackLayers<Rect>(anchored, {
          top: spec.padding,
          bottom:
            height -
            spec.padding -
            stackHeight(anchored.filter((draft) => draft.position === "bottom")),
          left: spec.padding,
          right: width - spec.padding,
        })
      : stacked.map((box) => shiftRect(box, dx, dy));
  const images: Array<ImageBox> = [];
  const texts: Array<TextBox> = [];
  for (const draft of layerDrafts) {
    const box = inFlow(draft) ? edgeLayers.shift()! : draft.box;
    if (draft.kind === "image") images[draft.index] = box as ImageBox;
    else texts[draft.index] = box as TextBox;
  }

  const lines = windows.flatMap((window) => window.panes.flatMap((pane) => pane.lines));
  return {
    ...base,
    ...(ambient === "ambient-code" && {
      customBackground: parseBackground(codeAmbientCss(lines, syntax, windowColor, mode)),
    }),
    width: Math.ceil(width),
    height: Math.ceil(height),
    windows,
    texts,
    images,
    layers: refs.map(({ kind, index }) => ({ kind, index })),
    warnings,
  };
}
