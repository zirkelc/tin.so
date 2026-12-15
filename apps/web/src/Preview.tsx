import {
  AUTO_ICON,
  type CodeFont,
  expandLineRanges,
  getFace,
  measureCodeText,
  measureUiText,
  readImageSpec,
  type PaneBox,
  type Scene,
  type SpecInput,
  TAB_HEADER,
  type TextMetrics,
  type WindowBox,
} from "@tin.so/core";
import {
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { canFormat, formatCode, paneFormatWidth } from "./format.ts";
import {
  AlignBottomIcon,
  AlignCenterIcon,
  AlignLeftIcon,
  AlignMiddleIcon,
  AlignRightIcon,
  AlignTopIcon,
  CenterHorizontalIcon,
  CenterVerticalIcon,
  CloseIcon,
  DistributeHorizontalIcon,
  DistributeVerticalIcon,
  FitIcon,
  FormatIcon,
  HandIcon,
  MinusIcon,
  PlusIcon,
  PointerIcon,
  RedoIcon,
  UndoIcon,
  SamePanesIcon,
  SplitColumnIcon,
  SplitRowIcon,
  TrashIcon,
  ImageIcon,
  TextIcon,
} from "./icons.tsx";
import { applyMarkShortcut, MarkPanel, useStylePanel } from "./mark-panel.tsx";
import { drag } from "./drag.ts";
import { firstImageFile, ImageFileError, readImageFile } from "./image-file.ts";
import { useKeepInView } from "./keep-in-view.ts";
import { LayerEditors } from "./layers.tsx";
import { ContextMenu, type MenuItem } from "./menu.tsx";
import { iconOptions } from "./options.tsx";
import type { Rendered } from "./renderer.ts";
import { Select } from "./select.tsx";
import {
  addImage as addImageToSpec,
  addLayers,
  addPopover,
  addText as addTextToSpec,
  alignItems,
  type Alignment,
  annotationAt,
  type AnyLayerRef,
  asOwnStep,
  attachToLine,
  type Axis,
  boundsOf,
  canFitWindow,
  centerItems,
  centerWindow,
  clearMarks,
  copyItems,
  distributeItems,
  duplicateLayer,
  duplicateWindow,
  fitWindowToCode,
  followRefs,
  type Guide,
  hasHighlightColor,
  isDetached,
  isPositioned,
  keepImageSize,
  type Layer,
  type LayerRef,
  layersOf,
  type Marked,
  moveItems,
  nudgeItems,
  type PaneInput,
  paneLanguage,
  pasteItems,
  positionWindows,
  readCopiedItems,
  removeHighlight,
  removeItems,
  removePopover,
  removeWindows,
  resetPositions,
  resizeImage,
  selectionLines,
  selectionParts,
  setHighlightColor,
  snapBox,
  type SpecUpdate,
  stackLayers,
  titleBarTarget,
  toggleHighlight,
  imageToBackground,
  updateLayer,
  updatePane,
  updateWindow,
  visibleAnnotations,
  type WindowInput,
  windowsOf,
  withCode,
  withFormattedCode,
  withPopoverCode,
} from "./spec-edits.ts";

// The preview shows the image larger than 1x, as a retina screen does, when there is space
const MAX_ZOOM = 1.5;
const ZOOM_STEPS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];
// Space that formatted code keeps free at the right edge of its pane
const FORMAT_MARGIN = 16;
// The space around the image in the stage: the padding of the stage and a margin inside it
const STAGE_PADDING = 96;
// The space below the image for its size and the button to add a window
const FOOTER_HEIGHT = 56;
// Distance in screen pixels at which a moved or resized window snaps to a guide line
const SNAP_DISTANCE = 8;
// Distance in screen pixels that the pointer moves before a window moves
const DRAG_THRESHOLD = 3;
const MIN_PANE_SIZE = 24;
const MIN_WINDOW_SIZE = 48;
// How far right and down a new free window is from the last window
const NEW_WINDOW_OFFSET = 40;
const MIN_POPOVER_WIDTH = 40;
const MIN_POPOVER_HEIGHT = 32;
const REMOVE_SIZE = 18;
// How far an arrow key moves the selection, without and with Shift, in image pixels
const NUDGE = 1;
const SHIFT_NUDGE = 10;
// How long the distance lines stay after the last arrow key, in ms
const NUDGE_DISTANCE_TIME = 1_000;
const ARROWS: Record<string, { x: number; y: number }> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

const LAYER_ITEMS: Array<{ layer: Layer; label: string; shortcut: string }> = [
  { layer: "front", label: "Bring to front", shortcut: "⌘⇧]" },
  { layer: "forward", label: "Bring forward", shortcut: "⌘]" },
  { layer: "backward", label: "Send backward", shortcut: "⌘[" },
  { layer: "back", label: "Send to back", shortcut: "⌘⇧[" },
];

/** The layer move of a shortcut, as in Figma, or undefined for other keys */
function layerShortcut(event: globalThis.KeyboardEvent): Layer | undefined {
  if (!(event.metaKey || event.ctrlKey) || event.altKey) return undefined;
  // The code and not the key, because Shift changes the key of a bracket
  if (event.code === "BracketRight") return event.shiftKey ? "front" : "forward";
  if (event.code === "BracketLeft") return event.shiftKey ? "back" : "backward";
  return undefined;
}

/** True when some layers can move in the paint order in a direction */
function canStack(
  spec: SpecInput,
  scene: Scene,
  refs: ReadonlyArray<AnyLayerRef>,
  layer: Layer,
): boolean {
  return stackLayers(spec, scene.layers, refs, layer) !== spec;
}

const ALIGN_ITEMS: Array<{ alignment: Alignment; label: string; icon: ReactNode }> = [
  { alignment: "left", label: "Align left", icon: <AlignLeftIcon /> },
  { alignment: "center", label: "Align centers horizontally", icon: <AlignCenterIcon /> },
  { alignment: "right", label: "Align right", icon: <AlignRightIcon /> },
  { alignment: "top", label: "Align top", icon: <AlignTopIcon /> },
  { alignment: "middle", label: "Align centers vertically", icon: <AlignMiddleIcon /> },
  { alignment: "bottom", label: "Align bottom", icon: <AlignBottomIcon /> },
];

// The sides that a resize handle moves
type Edges = { left?: boolean; right?: boolean; top?: boolean; bottom?: boolean };

const RESIZE_HANDLES: Array<{ edges: Edges; cursor: string }> = [
  { edges: { top: true }, cursor: "ns-resize" },
  { edges: { bottom: true }, cursor: "ns-resize" },
  { edges: { left: true }, cursor: "ew-resize" },
  { edges: { right: true }, cursor: "ew-resize" },
  { edges: { top: true, left: true }, cursor: "nwse-resize" },
  { edges: { top: true, right: true }, cursor: "nesw-resize" },
  { edges: { bottom: true, left: true }, cursor: "nesw-resize" },
  { edges: { bottom: true, right: true }, cursor: "nwse-resize" },
];

// The image grows to the right and down, so that the windows keep their places
const IMAGE_HANDLES: Array<{ edges: Edges; cursor: string }> = [
  { edges: { right: true }, cursor: "ew-resize" },
  { edges: { bottom: true }, cursor: "ns-resize" },
  { edges: { bottom: true, right: true }, cursor: "nwse-resize" },
];

// Size of the resize handles in screen pixels, and their distance from the window, as the outline has
const CORNER_SIZE = 9;
const EDGE_SIZE = 8;
const HANDLE_OFFSET = 5;

/** The place of a resize handle in image pixels, so that it keeps its size on the screen */
function handleStyle(box: Box, edges: Edges, zoom: number): CSSProperties {
  const corner = (edges.left || edges.right) && (edges.top || edges.bottom);
  const size = (corner ? CORNER_SIZE : EDGE_SIZE) / zoom;
  const offset = HANDLE_OFFSET / zoom + size / 2;
  const x = edges.left ? box.x - offset : edges.right ? box.x + box.width + offset - size : box.x;
  const y = edges.top ? box.y - offset : edges.bottom ? box.y + box.height + offset - size : box.y;
  return {
    left: x,
    top: y,
    width: edges.left || edges.right ? size : box.width,
    height: edges.top || edges.bottom ? size : box.height,
  };
}

function sameItem(a: AnyLayerRef, b: AnyLayerRef): boolean {
  return a.kind === b.kind && a.index === b.index;
}

/** All windows, texts and images of a scene */
function allItems(scene: Scene): Array<AnyLayerRef> {
  return [
    ...scene.windows.map((_, index) => ({ kind: "window" as const, index })),
    ...scene.texts.map((_, index) => ({ kind: "text" as const, index })),
    ...scene.images.map((_, index) => ({ kind: "image" as const, index })),
  ];
}

/** The box of a window, a text or an image in the scene */
function itemBoxOf(scene: Scene, ref: AnyLayerRef): Box | undefined {
  const box =
    ref.kind === "window"
      ? scene.windows[ref.index]
      : ref.kind === "text"
        ? scene.texts[ref.index]
        : scene.images[ref.index];
  return box && { x: box.x, y: box.y, width: box.width, height: box.height };
}

/** The boxes of the popovers of the windows, other than the windows that move with them */
function popoverBoxes(scene: Scene, skip: (windowIndex: number) => boolean): Array<Box> {
  return scene.windows.flatMap((window, index) =>
    skip(index)
      ? []
      : window.panes.flatMap((pane) =>
          pane.annotations.map(({ box }) => ({
            x: box.x,
            y: box.y,
            width: box.width,
            height: box.height,
          })),
        ),
  );
}

