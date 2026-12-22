import { PRESET_SCHEMA_URL } from "./json-schema.ts";
import {
  PresetError,
  validatePreset,
  type ImageInput,
  type SpecInput,
  type TextInput,
} from "./spec.ts";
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
  background: ["background"],
  font: ["font"],
  spacing: ["padding", "gap", "direction"],
  size: ["aspectRatio", "width", "height"],
  window: ["lineNumbers"],
  layers: [],
} as const satisfies Record<PresetGroup, ReadonlyArray<keyof SpecInput>>;

/** The fields of a window that the window group of a preset sets */
export const WINDOW_STYLE_FIELDS = ["frame", "titleBar", "tabs", "controls", "background"] as const;

type WindowStyle = Partial<Pick<WindowLayer, (typeof WINDOW_STYLE_FIELDS)[number]>>;
type WindowLayer = Extract<SpecInput["layers"][number], { type: "window" }>;
type PresetLayer = WindowLayer | TextInput | ImageInput;

/** Image settings to apply to other images: a part of a spec, with the layers to add */
export type Preset = Partial<
  Pick<SpecInput, (typeof GROUP_FIELDS)[Exclude<PresetGroup, "layers">][number]>
> & {
  // The URL of the preset schema, whose path names the spec version of the fields
  $schema?: string;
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
  const preset: Record<string, unknown> = {
    $schema: PRESET_SCHEMA_URL,
    ...pick(
      spec,
      groups.flatMap((group) => GROUP_FIELDS[group]),
    ),
  };
  if (spec.background !== undefined && groups.includes("background"))
    preset.background = omit(spec.background, [PRESET_MARK]);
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

/**
 * The part of a preset with only the given groups. The layers group keeps the layers at the given
 * indexes, or all layers.
 */
export function presetPart({
  preset,
  groups,
  layers: indexes,
}: {
  preset: Preset;
  groups: ReadonlyArray<PresetGroup>;
  layers?: ReadonlyArray<number>;
}): Preset {
  const part: Preset = {
    ...(preset.$schema !== undefined && { $schema: preset.$schema }),
    ...pick(
      preset,
      groups.flatMap((group) => GROUP_FIELDS[group]),
    ),
  };
  if (groups.includes("window") && preset.window !== undefined) part.window = preset.window;
  const layers = groups.includes("layers")
    ? preset.layers?.filter((_layer, index) => indexes === undefined || indexes.includes(index))
    : undefined;
  if (layers !== undefined && layers.length > 0) part.layers = layers;
  return part;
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
  const { $schema: _schema, window, layers, ...fields } = preset;
  // A background picture of a preset keeps the name of the preset, so that a link, which does not
  // hold the picture, can get it again from the preset
  if (fields.background?.image !== undefined)
    fields.background = { ...fields.background, [PRESET_MARK]: name } as typeof fields.background;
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
 * Checks a preset from a file or from storage with the preset schema: the image fields of a spec,
 * a window style, and windows, texts and images. Throws a PresetError.
 */
export function checkPreset(input: unknown): Preset {
  if (typeof input !== "object" || input === null || Array.isArray(input))
    throw new PresetError(["(root): a preset is a JSON object"]);
  validatePreset(input);
  return input as Preset;
}
