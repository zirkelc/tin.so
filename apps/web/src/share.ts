import { DEFAULT_THEME, type SpecInput } from "@tin.so/core";

// A name without spaces and with an extension, such as main.py, so that the editor finds the language from it
const FILE_NAME = /^[^\s/\\]+\.[A-Za-z0-9]+$/;

/**
 * Reads the code that another app shared with the installed web app. The share target of the
 * manifest opens the page with the shared text and title in the query.
 */
export function readSharedSpec(url: string): SpecInput | undefined {
  const params = new URL(url).searchParams;
  const code = params.get("text");
  if (!code) return undefined;
  const title = params.get("title")?.trim();
  const pane = title && FILE_NAME.test(title) ? { title, code } : { code };
  return { theme: DEFAULT_THEME, layers: [{ type: "window", panes: [pane] }] };
}
