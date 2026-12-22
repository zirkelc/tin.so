import {
  type BackgroundSpec,
  cellCount,
  DEFAULT_LAYER_POSITION,
  getSansFont,
  measureText,
  highlightColors,
  MARK_STYLES,
  type ImageInput,
  inferLanguage,
  LATEST_SPEC_VERSION,
  type LayerInput,
  migrateSpec,
  minWindowWidth,
  normalizeCode,
  PRESET_MARK,
  resolveLanguage,
  SPEC_LIMITS,
  type SpecInput,
  type TextInput,
  type WindowInput,
} from "@tin.so/core";

export type { ImageInput, TextInput, WindowInput };

/**
 * Changes fields of the background. A field with the value undefined goes away, and so does an
 * opacity of 1, the default. A new picture is no longer the picture of a preset, so it loses the
 * mark of the preset. A background without fields goes away.
 */
export function withBackground(spec: SpecInput, change: Partial<BackgroundSpec>): SpecInput {
  const { background: current, ...rest } = spec;
  const marked = current as (BackgroundSpec & { [PRESET_MARK]?: string }) | undefined;
  const merged: Record<string, unknown> = { ...marked, ...change };
  if ("image" in change && change.image !== marked?.image) delete merged[PRESET_MARK];
  const background = Object.fromEntries(
    Object.entries(merged).filter(
      ([key, value]) => value !== undefined && !(key === "opacity" && value === 1),
    ),
  );
  return Object.keys(background).length === 0 ? rest : { ...rest, background };
}

/** The kind of a layer: a window, a text or an image */
export type LayerKind = LayerInput["type"];
type KindInput<KIND extends LayerKind> = Extract<LayerInput, { type: KIND }>;

/** The layers of a kind, in their order in the spec */
export function layersOf<KIND extends LayerKind>(
  spec: SpecInput,
  kind: KIND,
): Array<KindInput<KIND>> {
  return spec.layers.filter((layer): layer is KindInput<KIND> => layer.type === kind);
}

/** The windows of the spec, in their order */
export function windowsOf(spec: SpecInput): Array<WindowInput> {
  return layersOf(spec, "window");
}

/**
 * Changes each layer of a kind. The change gets the index of the layer among the layers of its
 * kind, and removes the layer when it gives undefined. The layers keep their places in the list.
 */
export function mapLayers<KIND extends LayerKind>(
  spec: SpecInput,
  kind: KIND,
  change: (layer: KindInput<KIND>, index: number) => KindInput<KIND> | undefined,
): SpecInput {
  let index = 0;
  const layers = spec.layers.flatMap((layer) => {
    if (layer.type !== kind) return [layer];
    const changed = change(layer as KindInput<KIND>, index++);
    return changed ? [changed] : [];
  });
  return { ...spec, layers };
}

/** The reference of each layer, in the order of the list, from the back to the front */
export function layerRefs(spec: SpecInput): Array<AnyLayerRef> {
  const counts = { window: 0, text: 0, image: 0 };
  return spec.layers.map((layer) => ({ kind: layer.type, index: counts[layer.type]++ }));
}

/** The layer of a reference */
export function layerAt(spec: SpecInput, ref: AnyLayerRef): LayerInput | undefined {
  return layersOf(spec, ref.kind)[ref.index];
}

/**
 * Adds layers at a place in the list, at the end by default, so that they are in front of the
 * others. Gives the spec and the references of the new layers.
 */
export function addLayers(
  spec: SpecInput,
  added: Array<LayerInput>,
  at: number = spec.layers.length,
): { spec: SpecInput; refs: Array<AnyLayerRef> } {
  const layers = [...spec.layers.slice(0, at), ...added, ...spec.layers.slice(at)];
  const next = { ...spec, layers };
  const refs = layerRefs(next).slice(at, at + added.length);
  return { spec: next, refs };
}

/**
 * The references of some layers after a change of the spec that kept the layer objects, such as a
 * new order. A layer that the new spec does not have has no reference.
 */
export function followRefs(
  before: SpecInput,
  after: SpecInput,
  refs: ReadonlyArray<AnyLayerRef>,
): Array<AnyLayerRef> {
  return refs.flatMap((ref) => {
    const layer = layerAt(before, ref);
    const index = layer ? layersOf(after, ref.kind).indexOf(layer as never) : -1;
    return index === -1 ? [] : [{ kind: ref.kind, index }];
  });
}

/** A new spec, or a function that makes it from the current spec when the change is applied */
export type SpecUpdate = SpecInput | ((spec: SpecInput) => SpecInput);

// The updates that are one undo step alone
const OWN_STEPS = new WeakSet<(spec: SpecInput) => SpecInput>();

/** Marks an update as one undo step alone, which quick changes before and after it do not join */
export function asOwnStep(update: (spec: SpecInput) => SpecInput): SpecUpdate {
  OWN_STEPS.add(update);
  return update;
}

/** true when the update is one undo step alone */
export function isOwnStep(update: SpecUpdate): boolean {
  return typeof update === "function" && OWN_STEPS.has(update);
}
export type PaneInput = WindowInput["panes"][number];

export function updateWindow(
  spec: SpecInput,
  windowIndex: number,
  update: (window: WindowInput) => WindowInput,
): SpecInput {
  return mapLayers(spec, "window", (window, index) =>
    index === windowIndex ? update(window) : window,
  );
}

export function updatePane(
  spec: SpecInput,
  windowIndex: number,
  paneIndex: number,
  update: (pane: PaneInput) => PaneInput,
): SpecInput {
  return updateWindow(spec, windowIndex, (window) => ({
    ...window,
    panes: window.panes.map((pane, index) => (index === paneIndex ? update(pane) : pane)),
  }));
}

type HighlightInput = NonNullable<PaneInput["highlight"]>;

/**
 * Highlight entries from the color of each line: a line of the theme highlight is a number, and
 * lines next to each other with the same color are one entry with a range.
 */
function highlightEntries(colors: Map<number, string | undefined>): HighlightInput {
  const entries: HighlightInput = [];
  const lines = [...colors.keys()].sort((a, b) => a - b);
  for (let i = 0; i < lines.length; i++) {
    const start = lines[i]!;
    const color = colors.get(start);
    if (color === undefined) {
      entries.push(start);
      continue;
    }
    let end = start;
    while (lines[i + 1] === end + 1 && colors.get(end + 1) === color) end = lines[++i]!;
    entries.push({ lines: end === start ? start : `${start}-${end}`, color });
  }
  return entries;
}

/** Adds the line to the highlighted lines, or removes it. Ranges are expanded to single lines. */
export function toggleHighlight(pane: PaneInput, line: number): PaneInput {
  const colors = highlightColors(pane.highlight ?? []);
  if (colors.has(line)) colors.delete(line);
  else colors.set(line, undefined);
  return { ...pane, highlight: highlightEntries(colors) };
}

/** Highlights the lines in the color, or in the highlight of the theme without a color */
export function setHighlightColor(
  pane: PaneInput,
  from: number,
  to: number,
  color: string | undefined,
): PaneInput {
  const colors = highlightColors(pane.highlight ?? []);
  for (let line = from; line <= to; line++) colors.set(line, color);
  return { ...pane, highlight: highlightEntries(colors) };
}

/** Whether all lines have a highlight in the color, or in the theme color without a color */
export function hasHighlightColor(
  pane: PaneInput,
  from: number,
  to: number,
  color: string | undefined,
): boolean {
  const colors = highlightColors(pane.highlight ?? []);
  for (let line = from; line <= to; line++) {
    if (!colors.has(line) || colors.get(line) !== color) return false;
  }
  return true;
}

/** Removes the highlight of the lines */
export function removeHighlight(pane: PaneInput, from: number, to: number): PaneInput {
  const colors = highlightColors(pane.highlight ?? []);
  for (let line = from; line <= to; line++) colors.delete(line);
  return { ...pane, highlight: highlightEntries(colors) };
}

/**
 * Sets the line numbers of the image. The value is explicit, because a theme can show line numbers
 * by default, and the panes lose their own values, so that every pane follows the switch.
 */
