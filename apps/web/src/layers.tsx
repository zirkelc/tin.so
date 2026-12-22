import type { ImageBox, Scene, SpecInput, TextBox } from "@tin.so/core";
import {
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { NumberField } from "./controls.tsx";
import { drag } from "./drag.ts";
import {
  ALIGN_ITEMS,
  ColorButton,
  FONT_OPTIONS,
  layerLabel,
  useImageReplacer,
  WEIGHT_OPTIONS,
} from "./layer-settings.tsx";
import { useKeepInView } from "./keep-in-view.ts";
import { CenterHorizontalIcon, CenterVerticalIcon, TrashIcon } from "./icons.tsx";
import { Select } from "./select.tsx";
import {
  centerItems,
  changeTextWords,
  type ImageInput,
  layerAt,
  type LayerRef,
  type SpecUpdate,
  textAlign,
  type TextInput,
  updateLayer,
} from "./spec-edits.ts";

// The space between a layer and its toolbar, in screen pixels
const TOOLBAR_GAP = 10;
// A layer box is at least this wide and high, so that a small layer is easy to grab
const MIN_BOX = 12;
const MIN_IMAGE_HEIGHT = 4;

function boxStyle(box: { x: number; y: number; width: number; height: number }): CSSProperties {
  return {
    left: box.x,
    top: box.y,
    width: Math.max(MIN_BOX, box.width),
    height: Math.max(MIN_BOX, box.height),
  };
}

/** The CSS of a text field with the font of the text, so that its caret is on the text in the image */
function fieldStyle(box: TextBox): CSSProperties {
  // A field wider than the text keeps the caret visible at the end of the line
  const slack = box.size;
  const left =
    box.align === "left" ? box.x : box.align === "right" ? box.x - slack : box.x - slack / 2;
  return {
    left,
    top: box.y,
    width: box.width + slack,
    height: box.height,
    fontFamily: `ci-${box.font.id}`,
    fontSize: box.size,
    fontWeight: box.weight,
    lineHeight: `${box.lineHeight}px`,
    textAlign: box.align,
    caretColor: box.color,
  };
}

function ToolButton(props: {
  label: string;
  title?: string;
  pressed?: boolean;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="tool"
      aria-label={props.label}
      title={props.title ?? props.label}
      aria-pressed={props.pressed}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  );
}

/** The tools of the selected text or image, above it */
function LayerToolbar(props: {
  ref_: LayerRef;
  box: TextBox | ImageBox;
  layer: TextInput | ImageInput;
  scene: Scene;
  zoom: number;
  onChange: (update: SpecUpdate) => void;
  onRemove: () => void;
}) {
  const { box, layer, ref_: ref, onChange, scene } = props;
  const keepInView = useKeepInView<HTMLDivElement>();
  const change = (patch: Partial<TextInput> | Partial<ImageInput>) =>
    onChange((current) =>
      updateLayer<TextInput | ImageInput>(current, ref, (old) => ({ ...old, ...patch }) as never),
    );
  const text = ref.kind === "text" ? (layer as TextInput) : undefined;
  const align = text ? textAlign(text) : "center";
  const center = (axis: "horizontal" | "vertical") =>
    onChange((current) => centerItems(current, scene, [ref], axis));

  return (
    <div
      ref={keepInView}
      className="window-toolbar layer-toolbar"
      role="toolbar"
      aria-label={`Tools of ${layerLabel(ref)}`}
      style={{
        left: box.x + box.width / 2,
        top: box.y - TOOLBAR_GAP / props.zoom,
        transform: `translate(-50%, -100%) scale(${1 / props.zoom})`,
      }}
      onPointerDown={(event) => event.stopPropagation()}
    >
      {text && (
        <>
          <Select
            label="Font"
            hideLabel
            className="toolbar-select"
            value={text.font ?? "inter"}
            options={FONT_OPTIONS}
            onChange={(font) => change({ font: font as TextInput["font"] })}
          />
          <Select
            label="Weight"
            hideLabel
            className="toolbar-select"
            value={String(text.weight ?? 600)}
            options={WEIGHT_OPTIONS}
            onChange={(weight) => change({ weight: Number(weight) as TextInput["weight"] })}
          />
          <NumberField
            label="Font size"
            title="Font size"
            className="toolbar-number"
            min={8}
            max={256}
            value={text.size ?? 32}
            onChange={(size) => change({ size })}
          />
          <ColorButton color={(box as TextBox).color} onChange={(color) => change({ color })} />
          <span className="tool-separator" />
          {ALIGN_ITEMS.map((item) => (
            <ToolButton
              key={item.align}
              label={item.label}
              title={`${item.label}: the lines of the text`}
              pressed={align === item.align}
              onClick={() => change({ align: item.align })}
            >
              {item.icon}
            </ToolButton>
          ))}
        </>
      )}
      {!text && (
        <input
          aria-label="Opacity"
          title="Opacity"
          className="toolbar-range"
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={layer.opacity ?? 1}
          onChange={(event) => {
            const opacity = Number(event.target.value);
            onChange((current) =>
              updateLayer<ImageInput>(current, ref, ({ opacity: _old, ...old }) =>
                opacity === 1 ? old : { ...old, opacity },
              ),
            );
          }}
        />
      )}
      <span className="tool-separator" />
      <ToolButton label="Center horizontally" onClick={() => center("horizontal")}>
        <CenterHorizontalIcon />
      </ToolButton>
      <ToolButton label="Center vertically" onClick={() => center("vertical")}>
        <CenterVerticalIcon />
      </ToolButton>
      <span className="tool-separator" />
      <ToolButton label={`Remove ${layerLabel(ref)}`} title="Remove" onClick={props.onRemove}>
        <TrashIcon />
      </ToolButton>
    </div>
  );
}

/** A text field over a text while the user edits it. An empty text goes away when the field closes. */
function TextField(props: {
  box: TextBox;
  value: string;
  index: number;
  onCommit: (value: string) => void;
  onClose: (value: string) => void;
}) {
  const [draft, setDraft] = useState(props.value);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  return (
    <textarea
      ref={ref}
      aria-label={`Text ${props.index + 1}`}
      className="overlay overlay-text"
      spellCheck={false}
      style={fieldStyle(props.box)}
      value={draft}
      onChange={(event) => {
        setDraft(event.target.value);
        if (event.target.value !== "") props.onCommit(event.target.value);
      }}
      onKeyDown={(event) => {
        // Enter ends the edit, and Shift+Enter starts a new line
        if (event.key === "Escape" || (event.key === "Enter" && !event.shiftKey)) {
          event.preventDefault();
          event.currentTarget.blur();
        }
      }}
      onBlur={() => props.onClose(draft)}
      onPointerDown={(event) => event.stopPropagation()}
    />
  );
}

/**
 * The texts and images of the image: a box to select and move each layer, a field to edit a
 * text, a corner to resize an image, and the tools of the selected layer
 */
export function LayerEditors(props: {
  scene: Scene;
  spec: SpecInput;
  zoom: number;
  /** The selected texts and images */
  selected: Array<LayerRef>;
  /** Shows the tools of a selected layer, when it is the only selected item */
  toolbar: boolean;
  /** The text whose field is open, for example a new text */
  editing: number | undefined;
  onEdit: (index: number | undefined) => void;
  onSelect: (ref: LayerRef | undefined) => void;
  /** Selects the layer, or adds it to the selection with Shift. True when a drag may follow. */
  onItemPointer: (event: PointerEvent<HTMLElement>, ref: LayerRef) => boolean;
  /** Moves the layer, or all selected items when it is one of them */
  onItemMove: (event: PointerEvent<HTMLElement>, ref: LayerRef) => void;
  onChange: (update: SpecUpdate) => void;
  onMenu: (event: MouseEvent<HTMLElement>, ref: LayerRef) => void;
  onError?: (message: string) => void;
}) {
  const { scene, spec, zoom, selected, editing, onChange, onSelect, onEdit } = props;
  const replacer = useImageReplacer({ scene, onChange, onError: props.onError });
  const [dragging, setDragging] = useState(false);
  const remove = (ref: LayerRef) => {
    onChange((current) => updateLayer(current, ref, () => undefined));
    onSelect(undefined);
  };

  const editor = (ref: LayerRef, box: TextBox | ImageBox) => {
    const layer = layerAt(spec, ref);
    if (!layer || layer.type === "window") return null;
    const isSelected = selected.some((item) => item.kind === ref.kind && item.index === ref.index);
    const label = layerLabel(ref);

    // A drag gives the layer a place of its own. The windows and other layers keep their places.
    const move = (event: PointerEvent<HTMLElement>) => {
      if (event.button !== 0 && event.button !== 2) return;
      if (!props.onItemPointer(event, ref) || event.button !== 0) return;
      setDragging(true);
      const end = () => {
        setDragging(false);
        window.removeEventListener("pointerup", end);
      };
      window.addEventListener("pointerup", end);
      props.onItemMove(event, ref);
    };

    // The corner keeps the aspect ratio of the image: the height follows the pointer
    const resize = (event: PointerEvent<HTMLElement>) => {
      onSelect(ref);
      drag(event, zoom, (dx, dy) => {
        const ratio = box.width / box.height;
        const height = Math.max(
          MIN_IMAGE_HEIGHT,
          Math.max(box.height + dy, (box.width + dx) / ratio),
        );
        onChange((current) =>
          updateLayer<ImageInput>(current, ref, ({ width: _width, ...old }) => ({
            ...old,
            height: Math.round(height),
          })),
        );
      });
    };

    return (
      <div
        key={`${ref.kind}-${ref.index}`}
        className={isSelected ? "hover-group selected" : "hover-group"}
      >
        <div className={isSelected ? "selection selected" : "selection"} style={boxStyle(box)} />
        {ref.kind === "text" && editing === ref.index ? (
          <TextField
            box={box as TextBox}
            value={(layer as TextInput).text}
            index={ref.index}
            onCommit={(value) =>
              onChange((current) =>
                changeTextWords(current, { index: ref.index, text: value, box: box as TextBox }),
              )
            }
            onClose={(value) => {
              onEdit(undefined);
              if (value === "") remove(ref);
            }}
          />
        ) : (
          <div
            className="handle handle-layer"
            role="button"
            aria-label={
              ref.kind === "text"
                ? `Text ${ref.index + 1}: ${(layer as TextInput).text}`
                : `Image ${ref.index + 1}`
            }
            title={
              ref.kind === "text"
                ? "Drag to move the text. Double-click to edit it."
                : "Drag to move the image. Double-click to replace its file."
            }
            style={boxStyle(box)}
            onPointerDown={move}
            onDoubleClick={() => {
              if (ref.kind === "text") onEdit(ref.index);
              else replacer.open(ref.index);
            }}
            onContextMenu={(event) => {
              event.preventDefault();
              props.onMenu(event, ref);
            }}
          />
        )}
        {ref.kind === "image" && (
          <div
            className="handle handle-corner on-hover"
            role="button"
            aria-label={`Resize ${label}`}
            title="Drag to resize the image. It keeps its aspect ratio."
            style={{ left: box.x + box.width - 12, top: box.y + box.height - 12 }}
            onPointerDown={resize}
          />
        )}
        {isSelected && props.toolbar && !dragging && (
          <LayerToolbar
            ref_={ref}
            box={box}
            layer={layer}
            scene={scene}
            zoom={zoom}
            onChange={onChange}
            onRemove={() => remove(ref)}
          />
        )}
      </div>
    );
  };

  return (
    <>
      {replacer.input}
      {scene.images.map((box, index) => editor({ kind: "image", index }, box))}
      {scene.texts.map((box, index) => editor({ kind: "text", index }, box))}
    </>
  );
}
