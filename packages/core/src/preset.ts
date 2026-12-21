import { parseSpec, SpecError, type ImageInput, type SpecInput, type TextInput } from "./spec.ts";
import { DEFAULT_THEME } from "./themes/index.ts";

const DEFAULT_MODE = "dark";

/**
 * The groups of settings that a preset can hold. A preset that holds a group sets all fields of
 * the group: when it applies, the fields of the group that the preset does not set go back to
 * their defaults.
 */
export const PRESET_GROUPS = [
  "theme",
  "mode",
  "background",
  "font",
  "spacing",
  "size",
  "window",
  "layers",
] as const;

export type PresetGroup = (typeof PRESET_GROUPS)[number];

// The top-level spec fields of each group. The window group also sets the style of each window.
const GROUP_FIELDS = {
  theme: ["theme"],
  mode: ["mode"],
  background: ["background", "backgroundOpacity", "backgroundImage"],
  font: ["font"],
  spacing: ["padding", "gap", "direction"],
  size: ["aspectRatio", "width", "height"],
  window: ["lineNumbers"],
  layers: [],
} as const satisfies Record<PresetGroup, ReadonlyArray<keyof SpecInput>>;

/** The fields of a window that the window group of a preset sets */
export const WINDOW_STYLE_FIELDS = ["frame", "titleBar", "tabs", "controls"] as const;

type WindowStyle = Partial<Pick<WindowLayer, (typeof WINDOW_STYLE_FIELDS)[number]>>;
type WindowLayer = Extract<SpecInput["layers"][number], { type: "window" }>;
type PresetLayer = WindowLayer | TextInput | ImageInput;

/** Image settings to apply to other images: a part of a spec, with the layers to add */
export type Preset = Partial<
  Pick<SpecInput, (typeof GROUP_FIELDS)[Exclude<PresetGroup, "layers">][number]>
> & {
  window?: WindowStyle;
  layers?: Array<PresetLayer>;
};

/** The key that marks the layers that a preset added to a spec, with the preset name */
export const PRESET_MARK = "x-preset";

const isWindow = (layer: SpecInput["layers"][number]): layer is WindowLayer =>
  layer.type === "window";

// The fields of an object that are in a list and not undefined
function pick(object: Record<string, unknown>, keys: ReadonlyArray<string>) {
  return Object.fromEntries(
    keys.filter((key) => object[key] !== undefined).map((key) => [key, object[key]]),
  );
}

// The object without the fields in a list
function omit<OBJECT extends Record<string, unknown>>(object: OBJECT, keys: ReadonlyArray<string>) {
  return Object.fromEntries(
    Object.entries(object).filter(([key]) => !keys.includes(key)),
  ) as OBJECT;
}

/**
 * The preset of the groups of a spec of the latest version. The window style comes from the first
 * window. The layers group takes the layers at the given indexes, or all layers, without the mark
 * of the preset that added them.
 */
export function pickPreset({
  spec,
  groups,
  layers: indexes,
}: {
  spec: SpecInput;
  groups: ReadonlyArray<PresetGroup>;
  layers?: ReadonlyArray<number>;
}): Preset {
  const preset: Record<string, unknown> = pick(
    spec,
    groups.flatMap((group) => GROUP_FIELDS[group]),
  );
  // A spec leaves out the default theme and mode, but a preset of their group must name them
  if (groups.includes("theme")) preset.theme = spec.theme ?? DEFAULT_THEME;
  if (groups.includes("mode")) preset.mode = spec.mode ?? DEFAULT_MODE;
  if (groups.includes("window")) {
    const first = spec.layers.find(isWindow);
    const style = first ? pick(first, WINDOW_STYLE_FIELDS) : {};
    if (Object.keys(style).length > 0) preset.window = style;
  }
  if (groups.includes("layers")) {
    const layers = spec.layers
      .filter((_layer, index) => indexes === undefined || indexes.includes(index))
      .map((layer) => omit(layer, [PRESET_MARK]));
    if (layers.length > 0) preset.layers = layers;
  }
  return preset as Preset;
}

/** The groups that a preset holds, in the order of the groups */
export function presetGroups(preset: Preset): Array<PresetGroup> {
  return PRESET_GROUPS.filter((group) => {
    if (group === "layers") return preset.layers !== undefined;
    if (group === "window" && preset.window !== undefined) return true;
    return GROUP_FIELDS[group].some((field) => preset[field] !== undefined);
  });
}

/**
 * A spec of the latest version with a preset. The preset sets the fields of each group that it
 * holds and removes the other fields of these groups. Its window style goes to each window of the
 * spec. Its layers replace the layers that an earlier preset added, so that a second apply adds no
 * second logo. The other layers stay.
 */
export function applyPreset({
  spec,
  preset,
  name,
}: {
  spec: SpecInput;
  preset: Preset;
  name: string;
}): SpecInput {
  const groups = presetGroups(preset);
  const { window, layers, ...fields } = preset;
  const cleared = omit(
    spec,
    groups.flatMap((group) => GROUP_FIELDS[group]),
  );
  let result = spec.layers.map((layer) => {
    if (!groups.includes("window") || !isWindow(layer)) return layer;
    return { ...omit(layer, WINDOW_STYLE_FIELDS), ...window };
  });
  if (layers !== undefined)
    result = [
      ...result.filter((layer) => !(PRESET_MARK in layer)),
      ...layers.map((layer) => ({ ...layer, [PRESET_MARK]: name })),
    ];
  return { ...cleared, ...fields, layers: result };
}

/**
 * Checks a preset from a file or from storage. A preset holds only the fields of the groups, a
 * window style and windows, texts and images. Its values must be valid in a spec. Throws a
 * SpecError.
 */
export function checkPreset(input: unknown): Preset {
  if (typeof input !== "object" || input === null || Array.isArray(input))
    throw new SpecError(["(root): a preset is a JSON object"]);
  const record = input as Record<string, unknown>;
  const fields: ReadonlyArray<string> = Object.values(GROUP_FIELDS).flat();
  const issues = Object.keys(record)
    .filter((key) => !fields.includes(key) && !["$schema", "window", "layers"].includes(key))
    .map((key) => `${key}: unknown field. A preset holds only image settings and layers`);
  const window = record.window;
  if (window !== undefined) {
    const keys = typeof window === "object" && window !== null ? Object.keys(window) : [];
    if (
      keys.length === 0 ||
      keys.some((key) => !(WINDOW_STYLE_FIELDS as ReadonlyArray<string>).includes(key))
    )
      issues.push(`window: an object with only ${WINDOW_STYLE_FIELDS.join(", ")}`);
  }
  const layers = record.layers;
  if (layers !== undefined && !Array.isArray(layers))
    issues.push("layers: a list of windows, texts and images");
  if (Array.isArray(layers))
    layers.forEach((layer, index) => {
      const type =
        typeof layer === "object" && layer !== null
          ? (layer as { type?: unknown }).type
          : undefined;
      if (type !== "window" && type !== "text" && type !== "image")
        issues.push(`layers.${index}: a preset holds only windows, texts and images`);
    });
  if (issues.length > 0) throw new SpecError(issues);
  const { $schema: _schema, ...preset } = record;
  // The values are valid when a spec with the preset is valid
  const spec = { layers: [{ type: "window", panes: [{ code: "" }] }] } as SpecInput;
  parseSpec(applyPreset({ spec, preset: preset as Preset, name: "check" }));
  return preset as Preset;
}