export function setLineNumbers(spec: SpecInput, lineNumbers: boolean): SpecInput {
  return mapLayers({ ...spec, lineNumbers }, "window", (window) => ({
    ...window,
    panes: window.panes.map(({ lineNumbers: _lineNumbers, ...pane }) => pane),
  }));
}

/**
 * The title that the title bar shows and edits. A single pane without a tab shows its own title
 * there, so the title bar edits the pane title, which also gives the language.
 */
export function titleBarTarget(window: WindowInput): "window" | "pane" {
  return window.panes.length === 1 && !window.tabs && window.title === undefined
    ? "pane"
    : "window";
}

export type MarkStyle = NonNullable<PaneInput["marks"]>[number]["style"];

/** A part of one line, found again by its text and its occurrence in the line */
export type LinePart = { line: number; match: string; occurrence: number };

/** A pane or a popover: code with marks on it */
export type Marked = { code: string; marks?: PaneInput["marks"] };

/** The lines of a selection in the code, from 1, with the end line included */
export function selectionLines(code: string, start: number, end: number): [number, number] {
  const lineAt = (offset: number) => code.slice(0, offset).split("\n").length;
  // A selection that ends at the start of a line does not include that line
  const last = end > start && code[end - 1] === "\n" ? end - 1 : end;
  return [lineAt(start), lineAt(last)];
}

/**
 * The selected text of each line, without the indentation and the spaces at the end. Each part
 * keeps its occurrence in the line, so that it stays the same text when the line has it twice.
 */
export function selectionParts(code: string, start: number, end: number): Array<LinePart> {
  const parts: Array<LinePart> = [];
  let offset = 0;
  code.split("\n").forEach((text, index) => {
    const from = Math.max(start, offset) - offset;
    const to = Math.min(end, offset + text.length) - offset;
    offset += text.length + 1;
    if (to <= from) return;
    const lead = text.slice(from, to).length - text.slice(from, to).trimStart().length;
    const match = text.slice(from + lead, to).trimEnd();
    if (!match) return;
    parts.push({ line: index + 1, match, occurrence: occurrenceAt(text, match, from + lead) });
  });
  return parts;
}

/** Which occurrence of the match starts at the index, from 1 */
function occurrenceAt(text: string, match: string, index: number): number {
  let occurrence = 0;
  let found = -1;
  do {
    found = text.indexOf(match, found + 1);
    occurrence++;
  } while (found !== -1 && found < index);
  return occurrence;
}

/** The start and end of a part in its line, or undefined when the line does not have it */
export function partRange(code: string, part: LinePart): [number, number] | undefined {
  const text = code.split("\n")[part.line - 1];
  if (text === undefined) return undefined;
  let index = -1;
  for (let found = 0; found < (part.occurrence ?? 1); found++) {
    index = text.indexOf(part.match, index + 1);
    if (index === -1) return undefined;
  }
  return [index, index + part.match.length];
}

const samePart = (a: LinePart, b: Partial<LinePart>) =>
  a.line === b.line && a.match === b.match && a.occurrence === (b.occurrence ?? 1);

/** Adds the style to all parts, or removes it when all parts have it */
export function toggleMark<MARKED extends Marked>(
  pane: MARKED,
  parts: Array<LinePart>,
  style: MarkStyle,
): MARKED & Marked {
  const marks = pane.marks ?? [];
  const has = (part: LinePart) =>
    marks.some((mark) => mark.style === style && samePart(part, mark));
  if (parts.every(has)) {
    return {
      ...pane,
      marks: marks.filter((mark) => mark.style !== style || !parts.some((p) => samePart(p, mark))),
    };
  }
  return {
    ...pane,
    marks: [...marks, ...parts.filter((part) => !has(part)).map((part) => ({ ...part, style }))],
  };
}

export type MarkColorKind = "color" | "background";

/**
 * Gives the parts a text color or a fill, or removes it with undefined. The color goes into a mark
 * of its own, so that a style of the same part stays when the color changes.
 */
export function setMarkColor<MARKED extends Marked>(
  pane: MARKED,
  parts: Array<LinePart>,
  kind: MarkColorKind,
  color: string | undefined,
): MARKED & Marked {
  const kept = (pane.marks ?? []).flatMap((mark) => {
    if (mark[kind] === undefined || !parts.some((part) => samePart(part, mark))) return [mark];
    const rest = { ...mark };
    delete rest[kind];
    // A mark with no style and no color left changes nothing
    return rest.style || rest.color || rest.background ? [rest] : [];
  });
  const added = color ? parts.map((part) => ({ ...part, [kind]: color })) : [];
  return { ...pane, marks: [...kept, ...added] };
}

/** The text color or the fill that every part has, or undefined */
export function markColor(
  pane: Marked,
  parts: Array<LinePart>,
  kind: MarkColorKind,
): string | undefined {
  const colors = parts.map(
    (part) => (pane.marks ?? []).findLast((mark) => mark[kind] && samePart(part, mark))?.[kind],
  );
  const [first] = colors;
  return first && colors.every((color) => color === first) ? first : undefined;
}

/** Removes the marks that overlap the selection */
export function clearMarks<MARKED extends Marked>(
  pane: MARKED,
  start: number,
  end: number,
): MARKED & Marked {
  // The start of each line in the code
  let position = 0;
  const starts = pane.code.split("\n").map((text) => {
    const lineStart = position;
    position += text.length + 1;
    return lineStart;
  });
  return {
    ...pane,
    marks: (pane.marks ?? []).filter((mark) => {
      const range = partRange(pane.code, { ...mark, occurrence: mark.occurrence ?? 1 });
      if (!range) return true;
      const lineStart = starts[mark.line - 1]!;
      return lineStart + range[1] <= start || lineStart + range[0] >= end;
    }),
  };
}

/** The styles that every part has */
export function activeMarks(pane: Marked, parts: Array<LinePart>): Set<MarkStyle> {
  const marks = pane.marks ?? [];
  const styles = new Set<MarkStyle>();
  if (parts.length === 0) return styles;
  for (const style of MARK_STYLES) {
    if (parts.every((part) => marks.some((mark) => mark.style === style && samePart(part, mark))))
      styles.add(style);
  }
  return styles;
}

type Annotation = NonNullable<PaneInput["annotations"]>[number];

/** The column of a part in its line, from 1, in cells as the image counts them */
function partColumn(code: string, part: Omit<LinePart, "occurrence"> & { occurrence?: number }) {
  const normalized = normalizeCode(code);
  const range = partRange(normalized, { ...part, occurrence: part.occurrence ?? 1 });
  if (!range) return undefined;
  let cells = 0;
  for (const char of normalized.split("\n")[part.line - 1]!.slice(0, range[0])) {
    cells += cellCount(char);
  }
  return cells + 1;
}

/** true when the popover starts below the part: at its match, or at the column of the part */
function onPart(code: string, annotation: Annotation, part: LinePart): boolean {
  if (annotation.match !== undefined) return samePart(part, annotation as Partial<LinePart>);
  return annotation.line === part.line && annotation.column === partColumn(code, part);
}

/**
 * Adds a popover below a part of a line, or below the start of a line. The popover keeps only the
 * line and the column, so that it stays when the text there changes. The popover adds no mark: the
 * style panel adds an underline or another style to the part when the image needs it.
 */
export function addPopover(pane: PaneInput, at: LinePart | { line: number }): PaneInput {
  const column = "match" in at ? (partColumn(pane.code, at) ?? 1) : 1;
  const code = "match" in at ? at.match : "";
  return {
    ...pane,
    annotations: [...(pane.annotations ?? []), { line: at.line, column, code }],
  };
}

/** Removes a popover. The marks of the part that it starts below stay */
export function removePopover(pane: PaneInput, index: number): PaneInput {
  if (!pane.annotations?.[index]) return pane;
  return { ...pane, annotations: pane.annotations.filter((_, i) => i !== index) };
}

/** The index of the popover below the part, or -1 */
export function annotationAt(pane: PaneInput, part: LinePart): number {
  return (pane.annotations ?? []).findIndex((annotation) => onPart(pane.code, annotation, part));
}

