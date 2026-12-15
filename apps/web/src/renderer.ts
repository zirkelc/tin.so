import {
  addPngMetadata,
  createImageMetadata,
  type Font,
  initPng,
  layout,
  loadSceneFonts,
  type Scene,
  svgToPng,
  toSvg,
  sceneFonts,
} from "@tin.so/core";
import wasmUrl from "@resvg/resvg-wasm/index_bg.wasm?url";
import { cached } from "./cache.ts";
import { withLoadedImages } from "./image-url.ts";
import type { PngRequest, PngResponse, PreloadRequest } from "./png-worker.ts";

export type ImageFormat = "png" | "svg";

export type Rendered = { scene: Scene; svg: string };

// The bundled fonts of the core package, served as static assets
const FONT_URLS = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>("../../../packages/core/fonts/**/*.ttf", {
      query: "?url",
      import: "default",
      eager: true,
    }),
  ).map(([path, url]) => [path.slice(path.indexOf("/fonts/") + "/fonts/".length), url]),
);

const fontBytes = new Map<string, Promise<Uint8Array>>();
const registeredFaces = new Map<string, Promise<void>>();

// A missing file can come back as the HTML page of the app, so the type of the response must be a font
async function fetchFont(url: string): Promise<Uint8Array> {
  const response = await fetch(url);
  const type = response.headers.get("content-type") ?? "";
  if (!response.ok || type.includes("text/html")) {
    throw new Error(`Could not load the font ${url}: ${response.status} ${type}`);
  }
  return new Uint8Array(await response.arrayBuffer());
}

function loadFont(file: string): Promise<Uint8Array> {
  const url = FONT_URLS[file];
  if (!url) return Promise.reject(new Error(`Missing font file ${file}`));
  return cached(fontBytes, file, () => fetchFont(url));
}

/** Registers the faces of a font under the family name that the SVG uses for browsers */
async function registerFont(font: Font): Promise<void> {
  await Promise.all(
    font.faces.map((face) =>
      cached(registeredFaces, face.file, async () => {
        const fontFace = new FontFace(
          `ci-${font.id}`,
          (await loadFont(face.file)) as BufferSource,
          {
            weight: String(face.weight),
            style: face.italic ? "italic" : "normal",
          },
        );
        document.fonts.add(await fontFace.load());
      }),
    ),
  );
}

/** Loads the regular face of each font, so that a list can show the font names in their fonts */
export function registerRegularFaces(fonts: Array<Font>): Promise<void> {
  return Promise.all(
    fonts.map((font) =>
      registerFont({
        ...font,
        faces: font.faces
          .filter((face) => !face.italic)
          .sort((a, b) => Math.abs(a.weight - 400) - Math.abs(b.weight - 400))
          .slice(0, 1),
      }),
    ),
  ).then(() => {});
}

// The editor shows a new empty line at the end at once, and the image file is the same as the preview
const LAYOUT_OPTIONS = { keepTrailingLines: true };

/** Lays out a spec and writes the preview SVG, after the fonts that it uses are loaded */
export async function renderPreview(spec: unknown): Promise<Rendered> {
  const scene = await layout(await withLoadedImages(spec), LAYOUT_OPTIONS);
  await Promise.all(sceneFonts(scene).map(registerFont));
  return { scene, svg: toSvg(scene) };
}

/** Renders the image file. PNG uses resvg, so it is the same image that the CLI makes. */
export async function renderImage(
  spec: unknown,
  format: ImageFormat,
  scale: number,
  embedSpec: boolean,
): Promise<{ blob: Blob; width: number; height: number }> {
  // The image draws the loaded images, and its metadata keeps their URLs
  const scene = await layout(await withLoadedImages(spec), LAYOUT_OPTIONS);
  const fonts = await loadSceneFonts(scene, loadFont);
  // The link in the metadata opens this editor, at the address it runs on
  const metadata =
    embedSpec &&
    (await createImageMetadata(spec, `${window.location.origin}${window.location.pathname}`));

  if (format === "svg") {
    const svg = toSvg(scene, { embedFonts: fonts, metadata });
    return {
      blob: new Blob([svg], { type: "image/svg+xml" }),
      width: scene.width,
      height: scene.height,
    };
  }

  const raster = await rasterize({ svg: toSvg(scene), fonts: [...fonts.values()], scale });
  const png = metadata ? await addPngMetadata(raster, metadata) : raster;
  return {
    blob: new Blob([png as BlobPart], { type: "image/png" }),
    width: scene.width * scale,
    height: scene.height * scale,
  };
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

let worker: Worker | undefined;
let nextRequest = 0;
const pending = new Map<
  number,
  { resolve: (png: Uint8Array) => void; reject: (error: Error) => void }
>();

function pngWorker(): Worker {
  if (worker) return worker;
  const created = new Worker(new URL("./png-worker.ts", import.meta.url), { type: "module" });
  created.addEventListener("message", (event: MessageEvent<PngResponse>) => {
    const request = pending.get(event.data.id);
    pending.delete(event.data.id);
    if (!request) return;
    if ("png" in event.data) request.resolve(event.data.png);
    else request.reject(new Error(event.data.error));
  });
  // A worker that does not load fails all its requests, and the next request starts a new one
  created.addEventListener("error", () => {
    for (const request of pending.values()) request.reject(new Error("The PNG worker failed"));
    pending.clear();
    created.terminate();
    if (worker === created) worker = undefined;
  });
  worker = created;
  return created;
}

/** Starts the PNG worker and loads resvg in it, so that the first export does not wait for them */
export function preloadPngRenderer(): void {
  if (typeof Worker === "undefined") return;
  try {
    pngWorker().postMessage({ preload: true } satisfies PreloadRequest);
  } catch {
    // The first export starts the worker again, or renders on the main thread
  }
}

/**
 * Rasterizes the SVG in a worker, so that the page can show the progress of a long render. When
 * the browser has no module workers or the worker fails, the main thread renders the PNG.
 */
async function rasterize(request: Omit<PngRequest, "id">): Promise<Uint8Array> {
  if (typeof Worker !== "undefined") {
    try {
      return await new Promise<Uint8Array>((resolve, reject) => {
        const id = nextRequest++;
        pending.set(id, { resolve, reject });
        pngWorker().postMessage({ ...request, id } satisfies PngRequest);
      });
    } catch {
      // The main thread renders it below
    }
  }
  await initPng(() => fetch(wasmUrl));
  return svgToPng(request.svg, request.fonts, { scale: request.scale });
}
