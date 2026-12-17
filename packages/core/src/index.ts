export {
  AMBIENT_BACKGROUNDS,
  AMBIENT_ENABLED,
  type AmbientBackground,
  ambientPreviewCss,
  isAmbientBackground,
} from "./ambient.ts";
export { BACKGROUNDS, type BackgroundPreset, themeBackground } from "./backgrounds.ts";
export * from "./fonts/index.ts";
export { isCssBackground } from "./gradient.ts";
export {
  IMAGE_TYPES,
  imageSize,
  isImageSource,
  isImageUrl,
  loadImageUrls,
  withoutImageData,
  type ImageSize,
} from "./image.ts";
export {
  AUTO_ICON,
  FILE_ICON,
  getIcon,
  ICON_IDS,
  NO_ICON,
  resolveIcon,
  type Icon,
} from "./icons/index.ts";
export {
  applyPreset,
  checkPreset,
  pickPreset,
  type Preset,
  PRESET_GROUPS,
  PRESET_MARK,
  type PresetGroup,
  presetGroups,
  WINDOW_STYLE_FIELDS,
} from "./preset.ts";
export { isSpecSchemaUrl, SPEC_SCHEMA_URL, specJsonSchema, specSchemaUrl } from "./json-schema.ts";
export {
  createLink,
  type DecodeOptions,
  decodeSpec,
  DEFAULT_APP_URL,
  encodeSpec,
  readLink,
} from "./link.ts";
export {
  highlight,
  inferLanguage,
  isKnownLanguage,
  LANGUAGE_IDS,
  LANGUAGES,
  languageName,
  PLAIN_TEXT,
  resolveLanguage,
  type HighlightedLine,
  type LanguageInfo,
  type Token,
} from "./highlight/index.ts";
export {
  FONT_SIZE,
  LINE_HEIGHT,
  cellCount,
  MAC_HEADER,
  POPOVER,
  TAB_HEADER,
  WINDOW_RADIUS,
  layout,
  type LayoutOptions,
  minWindowWidth,
  normalizeCode,
  type PaneBox,
  type Rect,
  type Scene,
  type SpecWarning,
  type ImageBox,
  type TextBox,
  type TextMetrics,
  type WindowBox,
} from "./layout.ts";
export {
  addPngMetadata,
  createImageMetadata,
  type ImageMetadata,
  METADATA_BY_DEFAULT,
  PNG_KEYWORDS,
  readImageSpec,
  SOFTWARE,
  SVG_NAMESPACE,
} from "./metadata.ts";
export {
  EXTENSION_PREFIX,
  implicitSpecVersion,
  schemaVersion,
  stampSpecVersion,
} from "./migrate.ts";
export { initPng, loadSceneFonts, sceneFontFiles, svgToPng, type PngOptions } from "./png.ts";
export {
  expandLineRanges,
  highlightColors,
  LATEST_SPEC_VERSION,
  LAYER_TYPES,
  migrateSpec,
  SPEC_SCHEMAS,
  ANNOTATION_TYPES,
  MARK_STYLES,
  parseSpec,
  POPOVER_PADDING,
  SPEC_LIMITS,
  SpecError,
  SpecSchema,
  type ImageSpec,
  LAYER_POSITIONS,
  type LayerPosition,
  TEXT_ALIGNS,
  TEXT_LINE_HEIGHT,
  TEXT_POSITIONS,
  TEXT_WEIGHTS,
  type TextSpec,
  type HighlightEntry,
  type MarkStyle,
  type PaneSpec,
  type Spec,
  type SpecInput,
  type WindowSpec,
  type LayerSpec,
  type LayerType,
  type LayerInput,
  type WindowInput,
  type TextInput,
  type ImageInput,
} from "./spec.ts";
export { sceneFonts, toSvg, type SvgOptions } from "./svg.ts";
export * from "./themes/index.ts";