/** true when the popover has a fixed place in its pane and does not move with its line */
export function isDetached(annotation: Annotation): boolean {
  return annotation.x !== undefined || annotation.y !== undefined || annotation.line === undefined;
}

/** Puts the popover back below its line, so that it moves with the code again */
export function attachToLine<ANNOTATION extends Annotation>({
  x: _x,
  y: _y,
  offsetX: _offsetX,
  offsetY: _offsetY,
  ...annotation
}: ANNOTATION): Omit<ANNOTATION, "x" | "y" | "offsetX" | "offsetY"> {
  return annotation;
}

/**
 * true when the image can show the popover: its match is in its line, or its line exists. A
 * popover without a line has a fixed place.
 */
export function hasAnchor(code: string, annotation: Annotation): boolean {
  if (annotation.match !== undefined && annotation.line !== undefined) {
    return hasPart(code, { ...annotation, line: annotation.line, match: annotation.match });
  }
  return annotation.line === undefined || annotation.line <= code.split("\n").length;
}

type SceneWindow = {
  x: number;
  y: number;
  width: number;
  height: number;
  natural: { width: number; height: number };
};

type SceneSize = {
  width: number;
  height: number;
  windows: Array<SceneWindow>;
  /** The boxes of the texts of the spec, in their order */
  texts?: Array<{ x: number; y: number; width?: number; height?: number }>;
  /** The boxes of the image layers of the spec, in their order */
  images?: Array<{ x: number; y: number; width?: number; height?: number }>;
};

/** A text or an image layer of the spec, by its index among the layers of its kind */
export type LayerRef = { kind: "text" | "image"; index: number };
/** A window, a text or an image of the spec, by its index among the layers of its kind */
export type AnyLayerRef = { kind: LayerKind; index: number };

type PlacedInput = TextInput | ImageInput;

/**
 * The alignment of the lines of a text: its own, else the side of its position, such as left for
 * top-left. A text at a free place is centered.
 */
export function textAlign(text: TextInput): "left" | "center" | "right" {
  if (text.align) return text.align;
  if (text.x !== undefined) return "center";
  return (text.position ?? DEFAULT_LAYER_POSITION).split("-")[1] as "left" | "center" | "right";
}

/**
 * A text or an image at a free place. The place takes the place of a position at the image edge,
 * because a spec refuses a layer with both. The margin goes too, because it applies only at a
 * point of the image edge.
 */
function atPlace<LAYER extends PlacedInput>(layer: LAYER, place: { x: number; y: number }): LAYER {
  const { position: _position, margin: _margin, ...rest } = layer;
  return { ...rest, x: Math.round(place.x), y: Math.round(place.y) } as LAYER;
}

/** Changes a text or an image, or removes it when the change gives undefined */
export function updateLayer<LAYER extends PlacedInput>(
  spec: SpecInput,
  ref: LayerRef,
  change: (layer: LAYER) => LAYER | undefined,
): SpecInput {
  return mapLayers(spec, ref.kind, (layer, index) =>
    index === ref.index ? (change(layer as LAYER) as typeof layer | undefined) : layer,
  );
}

/**
 * Makes the picture of an image layer the background image, and removes the layer. A placeholder
 * has no picture, so it stays.
 */
export function imageToBackground(spec: SpecInput, index: number): SpecInput {
  const image = layersOf(spec, "image")[index];
  if (!image?.src) return spec;
  const without = updateLayer(spec, { kind: "image", index }, () => undefined);
  return withBackground(without, { image: image.src });
}

/** Changes a text, or removes it when the change gives undefined */
export function updateText(
  spec: SpecInput,
  index: number,
  change: (text: TextInput) => TextInput | undefined,
): SpecInput {
  return updateLayer<TextInput>(spec, { kind: "text", index }, change);
}

/**
 * Moves a text or an image to a place in the image. The windows and the other layers get their
 * places first, so that they stay where they are when the layer no longer takes space above or
 * below them.
 */
export function moveLayerTo(
  spec: SpecInput,
  scene: SceneSize,
  ref: LayerRef,
  place: { x: number; y: number },
): SpecInput {
  const base = isPositioned(spec) ? keepImageSize(spec, scene) : positionWindows(spec, scene);
  return updateLayer<PlacedInput>(base, ref, (layer) => atPlace(layer, place));
}

export function moveText(
  spec: SpecInput,
  scene: SceneSize,
  index: number,
  place: { x: number; y: number },
): SpecInput {
  return moveLayerTo(spec, scene, { kind: "text", index }, place);
}

/** Adds a copy of a text or an image, a little below and right of it, with a place of its own */
export function duplicateLayer(
  spec: SpecInput,
  scene: SceneSize,
  ref: LayerRef,
): { spec: SpecInput; index: number } {
  const layer = layerAt(spec, ref);
  const box = (ref.kind === "text" ? scene.texts : scene.images)?.[ref.index];
  if (!layer || !box) return { spec, index: ref.index };
  const placed = atPlace(layer as PlacedInput, {
    x: box.x + DUPLICATE_OFFSET,
    y: box.y + DUPLICATE_OFFSET,
  });
  const added = addLayers(spec, [placed]);
  return { spec: added.spec, index: added.refs[0]!.index };
}

// The largest height of a new image layer
const NEW_IMAGE_HEIGHT = 64;

/**
 * Adds an image layer, at most 64 px high, with its center at a point, for example where the user
 * dropped the file
 */
export function addImage(
  spec: SpecInput,
  src: string,
  size: { width: number; height: number },
  at: { x: number; y: number },
): { spec: SpecInput; index: number } {
  const height = Math.min(NEW_IMAGE_HEIGHT, Math.round(size.height));
  const width = (size.width / size.height) * height;
  const image: ImageInput = {
    type: "image",
    src,
    height,
    x: Math.round(at.x - width / 2),
    y: Math.round(at.y - height / 2),
  };
  const added = addLayers(spec, [image]);
  return { spec: added.spec, index: added.refs[0]!.index };
}

/**
 * Gives an image layer a new file. The image keeps its place and the size that the spec sets: a
 * width or a height, so that the ratio of the new file applies. An image without a size keeps the
 * height that it shows.
 */
export function replaceImage(
  spec: SpecInput,
  scene: SceneSize,
  index: number,
  src: string,
): SpecInput {
  const box = scene.images?.[index];
  return updateLayer<ImageInput>(spec, { kind: "image", index }, (old) => {
    // A new picture is no longer the picture of a preset
    const {
      width,
      height,
      [PRESET_MARK]: _preset,
      ...rest
    } = old as ImageInput & {
      [PRESET_MARK]?: string;
    };
    if (width !== undefined) return { ...rest, src, width };
    const shown = height ?? (box?.height === undefined ? undefined : Math.round(box.height));
    return { ...rest, src, ...(shown !== undefined && { height: shown }) };
  });
}

/**
 * Puts the windows, texts and images in the order of the references, from the back to the front.
 * The references name each layer of the spec once.
 */
export function orderLayers(spec: SpecInput, order: ReadonlyArray<AnyLayerRef>): SpecInput {
  return { ...spec, layers: order.flatMap((ref) => layerAt(spec, ref) ?? []) };
}

/**
 * Changes the words of a text. A text with its own place keeps the edge of its alignment: a
 * centered text keeps its center, and a right-aligned text keeps its right edge, so that a title
 * does not grow to one side while it is typed. The box is the box of the text in the image, with
 * the font that measures it.
 */
export function changeTextWords(
  spec: SpecInput,
  change: {
    index: number;
    text: string;
    box: {
      x: number;
      width: number;
      font: Parameters<typeof measureText>[2];
      size: number;
      weight: number;
    };
  },
): SpecInput {
  const { index, text, box } = change;
  const old = layersOf(spec, "text")[index];
  if (!old) return spec;
  const next: TextInput = { ...old, text };
  const align = old.align ?? "center";
  if (old.x !== undefined && align !== "left") {
    const width = Math.max(
      ...text.split(/\r?\n/).map((line) => measureText(line, box.size, box.font, box.weight)),
    );
    const end = box.x + box.width;
    next.x = Math.round(align === "center" ? box.x + box.width / 2 - width / 2 : end - width);
  }
  return mapLayers(spec, "text", (item, i) => (i === index ? next : item));
}

