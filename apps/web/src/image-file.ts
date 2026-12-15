import { imageSize, SPEC_LIMITS } from "@tin.so/core";

// The longest side of a PNG or JPEG in the spec, in px: twice the size that a layer usually has
const MAX_SIDE = 512;
// The longest side of a background picture, which covers the whole image
const BACKGROUND_MAX_SIDE = 2_048;
// The smallest longest side, below which the image would be too blurry
const MIN_SIDE = 48;
const JPEG_QUALITY = 0.85;

export class ImageFileError extends Error {}

export type ImageFile = { src: string; width: number; height: number };

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

const kb = (length: number) => `${Math.round((length * 3) / 4 / 1024)} KB`;

/** The size that a browser gives an SVG without a size of its own */
async function measureSvg(src: string): Promise<{ width: number; height: number }> {
  const image = new Image();
  image.src = src;
  await image.decode();
  return { width: image.naturalWidth || 100, height: image.naturalHeight || 100 };
}

/**
 * Reads an SVG, PNG or JPEG file as a data URL for an image layer. A PNG or JPEG gets smaller
 * until its data URL fits into the limit of the spec, so that a link can hold it.
 */
export function readImageFile(file: Blob): Promise<ImageFile> {
  return readImage({ file, maxSide: MAX_SIDE });
}

/** Reads an SVG, PNG or JPEG file as a data URL for the background picture of the image */
export function readBackgroundFile(file: Blob): Promise<ImageFile> {
  return readImage({ file, maxSide: BACKGROUND_MAX_SIDE });
}

async function readImage({ file, maxSide }: { file: Blob; maxSide: number }): Promise<ImageFile> {
  const limit = SPEC_LIMITS.imageSource;
  if (file.type === "image/svg+xml") {
    const src = await readAsDataUrl(file);
    if (src.length > limit)
      throw new ImageFileError(
        `The SVG is ${kb(src.length)}, at most ${kb(limit)}. Use a smaller SVG.`,
      );
    return { src, ...(imageSize(src) ?? (await measureSvg(src))) };
  }
  if (file.type !== "image/png" && file.type !== "image/jpeg")
    throw new ImageFileError("Use an SVG, PNG or JPEG image.");

  const bitmap = await createImageBitmap(file);
  const natural = { width: bitmap.width, height: bitmap.height };
  let scale = Math.min(1, maxSide / Math.max(natural.width, natural.height));
  const canvas = document.createElement("canvas");
  for (;;) {
    canvas.width = Math.max(1, Math.round(natural.width * scale));
    canvas.height = Math.max(1, Math.round(natural.height * scale));
    const context = canvas.getContext("2d")!;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const src = canvas.toDataURL(file.type, JPEG_QUALITY);
    if (src.length <= limit) {
      bitmap.close();
      return { src, ...natural };
    }
    if (Math.max(canvas.width, canvas.height) <= MIN_SIDE) break;
    scale *= 0.75;
  }
  bitmap.close();
  throw new ImageFileError(
    `The image does not fit into ${kb(limit)}, also when it is small. Use an SVG or a simpler image.`,
  );
}

/** The first image file of a list of files, such as a drop or a paste */
export function firstImageFile(files: FileList | Array<File> | undefined): File | undefined {
  return [...(files ?? [])].find((file) => file.type.startsWith("image/"));
}
