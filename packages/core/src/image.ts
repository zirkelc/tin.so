import { base64ToBytes } from "./base64.ts";

/** The types of images that an image layer can show, by their media type */
export const IMAGE_TYPES = ["image/svg+xml", "image/png", "image/jpeg"] as const;

const IMAGE_SOURCE =
  /^data:(image\/svg\+xml|image\/png|image\/jpeg);base64,([A-Za-z0-9+/]+={0,2})$/;

/** True for a data URL of an SVG, PNG or JPEG image in base64 */
export function isImageSource(src: string): boolean {
  return IMAGE_SOURCE.test(src);
}

export type ImageSize = { width: number; height: number };

function pngSize(bytes: Uint8Array): ImageSize | undefined {
  if (bytes.length < 24) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

// The frame markers that hold the size of a JPEG, which are all SOF markers except DHT, JPG and DAC
const JPEG_FRAMES = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
]);

function jpegSize(bytes: Uint8Array): ImageSize | undefined {
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) return undefined;
    const marker = bytes[offset + 1]!;
    const length = (bytes[offset + 2]! << 8) | bytes[offset + 3]!;
    if (JPEG_FRAMES.has(marker)) {
      const height = (bytes[offset + 5]! << 8) | bytes[offset + 6]!;
      const width = (bytes[offset + 7]! << 8) | bytes[offset + 8]!;
      return { width, height };
    }
    offset += 2 + length;
  }
  return undefined;
}

// A length in px, or a number without a unit. Percent and other units give no size.
function svgLength(value: string | undefined): number | undefined {
  const match = value === undefined ? null : /^\s*([\d.]+)\s*(px)?\s*$/.exec(value);
  const length = match ? Number(match[1]) : NaN;
  return length > 0 ? length : undefined;
}

function svgSize(bytes: Uint8Array): ImageSize | undefined {
  const text = new TextDecoder().decode(bytes);
  const tag = /<svg\b[^>]*>/i.exec(text)?.[0];
  if (!tag) return undefined;
  const attribute = (name: string) =>
    new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`, "i").exec(tag)?.[1];
  const width = svgLength(attribute("width"));
  const height = svgLength(attribute("height"));
  const box = attribute("viewBox")
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  const ratio =
    box && box.length === 4 && box[2]! > 0 && box[3]! > 0 ? box[2]! / box[3]! : undefined;
  if (width && height) return { width, height };
  if (width && ratio) return { width, height: width / ratio };
  if (height && ratio) return { width: height * ratio, height };
  if (box && ratio) return { width: box[2]!, height: box[3]! };
  return undefined;
}

/** The size of an image from its data URL, or undefined when the image does not give one */
export function imageSize(src: string): ImageSize | undefined {
  const match = IMAGE_SOURCE.exec(src);
  if (!match) return undefined;
  const bytes = base64ToBytes(match[2]!);
  if (match[1] === "image/png") return pngSize(bytes);
  if (match[1] === "image/jpeg") return jpegSize(bytes);
  return svgSize(bytes);
}

/** True for the URL of an image on the web, which a renderer loads before it draws the image */
export function isImageUrl(src: string): boolean {
  return src.startsWith("https://");
}

type Json = Record<string, unknown>;

const isJson = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Applies a change to each image layer of a spec (the images of version 1 or the layers of type
 * image of version 2 and later) and to its background picture (the backgroundImage of version 2
 * and the image of the background of version 3). A background change that gives undefined
 * removes the background picture and keeps the other background fields.
 */
async function mapImages(
  spec: unknown,
  change: {
    layer: (layer: Json) => Json | Promise<Json>;
    background: (src: unknown) => unknown;
  },
): Promise<unknown> {
  if (!isJson(spec)) return spec;
  const out: Json = { ...spec };
  for (const key of ["images", "layers"] as const) {
    const list = spec[key];
    if (!Array.isArray(list)) continue;
    out[key] = await Promise.all(
      list.map((layer: unknown) =>
        isJson(layer) && (key === "images" || layer.type === "image") ? change.layer(layer) : layer,
      ),
    );
  }
  if (spec.backgroundImage !== undefined) {
    const src = await change.background(spec.backgroundImage);
    if (src === undefined) delete out.backgroundImage;
    else out.backgroundImage = src;
  }
  const background = spec.background;
  if (isJson(background) && background.image !== undefined) {
    const { image, ...rest } = background;
    const src = await change.background(image);
    out.background = src === undefined ? rest : { ...rest, image: src };
  }
  return out;
}

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * The spec without the data of its images, for a link: a link holds only the URLs of images. An
 * image layer with data keeps the size that it shows, so that its placeholder has the same box.
 */
export function withoutImageData(spec: unknown): Promise<unknown> {
  const isData = (src: unknown): src is string =>
    typeof src === "string" && src.startsWith("data:");
  return mapImages(spec, {
    layer: (layer) => {
      if (!isData(layer.src)) return layer;
      const { src, ...rest } = layer;
      const set = { width: rest.width, height: rest.height };
      const natural = imageSize(src);
      if ((set.width !== undefined && set.height !== undefined) || !natural || !natural.height)
        return rest;
      const ratio = natural.width / natural.height;
      if (typeof set.width === "number") return { ...rest, height: round(set.width / ratio) };
      if (typeof set.height === "number") return { ...rest, width: round(set.height * ratio) };
      return { ...rest, width: natural.width, height: natural.height };
    },
    background: (src) => (isData(src) ? undefined : src),
  });
}

/**
 * The spec with the data of each image from a URL, in place of the URL. `load` gives the data URL
 * of an image, or undefined when the image does not load; that image keeps its URL and shows a
 * placeholder.
 */
export function loadImageUrls(
  spec: unknown,
  load: (url: string) => Promise<string | undefined>,
): Promise<unknown> {
  const loaded = async (src: unknown) =>
    typeof src === "string" && isImageUrl(src) ? ((await load(src)) ?? src) : src;
  return mapImages(spec, {
    layer: async (layer) =>
      layer.src === undefined ? layer : { ...layer, src: await loaded(layer.src) },
    background: loaded,
  });
}