// The text, size and weight of a new text, as the defaults of the spec
const NEW_TEXT = { size: 32, weight: 600, lineHeight: 40 } as const;
// The top edge of a title when the windows leave no space above them
const NEW_TITLE_TOP = 16;

/**
 * Adds a text with a place of its own: the first text is a title in the middle of the space above
 * the windows, and the next texts are in the middle of the image
 */
export function addText(spec: SpecInput, scene: SceneSize): { spec: SpecInput; index: number } {
  const texts = layersOf(spec, "text");
  const content = texts.length === 0 ? "Title" : "Text";
  const width = measureText(content, NEW_TEXT.size, getSansFont("inter"), NEW_TEXT.weight);
  const top = Math.min(...scene.windows.map((window) => window.y));
  const y =
    texts.length > 0
      ? (scene.height - NEW_TEXT.lineHeight) / 2
      : Math.max(NEW_TITLE_TOP, (top - NEW_TEXT.lineHeight) / 2);
  const text: TextInput = {
    type: "text",
    text: content,
    x: Math.round((scene.width - width) / 2),
    y: Math.round(y),
  };
  const added = addLayers(spec, [text]);
  return { spec: added.spec, index: added.refs[0]!.index };
}

/**
 * Makes the current image size the smallest size, so that a window that moves inside the image
 * does not make the image smaller.
 */
export function keepImageSize(spec: SpecInput, scene: SceneSize): SpecInput {
  return withImageSize(spec, scene.width, scene.height);
}

/** The parts of the layout of a window that give the size of its code */
type FitBox = { frame: boolean; fit: { width: number; height: number } };

/**
 * Makes a window and its panes fit the code: it removes the sizes of the window and its panes. A
 * window with a frame that follows the padding is at least as wide as the smallest window of the
 * layout, so a window with narrower code gets the width of its code.
 */
export function fitWindowToCode(spec: SpecInput, box: FitBox, windowIndex: number): SpecInput {
  return updateWindow(spec, windowIndex, (window) => {
    const { width: _width, height: _height, ...rest } = window;
    const fitted = { ...rest, panes: rest.panes.map(({ size: _size, ...pane }) => pane) };
    const flow = window.x === undefined && window.y === undefined;
    const width = Math.ceil(box.fit.width);
    const narrow = flow && box.frame && width < minWindowWidth(spec.padding ?? DEFAULT_PADDING);
    return narrow ? { ...fitted, width } : fitted;
  });
}

/**
 * true when the window or a pane has a set size, and fitting the window to its code changes it. A
 * window without a set size has the size of the layout, which already fits the code.
 */
export function canFitWindow(spec: SpecInput, box: FitBox, windowIndex: number): boolean {
  const window = windowsOf(spec)[windowIndex];
  if (!window) return false;
  const sized =
    window.width !== undefined ||
    window.height !== undefined ||
    window.panes.some((pane) => pane.size !== undefined);
  if (!sized) return false;
  const fitted = windowsOf(fitWindowToCode(spec, box, windowIndex))[windowIndex]!;
  return (
    fitted.width !== window.width ||
    fitted.height !== window.height ||
    window.panes.some((pane) => pane.size !== undefined)
  );
}

/**
 * Gives every window its place in the image, so that the user can move each window. A window
 * that the layout made larger than its code keeps that size.
 */
export function positionWindows(spec: SpecInput, scene: SceneSize): SpecInput {
  return mapLayers(keepImageSize(spec, scene), "window", (window, index) => {
    const box = scene.windows[index]!;
    return {
      ...window,
      x: Math.round(box.x),
      y: Math.round(box.y),
      ...(window.width === undefined &&
        box.width !== box.natural.width && { width: Math.round(box.width) }),
      ...(window.height === undefined &&
        box.height !== box.natural.height && { height: Math.round(box.height) }),
    };
  });
}

/** Removes the window positions and the image size, so that padding and direction apply again */
export function resetPositions(spec: SpecInput): SpecInput {
  const { width: _width, height: _height, ...rest } = spec;
  return mapLayers(rest as SpecInput, "window", ({ x: _x, y: _y, ...window }) => window);
}

export function isPositioned(spec: SpecInput): boolean {
  return windowsOf(spec).some((window) => window.x !== undefined || window.y !== undefined);
}

/** The language that the renderer uses, also when the pane infers it from the file name */
export function paneLanguage(pane: PaneInput): string {
  const language = pane.language ?? "auto";
  return language === "auto" ? inferLanguage(pane.title) : resolveLanguage(language);
}

/**
 * Sets the result of the formatter, which runs async. When the code changed while the formatter
 * ran, the pane keeps the new code, so that no typed text is lost. The highlights, marks and
 * popovers go to the lines that have their code after the format.
 */
export function withFormattedCode(pane: PaneInput, input: string, formatted: string): PaneInput {
  if (pane.code !== input) return pane;
  const span = formatSpans(input, formatted);
  const newLines = formatted.split("\n");
  // The first line of the span that has the text, else the first line of the span
  const lineOf = (line: number, match: string | undefined) => {
    const lines = span(line);
    if (!lines) return undefined;
    for (let to = lines.first; match && to <= lines.last; to++)
      if (newLines[to - 1]?.includes(match)) return to;
    return lines.first;
  };
  const moved = new Map<number, string | undefined>();
  for (const [line, color] of highlightColors(pane.highlight ?? [])) {
    const lines = span(line);
    if (!lines) continue;
    for (let to = lines.first; to <= lines.last; to++) moved.set(to, color);
  }
  return {
    ...pane,
    code: formatted,
    highlight: highlightEntries(moved),
    ...(pane.marks && {
      marks: pane.marks.flatMap((mark) => {
        const line = lineOf(mark.line, mark.match);
        return line === undefined ? [] : [{ ...mark, line }];
      }),
    }),
    ...(pane.annotations && {
      annotations: pane.annotations.map((annotation) =>
        annotation.line === undefined
          ? annotation
          : { ...annotation, line: lineOf(annotation.line, annotation.match) ?? 1 },
      ),
    }),
  };
}

// A formatter changes white space, quotes, commas, semicolons and parentheses, but keeps the rest
const FORMAT_ONLY = /[\s,;()]/;

/** The characters of the code that a formatter keeps, each with its line */
function keptCharacters(code: string): Array<{ char: string; line: number }> {
  const chars: Array<{ char: string; line: number }> = [];
  let line = 1;
  for (const char of code) {
    if (char === "\n") line++;
    else if (!FORMAT_ONLY.test(char)) chars.push({ char: char === "'" ? '"' : char, line });
  }
  return chars;
}

/**
 * The lines of the formatted code that hold the code of a line before the format. The kept
 * characters of both are the same, except where the formatter changed more. There, a line gives
 * undefined when none of its characters are in the same part at the start or the end.
 */
function formatSpans(
  previous: string,
  formatted: string,
): (line: number) => { first: number; last: number } | undefined {
  const before = keptCharacters(previous);
  const after = keptCharacters(formatted);
  let prefix = 0;
  while (
    prefix < before.length &&
    prefix < after.length &&
    before[prefix]!.char === after[prefix]!.char
  )
    prefix++;
  let suffix = 0;
  while (
    suffix < before.length - prefix &&
    suffix < after.length - prefix &&
    before[before.length - 1 - suffix]!.char === after[after.length - 1 - suffix]!.char
  )
    suffix++;
  const spans = new Map<number, { first: number; last: number }>();
  before.forEach(({ line }, index) => {
    const to =
      index < prefix
        ? after[index]
        : index >= before.length - suffix
          ? after[index - before.length + after.length]
          : undefined;
    if (!to) return;
    const span = spans.get(line);
    if (!span) spans.set(line, { first: to.line, last: to.line });
    else span.last = Math.max(span.last, to.line);
  });
  return (line) => spans.get(line);
}

