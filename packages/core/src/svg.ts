import { bytesToBase64 } from "./base64.ts";
import { cssFontFamily, type Font, type FontFace, nearestFace, UI_FONT } from "./fonts/index.ts";
import { attrs, blend, escapeXml, round, roundedRect, textAttrs } from "./frames/draw.ts";
import { type FrameContext, getFrame } from "./frames/index.ts";
import { backgroundSvg } from "./gradient.ts";
import type { HighlightedLine } from "./highlight/index.ts";
import type { Icon } from "./icons/index.ts";
import type { Mode } from "./themes/index.ts";
import {
  type AnnotationBox,
  type ImageBox,
  cellCount,
  type PaneBox,
  POPOVER,
  type Rect,
  type Scene,
  TAB_HEADER,
  type TextBox,
  type TextMetrics,
  type WindowBox,
} from "./layout.ts";
import { type ImageMetadata, svgMetadata } from "./metadata.ts";

// The weights of the font of the user interface that the windows use
const UI_WEIGHTS = [400, 500];

/**
 * The fonts that a scene uses, each with only the faces that it uses: the code font, the font of
 * the user interface and the faces of the texts
 */
export function sceneFonts(scene: Scene): Array<Font> {
  const uses: Array<[Font, (face: FontFace) => boolean]> = [
    [scene.font, () => true],
    [UI_FONT, (face) => UI_WEIGHTS.includes(face.weight)],
    ...scene.texts.map((text): [Font, (face: FontFace) => boolean] => [
      text.font,
      (face) => face.weight === text.weight && !face.italic,
    ]),
  ];
  const fonts = new Map<string, Font>();
  for (const [font, used] of uses) {
    const faces = font.faces.filter(
      (face) => used(face) || fonts.get(font.id)?.faces.includes(face),
    );
    fonts.set(font.id, { ...font, faces });
  }
  return [...fonts.values()];
}

export type SvgOptions = {
  /**
   * Font files to embed as @font-face rules, by their path relative to the fonts directory.
   * Embedded fonts make the SVG look right in any viewer. resvg ignores them and uses its own font buffers.
   */
  embedFonts?: Map<string, Uint8Array>;
  /** Writes a metadata element with the spec and the editor link. false or no value writes none. */
  metadata?: ImageMetadata | false;
};

function fontFaceRules(font: Font, files: Map<string, Uint8Array>): string {
  return font.faces
    .filter((face) => files.has(face.file))
    .map((face) => {
      const data = bytesToBase64(files.get(face.file)!);
      const style = face.italic ? "italic" : "normal";
      return `@font-face{font-family:ci-${font.id};font-weight:${face.weight};font-style:${style};src:url(data:font/ttf;base64,${data}) format("truetype")}`;
    })
    .join("");
}

/**
 * Writes one line of code. Every visible character gets its own x position on the cell grid,
 * so the layout does not depend on how a renderer shapes or spaces the text. Wide and astral
 * characters get their own element, because some renderers count x positions per UTF-16 unit.
 */
/**
 * A wavy line from x over the width, as an editor draws below an error: half waves of a fixed
 * length, so that the wave looks the same under short and long text.
 */
function wavyLine(x: number, y: number, width: number, fontSize: number, color: string): string {
  const half = fontSize * 0.2;
  const height = fontSize * 0.11;
  const count = Math.max(2, Math.round(width / half));
  const step = width / count;
  let d = `M${round(x)} ${round(y)} q${round(step / 2)} ${round(-height)} ${round(step)} 0`;
  for (let i = 1; i < count; i++) d += ` t${round(step)} 0`;
  return `<path ${attrs({ d, fill: "none", stroke: color, "stroke-width": round(Math.max(1, fontSize / 14)), "stroke-linecap": "round" })}/>`;
}

