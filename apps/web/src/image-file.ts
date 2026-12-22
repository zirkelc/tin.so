import { IMAGE_TYPES, imageSize } from "@tin.so/core";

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

/** The size that a browser gives an SVG without a size of its own */
async function measureSvg(src: string): Promise<{ width: number; height: number }> {
  const image = new Image();
  image.src = src;
  await image.decode();
  return { width: image.naturalWidth || 100, height: image.naturalHeight || 100 };
}

/**
 * Reads an SVG, PNG or JPEG file as a data URL, at its full size. A link does not hold the data,
 * so the size of the file has no limit.
 */
export async function readImageFile(file: Blob): Promise<ImageFile> {
  if (!(IMAGE_TYPES as ReadonlyArray<string>).includes(file.type))
    throw new ImageFileError("Use an SVG, PNG or JPEG image.");
  // A blob of a response can have no type in its data URL, so the type of the file goes in
  const data = await readAsDataUrl(file);
  const src = `data:${file.type};base64,${data.slice(data.indexOf(",") + 1)}`;
  const size = imageSize(src) ?? (await measureSvg(src));
  return { src, ...size };
}

// The longer side of a PNG or JPEG picture that a preset keeps. A larger picture would fill the
// storage of the browser, and an image seldom shows it larger.
export const MAX_PICTURE_SIDE = 2_048;

/**
 * A PNG or JPEG data URL with its longer side at most MAX_PICTURE_SIDE, scaled down with its
 * aspect ratio. An SVG, a URL and a smaller picture stay as they are.
 */
export async function fitPicture(src: string): Promise<string> {
  const type = /^data:(image\/png|image\/jpeg);base64,/.exec(src)?.[1];
  const size = type ? imageSize(src) : undefined;
  if (!type || !size || Math.max(size.width, size.height) <= MAX_PICTURE_SIDE) return src;
  const scale = MAX_PICTURE_SIDE / Math.max(size.width, size.height);
  const image = new Image();
  image.src = src;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(size.width * scale);
  canvas.height = Math.round(size.height * scale);
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL(type, 0.9);
}

/** The first image file of a list of files, such as a drop or a paste */
export function firstImageFile(files: FileList | Array<File> | undefined): File | undefined {
  return [...(files ?? [])].find((file) => file.type.startsWith("image/"));
}