/**
 * How the line numbers change when the code changes. Lines above the edit keep their number, lines
 * below it move with it, and a line that the edit removed with its line break gives undefined. The
 * caret after the edit tells where the edit is when the same text is on several lines.
 */
function lineMover(
  previous: string,
  code: string,
  caret?: number,
): { move: (line: number) => number | undefined; editLine: number } {
  const maxPrefix = Math.min(previous.length, code.length, caret ?? code.length);
  let prefix = 0;
  while (prefix < maxPrefix && previous[prefix] === code[prefix]) prefix++;
  const maxSuffix = Math.min(
    previous.length - prefix,
    code.length - prefix,
    caret === undefined ? code.length : code.length - caret,
  );
  let suffix = 0;
  while (
    suffix < maxSuffix &&
    previous[previous.length - 1 - suffix] === code[code.length - 1 - suffix]
  )
    suffix++;

  const removedEnd = previous.length - suffix;
  const breaks = (text: string) => text.split("\n").length - 1;
  const delta =
    breaks(code.slice(prefix, code.length - suffix)) - breaks(previous.slice(prefix, removedEnd));
  const starts = [0];
  for (let index = 0; index < previous.length; index++)
    if (previous[index] === "\n") starts.push(index + 1);

  const move = (line: number) => {
    const start = starts[line - 1];
    // A line after the last line, for example of a popover that is not visible, moves as a line below
    if (start === undefined) return line + delta;
    const end = line < starts.length ? starts[line]! - 1 : previous.length;
    const removed = start >= prefix && end <= removedEnd && (end < removedEnd || start > prefix);
    if (removed) return undefined;
    return start < prefix ? line : line + delta;
  };
  return { move, editLine: breaks(previous.slice(0, prefix)) + 1 };
}

/**
 * Sets the code of a pane and moves the line highlights, marks and popovers with their lines, when
 * the edit adds or removes lines above them. The edit removes the highlights and marks of a line
 * that it removes. A popover of such a line moves to the line of the edit, so that its content
 * stays. The caret is the cursor position after the edit, when the user typed it.
 */
export function withCode(pane: PaneInput, code: string, caret?: number): PaneInput {
  const { move, editLine } = lineMover(pane.code, code, caret);
  const lineCount = code.split("\n").length;
  const moved = new Map<number, string | undefined>();
  for (const [line, color] of highlightColors(pane.highlight ?? [])) {
    const to = move(line);
    if (to !== undefined && to >= 1 && to <= lineCount) moved.set(to, color);
  }
  return {
    ...pane,
    code,
    highlight: highlightEntries(moved),
    ...(pane.marks && { marks: moveMarks(pane.marks, move) }),
    ...(pane.annotations && {
      annotations: pane.annotations.map((annotation) =>
        annotation.line === undefined
          ? annotation
          : { ...annotation, line: move(annotation.line) ?? editLine },
      ),
    }),
  };
}

function moveMarks(
  marks: NonNullable<Marked["marks"]>,
  move: (line: number) => number | undefined,
): NonNullable<Marked["marks"]> {
  return marks.flatMap((mark) => {
    const line = move(mark.line);
    return line === undefined ? [] : [{ ...mark, line }];
  });
}

/** New code for a popover. Its marks move with their lines, as in a pane. */
export function withPopoverCode<MARKED extends Marked>(
  popover: MARKED,
  code: string,
  caret?: number,
): MARKED & Marked {
  const { move } = lineMover(popover.code, code, caret);
  return {
    ...popover,
    code,
    ...(popover.marks && { marks: moveMarks(popover.marks, move) }),
  };
}

type StoredPart = Omit<LinePart, "occurrence"> & { occurrence?: number };

/** true when the line of the part has its text, so that the image can show the part */
export function hasPart(code: string, part: StoredPart): boolean {
  return (
    partRange(normalizeCode(code), { ...part, occurrence: part.occurrence ?? 1 }) !== undefined
  );
}

/** The indexes of the popovers that the image shows, in the order of the image */
export function visibleAnnotations(pane: PaneInput): Array<number> {
  return (pane.annotations ?? []).flatMap((annotation, index) =>
    hasAnchor(pane.code, annotation) ? [index] : [],
  );
}

/**
 * Removes the marks and popovers whose text is not in their line. The editor keeps them while
 * the user types, so that they come back when the text does, but the image must not have them.
 */
export function withoutMissingParts(spec: SpecInput): SpecInput {
  const found = (code: string) => (part: StoredPart) => hasPart(code, part);
  return mapLayers(spec, "window", (window) => ({
    ...window,
    panes: window.panes.map((pane) => ({
      ...pane,
      ...(pane.marks && { marks: pane.marks.filter(found(pane.code)) }),
      ...(pane.annotations && {
        annotations: pane.annotations
          .filter((annotation) => hasAnchor(pane.code, annotation))
          .map((annotation) => ({
            ...annotation,
            ...(annotation.marks && { marks: annotation.marks.filter(found(annotation.code)) }),
          })),
      }),
    })),
  }));
}

export type Axis = "horizontal" | "vertical";

/**
 * Centers a window in the image, and changes nothing else. A window that follows the padding gets
 * a place first, unless it is already centered.
 */
export function centerWindow(
  spec: SpecInput,
  scene: SceneSize,
  windowIndex: number,
  axis: Axis,
): SpecInput {
  const box = scene.windows[windowIndex];
  if (!box) return spec;
  const x = Math.round((scene.width - box.width) / 2);
  const y = Math.round((scene.height - box.height) / 2);
  const centered = axis === "horizontal" ? Math.abs(box.x - x) < 1 : Math.abs(box.y - y) < 1;
  if (centered && !isPositioned(spec)) return spec;
  const base = isPositioned(spec) ? keepImageSize(spec, scene) : positionWindows(spec, scene);
  return updateWindow(base, windowIndex, (window) =>
    axis === "horizontal" ? { ...window, x } : { ...window, y },
  );
}

function ratioOf(aspectRatio: string): number {
  const [width, height] = aspectRatio.split(":").map(Number) as [number, number];
  return width / height;
}

/**
 * Sets the image size. With an aspect ratio, the width alone gives the height, and the spec loses
 * its height, because the spec validation refuses a ratio together with a width and a height.
 */
function withImageSize(spec: SpecInput, width: number, height: number): SpecInput {
  return {
    ...spec,
    width: Math.round(width),
    height: spec.aspectRatio ? undefined : Math.round(height),
  };
}

/**
 * Sets the aspect ratio of the normal layout. When the image has a width and a height, the width
 * stays and gives the height with the ratio.
 */
export function withAspectRatio(spec: SpecInput, aspectRatio: string | undefined): SpecInput {
  const next = { ...spec, aspectRatio };
  if (!aspectRatio || spec.width === undefined || spec.height === undefined) return next;
  return withImageSize(next, spec.width, spec.height);
}

/** Moves every window by the same distance */
function shiftWindows(spec: SpecInput, dx: number, dy: number): SpecInput {
  return mapLayers(spec, "window", (window) => ({
    ...window,
    ...(window.x !== undefined && { x: Math.round(window.x + dx) }),
    ...(window.y !== undefined && { y: Math.round(window.y + dy) }),
  }));
}

/**
 * Fits the image of the free layout to its windows: the windows with the padding around them,
 * grown to the aspect ratio. The windows keep their places relative to each other.
 */
export function fitToPadding(spec: SpecInput, scene: SceneSize, padding: number): SpecInput {
  const left = Math.min(...scene.windows.map((box) => box.x));
  const top = Math.min(...scene.windows.map((box) => box.y));
  const right = Math.max(...scene.windows.map((box) => box.x + box.width));
  const bottom = Math.max(...scene.windows.map((box) => box.y + box.height));
  const fitted = { width: right - left + padding * 2, height: bottom - top + padding * 2 };
  const size = { ...fitted };
  if (spec.aspectRatio) {
    const ratio = ratioOf(spec.aspectRatio);
    if (size.width / size.height < ratio) size.width = size.height * ratio;
    else size.height = size.width / ratio;
  }
  const dx = padding - left + (size.width - fitted.width) / 2;
  const dy = padding - top + (size.height - fitted.height) / 2;
  return withImageSize(shiftWindows({ ...spec, padding }, dx, dy), size.width, size.height);
}