function renderLine(
  scene: Scene,
  line: HighlightedLine,
  origin: { x: number; y: number },
  text: TextMetrics,
  out: Array<string>,
) {
  const { cellWidth, baseline, fontSize } = text;
  const y = origin.y + baseline;
  let column = 0;

  for (const token of line) {
    const xs: Array<number> = [];
    let content = "";
    const start = column;
    // The fill of a mark is behind the text, over the full height of the line
    if (token.background) {
      let cells = 0;
      for (const char of token.content) cells += cellCount(char);
      out.push(
        roundedRect(
          {
            x: origin.x + start * cellWidth,
            y: origin.y,
            width: cells * cellWidth,
            height: text.lineHeight,
          },
          0,
          { fill: token.background },
        ),
      );
    }
    const flush = () => {
      if (!content) return;
      const style = textAttrs(scene.font, token, fontSize);
      out.push(
        `<text ${attrs({ x: xs.map(round).join(" "), y, fill: token.color, ...style })}>${escapeXml(content)}</text>`,
      );
      xs.length = 0;
      content = "";
    };

    for (const char of token.content) {
      const cells = cellCount(char);
      const x = origin.x + column * cellWidth;
      column += cells;
      if (char === " ") continue;
      if (cells > 1 || char.length > 1) {
        flush();
        xs.push(x);
        content = char;
        flush();
        continue;
      }
      xs.push(x);
      content += char;
    }
    flush();

    // Lines are rectangles, because renderers draw text-decoration in different places
    const thickness = Math.max(1, fontSize / 15);
    const x = origin.x + start * cellWidth;
    const width = (column - start) * cellWidth;
    // A line over code of several colors has one color: the color of its mark, else the text color
    const lineColor = token.markColor ?? scene.syntax.foreground;
    if (token.underline) {
      const top = y + fontSize * 0.16;
      out.push(roundedRect({ x, y: top, width, height: thickness }, 0, { fill: lineColor }));
    }
    if (token.strikethrough) {
      const top = y - fontSize * 0.3 - thickness / 2;
      out.push(roundedRect({ x, y: top, width, height: thickness }, 0, { fill: lineColor }));
    }
    if (token.wavy) {
      // Without a color of its own, the wave has the red of errors and the text keeps its color
      const color = token.markColor ?? scene.errorColor;
      out.push(wavyLine(x, y + fontSize * 0.25, width, fontSize, color));
    }
  }
}

// The opacity of the color of a highlight over its lines
const HIGHLIGHT_TINT = 0.16;

// A title bar of its own is lighter than the window in dark mode, and darker in light mode
const TITLE_BAR_RAISE: Record<Mode, string> = {
  dark: "rgba(255, 255, 255, 0.04)",
  light: "rgba(0, 0, 0, 0.03)",
};

