import { loadImageUrls } from "@tin.so/core";
import { cached } from "./cache.ts";
import { ImageFileError, readImageFile } from "./image-file.ts";

// The data URL of each image URL, or undefined for a URL that did not load. A URL loads once, so
// that each change of the spec does not load it again and does not show its warning again.
const loads = new Map<string, Promise<string | undefined>>();

/** The message for an image URL that did not load */
function loadError(url: string, error: unknown): string {
  const host = new URL(url).host;
  if (error instanceof ImageFileError) return `The image from ${host}: ${error.message}`;
  if (error instanceof Response)
    return `Could not load the image from ${host} (HTTP ${error.status}).`;
  // The browser gives no reason for a refused load (CORS) or a network error
  return `Could not load the image from ${host}. Download the image, then upload the file.`;
}

async function fetchImage(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw response;
  const type = (response.headers.get("content-type") ?? "").split(";")[0]!.trim();
  const blob = new Blob([await response.arrayBuffer()], { type });
  return (await readImageFile(blob)).src;
}

let onError: (message: string) => void = () => {};

/** Sets the function that shows the message of an image URL that does not load */
export function onImageUrlError(handler: (message: string) => void): void {
  onError = handler;
}

/**
 * Loads an image from the web as a data URL, so that the renderer can draw it. The browser loads
 * it only when its server allows other sites to load it (CORS). Gives undefined, and the message
 * to the error handler one time, for an image that does not load.
 */
function loadImageUrl(url: string): Promise<string | undefined> {
  return cached(loads, url, async () => {
    try {
      return await fetchImage(url);
    } catch (error) {
      onError(loadError(url, error));
      return undefined;
    }
  });
}

/** The spec with the data of its images from URLs. An image that does not load keeps its URL. */
export function withLoadedImages<SPEC>(spec: SPEC): Promise<SPEC> {
  return loadImageUrls(spec, loadImageUrl) as Promise<SPEC>;
}

/** Loads the URL again at its next use, for example when the user enters it again */
export function forgetImageUrl(url: string): void {
  loads.delete(url);
}