/**
 * Changes the aspect ratio of the free layout. The image grows to the ratio around its current
 * size, and the windows stay in the middle. Without a ratio, the image keeps its current size.
 */
export function fitToRatio(
  spec: SpecInput,
  scene: SceneSize,
  aspectRatio: string | undefined,
): SpecInput {
  if (!aspectRatio)
    return { ...spec, aspectRatio: undefined, width: scene.width, height: scene.height };
  const ratio = ratioOf(aspectRatio);
  const size = { width: scene.width, height: scene.height };
  if (size.width / size.height < ratio) size.width = size.height * ratio;
  else size.height = size.width / ratio;
  const shifted = shiftWindows(
    { ...spec, aspectRatio },
    (size.width - scene.width) / 2,
    (size.height - scene.height) / 2,
  );
  return withImageSize(shifted, size.width, size.height);
}

/**
 * Puts the window boxes of a scene in the order of the windows in a new spec. A window that only
 * moved to another layer keeps its box. A changed window has a new object, so it keeps its index.
 */
export function alignScene(before: SceneSize, beforeSpec: SpecInput, spec: SpecInput): SceneSize {
  const oldWindows = windowsOf(beforeSpec);
  const windows = windowsOf(spec).flatMap((window, index) => {
    const old = oldWindows.indexOf(window);
    const box = before.windows[old === -1 ? index : old];
    return box ? [box] : [];
  });
  return { ...before, windows };
}

// The most distance to the edge that a larger window keeps, as the largest padding of the editor
const MAX_KEPT_MARGIN = 128;

/**
 * Changes the image of the free layout with the size of its windows, so that a window near the
 * right or bottom edge keeps its distance to that edge, at most MAX_KEPT_MARGIN. A window that gets
 * larger grows the image. A window near the edge that gets smaller shrinks the image, but every
 * other window keeps its distance to the edge too. A window far from the edge only uses the space
 * in the image, and a window that only moved does not change the image.
 */
export function followWindowSizes(spec: SpecInput, before: SceneSize, after: SceneSize): SpecInput {
  const follow = (axis: "x" | "y"): number => {
    const size = axis === "x" ? "width" : "height";
    let edge = after[size];
    let shrinks = false;
    let smallest = 0;
    let largest = 0;
    after.windows.forEach((box, index) => {
      const old = before.windows[index];
      const end = box[axis] + box[size];
      if (!old) {
        smallest = Math.max(smallest, end);
        return;
      }
      const distance = Math.max(0, before[size] - (old[axis] + old[size]));
      // Whole pixels, as the image has them, so that a second pass does not change the image again
      const kept = Math.ceil(end + Math.min(MAX_KEPT_MARGIN, distance));
      smallest = Math.max(smallest, kept);
      if (box[size] > old[size]) largest = Math.max(largest, kept);
      if (box[size] < old[size] && distance <= MAX_KEPT_MARGIN) shrinks = true;
    });
    if (shrinks) edge = Math.min(edge, smallest);
    return Math.max(edge, largest);
  };
  let width = follow("x");
  let height = follow("y");
  if (width === after.width && height === after.height) return spec;
  if (spec.aspectRatio) {
    const ratio = ratioOf(spec.aspectRatio);
    width = Math.max(width, height * ratio);
    height = width / ratio;
  }
  return withImageSize(spec, width, height);
}

/**
 * The padding of the free layout when the image still fits its windows with that padding, as a
 * padding button makes it. An aspect ratio adds the same space on two sides.
 */
export function fittedPadding(spec: SpecInput, scene: SceneSize): number | undefined {
  const padding = spec.padding ?? DEFAULT_PADDING;
  const left = Math.min(...scene.windows.map((box) => box.x));
  const top = Math.min(...scene.windows.map((box) => box.y));
  const right = scene.width - Math.max(...scene.windows.map((box) => box.x + box.width));
  const bottom = scene.height - Math.max(...scene.windows.map((box) => box.y + box.height));
  const near = (a: number, b: number) => Math.abs(a - b) <= 1;
  const fitted = near(left, right) && near(top, bottom) && near(Math.min(left, top), padding);
  return fitted ? padding : undefined;
}

export type Layer = "front" | "forward" | "backward" | "back";

/**
 * Moves a window, a text or an image in the paint order of all layers. The order goes from the back
 * to the front, as the scene gives it. The indexes of the layers stay, so a selection stays valid.
 */
export function stackLayer(
  spec: SpecInput,
  order: ReadonlyArray<AnyLayerRef>,
  ref: AnyLayerRef,
  layer: Layer,
): SpecInput {
  return stackLayers(spec, order, [ref], layer);
}

/**
 * Moves some layers in the paint order. To the front or the back, they move as one block and keep
 * their order. Forward or backward, each one moves past the next layer that is not in the group.
 */
export function stackLayers(
  spec: SpecInput,
  order: ReadonlyArray<AnyLayerRef>,
  refs: ReadonlyArray<AnyLayerRef>,
  layer: Layer,
): SpecInput {
  const inGroup = (item: AnyLayerRef) =>
    refs.some((ref) => ref.kind === item.kind && ref.index === item.index);
  const group = order.filter(inGroup);
  if (group.length === 0) return spec;
  const others = order.filter((item) => !inGroup(item));
  let next: Array<AnyLayerRef>;
  if (layer === "front") next = [...others, ...group];
  else if (layer === "back") next = [...group, ...others];
  else {
    next = [...order];
    // Forward walks from the front, so a member does not jump over the member in front of it
    const step = layer === "forward" ? 1 : -1;
    const places = next.map((_, i) => i);
    if (step === 1) places.reverse();
    for (const i of places) {
      const j = i + step;
      if (!inGroup(next[i]!) || j < 0 || j >= next.length || inGroup(next[j]!)) continue;
      [next[i], next[j]] = [next[j]!, next[i]!];
    }
  }
  const same = next.every((item, i) => item === order[i]);
  return same ? spec : orderLayers(spec, next);
}

// The default space around the windows, as in the spec schema
const DEFAULT_PADDING = 64;

type Bounds = { x: number; y: number; width: number; height: number };

/** The smallest box around all boxes */
export function boundsOf(boxes: Array<Bounds>): Bounds {
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  return { x, y, width: right - x, height: bottom - y };
}

// The largest side of an image that the renderer makes
const MAX_IMAGE_SIZE = SPEC_LIMITS.size;

/**
 * The smallest image that still shows all windows with the padding around them. A window of the
 * free layout stays at its place, so the image can only get smaller at the right and the bottom.
 */
function minImageSize(spec: SpecInput, scene: SceneSize): { width: number; height: number } {
  const padding = spec.padding ?? DEFAULT_PADDING;
  const bounds = boundsOf(scene.windows);
  if (isPositioned(spec)) {
    return { width: bounds.x + bounds.width + padding, height: bounds.y + bounds.height + padding };
  }
  return { width: bounds.width + padding * 2, height: bounds.height + padding * 2 };
}

/**
 * Sets the size of the image from a drag of its edge or its corner. With an aspect ratio, the
 * image keeps its ratio: the spec gets only one side, and the layout gives the other side.
 */
export function resizeImage(
  spec: SpecInput,
  scene: SceneSize,
  size: { width?: number; height?: number },
): SpecInput {
  const min = minImageSize(spec, scene);
  const fit = (value: number, smallest: number) =>
    Math.round(Math.min(MAX_IMAGE_SIZE, Math.max(smallest, value)));
  if (!spec.aspectRatio) {
    return {
      ...spec,
      ...(size.width !== undefined && { width: fit(size.width, min.width) }),
      ...(size.height !== undefined && { height: fit(size.height, min.height) }),
    };
  }
  const ratio = ratioOf(spec.aspectRatio);
  const minWidth = Math.max(min.width, min.height * ratio);
  const { width: _width, height: _height, ...rest } = spec;
  return size.width !== undefined
    ? { ...rest, width: fit(size.width, minWidth) }
    : { ...rest, height: fit(size.height ?? scene.height, minWidth / ratio) };
}

