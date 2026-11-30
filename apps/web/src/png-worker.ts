/**
 * Renders PNG files outside the main thread, so that the page stays responsive during a long
 * render. It uses resvg with the same options as the PNG renderer of the core package, and imports
 * only resvg, so that the worker file stays small. The page adds the metadata.
 */
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import wasmUrl from "@resvg/resvg-wasm/index_bg.wasm?url";

export type PngRequest = { id: number; svg: string; fonts: Array<Uint8Array>; scale: number };

// Loads resvg before the first export, so that the export does not wait for it
export type PreloadRequest = { preload: true };

export type PngResponse = { id: number; png: Uint8Array } | { id: number; error: string };

let ready: Promise<void> | undefined;

function loadResvg(): Promise<void> {
  ready ??= initWasm(fetch(wasmUrl)).catch((error: unknown) => {
    ready = undefined;
    throw error;
  });
  return ready;
}

self.addEventListener("message", async (event: MessageEvent<PngRequest | PreloadRequest>) => {
  // A failed preload loads again with the first export
  if ("preload" in event.data) return void loadResvg().catch(() => {});
  const { id, svg, fonts, scale } = event.data;
  try {
    await loadResvg();
    const resvg = new Resvg(svg, {
      fitTo: { mode: "zoom", value: scale },
      font: { fontBuffers: fonts },
    });
    let png: Uint8Array;
    try {
      const image = resvg.render();
      png = image.asPng();
      image.free();
    } finally {
      resvg.free();
    }
    self.postMessage({ id, png } satisfies PngResponse, { transfer: [png.buffer] });
  } catch (error) {
    self.postMessage({ id, error: String(error) } satisfies PngResponse);
  }
});