function renderPane(scene: Scene, pane: PaneBox, id: string, out: Array<string>) {
  const { lineHeight, fontSize, baseline } = scene.text;
  const top = pane.code.y + pane.codeTop;

  // A pane smaller than its code cuts the code off at its edges
  if (pane.clipped) {
    out.push(`<clipPath id="${id}">${roundedRect(pane.code, 0)}</clipPath>`);
    out.push(`<g clip-path="url(#${id})">`);
  }

  for (const [line, color] of pane.highlighted) {
    if (line < 1 || line > pane.lines.length) continue;
    const y = top + (line - 1) * lineHeight;
    const row = { x: pane.code.x, y, width: pane.code.width, height: lineHeight };
    // A highlight with its own color is a tint of it, with a bar in the full color at the left
    out.push(
      color
        ? roundedRect(row, 0, { fill: color, "fill-opacity": HIGHLIGHT_TINT })
        : roundedRect(row, 0, { fill: scene.frame.highlight }),
    );
    out.push(
      color
        ? roundedRect({ ...row, width: 3 }, 0, { fill: color })
        : roundedRect({ ...row, width: 2 }, 0, { fill: scene.frame.highlightBorderLine }),
    );
  }

  if (pane.lineNumbers) {
    // Right aligned 18px before the code
    const x = pane.code.x + pane.gutter - 18;
    const style = textAttrs(scene.font, {}, fontSize);
    pane.lines.forEach((_, index) => {
      out.push(
        `<text ${attrs({ x, y: top + index * lineHeight + baseline, fill: scene.frame.lineNumber, "text-anchor": "end", ...style })}>${index + 1}</text>`,
      );
    });
  }

  pane.lines.forEach((line, index) => {
    const origin = { x: pane.code.x + pane.gutter, y: top + index * lineHeight };
    renderLine(scene, line, origin, scene.text, out);
  });

  if (pane.clipped) out.push("</g>");

  if (pane.tab) {
    const { tab } = pane;
    let x = tab.x + TAB_HEADER.paddingX;
    if (pane.icon) {
      const y = tab.y + (tab.height - TAB_HEADER.icon) / 2;
      out.push(renderIcon(pane.icon, x, y, TAB_HEADER.icon, scene.frame.title));
      x += TAB_HEADER.icon + TAB_HEADER.iconGap;
    }
    if (pane.title) {
      const style = textAttrs(UI_FONT, {}, TAB_HEADER.titleSize);
      out.push(
        `<text ${attrs({ x, y: tab.y + tab.height / 2, fill: scene.frame.title, "dominant-baseline": "central", ...style })}>${escapeXml(pane.title)}</text>`,
      );
    }
    out.push(
      `<line ${attrs({ x1: tab.x, y1: tab.y + tab.height - 0.5, x2: tab.x + tab.width, y2: tab.y + tab.height - 0.5, stroke: scene.frame.divider })}/>`,
    );
  }
}

function renderIcon(icon: Icon, x: number, y: number, size: number, color: string): string {
  const transform = `translate(${round(x)} ${round(y)}) scale(${round(size / 24)})`;
  const paint =
    icon.style === "fill"
      ? { fill: color }
      : {
          fill: "none",
          stroke: color,
          "stroke-width": 2,
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
        };
  return `<g ${attrs({ transform, ...paint })}>${icon.body}</g>`;
}

/** The context of a window: a window with its own background replaces the background of the theme */
function windowContext(context: FrameContext, window: WindowBox): FrameContext {
  if (!window.background) return context;
  const frame = { ...context.scene.frame, background: window.background };
  return { ...context, scene: { ...context.scene, frame } };
}

// A popover without its own background stands out from the window: lighter in dark mode, darker in light mode
const POPOVER_RAISE: Record<Mode, string> = {
  dark: "rgba(255, 255, 255, 0.08)",
  light: "rgba(0, 0, 0, 0.04)",
};