export function removeWindows(spec: SpecInput, indexes: Array<number>): SpecInput {
  return mapLayers(spec, "window", (window, index) =>
    indexes.includes(index) ? undefined : window,
  );
}

// The distance of a copy from its window, so that the window stays visible below the copy
const DUPLICATE_OFFSET = 24;

/** Puts a copy of a window in front of it. Gives the spec and the index of the copy. */
export function duplicateWindow(
  spec: SpecInput,
  index: number,
): { spec: SpecInput; index: number } {
  const window = windowsOf(spec)[index];
  if (!window) return { spec, index };
  const copy = {
    ...structuredClone(window),
    ...(window.x !== undefined && { x: window.x + DUPLICATE_OFFSET }),
    ...(window.y !== undefined && { y: window.y + DUPLICATE_OFFSET }),
  };
  const added = addLayers(spec, [copy], spec.layers.indexOf(window) + 1);
  return { spec: added.spec, index: added.refs[0]!.index };
}

/**
 * A copied window for a spec. In the free layout, it goes a little to the right and down from its
 * old place, so that a copy does not hide the window it came from. The normal layout places the
 * windows itself.
 */
function pastedWindow(spec: SpecInput, { x, y, ...window }: WindowInput): WindowInput {
  const padding = spec.padding ?? DEFAULT_PADDING;
  if (!isPositioned(spec)) return window;
  return { ...window, x: (x ?? padding) + DUPLICATE_OFFSET, y: (y ?? padding) + DUPLICATE_OFFSET };
}

export type Alignment = "left" | "center" | "right" | "top" | "middle" | "bottom";

/** Aligns the windows to the edge or the center of the box around them, in the free layout */
export function alignWindows(
  spec: SpecInput,
  scene: SceneSize,
  indexes: Array<number>,
  alignment: Alignment,
): SpecInput {
  const bounds = boundsOf(indexes.map((index) => scene.windows[index]!));
  let result = positionWindows(spec, scene);
  for (const index of indexes) {
    const box = scene.windows[index]!;
    const x = {
      left: bounds.x,
      center: bounds.x + (bounds.width - box.width) / 2,
      right: bounds.x + bounds.width - box.width,
    }[alignment as "left" | "center" | "right"];
    const y = {
      top: bounds.y,
      middle: bounds.y + (bounds.height - box.height) / 2,
      bottom: bounds.y + bounds.height - box.height,
    }[alignment as "top" | "middle" | "bottom"];
    result = updateWindow(result, index, (window) => ({
      ...window,
      ...(x !== undefined && { x: Math.round(x) }),
      ...(y !== undefined && { y: Math.round(y) }),
    }));
  }
  return result;
}

/** Puts the same space between the windows. The first and the last window stay in their places. */
export function distributeWindows(
  spec: SpecInput,
  scene: SceneSize,
  indexes: Array<number>,
  axis: Axis,
): SpecInput {
  const horizontal = axis === "horizontal";
  const start = (box: Bounds) => (horizontal ? box.x : box.y);
  const size = (box: Bounds) => (horizontal ? box.width : box.height);
  const sorted = [...indexes].sort((a, b) => start(scene.windows[a]!) - start(scene.windows[b]!));
  const boxes = sorted.map((index) => scene.windows[index]!);
  const first = boxes[0]!;
  const last = boxes.at(-1)!;
  const total = boxes.reduce((sum, box) => sum + size(box), 0);
  const gap = (start(last) + size(last) - start(first) - total) / (boxes.length - 1);
  let result = positionWindows(spec, scene);
  let position = start(first);
  sorted.forEach((index, i) => {
    const value = Math.round(position);
    result = updateWindow(result, index, (window) =>
      horizontal ? { ...window, x: value } : { ...window, y: value },
    );
    position += size(boxes[i]!) + gap;
  });
  return result;
}

/** A line that a moved or resized window snaps to. A center line crosses the full image. */
export type Guide = {
  axis: "vertical" | "horizontal";
  kind: "center" | "window";
  at: number;
  from: number;
  to: number;
};

/** The places on an axis of a box that can snap, as parts of its size: 0 start, 0.5 center, 1 end */
export type SnapSides = { x: Array<number>; y: Array<number> };

export const ALL_SIDES: SnapSides = { x: [0, 0.5, 1], y: [0, 0.5, 1] };

type Target = { at: number; kind: Guide["kind"]; box?: Bounds };

/**
 * Snaps the sides of a box to the center of the image and to the edges and centers of other boxes.
 * Gives the distance to move the box and the lines that the box touches after the move.
 */
export function snapBox(
  box: Bounds,
  others: Array<Bounds>,
  image: { width: number; height: number },
  distance: number,
  sides: SnapSides = ALL_SIDES,
): { dx: number; dy: number; guides: Array<Guide> } {
  const targets = (horizontal: boolean): Array<Target> => [
    { at: (horizontal ? image.width : image.height) / 2, kind: "center" },
    ...others.flatMap((other) =>
      [0, 0.5, 1].map((part) => ({
        at: horizontal ? other.x + other.width * part : other.y + other.height * part,
        kind: "window" as const,
        box: other,
      })),
    ),
  ];
  const offset = (points: Array<number>, lines: Array<Target>) => {
    let best: number | undefined;
    for (const point of points) {
      for (const line of lines) {
        const delta = line.at - point;
        if (Math.abs(delta) < distance && (best === undefined || Math.abs(delta) < Math.abs(best)))
          best = delta;
      }
    }
    return best ?? 0;
  };
  const xTargets = targets(true);
  const yTargets = targets(false);
  const dx = offset(
    sides.x.map((part) => box.x + box.width * part),
    xTargets,
  );
  const dy = offset(
    sides.y.map((part) => box.y + box.height * part),
    yTargets,
  );
  const moved = { ...box, x: box.x + dx, y: box.y + dy };

  const guides: Array<Guide> = [];
  const add = (axis: Guide["axis"], lines: Array<Target>, points: Array<number>) => {
    const vertical = axis === "vertical";
    for (const line of lines) {
      if (!points.some((point) => Math.abs(point - line.at) < 0.5)) continue;
      const span = line.box ? [moved, line.box] : undefined;
      const from = span ? Math.min(...span.map((b) => (vertical ? b.y : b.x))) : 0;
      const to = span
        ? Math.max(...span.map((b) => (vertical ? b.y + b.height : b.x + b.width)))
        : vertical
          ? image.height
          : image.width;
      // Lines at the same place become one line. The center of the image comes first and stays.
      const same = guides.find(
        (guide) => guide.axis === axis && Math.abs(guide.at - line.at) < 0.5,
      );
      if (same) {
        same.from = Math.min(same.from, from);
        same.to = Math.max(same.to, to);
      } else guides.push({ axis, kind: line.kind, at: line.at, from, to });
    }
  };
  add(
    "vertical",
    xTargets,
    sides.x.map((part) => moved.x + moved.width * part),
  );
  add(
    "horizontal",
    yTargets,
    sides.y.map((part) => moved.y + moved.height * part),
  );
  return { dx, dy, guides };
}

/** The code of a language example, with the typical file name of the language */
export type LanguageExample = { title: string; code: string };

/**
 * The pane with another language. A pane without code, or with code that is one of the given
 * examples, gets the example of the new language and its file name, so that the language shows at
 * once. The highlights, marks and popovers of the old code go away with it. Other code stays.
 */