function intersects(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

/** Puts a copy of a window in front of it, and selects the copy */
function duplicate(
  spec: SpecInput,
  windowIndex: number,
  onChange: (update: SpecUpdate) => void,
  onSelect: (windowIndex: number) => void,
) {
  const { index } = duplicateWindow(spec, windowIndex);
  onChange((current) => duplicateWindow(current, windowIndex).spec);
  onSelect(index);
}

/** Changes a popover of a pane. A change to undefined removes the popover. */
function changeAnnotation(
  spec: SpecInput,
  windowIndex: number,
  paneIndex: number,
  index: number,
  change: (annotation: Annotation) => Annotation | undefined,
): SpecInput {
  return updatePane(spec, windowIndex, paneIndex, (pane) => {
    const old = pane.annotations?.[index];
    if (!old) return pane;
    const next = change(old);
    if (!next) return removePopover(pane, index);
    return {
      ...pane,
      annotations: pane.annotations!.map((item, i) => (i === index ? next : item)),
    };
  });
}

/**
 * Moves windows, texts and images in front of or behind the other layers. The order of the layers is
 * also the order of the windows that follow direction and gap. The selected items keep their
 * selection at their new indexes.
 */
function changeLayer(
  actions: Pick<Actions, "spec" | "scene" | "items" | "onChange" | "onSelectItems">,
  refs: ReadonlyArray<AnyLayerRef>,
  layer: Layer,
) {
  const { spec, scene, items } = actions;
  actions.onChange((current) => stackLayers(current, scene.layers, refs, layer));
  const next = stackLayers(spec, scene.layers, refs, layer);
  if (next !== spec && items.length > 0) actions.onSelectItems(followRefs(spec, next, items));
}

/** The menu items that move some layers in the paint order */
function orderItems(actions: Actions, refs: ReadonlyArray<AnyLayerRef>): Array<MenuItem> {
  return LAYER_ITEMS.map(({ layer, label, shortcut }) => ({
    label,
    shortcut,
    disabled: !canStack(actions.spec, actions.scene, refs, layer),
    onSelect: () => changeLayer(actions, refs, layer),
  }));
}

const INDENT = "  ";

/**
 * Indents with the Tab key, so that the editor keeps the focus: two spaces at the caret, or two
 * spaces before each selected line. Shift+Tab removes up to two spaces before each line.
 */
export function indentOnTab(
  event: KeyboardEvent<HTMLTextAreaElement>,
  onChange: (code: string) => void,
) {
  if (event.key !== "Tab") return;
  event.preventDefault();
  const target = event.currentTarget;
  const { selectionStart: start, selectionEnd: end, value } = target;
  if (!event.shiftKey && start === end) {
    replaceSelection(target, INDENT, onChange);
    return;
  }
  // The lines of the selection; a selection that ends at the start of a line leaves that line out
  const lineStart = value.lastIndexOf("\n", start - 1) + 1;
  const last = end > start && value[end - 1] === "\n" ? end - 1 : end;
  const found = value.indexOf("\n", last);
  const lineEnd = found === -1 ? value.length : found;
  const lines = value.slice(lineStart, lineEnd).split("\n");
  const changed = lines.map((line) =>
    event.shiftKey ? line.replace(/^( {1,2}|\t)/, "") : line === "" ? line : INDENT + line,
  );
  const text = changed.join("\n");
  if (text === lines.join("\n")) return;
  const firstShift = changed[0]!.length - lines[0]!.length;
  const nextStart = Math.max(lineStart, start + firstShift);
  const nextEnd = start === end ? nextStart : end + text.length - (lineEnd - lineStart);
  target.setSelectionRange(lineStart, lineEnd);
  replaceSelection(target, text, onChange);
  requestAnimationFrame(() => target.setSelectionRange(nextStart, nextEnd));
}

/**
 * Replaces the selection as typed text: the change goes into the undo history of the field, and
 * the field reports it as input. A browser without that command gets the new code directly.
 */
function replaceSelection(
  target: HTMLTextAreaElement,
  text: string,
  onChange: (code: string) => void,
) {
  const { selectionStart, selectionEnd, value } = target;
  const done = text
    ? document.execCommand("insertText", false, text)
    : document.execCommand("delete");
  if (done) return;
  onChange(value.slice(0, selectionStart) + text + value.slice(selectionEnd));
  const caret = selectionStart + text.length;
  requestAnimationFrame(() => target.setSelectionRange(caret, caret));
}

/**
 * The outer size of an element. A scrollbar does not change it, so that a window past the edge of
 * the image, which gives the stage a scrollbar, does not change the zoom that fits the image.
 */
function useSize<ELEMENT extends HTMLElement>() {
  const ref = useRef<ELEMENT>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver(([entry]) => {
      const box = entry!.borderBoxSize[0]!;
      setSize({ width: box.inlineSize, height: box.blockSize });
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}

/** CSS of a text editor that puts its characters on the cell grid of the image */
function gridText(scene: Scene, text: TextMetrics): CSSProperties {
  const face = getFace(scene.font);
  return {
    fontFamily: `ci-${scene.font.id}`,
    fontWeight: face.weight,
    fontSize: text.fontSize,
    lineHeight: `${text.lineHeight}px`,
    letterSpacing:
      text.cellWidth - (scene.font.metrics.advance / scene.font.metrics.unitsPerEm) * text.fontSize,
    caretColor: scene.syntax.foreground,
  };
}

type Menu = {
  x: number;
  y: number;
  /** The text or image below the pointer */
  layer?: LayerRef;
  /** The window below the pointer, or undefined for a right-click on the background */
  windowIndex?: number;
  /** The popover below the pointer, by the index of its pane and its index in the pane */
  popover?: { pane: number; annotation: number };
  /** The code below the pointer, for a right-click on the code */
  code?: {
    paneIndex: number;
    start: number;
    end: number;
    /** The line below the pointer, for a right-click without a selection */
    line: number;
  };
};

type EditProps = {
  rendered: Rendered;
  spec: SpecInput;
  zoom: number;
  onChange: (update: SpecUpdate) => void;
};

function CodeEditor(
  props: EditProps & {
    pane: PaneBox;
    windowIndex: number;
    paneIndex: number;
    onMenu: (menu: Menu) => void;
  },
) {
  const { rendered, spec, pane, windowIndex, paneIndex, zoom, onChange } = props;
  const { scene } = rendered;
  const { text } = scene;
  const paneSpec = windowsOf(spec)[windowIndex]?.panes[paneIndex];
  const code = paneSpec?.code ?? "";
  const lineCount = Math.max(pane.lines.length, code.split("\n").length);

  const style: CSSProperties = {
    left: pane.code.x + pane.gutter,
    top: pane.code.y + pane.codeTop,
    // The image cuts off the code at the edge of the pane, so the field reaches that edge too
    width: Math.max(pane.code.width - pane.gutter, text.cellWidth * 4),
    height: lineCount * text.lineHeight,
    ...gridText(scene, text),
  };

  const update = (change: (pane: PaneInput) => PaneInput) =>
    onChange((current) => updatePane(current, windowIndex, paneIndex, change));
  const setCode = (next: string, caret?: number) => update((pane) => withCode(pane, next, caret));

  const panel = useStylePanel(
    code,
    { left: Number(style.left), top: Number(style.top) },
    text,
    zoom,
  );
  const updateMarks = (change: (marked: Marked) => Marked) =>
    update((pane) => ({ ...pane, ...change(pane) }));

  const lineAt = (event: MouseEvent<HTMLTextAreaElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return Math.floor((event.clientY - bounds.top) / zoom / text.lineHeight) + 1;
  };

  // Option+click toggles the highlight of a line
  const onMouseDown = (event: MouseEvent<HTMLTextAreaElement>) => {
    if (!event.altKey) return;
    event.preventDefault();
    const line = lineAt(event);
    if (line < 1 || line > pane.lines.length) return;
    update((pane) => toggleHighlight(pane, line));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Shift+Option+F formats the code, as in VS Code
    if (event.shiftKey && event.altKey && event.code === "KeyF") {
      event.preventDefault();
      if (paneSpec) formatPane(paneSpec);
      return;
    }
    if (applyMarkShortcut(event, updateMarks)) return;
    indentOnTab(event, setCode);
  };

  const formatPane = (pane: PaneInput) => {
    const language = paneLanguage(pane);
    if (!canFormat(language)) return;
    formatCode(pane.code, language, formatWidthOf(spec, scene, windowIndex, paneIndex)).then(
      (code) => setFormatted(pane.code, code),
      () => {},
    );
  };

  const setFormatted = (input: string, formatted: string) =>
    onChange(
      asOwnStep((current) =>
        updatePane(current, windowIndex, paneIndex, (pane) =>
          withFormattedCode(pane, input, formatted),
        ),
      ),
    );

  return (
    <>
      <textarea
        aria-label={`Code of window ${windowIndex + 1}, pane ${paneIndex + 1}`}
        {...panel.fieldProps}
        onFocus={panel.track}
        className="overlay overlay-code"
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        style={style}
        value={code}
        onChange={(event) => setCode(event.target.value, event.target.selectionStart)}
        onKeyDown={onKeyDown}
        onMouseDown={onMouseDown}
        onContextMenu={(event) => {
          event.preventDefault();
          const { selectionStart, selectionEnd } = event.currentTarget;
          props.onMenu({
            x: event.clientX,
            y: event.clientY,
            windowIndex,
            code: {
              paneIndex,
              start: selectionStart,
              end: selectionEnd,
              line: Math.min(Math.max(1, lineAt(event)), pane.lines.length),
            },
          });
        }}
        // The rendered image is the visible text, so the textarea must never scroll away from it
        onScroll={(event) => {
          event.currentTarget.scrollTop = 0;
          event.currentTarget.scrollLeft = 0;
        }}
      />
      {paneSpec && panel.selection && (
        <MarkPanel
          pane={paneSpec}
          parts={panel.parts}
          selection={panel.selection}
          style={panel.panelStyle()}
          onChange={updateMarks}
          onBlur={panel.onPanelBlur}
        />
      )}
    </>
  );
}

// Space behind the text of a title field for the caret and the next character
const TITLE_SLACK = 12;

/**
 * A title field is only as wide as its text, so that the rest of the bar moves the window. A code
 * font measures the text when the title shows in it.
 */
function titleWidth(
  text: string,
  fontSize: number,
  available: number,
  spacing = 0,
  font?: CodeFont,
): number {
  const textWidth = font ? measureCodeText(text, fontSize, font) : measureUiText(text, fontSize);
  const width = textWidth + spacing * text.length + TITLE_SLACK;
  return Math.max(0, Math.min(available, Math.ceil(width)));
}

function TitleInput(props: {
  label: string;
  value: string;
  placeholder: string;
  style: CSSProperties;
  className: string;
  color: string;
  onChange: (value: string | undefined) => void;
  onContextMenu: (event: MouseEvent<HTMLElement>) => void;
}) {
  return (
    <input
      aria-label={props.label}
      className={`overlay ${props.className}`}
      spellCheck={false}
      value={props.value}
      placeholder={props.placeholder}
      style={
        { ...props.style, caretColor: props.color, "--placeholder": props.color } as CSSProperties
      }
      onChange={(event) => props.onChange(event.target.value || undefined)}
      onContextMenu={props.onContextMenu}
    />
  );
}

type Annotation = NonNullable<PaneInput["annotations"]>[number];

/**
 * The selected windows, or a popover by the index of the pane and the popover in the spec. A popover
 * is in the only selected window.
 */
/** A popover by the indexes of its window, its pane and the popover in the pane */
/** The actions of the canvas that the sidebar and the page also use */
export type PreviewCommands = {
  add: (kind: "window" | "text" | "image") => void;
  /** Adds an image file as a new image layer in the middle of the image */
  addImageFile: (file: File) => void;
};

export type HoveredPopover = { window: number; pane: number; annotation: number };

export type Selection = {
  windows: Array<number>;
  popover?: { pane: number; annotation: number };
  /** The selected texts and images, together with the selected windows */
  layers?: Array<LayerRef>;
  /** Shift-click or a drag made the selection. It adds windows and does not open their settings. */
  added?: boolean;
};

/** The code of a popover, with the panel of styles and colors and the mark shortcuts */
function PopoverCodeField(props: {
  label: string;
  code: string;
  popover: Annotation | undefined;
  style: { left: number; top: number; width: number; height: number };
  scene: Scene;
  zoom: number;
  onFocus: () => void;
  onChange: (change: (marked: Marked) => Marked) => void;
}) {
  const { code, popover, scene, zoom, onChange } = props;
  const text = scene.popoverText;
  const panel = useStylePanel(code, props.style, text, zoom);
  const setCode = (next: string, caret?: number) =>
    onChange((old) => withPopoverCode(old, next, caret));
  return (
    <>
      <textarea
        aria-label={`Code of ${props.label}`}
        className="overlay overlay-code"
        spellCheck={false}
        style={{ ...props.style, ...gridText(scene, text) }}
        value={code}
        {...panel.fieldProps}
        onFocus={(event) => {
          props.onFocus();
          panel.track(event);
        }}
        onChange={(event) => setCode(event.target.value, event.target.selectionStart)}
        onKeyDown={(event) => {
          if (!applyMarkShortcut(event, onChange)) indentOnTab(event, setCode);
        }}
        onScroll={(event) => {
          event.currentTarget.scrollTop = 0;
          event.currentTarget.scrollLeft = 0;
        }}
      />
      {popover && panel.selection && (
        <MarkPanel
          pane={popover}
          parts={panel.parts}
          selection={panel.selection}
          style={panel.panelStyle()}
          onChange={onChange}
          onBlur={panel.onPanelBlur}
        />
      )}
    </>
  );
}

/** Editors for the popovers, at their places in the image, with handles to move, resize and remove them */
function PopoverEditors(
  props: EditProps & {
    window: WindowBox;
    windowIndex: number;
    selected: Selection | undefined;
    hovered: HoveredPopover | undefined;
    onSelect: (selection: Selection) => void;
    onMenu: (menu: Menu) => void;
  },
) {
  const { rendered, spec, window, windowIndex, zoom, onChange, selected } = props;
  const { scene } = rendered;
  const text = scene.popoverText;
  return window.panes.flatMap((pane, paneIndex) => {
    const paneSpec = windowsOf(spec)[windowIndex]?.panes[paneIndex];
    if (!paneSpec) return [];
    const indexes = visibleAnnotations(paneSpec);
    return pane.annotations.map((annotation, visibleIndex) => {
      const index = indexes[visibleIndex]!;
      const annotationSpec = paneSpec.annotations?.[index];
      const code = annotationSpec?.code ?? "";
      const { box, padding } = annotation;
      const label = `popover ${index + 1} of window ${windowIndex + 1}, pane ${paneIndex + 1}`;

      const updateAnnotation = (change: (annotation: Annotation) => Annotation | undefined) =>
        onChange((current) => changeAnnotation(current, windowIndex, paneIndex, index, change));
      const isSelected =
        selected?.windows[0] === windowIndex &&
        selected.popover?.pane === paneIndex &&
        selected.popover.annotation === index;
      const { hovered } = props;
      const isHovered =
        hovered?.window === windowIndex &&
        hovered.pane === paneIndex &&
        hovered.annotation === index;
      const popover = { pane: paneIndex, annotation: index };
      const select = () => props.onSelect({ windows: [windowIndex], popover });

      // A drag gives the popover a fixed place in its pane, so that it no longer moves with its line
      const move = (event: PointerEvent<HTMLElement>) => {
        select();
        const start = { x: box.x - pane.code.x, y: box.y - pane.code.y };
        drag(event, zoom, (dx, dy) =>
          updateAnnotation(({ offsetX: _x, offsetY: _y, ...old }) => ({
            ...old,
            x: Math.round(start.x + dx),
            y: Math.round(start.y + dy),
          })),
        );
      };
      const resize = (event: PointerEvent<HTMLElement>) =>
        drag(event, zoom, (dx, dy) =>
          updateAnnotation((old) => ({
            ...old,
            width: Math.round(Math.max(MIN_POPOVER_WIDTH, box.width + dx)),
            height: Math.round(Math.max(MIN_POPOVER_HEIGHT, box.height + dy)),
          })),
        );

      return (
        <div
          key={`${paneIndex}-${index}`}
          className={isSelected ? "hover-group selected" : "hover-group"}
        >
          <div
            className={
              isSelected ? "selection selected" : isHovered ? "selection hovered" : "selection"
            }
            style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
          />
          <div
            className="handle handle-popover"
            title="Drag to move the popover. Double-click to attach it to its line again."
            style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
            onPointerDown={move}
            onDoubleClick={() =>
              updateAnnotation((old) => (old.line === undefined ? old : attachToLine(old)))
            }
            onContextMenu={(event) => {
              event.preventDefault();
              select();
              props.onMenu({ x: event.clientX, y: event.clientY, windowIndex, popover });
            }}
          />
          <PopoverCodeField
            label={label}
            code={code}
            popover={annotationSpec}
            style={{
              left: box.x + padding.x,
              top: box.y + padding.y,
              width: Math.max(box.width - padding.x * 2, text.cellWidth * 4),
              height: Math.min(
                Math.max(1, code.split("\n").length) * text.lineHeight,
                Math.max(text.lineHeight, box.height - padding.y * 2),
              ),
            }}
            scene={scene}
            zoom={zoom}
            onFocus={select}
            onChange={(change) => updateAnnotation((old) => ({ ...old, ...change(old) }))}
          />
          <div
            className="handle handle-corner on-hover"
            title="Drag to resize the popover. Double-click to fit it to the code."
            style={{ left: box.x + box.width - 12, top: box.y + box.height - 12 }}
            onPointerDown={resize}
            onDoubleClick={() => updateAnnotation(({ width: _w, height: _h, ...old }) => old)}
          />
          <RemoveButton
            label={`Remove ${label}`}
            style={{ left: box.x + box.width - 9, top: box.y - 9 }}
            onClick={() => updateAnnotation(() => undefined)}
          />
        </div>
      );
    });
  });
}

function RemoveButton(props: { label: string; style: CSSProperties; onClick: () => void }) {
  return (
    <button
      type="button"
      className="remove on-hover"
      aria-label={props.label}
      title={props.label}
      style={props.style}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={props.onClick}
    >
      <CloseIcon />
    </button>
  );
}

function Tool(props: {
  label: string;
  pressed?: boolean;
  disabled?: boolean;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="tool"
      aria-label={props.label}
      title={props.label}
      aria-pressed={props.pressed}
      disabled={props.disabled}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  );
}

function WindowEditors(
  props: EditProps & {
    window: WindowBox;
    windowIndex: number;
    /** The window has an outline */
    selected: boolean;
    /** The window is the only selected window, and shows its toolbar and resize handles */
    active: boolean;
    /** The pointer is on the window in the list of windows */
    hovered: boolean;
    /** The boxes of all popovers in the image, which the outline of the window does not cross */
    popovers: Array<Box>;
    onMenu: (menu: Menu) => void;
    onSelect: (windowIndex: number) => void;
    onPointerSelect: (event: PointerEvent<HTMLElement>, windowIndex: number) => void;
    onFocusSelect: (windowIndex: number) => void;
    onMoveStart: (event: PointerEvent<HTMLElement>, windowIndex: number) => void;
    /** Shows the lines that a resized window snaps to */
    onGuides: (guides: Array<Guide>) => void;
  },
) {
  const { window, windowIndex, spec, zoom, onChange, rendered } = props;
  const toolbarRef = useKeepInView<HTMLDivElement>();
  // The sizes of the panes show while the pointer is on a divider and while a divider moves
  const [dividerHovered, setDividerHovered] = useState(false);
  const [dividerDragged, setDividerDragged] = useState(false);
  const windowSpec = windowsOf(spec)[windowIndex];
  if (!windowSpec) return null;
  const titleColor = rendered.scene.frame.title;
  const split = windowSpec.split ?? "row";
  const canRemovePane = windowSpec.panes.length > 1;

  const change = (update: (window: WindowInput) => WindowInput) =>
    onChange((current) => updateWindow(current, windowIndex, update));
  const removePane = (paneIndex: number) =>
    change((old) => ({ ...old, panes: old.panes.filter((_, i) => i !== paneIndex) }));

  const titleTarget = titleBarTarget(windowSpec);
  const title = titleTarget === "pane" ? windowSpec.panes[0]?.title : windowSpec.title;
  const setTitle = (value: string | undefined) =>
    onChange((current) =>
      titleTarget === "pane"
        ? updatePane(current, windowIndex, 0, (pane) => ({ ...pane, title: value }))
        : updateWindow(current, windowIndex, (window) => ({ ...window, title: value })),
    );

  const bar = window.titleBar;
  const titleField = bar
    ? titleWidth(
        title || "Untitled",
        bar.fontSize,
        bar.title.width,
        bar.letterSpacing,
        bar.font === "code" ? rendered.scene.font : undefined,
      )
    : 0;

  const openMenu = (event: MouseEvent<HTMLElement>) => {
    event.preventDefault();
    props.onMenu({ x: event.clientX, y: event.clientY, windowIndex });
  };
  const moveStart = (event: PointerEvent<HTMLElement>) => props.onMoveStart(event, windowIndex);
  const addPane = (direction: "row" | "column") =>
    change((old) => ({
      ...old,
      split: direction,
      panes: [...old.panes, { title: "untitled.ts", code: "" }],
    }));
  const center = (axis: Axis) =>
    onChange((current) => centerWindow(current, rendered.scene, windowIndex, axis));
  const formattable = windowSpec.panes.some((pane) => canFormat(paneLanguage(pane)));
  // Fitting the window to its code changes its size or the size of a pane
  const fitted = canFitWindow(spec, window, windowIndex);

  // A resize at the left or the top moves the window too, so the window gets its place in the image
  const resizeWindow = (event: PointerEvent<HTMLElement>, edges: Edges) => {
    const { scene } = rendered;
    const moves = edges.left || edges.top;
    const base = !moves
      ? spec
      : isPositioned(spec)
        ? keepImageSize(spec, scene)
        : positionWindows(spec, scene);
    const start = {
      x: windowsOf(base)[windowIndex]?.x ?? window.x,
      y: windowsOf(base)[windowIndex]?.y ?? window.y,
      width: window.width,
      height: window.height,
    };
    const others = [
      ...allItems(scene)
        .filter((ref) => !(ref.kind === "window" && ref.index === windowIndex))
        .flatMap((ref) => itemBoxOf(scene, ref) ?? []),
      ...popoverBoxes(scene, (index) => index === windowIndex),
    ];
    const sides = {
      x: edges.left ? [0] : edges.right ? [1] : [],
      y: edges.top ? [0] : edges.bottom ? [1] : [],
    };
    drag(
      event,
      zoom,
      (dx, dy) => {
        let width = start.width + (edges.left ? -dx : dx);
        let height = start.height + (edges.top ? -dy : dy);
        // The moved edges snap to the center of the image, to the other windows, texts and images,
        // and to the popovers
        const box = {
          x: edges.left ? window.x + window.width - width : window.x,
          y: edges.top ? window.y + window.height - height : window.y,
          width,
          height,
        };
        const snapped = snapBox(box, others, scene, SNAP_DISTANCE / zoom, sides);
        width += edges.left ? -snapped.dx : snapped.dx;
        height += edges.top ? -snapped.dy : snapped.dy;
        width = Math.max(MIN_WINDOW_SIZE, width);
        height = Math.max(MIN_WINDOW_SIZE, height);
        props.onGuides(snapped.guides);
        const resize = (old: WindowInput): WindowInput => ({
          ...old,
          ...((edges.left || edges.right) && { width: Math.round(width) }),
          ...((edges.top || edges.bottom) && { height: Math.round(height) }),
          ...(edges.left && { x: Math.round(start.x + start.width - width) }),
          ...(edges.top && { y: Math.round(start.y + start.height - height) }),
        });
        if (moves) onChange(updateWindow(base, windowIndex, resize));
        else change(resize);
      },
      () => props.onGuides([]),
    );
  };

  // Moves the divider between two panes. The two panes share their space, so the window keeps its size.
  const resizePanes = (event: PointerEvent<HTMLElement>, index: number) => {
    const sizes = window.panes.map((pane) => (split === "row" ? pane.width : pane.height));
    const total = sizes[index]! + sizes[index + 1]!;
    setDividerDragged(true);
    drag(
      event,
      zoom,
      (dx, dy) => {
        const first = Math.round(
          Math.min(
            total - MIN_PANE_SIZE,
            Math.max(MIN_PANE_SIZE, sizes[index]! + (split === "row" ? dx : dy)),
          ),
        );
        change((old) => ({
          ...old,
          panes: old.panes.map((pane, i) =>
            i === index
              ? { ...pane, size: first }
              : i === index + 1
                ? { ...pane, size: total - first }
                : pane,
          ),
        }));
      },
      () => setDividerDragged(false),
    );
  };

  return (
    <div
      className="hover-group"
      // Every pointer press and focus in the window selects it, also in its title and its code
      onPointerDownCapture={(event) => props.onPointerSelect(event, windowIndex)}
      // Shift adds the window to the selection, and does not put the cursor into its text
      onMouseDownCapture={(event) => event.shiftKey && event.preventDefault()}
      onFocusCapture={() => props.onFocusSelect(windowIndex)}
    >
      <div
        className={
          props.selected ? "selection selected" : props.hovered ? "selection hovered" : "selection"
        }
        style={{
          ...selectionStyle(window),
          // The outline follows the corners of the window, which the frame of the theme gives
          borderRadius: window.radius,
          clipPath: outsideOf(window, props.popovers),
        }}
      />
      <div
        className="handle window-hit"
        title="Drag to move the window"
        style={{ left: window.x, top: window.y, width: window.width, height: window.height }}
        onPointerDown={moveStart}
        onContextMenu={openMenu}
      />
      {window.header && (
        <div
          className="handle handle-header"
          title="Drag to move the window"
          style={{
            left: window.header.x,
            top: window.header.y,
            width: window.header.width,
            height: window.header.height,
          }}
          onPointerDown={moveStart}
          onContextMenu={openMenu}
        />
      )}
      {bar?.controls && (
        <button
          type="button"
          className="window-controls"
          aria-label="Switch the colors of the window controls"
          title="Click to switch the colors of the window controls"
          style={{
            left: bar.controls.x - 4,
            top: bar.controls.y,
            width: bar.controls.width + 8,
            height: bar.controls.height,
          }}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() =>
            change((old) => ({
              ...old,
              controls: old.controls === "color" ? undefined : "color",
            }))
          }
        />
      )}
      {bar && (
        <TitleInput
          label={`Title of window ${windowIndex + 1}`}
          className="overlay-title"
          value={title ?? ""}
          placeholder="Untitled"
          color={titleColor}
          style={{
            left:
              bar.align === "center"
                ? bar.title.x + (bar.title.width - titleField) / 2
                : bar.title.x,
            top: bar.title.y,
            width: titleField,
            height: bar.title.height,
            fontSize: bar.fontSize,
            fontWeight: bar.fontWeight,
            letterSpacing: bar.letterSpacing,
            textAlign: bar.align,
            ...(bar.font === "code" && { fontFamily: `ci-${rendered.scene.font.id}` }),
          }}
          onChange={setTitle}
          onContextMenu={openMenu}
        />
      )}
      {window.panes.map((pane, paneIndex) => {
        const tab = pane.tab;
        const paneSpec = windowSpec.panes[paneIndex];
        const iconWidth = pane.icon ? TAB_HEADER.icon + TAB_HEADER.iconGap : 0;
        const removeWidth = canRemovePane ? REMOVE_SIZE + 4 : 0;
        const label = `pane ${paneIndex + 1} of window ${windowIndex + 1}`;
        return (
          <div key={paneIndex}>
            {tab && pane.icon && paneSpec && (
              <Select
                label={`Tab icon of ${label}`}
                hideLabel
                searchable
                className="overlay-select"
                style={{
                  left: tab.x + TAB_HEADER.paddingX - 3,
                  top: tab.y + (tab.height - TAB_HEADER.icon) / 2 - 3,
                  width: TAB_HEADER.icon + 6,
                  height: TAB_HEADER.icon + 6,
                }}
                trigger={<span />}
                value={paneSpec.icon ?? AUTO_ICON}
                options={iconOptions(pane.language)}
                onChange={(icon) =>
                  onChange((current) =>
                    updatePane(current, windowIndex, paneIndex, (pane) => ({ ...pane, icon })),
                  )
                }
              />
            )}
            {tab && (
              <TitleInput
                label={`File name of ${label}`}
                className="overlay-tab"
                value={paneSpec?.title ?? ""}
                placeholder="untitled"
                color={titleColor}
                style={{
                  left: tab.x + TAB_HEADER.paddingX + iconWidth,
                  top: tab.y,
                  width: titleWidth(
                    paneSpec?.title || "untitled",
                    TAB_HEADER.titleSize,
                    tab.width - TAB_HEADER.paddingX * 2 - iconWidth - removeWidth,
                  ),
                  height: tab.height,
                }}
                onChange={(value) =>
                  onChange((current) =>
                    updatePane(current, windowIndex, paneIndex, (pane) => ({
                      ...pane,
                      title: value,
                    })),
                  )
                }
                onContextMenu={openMenu}
              />
            )}
            <CodeEditor {...props} pane={pane} paneIndex={paneIndex} />
            {canRemovePane && (
              <RemoveButton
                label={`Remove ${label}`}
                style={
                  tab
                    ? {
                        left: tab.x + tab.width - TAB_HEADER.paddingX - REMOVE_SIZE + 4,
                        top: tab.y + (tab.height - REMOVE_SIZE) / 2,
                      }
                    : { left: pane.x + pane.width - REMOVE_SIZE - 6, top: pane.y + 6 }
                }
                onClick={() => removePane(paneIndex)}
              />
            )}
          </div>
        );
      })}
      {window.dividers.map((divider, index) => (
        <div
          key={index}
          className={`handle handle-divider ${split}`}
          title="Drag to resize the panes. Double-click to fit them to the code."
          style={
            split === "row"
              ? { left: divider.x1 - 4, top: divider.y1, width: 8, height: divider.y2 - divider.y1 }
              : { left: divider.x1, top: divider.y1 - 4, width: divider.x2 - divider.x1, height: 8 }
          }
          onPointerDown={(event) => resizePanes(event, index)}
          onPointerEnter={() => setDividerHovered(true)}
          onPointerLeave={() => setDividerHovered(false)}
          onDoubleClick={() =>
            change((old) => ({ ...old, panes: old.panes.map(({ size: _size, ...pane }) => pane) }))
          }
        />
      ))}
      {(dividerHovered || dividerDragged) && <PaneSizes panes={window.panes} split={split} />}
      {props.active && (
        <>
          {RESIZE_HANDLES.map(({ edges, cursor }) => (
            <div
              key={Object.keys(edges).join("-")}
              className={
                (edges.left || edges.right) && (edges.top || edges.bottom)
                  ? "handle resize-handle corner"
                  : "handle resize-handle"
              }
              title="Drag to resize the window. Double-click to fit it to the code."
              style={{ ...handleStyle(window, edges, zoom), cursor }}
              onPointerDown={(event) => resizeWindow(event, edges)}
              onDoubleClick={() => change(({ width: _w, height: _h, ...old }) => old)}
            />
          ))}
          <div
            ref={toolbarRef}
            className="window-toolbar"
            role="toolbar"
            aria-label={`Window ${windowIndex + 1}`}
            // The toolbar keeps its size on the screen at every zoom of the preview
            style={{
              left: window.x + window.width / 2,
              top: window.y - 10 / zoom,
              transform: `translate(-50%, -100%) scale(${1 / zoom})`,
            }}
          >
            <Tool label="Add a pane to the right" onClick={() => addPane("row")}>
              <SplitRowIcon />
            </Tool>
            <Tool label="Add a pane below" onClick={() => addPane("column")}>
              <SplitColumnIcon />
            </Tool>
            <span className="tool-separator" />
            <Tool label="Center horizontally" onClick={() => center("horizontal")}>
              <CenterHorizontalIcon />
            </Tool>
            <Tool label="Center vertically" onClick={() => center("vertical")}>
              <CenterVerticalIcon />
            </Tool>
            <span className="tool-separator" />
            <Tool
              label="Fit the window to the code"
              disabled={!fitted}
              onClick={() => onChange((current) => fitWindowToCode(current, window, windowIndex))}
            >
              <FitIcon />
            </Tool>
            {windowSpec.panes.length > 1 && (
              <Tool
                label="Make the panes the same size"
                disabled={samePaneSizes(paneSizes(window.panes, split)) === undefined}
                onClick={() => change((old) => withSameSizes(old, paneSizes(window.panes, split)))}
              >
                <SamePanesIcon vertical={split === "column"} />
              </Tool>
            )}
            <Tool
              label="Format the code (⇧⌥F)"
              disabled={!formattable}
              onClick={() => formatPanes(spec, rendered.scene, [windowIndex], onChange)}
            >
              <FormatIcon />
            </Tool>
            <Tool
              label="Remove the window"
              onClick={() =>
                onChange((current) => withoutWindows(current, rendered.scene, [windowIndex]))
              }
            >
              <TrashIcon />
            </Tool>
          </div>
        </>
      )}
    </div>
  );
}

type Box = { x: number; y: number; width: number; height: number };

/** The size of each pane in the image: its width in a row split, its height in a column split */
function paneSizes(panes: Array<Box>, split: "row" | "column"): Array<number> {
  return panes.map((pane) => Math.round(split === "row" ? pane.width : pane.height));
}

/**
 * The same size for each pane, in the space that the panes share now. The first panes get the
 * pixels that do not divide evenly. Undefined when the sizes already differ by one pixel at most.
 */
function samePaneSizes(sizes: Array<number>): Array<number> | undefined {
  if (Math.max(...sizes) - Math.min(...sizes) <= 1) return undefined;
  const total = sizes.reduce((sum, size) => sum + size, 0);
  const size = Math.floor(total / sizes.length);
  const rest = total - size * sizes.length;
  return sizes.map((_, index) => size + (index < rest ? 1 : 0));
}

function withSameSizes(window: WindowInput, sizes: Array<number>): WindowInput {
  const same = samePaneSizes(sizes);
  if (!same) return window;
  return { ...window, panes: window.panes.map((pane, index) => ({ ...pane, size: same[index] })) };
}

/** A measure line along each pane with its size in pixels and its share of the window */
function PaneSizes(props: { panes: Array<Box>; split: "row" | "column" }) {
  const sizes = paneSizes(props.panes, props.split);
  const total = sizes.reduce((sum, size) => sum + size, 0);
  const inset = 8;
  return props.panes.map((pane, index) => (
    <div
      key={index}
      className={`pane-measure ${props.split}`}
      style={
        props.split === "row"
          ? {
              left: pane.x + inset,
              top: pane.y + pane.height - inset,
              width: pane.width - inset * 2,
            }
          : // The line starts below the remove button at the top right of the pane
            {
              left: pane.x + pane.width - inset,
              top: pane.y + inset + REMOVE_SIZE,
              height: pane.height - inset * 2 - REMOVE_SIZE,
            }
      }
    >
      <span>{`${sizes[index]} px · ${Math.round((sizes[index]! / total) * 100)}%`}</span>
    </div>
  ));
}

function selectionStyle(box: Box): CSSProperties {
  return { left: box.x, top: box.y, width: box.width, height: box.height };
}

/**
 * A clip path that cuts the popovers out of the outline of a window. The popovers are a part of the
 * image below the outline, so without the cut the outline would cross them.
 */
function outsideOf(window: Box, popovers: Array<Box>): string | undefined {
  if (popovers.length === 0) return undefined;
  const far = 1_000;
  const outer = `M${-far},${-far}H${window.width + far}V${window.height + far}H${-far}Z`;
  const holes = popovers.map(
    (box) => `M${box.x - window.x},${box.y - window.y}h${box.width}v${box.height}h${-box.width}Z`,
  );
  return `path(evenodd, "${outer}${holes.join("")}")`;
}

/** The line width for formatted code: the columns that fit in the code area of the pane now */
function formatWidthOf(
  spec: SpecInput,
  scene: Scene,
  windowIndex: number,
  paneIndex: number,
): number {
  const pane = scene.windows[windowIndex]?.panes[paneIndex];
  const columns = pane
    ? Math.floor((pane.code.width - pane.gutter - FORMAT_MARGIN) / scene.text.cellWidth)
    : Infinity;
  return paneFormatWidth(columns, spec.aspectRatio);
}

/** Formats the code of the panes that have a formatter. Code that does not parse stays as it is. */
export function formatPanes(
  spec: SpecInput,
  scene: Scene,
  windowIndexes: Array<number>,
  onChange: (update: SpecUpdate) => void,
) {
  const formats = windowIndexes.flatMap((windowIndex) =>
    (windowsOf(spec)[windowIndex]?.panes ?? []).flatMap((pane, paneIndex) => {
      const language = paneLanguage(pane);
      if (!canFormat(language)) return [];
      return [
        formatCode(pane.code, language, formatWidthOf(spec, scene, windowIndex, paneIndex)).then(
          (code) => ({ windowIndex, paneIndex, input: pane.code, code }),
          () => undefined,
        ),
      ];
    }),
  );
  // All panes in one step, so that one undo brings back the code of all of them
  void Promise.all(formats).then((results) => {
    const formatted = results.filter((result) => result !== undefined);
    if (formatted.length === 0) return;
    onChange(
      asOwnStep((current) =>
        formatted.reduce(
          (next, { windowIndex, paneIndex, input, code }) =>
            updatePane(next, windowIndex, paneIndex, (pane) =>
              withFormattedCode(pane, input, code),
            ),
          current,
        ),
      ),
    );
  });
}

/** What the menus and the toolbar of the selected windows can do */
type Actions = {
  spec: SpecInput;
  scene: Scene;
  /** The selected windows */
  windows: Array<number>;
  /** The selected windows, texts and images */
  items: Array<AnyLayerRef>;
  onChange: (update: SpecUpdate) => void;
  onSelect: (selection: Selection | undefined) => void;
  onSelectAll: () => void;
  onSelectItems: (items: Array<AnyLayerRef>) => void;
  onAddWindow: () => void;
  onAddText: () => void;
  onAddImage: () => void;
  onDuplicateLayer: (ref: LayerRef) => void;
};

function layerItems(actions: Actions, ref: LayerRef): Array<MenuItem> {
  const { onChange, onSelect } = actions;
  return [
    { label: "Duplicate", shortcut: "⌘D", onSelect: () => actions.onDuplicateLayer(ref) },
    ...(ref.kind === "image"
      ? [
          {
            label: "Use as background",
            onSelect: () => {
              onChange((current) => imageToBackground(current, ref.index));
              onSelect(undefined);
            },
          },
        ]
      : []),
    "separator",
    ...orderItems(actions, [ref]),
    "separator",
    {
      label: "Remove",
      shortcut: "⌫",
      onSelect: () => {
        onChange((current) => updateLayer(current, ref, () => undefined));
        onSelect(undefined);
      },
    },
  ];
}

function windowItems(actions: Actions, windowIndex: number): Array<MenuItem> {
  const { spec, scene, onChange, onSelect } = actions;
  const window = windowsOf(spec)[windowIndex];
  const box = scene.windows[windowIndex];
  const formattable = (window?.panes ?? []).some((pane) => canFormat(paneLanguage(pane)));
  const selectWindow = (index: number) => onSelect({ windows: [index] });
  return [
    {
      label: "Duplicate window",
      shortcut: "⌘D",
      onSelect: () => duplicate(spec, windowIndex, onChange, selectWindow),
    },
    {
      label: "Fit window to code",
      disabled: !box || !canFitWindow(spec, box, windowIndex),
      onSelect: () => box && onChange((current) => fitWindowToCode(current, box, windowIndex)),
    },
    "separator",
    ...orderItems(actions, [{ kind: "window", index: windowIndex }]),
    "separator",
    {
      label: "Format code of the window",
      disabled: !formattable,
      onSelect: () => formatPanes(spec, scene, [windowIndex], onChange),
    },
    {
      label: "Remove window",
      shortcut: "⌫",
      onSelect: () => {
        onChange((current) => withoutWindows(current, scene, [windowIndex]));
        onSelect(undefined);
      },
    },
  ];
}

/** The name of a group of items, such as "3 windows" or "2 layers" */
function groupName(items: Array<AnyLayerRef>): string {
  return items.every((item) => item.kind === "window")
    ? `${items.length} windows`
    : `${items.length} layers`;
}

/** Removes the selected items */
function removeGroup(actions: Actions) {
  const { items, scene } = actions;
  actions.onChange((current) => keepSizeWithoutWindows(removeItems(current, items), scene));
  actions.onSelect(undefined);
}

/** Removes windows. The image keeps its size when no window stays. */
function withoutWindows(spec: SpecInput, scene: Scene, indexes: Array<number>): SpecInput {
  return keepSizeWithoutWindows(removeWindows(spec, indexes), scene);
}

/**
 * Gives an image without windows the size of the scene. Without windows, the image fits only its
 * padding and layers, so it would shrink when the last window goes.
 */
function keepSizeWithoutWindows(spec: SpecInput, scene: Scene): SpecInput {
  return windowsOf(spec).length === 0 ? keepImageSize(spec, scene) : spec;
}

function groupItems(actions: Actions): Array<MenuItem> {
  const { items } = actions;
  return [
    ...orderItems(actions, items),
    "separator",
    {
      label: `Remove ${groupName(items)}`,
      shortcut: "⌫",
      onSelect: () => removeGroup(actions),
    },
  ];
}

function backgroundItems(actions: Actions): Array<MenuItem> {
  const { spec, onChange } = actions;
  return [
    { label: "Add window", onSelect: actions.onAddWindow },
    { label: "Add text", onSelect: actions.onAddText },
    { label: "Add image", onSelect: actions.onAddImage },
    { label: "Select all", shortcut: "⌘A", onSelect: actions.onSelectAll },
    "separator",
    {
      label: "Reset layout",
      disabled: !isPositioned(spec),
      onSelect: () => onChange(resetPositions),
    },
  ];
}

function popoverItems(
  actions: Actions,
  windowIndex: number,
  popover: NonNullable<Menu["popover"]>,
): Array<MenuItem> {
  const { spec, onChange } = actions;
  const annotation =
    windowsOf(spec)[windowIndex]?.panes[popover.pane]?.annotations?.[popover.annotation];
  if (!annotation) return [];
  const update = (change: (annotation: Annotation) => Annotation | undefined) =>
    onChange((current) =>
      changeAnnotation(current, windowIndex, popover.pane, popover.annotation, change),
    );
  return [
    {
      label: annotation.line === undefined ? "Attach to line" : `Attach to line ${annotation.line}`,
      disabled:
        annotation.line === undefined ||
        (!isDetached(annotation) &&
          (annotation.offsetX ?? 0) === 0 &&
          (annotation.offsetY ?? 0) === 0),
      onSelect: () => update(attachToLine),
    },
    {
      label: "Fit popover to code",
      disabled: annotation.width === undefined && annotation.height === undefined,
      onSelect: () => update(({ width: _w, height: _h, ...old }) => old),
    },
    "separator",
    {
      label: "Remove popover",
      shortcut: "⌫",
      onSelect: () => {
        update(() => undefined);
        actions.onSelect({ windows: [windowIndex] });
      },
    },
  ];
}

// Colors of line highlights, as an editor marks a line: the colors of GitHub for info, errors,
// success, warnings and done
const HIGHLIGHT_COLORS: Array<[string, string]> = [
  ["Blue", "#388bfd"],
  ["Red", "#f85149"],
  ["Green", "#3fb950"],
  ["Yellow", "#d29922"],
  ["Purple", "#a371f7"],
];

// The highlight of a pane before the first preview of the code menu, by the menu that shows it
const highlightPreviews = new WeakMap<object, { highlight: PaneInput["highlight"] }>();

function codeItems(
  spec: SpecInput,
  scene: Scene,
  windowIndex: number,
  code: NonNullable<Menu["code"]>,
  onChange: (update: SpecUpdate) => void,
): Array<MenuItem> {
  const pane = windowsOf(spec)[windowIndex]?.panes[code.paneIndex];
  if (!pane) return [];
  const update = (change: (pane: PaneInput) => PaneInput) =>
    onChange((current) => updatePane(current, windowIndex, code.paneIndex, change));

  const selected = code.end > code.start;
  const [from, to] = selected
    ? selectionLines(pane.code, code.start, code.end)
    : [code.line, code.line];
  const parts = selectionParts(pane.code, code.start, code.end);
  // The items show the highlight without the preview
  const base = highlightPreviews.get(code);
  const shown = base ? { ...pane, highlight: base.highlight } : pane;
  const highlighted = isHighlighted(shown, from, to);
  // A color shows on the lines while the pointer is on it, and a click keeps it
  const highlightItem = (change: (pane: PaneInput) => PaneInput) => ({
    onPreview: (active: boolean) => {
      const saved = highlightPreviews.get(code);
      // The saved highlight stays until a choice, because the pane of this render can still show
      // the preview of the item that the pointer just left
      if (!active) {
        if (saved) update((pane) => ({ ...pane, highlight: saved.highlight }));
        return;
      }
      const start = saved ?? { highlight: pane.highlight };
      highlightPreviews.set(code, start);
      update((pane) => change({ ...pane, highlight: start.highlight }));
    },
    onSelect: () => {
      const saved = highlightPreviews.get(code);
      highlightPreviews.delete(code);
      update((pane) => change(saved ? { ...pane, highlight: saved.highlight } : pane));
    },
  });
  const lines = from === to ? `line ${from}` : `lines ${from}–${to}`;
  const part = parts.length === 1 ? parts[0] : undefined;
  const annotation = part ? annotationAt(pane, part) : -1;
  const language = paneLanguage(pane);

  return [
    {
      label: `Highlight ${lines}`,
      items: [
        {
          label: "Theme color",
          checked: hasHighlightColor(shown, from, to, undefined),
          ...highlightItem((pane) => setHighlightColor(pane, from, to, undefined)),
        },
        ...HIGHLIGHT_COLORS.map(([name, color]) => ({
          label: name,
          checked: hasHighlightColor(shown, from, to, color),
          ...highlightItem((pane) => setHighlightColor(pane, from, to, color)),
        })),
        "separator",
        {
          label: "Remove highlight",
          disabled: !highlighted,
          ...highlightItem((pane) => removeHighlight(pane, from, to)),
        },
      ],
    },
    "separator",
    {
      label: "Clear styles",
      disabled: !selected || (pane.marks ?? []).length === 0,
      onSelect: () => update((pane) => clearMarks(pane, code.start, code.end)),
    },
    "separator",
    annotation === -1
      ? {
          label: "Add popover",
          onSelect: () => update((pane) => addPopover(pane, part ?? { line: from })),
        }
      : {
          label: "Remove popover",
          onSelect: () => update((pane) => removePopover(pane, annotation)),
        },
    "separator",
    {
      label: "Format code",
      shortcut: "⇧⌥F",
      disabled: !canFormat(language),
      onSelect: () =>
        void formatCode(
          pane.code,
          language,
          formatWidthOf(spec, scene, windowIndex, code.paneIndex),
        ).then(
          (formatted) =>
            onChange(
              asOwnStep((current) =>
                updatePane(current, windowIndex, code.paneIndex, (next) =>
                  withFormattedCode(next, pane.code, formatted),
                ),
              ),
            ),
          () => {},
        ),
    },
  ];
}

function menuItems(actions: Actions, menu: Menu): Array<MenuItem> {
  const { windowIndex } = menu;
  if (menu.layer) return layerItems(actions, menu.layer);
  if (windowIndex === undefined) return backgroundItems(actions);
  if (menu.popover) return popoverItems(actions, windowIndex, menu.popover);
  const group =
    actions.items.length > 1 &&
    actions.items.some((item) => item.kind === "window" && item.index === windowIndex);
  if (group && !menu.code) return groupItems(actions);
  const window = windowItems(actions, windowIndex);
  if (!menu.code) return window;
  return codeItems(actions.spec, actions.scene, windowIndex, menu.code, actions.onChange);
}

/** Measure lines from a box to the four edges of the image, with their lengths in pixels */
function EdgeDistances(props: { box: Box; width: number; height: number }) {
  const { box } = props;
  const middleX = box.x + box.width / 2;
  const middleY = box.y + box.height / 2;
  const right = box.x + box.width;
  const bottom = box.y + box.height;
  const sides = [
    { side: "left", split: "row", style: { left: 0, top: middleY, width: box.x } },
    {
      side: "right",
      split: "row",
      style: { left: right, top: middleY, width: props.width - right },
    },
    { side: "top", split: "column", style: { left: middleX, top: 0, height: box.y } },
    {
      side: "bottom",
      split: "column",
      style: { left: middleX, top: bottom, height: props.height - bottom },
    },
  ] as const;
  return sides.map(({ side, split, style }) => {
    const length = Math.round("width" in style ? style.width : style.height);
    // A box at or over an edge has no distance to show on that side
    if (length <= 0) return null;
    return (
      <div key={side} className={`pane-measure ${split} distance`} data-side={side} style={style}>
        <span>{length}</span>
      </div>
    );
  });
}

/** The toolbar above the selected windows */
function GroupToolbar(props: { actions: Actions; zoom: number }) {
  const { scene, items, onChange } = props.actions;
  const boxes = items.flatMap((ref) => itemBoxOf(scene, ref) ?? []);
  const keepInView = useKeepInView<HTMLDivElement>();
  if (boxes.length < 2) return null;
  const bounds = boundsOf(boxes);
  return (
    <div
      ref={keepInView}
      className="window-toolbar"
      role="toolbar"
      aria-label={groupName(items)}
      style={{
        left: bounds.x + bounds.width / 2,
        top: bounds.y - 10 / props.zoom,
        transform: `translate(-50%, -100%) scale(${1 / props.zoom})`,
      }}
    >
      {ALIGN_ITEMS.map(({ alignment, label, icon }, index) => (
        <span key={alignment} className="tool-group">
          {index === 3 && <span className="tool-separator" />}
          <Tool
            label={label}
            onClick={() => onChange((current) => alignItems(current, scene, items, alignment))}
          >
            {icon}
          </Tool>
        </span>
      ))}
      <span className="tool-separator" />
      <Tool
        label="Distribute horizontally"
        disabled={items.length < 3}
        onClick={() => onChange((current) => distributeItems(current, scene, items, "horizontal"))}
      >
        <DistributeHorizontalIcon />
      </Tool>
      <Tool
        label="Distribute vertically"
        disabled={items.length < 3}
        onClick={() => onChange((current) => distributeItems(current, scene, items, "vertical"))}
      >
        <DistributeVerticalIcon />
      </Tool>
      <span className="tool-separator" />
      <Tool
        label="Center horizontally in the image"
        onClick={() => onChange((current) => centerItems(current, scene, items, "horizontal"))}
      >
        <CenterHorizontalIcon />
      </Tool>
      <Tool
        label="Center vertically in the image"
        onClick={() => onChange((current) => centerItems(current, scene, items, "vertical"))}
      >
        <CenterVerticalIcon />
      </Tool>
      <span className="tool-separator" />
      <Tool label={`Remove ${groupName(items)}`} onClick={() => removeGroup(props.actions)}>
        <TrashIcon />
      </Tool>
    </div>
  );
}

function isHighlighted(pane: PaneInput, from: number, to: number): boolean {
  const lines = expandLineRanges(pane.highlight ?? []);
  for (let line = from; line <= to; line++) if (!lines.has(line)) return false;
  return true;
}

/** The next zoom step in a direction, from the current zoom */
function zoomStep(zoom: number, direction: 1 | -1): number {
  const steps = direction === 1 ? ZOOM_STEPS : [...ZOOM_STEPS].reverse();
  return steps.find((step) => (direction === 1 ? step > zoom + 0.01 : step < zoom - 0.01)) ?? zoom;
}

/** The rendered image, with editors for the code and the titles at their places in the image */
export function Preview(props: {
  rendered: Rendered | undefined;
  spec: SpecInput;
  stale: boolean;
  selected: Selection | undefined;
  onSelect: (selection: Selection | undefined) => void;
  onChange: (update: SpecUpdate) => void;
  /** The window that the pointer is on in the list of windows */
  hovered?: number;
  /** The popover that the pointer is on in the list of popovers */
  hoveredPopover?: HoveredPopover;
  /** Shows a message, for example about an image file that does not fit */
  onError?: (message: string) => void;
  /** Opens the spec of a dropped image that tin.so made */
  onOpenImageSpec?: (spec: unknown, name: string) => void;
  /** Counts the images that were opened. A new count fits the next image into the window. */
  opened?: number;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  commands?: Ref<PreviewCommands>;
}) {
  const [stageRef, stage] = useSize<HTMLDivElement>();
  const contentRef = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<Menu>();
  const [guides, setGuides] = useState<Array<Guide>>([]);
  // The box around the moved items, which shows its distances to the edges of the image
  const [moving, setMoving] = useState<Box>();
  // True for a short time after an arrow key moved the selection, to show its distances
  const [nudged, setNudged] = useState(false);
  const nudgeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(nudgeTimer.current), []);
  // The box that a drag on the background draws, in image pixels
  const [marquee, setMarquee] = useState<Box>();
  // A number is a zoom that the user set, and undefined fits the image into the stage
  const [userZoom, setUserZoom] = useState<number>();
  // The hand tool makes a drag scroll the stage instead of selecting, as in design tools
  const [tool, setTool] = useState<"select" | "hand">("select");
  // Space held down gives the hand tool for a moment: "ready" until the drag starts
  const [pan, setPan] = useState<"ready" | "dragging">();
  const spaceDown = useRef(false);
  useEffect(() => {
    // A key types into a text field and Space presses a focused button, so the keys act only outside them
    const onCanvas = (event: globalThis.KeyboardEvent) =>
      event.target instanceof Element &&
      (event.target === document.body || !!stageRef.current?.contains(event.target)) &&
      !event.target.matches("input, textarea, select, button, [contenteditable]");
    const down = (event: globalThis.KeyboardEvent) => {
      if (!onCanvas(event)) return;
      if (event.code === "Space") {
        event.preventDefault();
        spaceDown.current = true;
        setPan((current) => current ?? "ready");
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      const key = event.key.toLowerCase();
      if (key === "h") setTool("hand");
      if (key === "v") setTool("select");
    };
    const up = (event: globalThis.KeyboardEvent) => {
      if (event.code !== "Space") return;
      spaceDown.current = false;
      setPan((current) => (current === "ready" ? undefined : current));
    };
    const reset = () => {
      spaceDown.current = false;
      setPan(undefined);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", reset);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", reset);
    };
  }, [stageRef]);
  /**
   * A drag in the hand tool, with Space held or with the middle button scrolls the stage, before the
   * windows below see it. The toolbars in the image stay usable in the hand tool.
   */
  const panStart = (event: PointerEvent<HTMLDivElement>) => {
    const stageElement = stageRef.current;
    const hand =
      (spaceDown.current ||
        (tool === "hand" &&
          !(event.target instanceof Element && event.target.closest("[role=toolbar]")))) &&
      event.button === 0;
    if (!stageElement || !(hand || event.button === 1)) return;
    event.preventDefault();
    event.stopPropagation();
    const { clientX, clientY } = event;
    const { scrollLeft, scrollTop } = stageElement;
    setPan("dragging");
    const move = (moved: globalThis.PointerEvent) => {
      stageElement.scrollLeft = scrollLeft - (moved.clientX - clientX);
      stageElement.scrollTop = scrollTop - (moved.clientY - clientY);
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      setPan(spaceDown.current ? "ready" : undefined);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };
  const panClass =
    pan === "dragging"
      ? "pan-dragging"
      : pan === "ready" || tool === "hand"
        ? "pan-ready"
        : undefined;
  const { rendered, spec, onChange, onSelect } = props;
  const width = rendered?.scene.width ?? 0;
  const height = rendered?.scene.height ?? 0;
  const fitZoom =
    width > 0 && height > 0
      ? Math.min(
          MAX_ZOOM,
          Math.max(
            0.1,
            Math.min(
              (stage.width - STAGE_PADDING) / width,
              (stage.height - STAGE_PADDING - FOOTER_HEIGHT) / height,
            ),
          ),
        )
      : 1;
  // The zoom that fits stays while edits change the size of the image, so that the image really
  // gets larger or smaller on the screen. It fits again for a new image and a new canvas size.
  const [fitted, setFitted] = useState<number>();
  const fitNext = useRef(true);
  useEffect(() => {
    fitNext.current = true;
  }, [props.opened]);
  useEffect(() => {
    if (!rendered || !fitNext.current) return;
    fitNext.current = false;
    setFitted(fitZoom);
    // Only a new rendered image after an open fits it, not every size change
  }, [rendered]);
  useEffect(() => {
    if (rendered) setFitted(fitZoom);
  }, [stage.width, stage.height]);
  // While a fit is pending, the new image shows at once at the zoom that fits it
  const zoom = userZoom ?? (fitNext.current ? fitZoom : (fitted ?? fitZoom));
  // The point of the image at the middle of the stage, so that a zoom keeps it there. The image
  // starts at the edge of the stage when it is larger, so a zoom alone would move the view.
  const canvasRef = useRef<HTMLDivElement>(null);
  const viewCenter = useRef<{ x: number; y: number; zoom: number }>(undefined);
  const readViewCenter = () => {
    const stageElement = stageRef.current;
    const canvas = canvasRef.current;
    if (!stageElement || !canvas) return;
    viewCenter.current = {
      x: (stageElement.scrollLeft + stageElement.clientWidth / 2 - canvas.offsetLeft) / zoom,
      y: (stageElement.scrollTop + stageElement.clientHeight / 2 - canvas.offsetTop) / zoom,
      zoom,
    };
  };
  useLayoutEffect(() => {
    const stageElement = stageRef.current;
    const canvas = canvasRef.current;
    const center = viewCenter.current;
    if (stageElement && canvas && center && center.zoom !== zoom) {
      stageElement.scrollLeft = center.x * zoom + canvas.offsetLeft - stageElement.clientWidth / 2;
      stageElement.scrollTop = center.y * zoom + canvas.offsetTop - stageElement.clientHeight / 2;
    }
    readViewCenter();
  }, [zoom, rendered !== undefined]);
  const closeMenu = useCallback(() => setMenu(undefined), []);
  const popover = props.selected?.popover;
  const windows = props.selected && !popover ? props.selected.windows : [];
  const selectedLayers = props.selected && !popover ? (props.selected.layers ?? []) : [];
  // The selected windows, texts and images
  const items: Array<AnyLayerRef> = [
    ...windows.map((index) => ({ kind: "window" as const, index })),
    ...selectedLayers,
  ];
  const active = windows.length === 1 && selectedLayers.length === 0 ? windows[0] : undefined;
  // The newest selection, for the handlers that run before the next render
  const windowsRef = useRef(windows);
  windowsRef.current = windows;
  const itemsRef = useRef(items);
  itemsRef.current = items;

  /** Selects windows, texts and images. Added items do not open the settings of a window. */
  const selectItems = useCallback(
    (next: Array<AnyLayerRef>, added = false) => {
      itemsRef.current = next;
      const nextWindows = next.flatMap((item) => (item.kind === "window" ? [item.index] : []));
      windowsRef.current = nextWindows;
      const layers = next.flatMap((item) =>
        item.kind === "window" ? [] : [{ kind: item.kind, index: item.index }],
      );
      onSelect(
        next.length > 0
          ? {
              windows: nextWindows,
              ...(layers.length > 0 && { layers }),
              ...(added && { added }),
            }
          : undefined,
      );
    },
    [onSelect],
  );
  const selectWindows = useCallback(
    (next: Array<number>, added = false) =>
      selectItems(
        next.map((index) => ({ kind: "window" as const, index })),
        added,
      ),
    [selectItems],
  );
  const selectWindow = useCallback((window: number) => selectWindows([window]), [selectWindows]);
  // The box that shows its distances to the edges: the dragged items, or the items that arrow keys move
  const nudgedBoxes =
    nudged && rendered ? items.flatMap((ref) => itemBoxOf(rendered.scene, ref) ?? []) : [];
  const distanceBox = moving ?? (nudgedBoxes.length > 0 ? boundsOf(nudgedBoxes) : undefined);
  const popovers = (rendered?.scene.windows ?? []).flatMap((window) =>
    window.panes.flatMap((pane) => pane.annotations.map((annotation) => annotation.box)),
  );

  // The text whose field is open
  const [editingText, setEditingText] = useState<number>();
  const selectLayer = useCallback(
    (layer: LayerRef | undefined) => selectItems(layer ? [layer] : []),
    [selectItems],
  );
  const addText = () => {
    if (!rendered) return;
    const added = addTextToSpec(spec, rendered.scene);
    onChange(added.spec);
    selectLayer({ kind: "text", index: added.index });
    setEditingText(added.index);
  };
  const duplicateSelectedLayer = (ref: LayerRef) => {
    if (!rendered) return;
    const copied = duplicateLayer(spec, rendered.scene, ref);
    onChange(copied.spec);
    selectLayer({ kind: ref.kind, index: copied.index });
  };
  // An image file from the button, a drop or a paste becomes an image layer
  const imageInput = useRef<HTMLInputElement>(null);
  const addImageFile = async (file: File, at?: { x: number; y: number }) => {
    try {
      const image = await readImageFile(file);
      // Without a drop point, the image goes to the middle of the image
      const point = at ?? { x: width / 2, y: height / 2 };
      onChange((current) => addImageToSpec(current, image.src, image, point).spec);
      selectLayer({ kind: "image", index: layersOf(spec, "image").length });
    } catch (error) {
      props.onError?.(
        error instanceof ImageFileError ? error.message : "Could not read the image file",
      );
    }
  };
  // The point of the image below the pointer, in image pixels
  const imagePoint = (event: { clientX: number; clientY: number }) => {
    const bounds = contentRef.current?.getBoundingClientRect();
    if (!bounds) return undefined;
    return { x: (event.clientX - bounds.left) / zoom, y: (event.clientY - bounds.top) / zoom };
  };

  const addWindow = () => {
    onChange((current) => {
      // Among windows with a position, a new window without one would take the width of the flow
      // and then change to the width of its code at the first drag. It gets a position at once,
      // a little below and right of the last window.
      const last = windowsOf(current).at(-1);
      const place =
        last && (last.x !== undefined || last.y !== undefined)
          ? { x: (last.x ?? 0) + NEW_WINDOW_OFFSET, y: (last.y ?? 0) + NEW_WINDOW_OFFSET }
          : {};
      return addLayers(current, [
        { type: "window", ...place, panes: [{ title: "untitled.ts", code: "" }] },
      ]).spec;
    });
    selectWindow(windowsOf(spec).length);
  };

  useImperativeHandle(props.commands, () => ({
    add: (kind) => {
      if (kind === "window") addWindow();
      else if (kind === "text") addText();
      else imageInput.current?.click();
    },
    addImageFile: (file) => void addImageFile(file),
  }));

  const actions: Actions | undefined = rendered && {
    spec,
    scene: rendered.scene,
    windows,
    items,
    onChange,
    onSelect,
    onSelectAll: () => rendered && selectItems(allItems(rendered.scene)),
    onSelectItems: selectItems,
    onAddWindow: addWindow,
    onAddText: addText,
    onAddImage: () => imageInput.current?.click(),
    onDuplicateLayer: duplicateSelectedLayer,
  };

  // The shortcuts for the selection. In a text field, only the shortcuts that the field does not use work.
  useEffect(() => {
    if (menu) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      const target = event.target as HTMLElement;
      const editing =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target.isContentEditable;
      const command = (event.metaKey || event.ctrlKey) && !event.altKey;
      const layer = layerShortcut(event);
      // A text field keeps the brackets, because the code editor uses them to indent
      if (layer && !editing && items.length > 0 && rendered) {
        event.preventDefault();
        changeLayer(
          { spec, scene: rendered.scene, items, onChange, onSelectItems: selectItems },
          items,
          layer,
        );
        return;
      }
      const onlyLayer = items.length === 1 && items[0]!.kind !== "window" ? items[0] : undefined;
      if (command && !event.shiftKey && event.code === "KeyD" && onlyLayer) {
        event.preventDefault();
        duplicateSelectedLayer(onlyLayer as LayerRef);
        return;
      }
      if (command && !event.shiftKey && event.code === "KeyD" && active !== undefined) {
        event.preventDefault();
        duplicate(spec, active, onChange, selectWindow);
        return;
      }
      // Escape leaves a code or title field in the image, and the window stays selected, so that
      // the arrow keys move it
      if (
        editing &&
        event.key === "Escape" &&
        target.closest(".preview") &&
        !event.defaultPrevented
      ) {
        event.preventDefault();
        target.blur();
        return;
      }
      if (editing) return;
      const arrow = ARROWS[event.key];
      if (arrow && !command && !event.altKey && items.length > 0 && rendered) {
        event.preventDefault();
        const step = event.shiftKey ? SHIFT_NUDGE : NUDGE;
        const { scene } = rendered;
        const delta = { dx: arrow.x * step, dy: arrow.y * step };
        onChange((current) => nudgeItems(current, scene, items, delta));
        setNudged(true);
        clearTimeout(nudgeTimer.current);
        nudgeTimer.current = setTimeout(() => setNudged(false), NUDGE_DISTANCE_TIME);
        return;
      }
      if (command && !event.shiftKey && event.code === "KeyA") {
        event.preventDefault();
        if (rendered) selectItems(allItems(rendered.scene));
      } else if (event.key === "Escape") {
        onSelect(undefined);
      } else if (event.key === "Backspace" || event.key === "Delete") {
        const selected = props.selected;
        if (!selected || !rendered) return;
        event.preventDefault();
        if (selectedLayers.length > 0) {
          onChange((current) =>
            keepSizeWithoutWindows(removeItems(current, items), rendered.scene),
          );
          onSelect(undefined);
        } else if (selected.popover) {
          const { pane, annotation } = selected.popover;
          const windowIndex = selected.windows[0]!;
          onChange((current) =>
            changeAnnotation(current, windowIndex, pane, annotation, () => undefined),
          );
          selectWindow(windowIndex);
        } else if (windows.length > 0) {
          onChange((current) => withoutWindows(current, rendered.scene, windows));
          onSelect(undefined);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    menu,
    spec,
    rendered,
    items,
    selectedLayers,
    active,
    windows,
    props.selected,
    onChange,
    onSelect,
    selectItems,
    selectWindow,
    selectWindows,
    duplicateSelectedLayer,
  ]);

  /**
   * ⌘C and ⌘V copy and paste the selected windows, texts and images as spec text, outside of the
   * text fields. Text that the user selected on the page, for example in a dialog, is copied as text.
   */
  useEffect(() => {
    const inText = (event: globalThis.ClipboardEvent) => {
      const target = event.target as HTMLElement;
      return (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target.isContentEditable
      );
    };
    const onCopy = (event: globalThis.ClipboardEvent) => {
      const selectedText = document.getSelection()?.toString() ?? "";
      if (inText(event) || selectedText !== "" || !event.clipboardData) return;
      if (items.length === 0) return;
      event.preventDefault();
      event.clipboardData.setData("text/plain", copyItems(spec, items));
    };
    const onPaste = (event: globalThis.ClipboardEvent) => {
      if (inText(event)) return;
      // A pasted image file becomes an image layer
      const file = firstImageFile(event.clipboardData?.files);
      if (file) {
        event.preventDefault();
        void addImageFile(file);
        return;
      }
      const copied = readCopiedItems(event.clipboardData?.getData("text/plain") ?? "");
      if (!copied) return;
      event.preventDefault();
      const { refs } = pasteItems(spec, copied);
      onChange((current) => pasteItems(current, copied).spec);
      selectItems(refs);
    };
    document.addEventListener("copy", onCopy);
    document.addEventListener("paste", onPaste);
    return () => {
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("paste", onPaste);
    };
  }, [spec, items, onChange, selectItems]);

  /**
   * Shift+click adds a window, a text or an image to the selection or removes it. A press on an
   * item of the selection keeps the selection, so that a drag moves all its items. A press in a
   * text field selects only the window.
   */
  const onItemPointer = (event: PointerEvent<HTMLElement>, item: AnyLayerRef): boolean => {
    // A press on a window or a layer ends the typing in another field, so that the arrow keys move
    // the selection. A drag stops the focus change of the press, so the field loses it here.
    // The panels and toolbars of the same window keep the focus of its fields.
    const focused = document.activeElement;
    const onFrame =
      event.target instanceof Element && event.target.closest(".window-hit, .handle-header");
    if (
      focused instanceof HTMLElement &&
      focused !== event.target &&
      focused.matches("input, textarea, [contenteditable]") &&
      focused.closest(".preview") &&
      (onFrame || !event.currentTarget.contains(focused))
    )
      focused.blur();
    const current = itemsRef.current;
    const member = current.some((other) => sameItem(other, item));
    if (event.shiftKey && event.button === 0) {
      selectItems(
        member ? current.filter((other) => !sameItem(other, item)) : [...current, item],
        true,
      );
      return false;
    }
    const onHandle = (event.target as Element).closest(
      ".window-hit, .handle-header, .handle-layer",
    );
    if (member && (event.button === 2 || onHandle)) return true;
    selectItems([item]);
    return true;
  };
  const onPointerSelect = (event: PointerEvent<HTMLElement>, windowIndex: number) => {
    onItemPointer(event, { kind: "window", index: windowIndex });
  };

  const onFocusSelect = (windowIndex: number) => {
    if (!windowsRef.current.includes(windowIndex)) selectWindow(windowIndex);
  };

  /**
   * Moves an item, or all selected items when it is one of them. The first move gives every
   * window and layer its place, and then they keep their places.
   */
  const onItemMove = (event: PointerEvent<HTMLElement>, item: AnyLayerRef) => {
    if (!rendered) return;
    const { scene } = rendered;
    const current = itemsRef.current;
    const group =
      current.length > 1 && current.some((other) => sameItem(other, item)) ? current : [item];
    const start = spec;
    const boxes = group.flatMap((ref) => itemBoxOf(scene, ref) ?? []);
    const box = boundsOf(boxes);
    const snap = SNAP_DISTANCE / zoom;
    const shift = event.shiftKey;
    let moved = false;
    drag(
      event,
      zoom,
      (dx, dy) => {
        // A click without a move keeps the layout as it is
        if (!moved && Math.hypot(dx, dy) * zoom < DRAG_THRESHOLD) return;
        moved = true;
        // The box around the items snaps to the center of the image, to the other items and to
        // the popovers of the windows that stay in place
        const others = [
          ...allItems(scene)
            .filter((ref) => !group.some((member) => sameItem(member, ref)))
            .flatMap((ref) => itemBoxOf(scene, ref) ?? []),
          ...popoverBoxes(scene, (index) =>
            group.some((member) => sameItem(member, { kind: "window", index })),
          ),
        ];
        const snapped = snapBox({ ...box, x: box.x + dx, y: box.y + dy }, others, scene, snap);
        setGuides(snapped.guides);
        // The spec rounds the places, so the distances use the rounded box
        setMoving({
          ...box,
          x: Math.round(box.x + dx + snapped.dx),
          y: Math.round(box.y + dy + snapped.dy),
        });
        onChange(moveItems(start, scene, group, { dx: dx + snapped.dx, dy: dy + snapped.dy }));
      },
      () => {
        setGuides([]);
        setMoving(undefined);
        // A click on an item of the selection selects only that item
        if (!moved && !shift && group.length > 1) selectItems([item]);
      },
    );
  };
  const onMoveStart = (event: PointerEvent<HTMLElement>, windowIndex: number) =>
    onItemMove(event, { kind: "window", index: windowIndex });

  // A drag on the background selects the windows, texts and images that its box touches. Shift adds
  // them to the selection.
  const onBackgroundDown = (event: PointerEvent<HTMLDivElement>) => {
    const target = event.target as Element;
    if (target !== event.currentTarget && !target.closest(".canvas-image")) return;
    const bounds = contentRef.current?.getBoundingClientRect();
    if (!rendered || !bounds || event.button !== 0) {
      onSelect(undefined);
      return;
    }
    (document.activeElement as HTMLElement | null)?.blur();
    const { scene } = rendered;
    const start = {
      x: (event.clientX - bounds.left) / zoom,
      y: (event.clientY - bounds.top) / zoom,
    };
    const additive = event.shiftKey;
    const before = additive ? itemsRef.current : [];
    let moved = false;
    drag(
      event,
      zoom,
      (dx, dy) => {
        if (!moved && Math.hypot(dx, dy) * zoom < DRAG_THRESHOLD) return;
        moved = true;
        const box = {
          x: Math.min(start.x, start.x + dx),
          y: Math.min(start.y, start.y + dy),
          width: Math.abs(dx),
          height: Math.abs(dy),
        };
        setMarquee(box);
        const touched = allItems(scene).filter((ref) => {
          const itemBox = itemBoxOf(scene, ref);
          return itemBox !== undefined && intersects(itemBox, box);
        });
        selectItems(
          [...before, ...touched.filter((ref) => !before.some((other) => sameItem(other, ref)))],
          true,
        );
      },
      () => {
        setMarquee(undefined);
        if (!moved && !additive) onSelect(undefined);
      },
    );
  };

  // A drag at an edge or the corner of the image sets its size, from the spec at the start
  const resizeImageStart = (event: PointerEvent<HTMLElement>, edges: Edges) => {
    if (!rendered) return;
    const { scene } = rendered;
    const start = spec;
    drag(event, zoom, (dx, dy) => {
      // With an aspect ratio, the corner follows the width, and the ratio gives the height
      const size = {
        ...(edges.right && { width: scene.width + dx }),
        ...(edges.bottom && !(edges.right && start.aspectRatio) && { height: scene.height + dy }),
      };
      onChange(resizeImage(start, scene, size));
    });
  };

  return (
    <div className="preview-frame">
      <div
        ref={stageRef}
        className={["preview", props.stale && "stale", panClass].filter(Boolean).join(" ")}
        onScroll={readViewCenter}
        onDragOver={(event) => {
          if ([...event.dataTransfer.types].includes("Files")) event.preventDefault();
        }}
        onDrop={(event) => {
          const file = firstImageFile(event.dataTransfer.files);
          if (!file) return;
          event.preventDefault();
          event.stopPropagation();
          const point = imagePoint(event);
          const inside =
            point && point.x >= 0 && point.y >= 0 && point.x <= width && point.y <= height;
          // An image that tin.so made opens its spec, and another image becomes an image layer
          void readImageSpec(file).then((fromImage) =>
            fromImage && props.onOpenImageSpec
              ? props.onOpenImageSpec(fromImage, file.name)
              : addImageFile(file, inside ? point : undefined),
          );
        }}
        onPointerDownCapture={panStart}
        onPointerDown={onBackgroundDown}
        onContextMenu={(event) => {
          const target = event.target as Element;
          if (target !== event.currentTarget && !target.closest(".canvas-image")) return;
          event.preventDefault();
          setMenu({ x: event.clientX, y: event.clientY });
        }}
      >
        {rendered && (
          <div
            ref={canvasRef}
            className="canvas"
            style={{ width: width * zoom, height: height * zoom }}
          >
            <div
              ref={contentRef}
              className="canvas-content"
              style={
                { width, height, transform: `scale(${zoom})`, "--zoom": zoom } as CSSProperties
              }
            >
              <div
                className="canvas-image"
                // The SVG comes from the renderer, which escapes all text of the spec
                dangerouslySetInnerHTML={{ __html: rendered.svg }}
              />
              {rendered.scene.windows.map((window, windowIndex) => (
                <WindowEditors
                  key={windowIndex}
                  rendered={rendered}
                  spec={spec}
                  zoom={zoom}
                  onChange={onChange}
                  window={window}
                  windowIndex={windowIndex}
                  selected={windows.includes(windowIndex)}
                  active={active === windowIndex}
                  hovered={props.hovered === windowIndex}
                  popovers={popovers}
                  onMenu={setMenu}
                  onSelect={selectWindow}
                  onPointerSelect={onPointerSelect}
                  onFocusSelect={onFocusSelect}
                  onMoveStart={onMoveStart}
                  onGuides={setGuides}
                />
              ))}
              {rendered.scene.windows.map((window, windowIndex) => (
                <PopoverEditors
                  key={windowIndex}
                  rendered={rendered}
                  spec={spec}
                  zoom={zoom}
                  onChange={onChange}
                  window={window}
                  windowIndex={windowIndex}
                  selected={props.selected}
                  hovered={props.hoveredPopover}
                  onSelect={onSelect}
                  onMenu={setMenu}
                />
              ))}
              <LayerEditors
                scene={rendered.scene}
                spec={spec}
                zoom={zoom}
                selected={selectedLayers}
                toolbar={items.length === 1}
                onItemPointer={onItemPointer}
                onItemMove={onItemMove}
                editing={editingText}
                onEdit={setEditingText}
                onSelect={selectLayer}
                onChange={onChange}
                onMenu={(event, layer) => setMenu({ x: event.clientX, y: event.clientY, layer })}
                onError={props.onError}
              />
              {actions && items.length > 1 && (
                <>
                  <div
                    className="group-bounds"
                    style={selectionStyle(
                      boundsOf(items.flatMap((ref) => itemBoxOf(rendered.scene, ref) ?? [])),
                    )}
                  />
                  <GroupToolbar actions={actions} zoom={zoom} />
                </>
              )}
              {marquee && <div className="marquee" style={selectionStyle(marquee)} />}
              {IMAGE_HANDLES.map(({ edges, cursor }) => (
                <div
                  key={Object.keys(edges).join("-")}
                  className={
                    edges.right && edges.bottom
                      ? "handle image-handle corner"
                      : "handle image-handle"
                  }
                  title={
                    spec.aspectRatio
                      ? "Drag to resize the image. It keeps its aspect ratio. Double-click to fit it to the windows."
                      : "Drag to resize the image. Double-click to fit it to the windows."
                  }
                  style={{ ...handleStyle({ x: 0, y: 0, width, height }, edges, zoom), cursor }}
                  onPointerDown={(event) => resizeImageStart(event, edges)}
                  onDoubleClick={() =>
                    onChange(({ width: _width, height: _height, ...rest }) => rest)
                  }
                />
              ))}
              {distanceBox && (
                <EdgeDistances
                  box={distanceBox}
                  width={rendered.scene.width}
                  height={rendered.scene.height}
                />
              )}
              {guides.map((guide) => (
                <div
                  key={`${guide.axis}-${guide.kind}-${guide.at}`}
                  className={`guide ${guide.axis} ${guide.kind}`}
                  style={
                    guide.axis === "vertical"
                      ? { left: guide.at, top: guide.from, height: guide.to - guide.from }
                      : { top: guide.at, left: guide.from, width: guide.to - guide.from }
                  }
                />
              ))}
            </div>
          </div>
        )}
        {rendered && (
          <div className="canvas-footer">
            <span className="canvas-size">
              {width} × {height}
            </span>
            <button type="button" className="add-window" onClick={addWindow}>
              <PlusIcon />
              Add window
            </button>
            <button type="button" className="add-window" onClick={addText}>
              <TextIcon />
              Add text
            </button>
            <button
              type="button"
              className="add-window"
              onClick={() => imageInput.current?.click()}
            >
              <ImageIcon />
              Add image
            </button>
            <input
              ref={imageInput}
              type="file"
              accept="image/svg+xml,image/png,image/jpeg"
              aria-label="Image file"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void addImageFile(file);
              }}
            />
          </div>
        )}
      </div>
      <div className="zoom-controls">
        {props.onUndo && props.onRedo && (
          <>
            <div className="control-group" role="group" aria-label="History">
              <button
                type="button"
                className="tool"
                aria-label="Undo"
                title="Undo (⌘Z)"
                disabled={!props.canUndo}
                onClick={props.onUndo}
              >
                <UndoIcon />
              </button>
              <button
                type="button"
                className="tool"
                aria-label="Redo"
                title="Redo (⇧⌘Z)"
                disabled={!props.canRedo}
                onClick={props.onRedo}
              >
                <RedoIcon />
              </button>
            </div>
            <span className="tool-separator" />
          </>
        )}
        <div className="control-group" role="group" aria-label="Tool">
          <Tool label="Select (V)" pressed={tool === "select"} onClick={() => setTool("select")}>
            <PointerIcon />
          </Tool>
          <Tool label="Hand (H)" pressed={tool === "hand"} onClick={() => setTool("hand")}>
            <HandIcon />
          </Tool>
        </div>
        <span className="tool-separator" />
        <div className="control-group" role="group" aria-label="Zoom">
          <button
            type="button"
            className="tool"
            aria-label="Zoom out"
            title="Zoom out"
            onClick={() => setUserZoom(zoomStep(zoom, -1))}
          >
            <MinusIcon />
          </button>
          <button
            type="button"
            className="tool zoom-value"
            title="Show the image at 100%"
            onClick={() => setUserZoom(1)}
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            className="tool"
            aria-label="Zoom in"
            title="Zoom in"
            onClick={() => setUserZoom(zoomStep(zoom, 1))}
          >
            <PlusIcon />
          </button>
          <span className="tool-separator" />
          <button
            type="button"
            className="tool zoom-value"
            aria-pressed={userZoom === undefined && fitted === fitZoom}
            title="Fit the image into the window"
            onClick={() => {
              setUserZoom(undefined);
              setFitted(fitZoom);
            }}
          >
            Fit
          </button>
        </div>
      </div>
      {menu && actions && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={menuItems(actions, menu)}
          onClose={closeMenu}
          focus={!menu.code}
        />
      )}
    </div>
  );
}
