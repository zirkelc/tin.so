import { applyPreset, checkPreset, type Preset, PRESET_MARK, type SpecInput } from "@tin.so/core";
import { fitPicture } from "./image-file.ts";

/** A preset of this browser with its name */
export type StoredPreset = { name: string; preset: Preset };

// The presets are in IndexedDB, because their pictures are often larger than localStorage allows
const DATABASE = "tin";
const STORE = "presets";
// The name of the default preset is small, so it is in localStorage
const DEFAULT_KEY = "tin:default-preset";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "name" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Runs one request on the store. The connection closes after it, so that nothing blocks a delete. */
async function run<RESULT>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<RESULT>,
): Promise<RESULT> {
  const database = await open();
  try {
    return await new Promise<RESULT>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

/**
 * The presets of this browser, by name, in the latest spec version. A preset that is not valid
 * anymore is left out.
 */
export async function listPresets(): Promise<Array<StoredPreset>> {
  const stored = await run(
    "readonly",
    (store) => store.getAll() as IDBRequest<Array<StoredPreset>>,
  );
  return stored
    .flatMap(({ name, preset }) => {
      try {
        return [{ name, preset: checkPreset(preset) }];
      } catch {
        return [];
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The preset with each large picture scaled down, so that the storage keeps it */
async function withFittedPictures(preset: Preset): Promise<Preset> {
  const fitted = { ...preset };
  if (fitted.background?.image !== undefined)
    fitted.background = { ...fitted.background, image: await fitPicture(fitted.background.image) };
  if (fitted.layers)
    fitted.layers = await Promise.all(
      fitted.layers.map(async (layer) =>
        layer.type === "image" && layer.src !== undefined
          ? { ...layer, src: await fitPicture(layer.src) }
          : layer,
      ),
    );
  return fitted;
}

/** Saves a preset. A preset with the same name is replaced. A large picture is scaled down. */
export async function savePreset(stored: StoredPreset): Promise<void> {
  const preset = await withFittedPictures(stored.preset);
  await run("readwrite", (store) => store.put({ ...stored, preset }));
}

export async function deletePreset(name: string): Promise<void> {
  await run("readwrite", (store) => store.delete(name));
  if (defaultPresetName() === name) setDefaultPresetName(undefined);
}

// The storage can be missing or blocked
export function defaultPresetName(): string | undefined {
  try {
    return localStorage.getItem(DEFAULT_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

export function setDefaultPresetName(name: string | undefined): void {
  try {
    if (name === undefined) localStorage.removeItem(DEFAULT_KEY);
    else localStorage.setItem(DEFAULT_KEY, name);
  } catch {}
}

/** A new image with the default preset, or the image as it is without one */
export async function withDefaultPreset(spec: SpecInput): Promise<SpecInput> {
  const name = defaultPresetName();
  if (name === undefined) return spec;
  try {
    const stored = (await listPresets()).find((preset) => preset.name === name);
    return stored ? applyPreset({ spec, preset: stored.preset, name }) : spec;
  } catch {
    return spec;
  }
}

/**
 * The spec with the pictures that a link does not hold, from the presets of this browser that
 * added them: the background picture, and the images of a preset, which match the images of the
 * stored preset by order.
 */
export async function withPresetPictures(spec: SpecInput): Promise<SpecInput> {
  const presetOf = (item: object | undefined) =>
    (item as Record<string, unknown> | undefined)?.[PRESET_MARK] as string | undefined;
  // An invalid spec can have no layers, and it opens as it is to show its issues
  const missingLayer =
    Array.isArray(spec.layers) &&
    spec.layers.some(
      (layer) => layer.type === "image" && layer.src === undefined && presetOf(layer) !== undefined,
    );
  const background = spec.background;
  const backgroundPreset =
    background?.image === undefined ? presetOf(background ?? undefined) : undefined;
  if (!missingLayer && backgroundPreset === undefined) return spec;
  let presets: Array<StoredPreset>;
  try {
    presets = await listPresets();
  } catch {
    return spec;
  }
  const counts = new Map<string, number>();
  const layers = (Array.isArray(spec.layers) ? spec.layers : []).map((layer) => {
    const name = presetOf(layer);
    if (layer.type !== "image" || name === undefined) return layer;
    const index = counts.get(name) ?? 0;
    counts.set(name, index + 1);
    if (layer.src !== undefined) return layer;
    const images = presets
      .find((stored) => stored.name === name)
      ?.preset.layers?.filter((item) => item.type === "image");
    const src = images?.[index]?.src;
    return src === undefined ? layer : { ...layer, src };
  });
  const image =
    backgroundPreset === undefined
      ? undefined
      : presets.find((stored) => stored.name === backgroundPreset)?.preset.background?.image;
  return {
    ...spec,
    ...(image !== undefined && { background: { ...background, image } }),
    ...(Array.isArray(spec.layers) && { layers }),
  };
}