export function withLanguage(
  pane: PaneInput,
  language: string,
  examples: Record<string, LanguageExample>,
  otherExamples: Array<string> = [],
): PaneInput {
  const example = examples[language];
  const replaceable =
    pane.code.trim() === "" ||
    otherExamples.includes(pane.code) ||
    Object.values(examples).some((other) => other.code === pane.code);
  if (!example || !replaceable) return { ...pane, language };

  const { highlight: _highlight, marks: _marks, annotations: _annotations, ...rest } = pane;
  return {
    ...rest,
    title: example.title,
    code: example.code,
    // The file name gives the language, unless it is a language that no file name gives
    language: inferLanguage(example.title) === language ? undefined : language,
  };
}

/** The windows, texts and images that the clipboard holds, in their order in the spec */
export type CopiedItems = { layers: Array<LayerInput> };

/**
 * The text that the clipboard gets for windows, texts and images: a spec with only these layers,
 * in the order of the spec
 */
export function copyItems(spec: SpecInput, refs: ReadonlyArray<AnyLayerRef>): string {
  const chosen = new Set(refs.map((ref) => layerAt(spec, ref)));
  const copied = {
    v: LATEST_SPEC_VERSION,
    layers: spec.layers.filter((layer) => chosen.has(layer)),
  };
  return JSON.stringify(copied, null, 2);
}

/**
 * The windows, texts and images in a text from the clipboard, or undefined for other text. The
 * items of an older spec version change into the latest version.
 */
export function readCopiedItems(text: string): CopiedItems | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  const { v, layers } = value as Record<string, unknown>;
  // The schema checks the items, and the other fields of the copied spec do not matter
  let copied: SpecInput;
  try {
    copied = migrateSpec({ v, layers });
  } catch {
    return undefined;
  }
  // A paste without items adds nothing
  return copied.layers.length > 0 ? { layers: copied.layers } : undefined;
}

/**
 * Adds copied windows, texts and images in front of the layers of the spec, and gives the
 * references of the new layers. A text or an image with a place goes a little to the right and
 * down from it, so that the copy does not hide the item it came from. A window goes as in
 * pastedWindow.
 */
export function pasteItems(
  spec: SpecInput,
  copied: CopiedItems,
): { spec: SpecInput; refs: Array<AnyLayerRef> } {
  const shift = (layer: LayerInput): LayerInput => {
    if (layer.type === "window") return pastedWindow(spec, layer);
    if (layer.x === undefined && layer.y === undefined) return layer;
    return { ...layer, x: (layer.x ?? 0) + DUPLICATE_OFFSET, y: (layer.y ?? 0) + DUPLICATE_OFFSET };
  };
  return addLayers(spec, copied.layers.map(shift));
}

/** The box of a window, a text or an image in the scene */
function itemBox(scene: SceneSize, ref: AnyLayerRef): Bounds | undefined {
  const box =
    ref.kind === "window"
      ? scene.windows[ref.index]
      : (ref.kind === "text" ? scene.texts : scene.images)?.[ref.index];
  if (!box) return undefined;
  return { x: box.x, y: box.y, width: box.width ?? 0, height: box.height ?? 0 };
}

/**
 * Gives windows, texts and images new places. All windows and layers get their places first, so
 * that the others stay where they are.
 */
function placeItems(
  spec: SpecInput,
  scene: SceneSize,
  places: Array<{ ref: AnyLayerRef; x: number; y: number }>,
): SpecInput {
  let result = isPositioned(spec) ? keepImageSize(spec, scene) : positionWindows(spec, scene);
  for (const { ref, x, y } of places) {
    const place = { x: Math.round(x), y: Math.round(y) };
    result =
      ref.kind === "window"
        ? updateWindow(result, ref.index, (window) => ({ ...window, ...place }))
        : updateLayer<PlacedInput>(result, { kind: ref.kind, index: ref.index }, (layer) =>
            atPlace(layer, place),
          );
  }
  return result;
}

/** The items with their boxes, without the items that the scene does not have */
function boxesOf(scene: SceneSize, refs: Array<AnyLayerRef>) {
  return refs.flatMap((ref) => {
    const box = itemBox(scene, ref);
    return box ? [{ ref, box }] : [];
  });
}

/** Moves windows, texts and images by a distance */
export function moveItems(
  spec: SpecInput,
  scene: SceneSize,
  refs: Array<AnyLayerRef>,
  by: { dx: number; dy: number },
): SpecInput {
  return placeItems(
    spec,
    scene,
    boxesOf(scene, refs).map(({ ref, box }) => ({ ref, x: box.x + by.dx, y: box.y + by.dy })),
  );
}

/**
 * Moves windows, texts and images by a small step, as an arrow key does. Items that all have a
 * place in the spec move from that place, so that steps faster than the image renders all count.
 * Else the scene gives the places, as for a drag.
 */
export function nudgeItems(
  spec: SpecInput,
  scene: SceneSize,
  refs: Array<AnyLayerRef>,
  by: { dx: number; dy: number },
): SpecInput {
  const placed = refs.every((ref) => {
    const layer = layerAt(spec, ref);
    return layer?.x !== undefined && layer.y !== undefined;
  });
  if (!placed) return moveItems(spec, scene, refs, by);
  const moved = new Set(refs.map((ref) => layerAt(spec, ref)));
  return {
    ...spec,
    layers: spec.layers.map((layer) =>
      moved.has(layer) ? { ...layer, x: layer.x! + by.dx, y: layer.y! + by.dy } : layer,
    ),
  };
}

/** Aligns windows, texts and images to an edge or the center of the box around them */
export function alignItems(
  spec: SpecInput,
  scene: SceneSize,
  refs: Array<AnyLayerRef>,
  alignment: Alignment,
): SpecInput {
  const items = boxesOf(scene, refs);
  const bounds = boundsOf(items.map((item) => item.box));
  return placeItems(
    spec,
    scene,
    items.map(({ ref, box }) => ({
      ref,
      x:
        {
          left: bounds.x,
          center: bounds.x + (bounds.width - box.width) / 2,
          right: bounds.x + bounds.width - box.width,
        }[alignment as "left" | "center" | "right"] ?? box.x,
      y:
        {
          top: bounds.y,
          middle: bounds.y + (bounds.height - box.height) / 2,
          bottom: bounds.y + bounds.height - box.height,
        }[alignment as "top" | "middle" | "bottom"] ?? box.y,
    })),
  );
}

/** Centers windows, texts and images in the image as a group, so that they keep their places to each other */
export function centerItems(
  spec: SpecInput,
  scene: SceneSize,
  refs: Array<AnyLayerRef>,
  axis: Axis,
): SpecInput {
  const bounds = boundsOf(boxesOf(scene, refs).map((item) => item.box));
  const by =
    axis === "horizontal"
      ? { dx: (scene.width - bounds.width) / 2 - bounds.x, dy: 0 }
      : { dx: 0, dy: (scene.height - bounds.height) / 2 - bounds.y };
  return moveItems(spec, scene, refs, by);
}

/**
 * Puts the same space between windows, texts and images. The first and the last item stay in
 * their places.
 */
export function distributeItems(
  spec: SpecInput,
  scene: SceneSize,
  refs: Array<AnyLayerRef>,
  axis: Axis,
): SpecInput {
  const horizontal = axis === "horizontal";
  const start = (box: Bounds) => (horizontal ? box.x : box.y);
  const size = (box: Bounds) => (horizontal ? box.width : box.height);
  const items = boxesOf(scene, refs).sort((a, b) => start(a.box) - start(b.box));
  if (items.length < 3) return spec;
  const first = items[0]!.box;
  const last = items.at(-1)!.box;
  const sizes = items.reduce((sum, item) => sum + size(item.box), 0);
  const gap = (start(last) + size(last) - start(first) - sizes) / (items.length - 1);
  let position = start(first);
  const places = items.map(({ ref, box }) => {
    const place = horizontal ? { ref, x: position, y: box.y } : { ref, x: box.x, y: position };
    position += size(box) + gap;
    return place;
  });
  return placeItems(spec, scene, places);
}

/** Removes windows, texts and images */
export function removeItems(spec: SpecInput, refs: Array<AnyLayerRef>): SpecInput {
  const removed = new Set(refs.map((ref) => layerAt(spec, ref)));
  return { ...spec, layers: spec.layers.filter((layer) => !removed.has(layer)) };
}
