import manifest from "./fonts.generated.json" with { type: "json" };

export type FontFace = {
  weight: number;
  italic: boolean;
  /** Path relative to the fonts directory of this package */
  file: string;
  /** Family name inside the font file, which resvg uses to match the face */
  family: string;
  /** The advance of each ASCII character in font units, for the faces of a proportional font */
  advances?: Record<string, number>;
};

export type FontMetrics = {
  unitsPerEm: number;
  ascender: number;
  descender: number;
  lineGap: number;
};

export type CodeFont = {
  id: string;
  name: string;
  kind: "code";
  faces: Array<FontFace>;
  metrics: FontMetrics & { advance: number };
};

export type UiFont = {
  id: string;
  name: string;
  kind: "ui";
  faces: Array<FontFace>;
  metrics: FontMetrics & { advances: Record<string, number> };
};

export type Font = CodeFont | UiFont;

/** Reads a font file by its path relative to the fonts directory */
export type FontLoader = (file: string) => Promise<Uint8Array>;

const FONTS = manifest as Array<Font>;

export const CODE_FONTS = FONTS.filter((font): font is CodeFont => font.kind === "code");

export const CODE_FONT_IDS = CODE_FONTS.map((font) => font.id);

export const DEFAULT_CODE_FONT = "jetbrains-mono";

/** The sans fonts: Inter for the user interface of the image, and both for the texts of an image */
export const SANS_FONTS = FONTS.filter((font): font is UiFont => font.kind === "ui");

export const UI_FONT = SANS_FONTS.find((font) => font.id === "inter")!;

/** The value of a text font that takes the code font of the image */
export const CODE_TEXT_FONT = "code";

/** The fonts of the texts of an image: the sans fonts, and the code font of the image */
export const TEXT_FONT_IDS = [...SANS_FONTS.map((font) => font.id), CODE_TEXT_FONT];

export const DEFAULT_TEXT_FONT = "inter";

export function getSansFont(id: string): UiFont {
  const font = SANS_FONTS.find((font) => font.id === id);
  if (!font) throw new Error(`Unknown font "${id}". Available fonts: ${TEXT_FONT_IDS.join(", ")}`);
  return font;
}

export function getCodeFont(id: string): CodeFont {
  const font = CODE_FONTS.find((font) => font.id === id);
  if (!font) throw new Error(`Unknown font "${id}". Available fonts: ${CODE_FONT_IDS.join(", ")}`);
  return font;
}

/** Picks the face that matches the style best: the exact face, then the regular face of the same style */
export function getFace(font: Font, style: { bold?: boolean; italic?: boolean } = {}): FontFace {
  const regular = font.faces[0]!;
  const weight = style.bold ? 700 : regular.weight;
  const italic = style.italic ?? false;
  return (
    font.faces.find((face) => face.weight === weight && face.italic === italic) ??
    font.faces.find((face) => face.weight === weight && !face.italic) ??
    regular
  );
}

/**
 * The CSS font family of a face. The first name is for browsers, which load the faces with @font-face
 * rules under that name. The second name is the family inside the file, for resvg. The names stay
 * unquoted, because resvg does not match a quoted name that follows another name.
 */
export function cssFontFamily(font: Font, face: FontFace): string {
  return `ci-${font.id}, ${face.family}`;
}

/** The width of text in a code font, which gives each character the same advance */
export function measureCodeText(text: string, fontSize: number, font: CodeFont): number {
  const { advance, unitsPerEm } = font.metrics;
  return (text.length * advance * fontSize) / unitsPerEm;
}

/**
 * The face of a font nearest to a weight, without italic. On equal distance, the lighter face wins.
 */
export function nearestFace(font: Font, weight: number): FontFace {
  return font.faces
    .filter((face) => !face.italic)
    .reduce((best, face) =>
      Math.abs(face.weight - weight) < Math.abs(best.weight - weight) ? face : best,
    );
}

/**
 * The width of a text in a font at a weight. A proportional font measures each character with
 * the advances of the face, and a character outside of ASCII counts as an "M".
 */
export function measureText(text: string, fontSize: number, font: Font, weight: number): number {
  if (font.kind === "code") return measureCodeText(text, fontSize, font);
  const { unitsPerEm } = font.metrics;
  const advances = nearestFace(font, weight).advances ?? font.metrics.advances;
  let width = 0;
  for (const char of text) width += advances[char] ?? advances["M"]!;
  return (width / unitsPerEm) * fontSize;
}

/** Width of a text in the UI font, for title layout. Characters outside of ASCII count as an "M". */
export function measureUiText(text: string, fontSize: number): number {
  const { advances, unitsPerEm } = UI_FONT.metrics;
  let width = 0;
  for (const char of text) width += advances[char] ?? advances["M"]!;
  return (width / unitsPerEm) * fontSize;
}
