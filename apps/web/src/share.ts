import { DEFAULT_THEME, type SpecInput } from "@tin.so/core";

// A name without spaces and with an extension, such as main.py, so that the editor finds the language from it
const FILE_NAME = /^[^\s/\\]+\.[A-Za-z0-9]+$/;

/** One window with the code, and the file name as the pane title when it is one */
function codeSpec(code: string, title: string | undefined): SpecInput {
  const pane = title && FILE_NAME.test(title) ? { title, code } : { code };
  return { theme: DEFAULT_THEME, layers: [{ type: "window", panes: [pane] }] };
}

/**
 * Reads the code that another app shared with the installed web app. The share target of the
 * manifest opens the page with the shared text and title in the query.
 */
export function readSharedSpec(url: string): SpecInput | undefined {
  const params = new URL(url).searchParams;
  const code = params.get("text");
  if (!code) return undefined;
  return codeSpec(code, params.get("title")?.trim());
}

type LaunchQueue = {
  setConsumer: (
    consumer: (params: { files?: Array<{ getFile: () => Promise<File> }> }) => void,
  ) => void;
};

/**
 * Opens a code file that the system gives to the installed web app, such as with "Open With" in
 * the Finder. The file handlers of the manifest name the file types.
 */
export function receiveLaunchedFiles(open: (spec: SpecInput) => void): void {
  const queue = (window as { launchQueue?: LaunchQueue }).launchQueue;
  queue?.setConsumer((params) => {
    const handle = params.files?.[0];
    if (!handle) return;
    void handle
      .getFile()
      .then(async (file) => open(codeSpec(await file.text(), file.name)))
      .catch(() => {});
  });
}
