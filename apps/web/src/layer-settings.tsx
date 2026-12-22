import {
  BACKGROUNDS,
  DEFAULT_LAYER_MARGIN,
  DEFAULT_LAYER_POSITION,
  type ImageBox,
  LAYER_POSITIONS,
  type LayerPosition,
  type Scene,
  TEXT_WEIGHTS,
  type TextBox,
  type TextSpec,
} from "@tin.so/core";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ColorPicker, Swatches } from "./background-picker.tsx";
import {
  PositionIcon,
  TextAlignCenterIcon,
  TextAlignLeftIcon,
  TextAlignRightIcon,
} from "./icons.tsx";
import { Field, NumberField, Segmented } from "./controls.tsx";
import { ImageFileError, readImageFile } from "./image-file.ts";
import { ImageUrlField } from "./image-url-field.tsx";
import { Select } from "./select.tsx";
import {
  changeTextWords,
  type ImageInput,
  type LayerRef,
  moveLayerTo,
  replaceImage,
  type SpecUpdate,
  textAlign,
  type TextInput,
  updateLayer,
} from "./spec-edits.ts";

export const FONT_OPTIONS = [
  { value: "inter", label: "Inter", labelStyle: { fontFamily: "ci-inter, Inter, sans-serif" } },
  { value: "geist", label: "Geist", labelStyle: { fontFamily: "ci-geist, Geist, sans-serif" } },
  { value: "code", label: "Code font" },
];

const WEIGHT_NAMES: Record<(typeof TEXT_WEIGHTS)[number], string> = {
  400: "Regular",
  500: "Medium",
  600: "Semibold",
  700: "Bold",
};

export const WEIGHT_OPTIONS = TEXT_WEIGHTS.map((weight) => ({
  value: String(weight),
  label: WEIGHT_NAMES[weight],
}));

export const ALIGN_ITEMS: Array<{ align: TextSpec["align"]; label: string; icon: ReactNode }> = [
  { align: "left", label: "Align left", icon: <TextAlignLeftIcon /> },
  { align: "center", label: "Align center", icon: <TextAlignCenterIcon /> },
  { align: "right", label: "Align right", icon: <TextAlignRightIcon /> },
];

// The solid colors of the background presets, for the color of a text
const COLORS = BACKGROUNDS.filter((preset) => preset.kind === "color");

/** The name of a layer for its controls, such as "text 1" */
export function layerLabel(ref: LayerRef): string {
  return `${ref.kind} ${ref.index + 1}`;
}

// Space between the color list and the edge of the window, in px
const POPOVER_MARGIN = 8;

type ColorTab = "palette" | "custom";

/**
 * A swatch with the color of a text, which opens the solid colors of the backgrounds and a picker
 * for any color. As a field, it shows the color and its hex value at the width of a field.
 */
export function ColorButton(props: {
  color: string;
  field?: boolean;
  onChange: (color: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<ColorTab>("palette");
  const [place, setPlace] = useState<{ left: number; top: number }>();
  const ref = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: globalThis.PointerEvent) => {
      const target = event.target as Node;
      if (!ref.current?.contains(target) && !popoverRef.current?.contains(target)) setOpen(false);
    };
    // In the capture phase, because a toolbar stops the pointer events that start in it
    window.addEventListener("pointerdown", close, true);
    return () => window.removeEventListener("pointerdown", close, true);
  }, [open]);
  // The list is in the page body, so that a side panel or a scaled toolbar does not cut it off. It
  // starts below the button and moves as far as it needs to stay in the window.
  useLayoutEffect(() => {
    if (!open || !ref.current || !popoverRef.current) return;
    const button = ref.current.getBoundingClientRect();
    const list = popoverRef.current.getBoundingClientRect();
    const left = props.field ? button.left : button.left + button.width / 2 - list.width / 2;
    setPlace({
      left: Math.max(
        POPOVER_MARGIN,
        Math.min(left, window.innerWidth - POPOVER_MARGIN - list.width),
      ),
      top: Math.max(
        POPOVER_MARGIN,
        Math.min(button.bottom + 8, window.innerHeight - POPOVER_MARGIN - list.height),
      ),
    });
  }, [open, tab, props.field]);
  const hex = props.color.slice(0, 7).toLowerCase();
  return (
    <div ref={ref} className={props.field ? "color-button color-button-field" : "color-button"}>
      <button
        type="button"
        className={props.field ? "color-field" : "tool"}
        aria-label={props.field ? `Text color: ${hex}` : "Text color"}
        title="Text color"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          if (!open) setTab("palette");
          setOpen(!open);
        }}
      >
        <span className="color-dot" style={{ background: props.color }} />
        {props.field && <span className="color-field-value">{hex}</span>}
      </button>
      {open &&
        createPortal(
          <div
            ref={popoverRef}
            className="color-popover"
            role="dialog"
            aria-label="Text colors"
            style={place ?? { visibility: "hidden" }}
          >
            <div className="segmented" role="radiogroup" aria-label="Kind of color">
              {(["palette", "custom"] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  role="radio"
                  aria-checked={tab === kind}
                  onClick={() => setTab(kind)}
                >
                  {kind === "palette" ? "Palette" : "Custom"}
                </button>
              ))}
            </div>
            {tab === "palette" ? (
              <Swatches
                presets={COLORS}
                palette
                value={props.color}
                onPreview={() => {}}
                onPreviewEnd={() => {}}
                onChange={(color) => {
                  if (color) props.onChange(color);
                  setOpen(false);
                }}
              />
            ) : (
              <ColorPicker color={hex} onChange={props.onChange} />
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}

const MIN_TEXT_SIZE = 8;
const MAX_TEXT_SIZE = 256;
const MIN_IMAGE_SIZE = 4;

/**
 * A hidden file field that gives an image layer a new file. The layer keeps its place and its size
 * setting. Gives the field and a function that opens the file picker for an image.
 */
export function useImageReplacer(props: {
  scene: Scene;
  onChange: (update: SpecUpdate) => void;
  onError?: (message: string) => void;
  /** The image that the field replaces, when the field belongs to one image */
  index?: number;
}): { input: ReactNode; open: (index: number) => void } {
  const inputRef = useRef<HTMLInputElement>(null);
  const target = useRef<number | undefined>(props.index);
  const { scene, onChange, onError } = props;
  const replace = async (file: File) => {
    const index = target.current;
    if (index === undefined) return;
    try {
      const image = await readImageFile(file);
      onChange((current) => replaceImage(current, scene, index, image.src));
    } catch (error) {
      onError?.(error instanceof ImageFileError ? error.message : "Could not read the image file");
    }
  };
  const input = (
    <input
      ref={inputRef}
      type="file"
      accept="image/svg+xml,image/png,image/jpeg"
      aria-label="Replacement image file"
      hidden
      onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) void replace(file);
      }}
    />
  );
  return {
    input,
    open: (index) => {
      target.current = index;
      inputRef.current?.click();
    },
  };
}