function renderWindow(parent: FrameContext, window: WindowBox, index: number, out: Array<string>) {
  const context = windowContext(parent, window);
  const { scene } = context;
  const frame = getFrame(scene.theme);

  // A window-less group shows only the code
  if (!window.frame) {
    window.panes.forEach((pane, i) => renderPane(scene, pane, `pane-${index}-${i}`, out));
    return;
  }

  out.push(frame.body(context, window));
  out.push(`<g clip-path="url(#window-${index})">`);
  if (window.header && window.solidTitleBar)
    out.push(roundedRect(window.header, 0, { fill: TITLE_BAR_RAISE[scene.mode] }));
  if (window.header) out.push(frame.header(context, window));

  window.panes.forEach((pane, i) => renderPane(scene, pane, `pane-${index}-${i}`, out));
  // One line below the title bar, for the tabs that follow it, for a title bar of its own, or for
  // panes side by side, so that the lines between the panes end at a line
  const sideBySide = window.dividers.some((divider) => divider.x1 === divider.x2);
  if (
    window.header &&
    (window.solidTitleBar || sideBySide || window.panes.some((pane) => pane.tab))
  ) {
    const y = window.header.y + window.header.height - 0.5;
    out.push(
      `<line ${attrs({ x1: window.header.x, y1: y, x2: window.header.x + window.header.width, y2: y, stroke: scene.frame.divider })}/>`,
    );
  }
  for (const divider of window.dividers)
    out.push(`<line ${attrs({ ...divider, stroke: scene.frame.divider })}/>`);
  out.push("</g>");
  out.push(frame.border(context, window));
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

function renderPopover(
  context: FrameContext,
  annotation: AnnotationBox,
  id: string,
  out: Array<string>,
) {
  const { scene } = context;
  const { box, lines } = annotation;
  const { frame, mode } = scene;
  // The popover is opaque, so it takes the color that the translucent window has over the background
  const below = !scene.background
    ? mode === "dark"
      ? "#000000"
      : "#ffffff"
    : scene.customBackground !== undefined
      ? scene.frame.backdrop.from
      : getFrame(scene.theme).base(context);

  out.push(
    roundedRect({ ...box, y: box.y + 8 }, POPOVER.radius, {
      fill: "black",
      "fill-opacity": 0.25,
      filter: "url(#popover-shadow)",
    }),
  );
  out.push(
    roundedRect(box, POPOVER.radius, {
      fill: annotation.background ?? blend(POPOVER_RAISE[mode], blend(frame.background, below)),
      stroke: frame.divider,
      "stroke-width": 1,
    }),
  );
  // A popover smaller than its code cuts the code off at its edges
  if (annotation.clipped) {
    out.push(`<clipPath id="${id}">${roundedRect(box, POPOVER.radius)}</clipPath>`);
    out.push(`<g clip-path="url(#${id})">`);
  }
  lines.forEach((line, index) => {
    const origin = {
      x: box.x + annotation.padding.x,
      y: box.y + annotation.padding.y + index * POPOVER.lineHeight,
    };
    renderLine(scene, line, origin, scene.popoverText, out);
  });
  if (annotation.clipped) out.push("</g>");
}

// The gray of a placeholder, which shows on dark and on light backgrounds
const PLACEHOLDER_COLOR = "#808080";

/** A dashed box with a picture sign in its middle, for an image without data */
function placeholder(image: ImageBox): string {
  const { x, y, width, height } = image;
  const box = `<rect ${attrs({
    x: round(x),
    y: round(y),
    width: round(width),
    height: round(height),
    rx: 4,
    fill: `${PLACEHOLDER_COLOR}26`,
    stroke: PLACEHOLDER_COLOR,
    "stroke-opacity": 0.6,
    "stroke-dasharray": "4 3",
  })}/>`;
  // The sign: a sun and two mountains, in a square of 40% of the shorter side
  const side = Math.min(width, height) * 0.4;
  if (side < 8) return box;
  const cx = x + width / 2;
  const cy = y + height / 2;
  const at = (dx: number, dy: number) => `${round(cx + dx * side)} ${round(cy + dy * side)}`;
  const mountains = `M${at(-0.5, 0.35)}L${at(-0.15, -0.05)}L${at(0.08, 0.18)}L${at(0.22, 0.02)}L${at(0.5, 0.35)}Z`;
  const sign = `<circle ${attrs({ cx: round(cx + 0.25 * side), cy: round(cy - 0.25 * side), r: round(side * 0.1) })} fill="${PLACEHOLDER_COLOR}" fill-opacity="0.6"/><path d="${mountains}" fill="${PLACEHOLDER_COLOR}" fill-opacity="0.6"/>`;
  return box + sign;
}

function renderImage(image: ImageBox, out: Array<string>) {
  if (!image.src) {
    const shape = placeholder(image);
    out.push(image.opacity < 1 ? `<g opacity="${round(image.opacity)}">${shape}</g>` : shape);
    return;
  }
  out.push(
    `<image ${attrs({
      x: round(image.x),
      y: round(image.y),
      width: round(image.width),
      height: round(image.height),
      opacity: image.opacity < 1 ? round(image.opacity) : undefined,
      preserveAspectRatio: "none",
    })} href="${image.src}"/>`,
  );
}

const TEXT_ANCHOR = { left: undefined, center: "middle", right: "end" } as const;

/** Writes each line of a text, aligned in the box of the text */
function renderText(text: TextBox, out: Array<string>) {
  const face = nearestFace(text.font, text.weight);
  const x =
    text.align === "left"
      ? text.x
      : text.align === "right"
        ? text.x + text.width
        : text.x + text.width / 2;
  text.lines.forEach((line, index) => {
    if (!line.trim()) return;
    out.push(
      `<text ${attrs({
        x: round(x),
        y: round(text.y + (index + 0.5) * text.lineHeight),
        fill: text.color,
        "fill-opacity": text.opacity < 1 ? round(text.opacity) : undefined,
        "text-anchor": TEXT_ANCHOR[text.align],
        "dominant-baseline": "central",
        "font-family": cssFontFamily(text.font, face),
        "font-size": round(text.size),
        "font-weight": face.weight,
        "xml:space": "preserve",
      })}>${escapeXml(line)}</text>`,
    );
  });
}

// How much larger the blurred copy of the code is than the window, so that its colors reach out
const AMBIENT_SCALE = 1.6;
// How much thicker the glyphs of the blurred copy are, as a stroke on both sides of each outline
const AMBIENT_STROKE = 8;

/**
 * Gives each filled shape a stroke in its fill color, so that it is thicker. A dilate filter does
 * the same, but resvg needs much time for it at a large scale, and a stroke is almost free.
 */
function thicken(markup: string): string {
  return markup.replace(
    / fill="(#[0-9a-fA-F]{3,8}|rgba?\([^)"]*\))"/g,
    ` fill="$1" stroke="$1" stroke-width="${AMBIENT_STROKE}" stroke-linejoin="round"`,
  );
}

