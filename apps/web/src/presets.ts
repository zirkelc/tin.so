import { applyPreset, checkPreset, type Preset, type SpecInput } from "@tin.so/core";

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

/** The presets of this browser, by name. A preset that is not valid anymore is left out. */
export async function listPresets(): Promise<Array<StoredPreset>> {
  const stored = await run(
    "readonly",
    (store) => store.getAll() as IDBRequest<Array<StoredPreset>>,
  );
  return stored
    .filter(({ preset }) => {
      try {
        checkPreset(preset);
        return true;
      } catch {
        return false;
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Saves a preset. A preset with the same name is replaced. */
export async function savePreset(stored: StoredPreset): Promise<void> {
  await run("readwrite", (store) => store.put(stored));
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