function NumberInput(props: {
  label: string;
  value: number;
  min: number;
  max?: number;
  onChange: (value: number) => void;
}) {
  return (
    <Field label={props.label}>
      <NumberField {...props} />
    </Field>
  );
}

function OpacityInput(props: { value: number; onChange: (opacity: number | undefined) => void }) {
  const percent = Math.round(props.value * 100);
  return (
    <label className="background-opacity">
      <span className="field-label">Opacity</span>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={percent}
        onChange={(event) => {
          const opacity = Number(event.target.value) / 100;
          props.onChange(opacity === 1 ? undefined : opacity);
        }}
      />
      <output>{percent} %</output>
    </label>
  );
}

// A point of the image edge, or a free place with x and y
type Place = LayerPosition | "free";

const PLACE_NAMES: Record<LayerPosition, string> = {
  "top-left": "Top left",
  "top-center": "Top center",
  "top-right": "Top right",
  "bottom-left": "Bottom left",
  "bottom-center": "Bottom center",
  "bottom-right": "Bottom right",
};

const PLACE_OPTIONS: Array<{ value: Place; label: ReactNode; name: string }> = [
  ...LAYER_POSITIONS.map((position) => ({
    value: position,
    label: <PositionIcon position={position} />,
    name: PLACE_NAMES[position],
  })),
  { value: "free", label: <PositionIcon />, name: "Free place" },
];

/**
 * The place of a text or an image: a point of the image edge, or a free place where the user moved
 * it. A layer at a point keeps the windows out of its margin.
 */
function PlaceInputs(props: {
  layer: TextInput | ImageInput;
  layerRef: LayerRef;
  scene: Scene;
  onChange: (update: SpecUpdate) => void;
}) {
  const { layer, layerRef: ref, scene, onChange } = props;
  const free = layer.x !== undefined || layer.y !== undefined;
  const margin = typeof layer.margin === "number" ? layer.margin : layer.margin?.top;
  const change = (update: (old: TextInput | ImageInput) => TextInput | ImageInput) =>
    onChange((current) => updateLayer(current, ref, update));
  return (
    <>
      <Segmented<Place>
        label="Position"
        help="A point of the image edge. The margin is the space around the layer: to the edges of the image, and to the windows, which move or make the image larger only when they would be inside it. Free keeps the layer where you move it."
        value={free ? "free" : (layer.position ?? DEFAULT_LAYER_POSITION)}
        options={PLACE_OPTIONS}
        onChange={(place) => {
          if (place === "free") {
            const box = (ref.kind === "text" ? scene.texts : scene.images)[ref.index];
            if (!free && box) onChange((current) => moveLayerTo(current, scene, ref, box));
            return;
          }
          change(({ x: _x, y: _y, position: _position, ...old }) =>
            place === DEFAULT_LAYER_POSITION ? old : { ...old, position: place },
          );
        }}
      />
      {!free && (
        <Field label="Margin">
          <NumberField
            label="Margin"
            value={margin ?? DEFAULT_LAYER_MARGIN}
            min={0}
            onChange={(value) =>
              change(({ margin: _margin, ...old }) =>
                value === DEFAULT_LAYER_MARGIN ? old : { ...old, margin: value },
              )
            }
          />
        </Field>
      )}
    </>
  );
}