/**
 * Draws the code of each window again behind it: larger, with thicker glyphs, a strong blur and
 * more saturation, so that the colors of the code glow around the window.
 */
function renderAmbientBlur(scene: Scene, defs: Array<string>, body: Array<string>) {
  const blur = Math.round(Math.min(scene.width, scene.height) / 12);
  // In light mode the colors become pastel, as dark text would give muddy spots
  const pastel =
    scene.mode === "light"
      ? `<feComponentTransfer>${["R", "G", "B"].map((c) => `<feFunc${c} type="linear" slope="0.5" intercept="0.5"/>`).join("")}</feComponentTransfer>`
      : "";
  /**
   * The filter region is the whole image: a region relative to the code would be only a few lines
   * high for short code, and would cut the glow off at straight edges.
   */
  defs.push(
    `<filter id="ambient-blur" filterUnits="userSpaceOnUse" x="0" y="0" width="${scene.width}" height="${scene.height}" color-interpolation-filters="sRGB">` +
      `<feGaussianBlur stdDeviation="${blur}"/>` +
      `<feColorMatrix type="saturate" values="1.8"/>` +
      pastel +
      `<feComponentTransfer><feFuncA type="linear" slope="2.5"/></feComponentTransfer>` +
      `</filter>`,
  );
  scene.windows.forEach((window, index) => {
    const cx = round(window.x + window.width / 2);
    /**
     * The copy grows around the middle of the code lines. The middle of the window is higher than
     * the code because of the title bar, so the copy of short code would glow only below the window.
     */
    const rows = window.panes.map((pane) => {
      const top = pane.code.y + pane.codeTop;
      const bottom = Math.min(
        top + pane.lines.length * scene.text.lineHeight,
        pane.code.y + pane.code.height,
      );
      return { top, bottom };
    });
    const top = Math.min(...rows.map((row) => row.top));
    const bottom = Math.max(...rows.map((row) => row.bottom));
    const cy = round(rows.length > 0 ? (top + bottom) / 2 : window.y + window.height / 2);
    const out: Array<string> = [];
    window.panes.forEach((pane, i) => renderPane(scene, pane, `ambient-${index}-${i}`, out));
    body.push(
      `<g filter="url(#ambient-blur)"><g transform="translate(${cx} ${cy}) scale(${AMBIENT_SCALE}) translate(${-cx} ${-cy})">${thicken(out.join(""))}</g></g>`,
    );
  });
}