/** The settings of a text or an image, below its row in the layer list */
export function LayerSettings(props: {
  scene: Scene;
  layer: LayerRef;
  text?: TextInput;
  image?: ImageInput;
  onChange: (update: SpecUpdate) => void;
  onError?: (message: string) => void;
}) {
  const { scene, layer: ref, onChange } = props;
  const replacer = useImageReplacer({
    scene,
    onChange,
    onError: props.onError,
    index: ref.kind === "image" ? ref.index : undefined,
  });
  const change = <LAYER extends TextInput | ImageInput>(update: (old: LAYER) => LAYER) =>
    onChange((current) => updateLayer<LAYER>(current, ref, update));
  const setOpacity = (opacity: number | undefined) =>
    change<TextInput | ImageInput>(({ opacity: _old, ...old }) =>
      opacity === undefined ? old : { ...old, opacity },
    );

  if (ref.kind === "text" && props.text) {
    const text = props.text;
    const box = scene.texts[ref.index] as TextBox | undefined;
    return (
      <div className="layer-settings" role="group" aria-label={`Settings of ${layerLabel(ref)}`}>
        <Field label="Text">
          <textarea
            rows={Math.min(4, text.text.split("\n").length + 1)}
            value={text.text}
            onChange={(event) => {
              const value = event.target.value;
              // A text needs at least one character, so an empty field keeps the last text
              if (value === "") return;
              onChange((current) =>
                box
                  ? changeTextWords(current, { index: ref.index, text: value, box })
                  : updateLayer<TextInput>(current, ref, (old) => ({ ...old, text: value })),
              );
            }}
          />
        </Field>
        <div className="layer-settings-row">
          <Select
            label="Font"
            value={text.font ?? "inter"}
            options={FONT_OPTIONS}
            onChange={(font) =>
              change<TextInput>((old) => ({ ...old, font: font as TextInput["font"] }))
            }
          />
          <Select
            label="Weight"
            value={String(text.weight ?? 600)}
            options={WEIGHT_OPTIONS}
            onChange={(weight) =>
              change<TextInput>((old) => ({
                ...old,
                weight: Number(weight) as TextInput["weight"],
              }))
            }
          />
        </div>
        <div className="layer-settings-row">
          <NumberInput
            label="Size"
            value={text.size ?? 32}
            min={MIN_TEXT_SIZE}
            max={MAX_TEXT_SIZE}
            onChange={(size) => change<TextInput>((old) => ({ ...old, size }))}
          />
          {box && (
            <div className="field">
              <span className="field-label">Color</span>
              <ColorButton
                field
                color={box.color}
                onChange={(color) => change<TextInput>((old) => ({ ...old, color }))}
              />
            </div>
          )}
        </div>
        <Segmented
          label="Align"
          value={textAlign(text)}
          options={ALIGN_ITEMS.map((item) => ({
            value: item.align!,
            label: item.icon,
            name: item.label,
          }))}
          onChange={(align) => change<TextInput>((old) => ({ ...old, align }))}
        />
        <PlaceInputs layer={text} layerRef={ref} scene={scene} onChange={onChange} />
        <OpacityInput value={text.opacity ?? 1} onChange={setOpacity} />
      </div>
    );
  }

  if (ref.kind === "image" && props.image) {
    const box = scene.images[ref.index] as ImageBox | undefined;
    return (
      <div className="layer-settings" role="group" aria-label={`Settings of ${layerLabel(ref)}`}>
        <button type="button" className="secondary" onClick={() => replacer.open(ref.index)}>
          {props.image.src ? "Replace image" : "Upload image"}
        </button>
        {replacer.input}
        <ImageUrlField
          label="Image URL"
          value={props.image.src}
          onChange={(url) => onChange((current) => replaceImage(current, scene, ref.index, url))}
          onError={(message) => props.onError?.(message)}
        />
        {box && (
          <div className="layer-settings-row">
            {/* One side sets the size, and the other side follows the ratio of the image */}
            <NumberInput
              label="Width"
              value={Math.round(box.width)}
              min={MIN_IMAGE_SIZE}
              onChange={(width) =>
                change<ImageInput>(({ height: _height, ...old }) => ({ ...old, width }))
              }
            />
            <NumberInput
              label="Height"
              value={Math.round(box.height)}
              min={MIN_IMAGE_SIZE}
              onChange={(height) =>
                change<ImageInput>(({ width: _width, ...old }) => ({ ...old, height }))
              }
            />
          </div>
        )}
        <PlaceInputs layer={props.image} layerRef={ref} scene={scene} onChange={onChange} />
        <OpacityInput value={props.image.opacity ?? 1} onChange={setOpacity} />
      </div>
    );
  }
  return null;
}