/** Writes the scene as a standalone SVG document */
export function toSvg(scene: Scene, options: SvgOptions = {}): string {
  const { width, height, windows } = scene;
  const defs: Array<string> = [];
  const body: Array<string> = [];
  const frame = getFrame(scene.theme);
  const used = new Set<string>();
  const context: FrameContext = {
    scene,
    mode: scene.mode,
    id: (name) => {
      const base = `frame-${name.replace(/[^\w-]/g, "_")}`;
      let id = base;
      for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
      used.add(id);
      return id;
    },
  };

  if (options.embedFonts) {
    defs.push(
      `<style>${sceneFonts(scene)
        .map((font) => fontFaceRules(font, options.embedFonts!))
        .join("")}</style>`,
    );
  }

  windows.forEach((window, index) => {
    defs.push(`<clipPath id="window-${index}">${roundedRect(window, window.radius)}</clipPath>`);
  });

  if (scene.background) {
    const fill = scene.customBackground
      ? backgroundSvg(scene.customBackground, { x: 0, y: 0, width, height }, context.id)
      : frame.background(context);
    // The picture covers the image as CSS "cover" does: it keeps its aspect ratio and its middle
    const picture = scene.backgroundImage
      ? `<image ${attrs({ x: 0, y: 0, width, height, preserveAspectRatio: "xMidYMid slice" })} href="${scene.backgroundImage}"/>`
      : "";
    const background = fill + picture;
    body.push(
      scene.backgroundOpacity < 1
        ? `<g opacity="${round(scene.backgroundOpacity)}">${background}</g>`
        : background,
    );
    if (scene.ambientBlur) renderAmbientBlur(scene, defs, body);
    for (const window of windows) body.push(frame.behind(context, window));
  }

  // The popovers of a window come after it, and wait for the later windows that do not overlap it,
  // so that only a window in front of their own window hides them. A text or an image later in
  // the paint order is in front of all popovers before it.
  const hasPopovers = windows.some((window) =>
    window.panes.some((pane) => pane.annotations.length > 0),
  );
  if (hasPopovers) {
    defs.push(
      '<filter id="popover-shadow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="12"/></filter>',
    );
  }
  let popoverIndex = 0;
  let waiting: Array<WindowBox> = [];
  const drawPopovers = (owners: Array<WindowBox>) => {
    for (const window of owners) {
      const popoverContext = windowContext(context, window);
      for (const pane of window.panes)
        for (const annotation of pane.annotations)
          renderPopover(popoverContext, annotation, `popover-${popoverIndex++}`, body);
    }
  };
  for (const layer of scene.layers) {
    if (layer.kind !== "window") {
      drawPopovers(waiting);
      waiting = [];
      if (layer.kind === "image") renderImage(scene.images[layer.index]!, body);
      else renderText(scene.texts[layer.index]!, body);
      continue;
    }
    const window = windows[layer.index]!;
    const behind = waiting.filter((owner) => overlaps(owner, window));
    drawPopovers(behind);
    waiting = waiting.filter((owner) => !behind.includes(owner));
    renderWindow(context, window, layer.index, body);
    waiting.push(window);
  }
  drawPopovers(waiting);

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    ...(options.metadata ? [svgMetadata(options.metadata)] : []),
    `<defs>${defs.join("")}</defs>`,
    ...body.filter(Boolean),
    "</svg>",
  ].join("\n");
}
