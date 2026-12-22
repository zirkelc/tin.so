import {
  createLink,
  METADATA_BY_DEFAULT,
  migrateSpec,
  readImageSpec,
  type Scene,
  SpecError,
  type SpecInput,
} from "@tin.so/core";
import { type ComponentType, useCallback, useEffect, useRef, useState } from "react";
import { AboutDialog, isCodeField, isTyping } from "./about.tsx";
import { installApi, markApiReady } from "./api.ts";
import { SpecHistory } from "./history.ts";
import { JsonEditor, Settings, WindowEditor } from "./editors.tsx";
import {
  BackIcon,
  CheckIcon,
  ChevronIcon,
  CopyIcon,
  DownloadIcon,
  FormatIcon,
  GitHubIcon,
  LinkIcon,
  QuestionIcon,
  WarningIcon,
  XIcon,
} from "./icons.tsx";
import { Dropdown } from "./menu.tsx";
import { HelpTerm } from "./controls.tsx";
import { firstImageFile } from "./image-file.ts";
import { onImageUrlError } from "./image-url.ts";
import { type HoveredPopover, Preview, type PreviewCommands, type Selection } from "./Preview.tsx";
import {
  type ImageFormat,
  preloadPngRenderer,
  type Rendered,
  renderImage,
  renderPreview,
} from "./renderer.ts";
import {
  alignScene,
  canFitWindow,
  fitWindowToCode,
  followWindowSizes,
  isOwnStep,
  isPositioned,
  layersOf,
  type SpecUpdate,
  updateWindow,
  windowsOf,
  withoutMissingParts,
} from "./spec-edits.ts";
import { withDefaultPreset, withPresetPictures } from "./presets.ts";
import { PresetMenu } from "./preset-menu.tsx";
import { DEFAULT_SPEC, readSpecFromUrl, writeSpecToUrl } from "./state.ts";
import { readSharedSpec, receiveLaunchedFiles } from "./share.ts";
import { LayerList } from "./layer-list.tsx";
import { LayerSettings } from "./layer-settings.tsx";

const SCALES = [1, 2, 4];
// How long a toast shows, and the message about an invalid link, in ms
const TOAST_TIME = 2_000;
const LINK_ERROR_TIME = 6_000;

type ToastKind = "copy" | "save" | "link" | "done" | "error";
type Toast = { message: string; kind: ToastKind; id: number };
// An export that runs, or its result
type ExportStatus =
  | { busy: true; message: string; hint: string; id: number }
  | (Toast & { busy?: false });

/** Why an export can take some time. The card shows it only when the export is not done soon. */
function exportHint(spec: SpecInput, format: ImageFormat, scale: number): string {
  const blur = spec.background?.color === "ambient-blur";
  const large = format === "png" && scale >= 4;
  if (blur && large) return "The blurred background takes longer to render at 4x.";
  if (blur) return "The blurred background takes longer to render.";
  if (large) return "A 4x image takes longer to render.";
  return "A large image takes longer to render.";
}

const TOAST_ICONS: Record<ToastKind, ComponentType> = {
  copy: CopyIcon,
  save: DownloadIcon,
  link: LinkIcon,
  done: CheckIcon,
  error: WarningIcon,
};

type ExportAction = "png" | "svg" | "copy";

const EXPORT_ACTIONS: Array<{ action: ExportAction; label: string }> = [
  { action: "copy", label: "Copy image" },
  { action: "png", label: "Save PNG" },
  { action: "svg", label: "Save SVG" },
];

const EXPORT_KEY = "code-image:export";

type ExportChoice = { action: ExportAction; scale: number; metadata: boolean };

// The last export options of this browser. The storage can be missing or blocked.
function readExportChoice(): ExportChoice {
  const fallback = { action: "png" as ExportAction, scale: 2, metadata: METADATA_BY_DEFAULT };
  try {
    const stored = JSON.parse(localStorage.getItem(EXPORT_KEY) ?? "{}") as Record<string, unknown>;
    return {
      action:
        EXPORT_ACTIONS.find(({ action }) => action === stored.action)?.action ?? fallback.action,
      scale: SCALES.find((scale) => scale === stored.scale) ?? fallback.scale,
      metadata: typeof stored.metadata === "boolean" ? stored.metadata : fallback.metadata,
    };
  } catch {
    return fallback;
  }
}

function writeExportChoice(choice: ExportChoice) {
  try {
    localStorage.setItem(EXPORT_KEY, JSON.stringify(choice));
  } catch {}
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  // Some browsers start the download after the click returns, so the URL must stay valid a moment
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

/**
 * A spec of an older version in the latest version, so that the undo history and the editors get
 * the latest version. An invalid spec stays as it is, so that the image shows its issues.
 */
function latestVersion(spec: SpecInput): SpecInput {
  try {
    return migrateSpec(spec);
  } catch {
    return spec;
  }
}
export function App() {
  const [spec, setSpec] = useState<SpecInput>();
  const [rendered, setRendered] = useState<Rendered>();
  const [issues, setIssues] = useState<Array<string>>([]);
  const [json, setJson] = useState(false);
  const [selected, setSelected] = useState<Selection | undefined>({ windows: [0] });
  const [exportChoice, setExportChoice] = useState(readExportChoice);
  const { action: lastAction, scale, metadata } = exportChoice;
  const [toast, setToast] = useState<Toast>();
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // A new toast replaces the one that shows, and gets its full time
  const flash = useCallback((message: string, kind: ToastKind = "done", time = TOAST_TIME) => {
    clearTimeout(toastTimer.current);
    setToast((current) => ({ message, kind, id: (current?.id ?? 0) + 1 }));
    toastTimer.current = setTimeout(() => setToast(undefined), time);
  }, []);
  // The export shows its progress and its result over the image, not in a toast
  const [exportStatus, setExportStatus] = useState<ExportStatus>();
  const exportTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const startExport = useCallback((message: string, hint: string) => {
    clearTimeout(exportTimer.current);
    setExportStatus((current) => ({ busy: true, message, hint, id: (current?.id ?? 0) + 1 }));
  }, []);
  const endExport = useCallback((message: string, kind: ToastKind) => {
    clearTimeout(exportTimer.current);
    setExportStatus((current) => ({ message, kind, id: (current?.id ?? 0) + 1 }));
    exportTimer.current = setTimeout(() => setExportStatus(undefined), TOAST_TIME);
  }, []);
  // The window that the pointer is on in the list of windows
  const [hovered, setHovered] = useState<number>();
  // The popover that the pointer is on in the list of popovers
  const [hoveredPopover, setHoveredPopover] = useState<HoveredPopover>();
  const [about, setAbout] = useState(false);
  const specRef = useRef<SpecInput>(DEFAULT_SPEC);
  const canvas = useRef<PreviewCommands>(null);
  const renderId = useRef(0);
  // The last rendered spec and its scene
  const sceneRef = useRef<{ spec: SpecInput; scene: Scene }>(undefined);

  /**
   * Shows a spec. With follow, the image of the free layout follows the window sizes of the last
   * image, as for an edit. A new image, from a link or the page API, keeps its own size, and a spec
   * that the image grew for renders without a second growth.
   */
  const showSpec = useCallback(
    async (input: SpecInput, { follow = false }: { follow?: boolean } = {}): Promise<void> => {
      // A spec from a link or from the page API can have any shape and an older version, and the
      // editors need a valid spec of the latest version
      let next: SpecInput;
      try {
        next = migrateSpec(input);
      } catch (error) {
        if (error instanceof SpecError) setIssues(error.issues);
        throw error;
      }
      specRef.current = next;
      setSpec(next);
      const id = ++renderId.current;
      try {
        const result = await renderPreview(withoutMissingParts(next));
        if (id !== renderId.current) return;
        // In the free layout, the image grows and shrinks with a window near its edge, but not for a moved window
        const before = sceneRef.current;
        if (before && follow && isPositioned(next)) {
          const aligned = alignScene(before.scene, before.spec, next);
          const larger = followWindowSizes(next, aligned, result.scene);
          if (larger !== next) return await showSpec(larger);
        }
        sceneRef.current = { spec: next, scene: result.scene };
        setRendered(result);
        setIssues([]);
        markApiReady();
        await writeSpecToUrl(next);
      } catch (error) {
        if (id !== renderId.current) return;
        setIssues(error instanceof SpecError ? error.issues : [(error as Error).message]);
        throw error;
      }
    },
    [],
  );

  // The undo history of the spec, and whether its buttons can go back and forward
  const historyRef = useRef(new SpecHistory(DEFAULT_SPEC));
  const [steps, setSteps] = useState({ canUndo: false, canRedo: false });
  const syncSteps = useCallback(() => {
    const { canUndo, canRedo } = historyRef.current;
    setSteps((current) =>
      current.canUndo === canUndo && current.canRedo === canRedo ? current : { canUndo, canRedo },
    );
  }, []);

  // A new image counts as opened, so that the preview fits it into the window once. It starts a
  // new undo history.
  const [opened, setOpened] = useState(0);
  const openSpec = useCallback(
    (input: SpecInput) => {
      const next = latestVersion(input);
      setOpened((count) => count + 1);
      historyRef.current.reset(next);
      syncSteps();
      return showSpec(next);
    },
    [showSpec, syncSteps],
  );

  /**
   * A function update applies to the newest spec, also when it runs after an async step. A new image
   * from outside the editor gets follow false, so that it keeps its own size.
   */
  const update = useCallback(
    (change: SpecUpdate, { follow = true }: { follow?: boolean } = {}) => {
      const next = typeof change === "function" ? change(specRef.current) : change;
      historyRef.current.change(next, performance.now(), { ownStep: isOwnStep(change) });
      syncSteps();
      void showSpec(next, { follow }).catch(() => {});
    },
    [showSpec, syncSteps],
  );

  // A preview shows a spec without a step in the undo history
  const preview = useCallback(
    (next: SpecInput) => void showSpec(next, { follow: true }).catch(() => {}),
    [showSpec],
  );

  const undo = useCallback(() => {
    const previous = historyRef.current.undo();
    syncSteps();
    if (previous) void showSpec(previous, { follow: true }).catch(() => {});
  }, [showSpec, syncSteps]);

  const redo = useCallback(() => {
    const next = historyRef.current.redo();
    syncSteps();
    if (next) void showSpec(next, { follow: true }).catch(() => {});
  }, [showSpec, syncSteps]);

  useEffect(() => onImageUrlError((message) => flash(message, "error", LINK_ERROR_TIME)), [flash]);

  // A link holds no image data, so an uploaded image of the link shows a placeholder
  const noteMissingImages = useCallback(() => {
    const missing = layersOf(specRef.current, "image").filter((image) => !image.src).length;
    if (missing === 0) return;
    flash(
      missing === 1
        ? "The link does not hold 1 image. Double-click its placeholder to upload the file again."
        : `The link does not hold ${missing} images. Double-click a placeholder to upload its file again.`,
      "done",
      LINK_ERROR_TIME,
    );
  }, [flash]);

  useEffect(() => {
    installApi({ getSpec: () => specRef.current, setSpec: openSpec });
    // Code that another app shared opens in place of the spec of the link, and the query goes away
    const shared = readSharedSpec(window.location.href);
    let opened: Promise<void>;
    if (shared) {
      window.history.replaceState(null, "", window.location.pathname);
      opened = openSpec(shared).catch(() => {});
    } else {
      // A link with an invalid spec opens the default spec
      // A new image without a link starts with the default preset
      // The pictures of a preset that the link does not hold come from the presets of this browser
      opened = readSpecFromUrl().then(async (fromUrl) =>
        openSpec(
          fromUrl
            ? await withPresetPictures(latestVersion(fromUrl))
            : await withDefaultPreset(DEFAULT_SPEC),
        ).then(noteMissingImages, () => {
          if (!fromUrl) return;
          void openSpec(DEFAULT_SPEC).catch(() => {});
          flash(
            "The link has an invalid spec, so the default image shows",
            "error",
            LINK_ERROR_TIME,
          );
        }),
      );
    }
    // A code file that the system opens with the installed app comes after the first spec, so
    // that the first spec does not replace it. The browser keeps the file until then.
    void opened.then(() =>
      receiveLaunchedFiles((launched) => void openSpec(launched).catch(() => {})),
    );
    const onHashChange = () =>
      void readSpecFromUrl().then(
        (fromUrl) => fromUrl && update(latestVersion(fromUrl), { follow: false }),
      );
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [openSpec, update, flash, noteMissingImages]);

  // The PNG renderer loads when the browser is idle, so that it does not slow down the first preview
  useEffect(() => {
    if (typeof requestIdleCallback === "undefined") {
      const timer = setTimeout(preloadPngRenderer, 2_000);
      return () => clearTimeout(timer);
    }
    const idle = requestIdleCallback(preloadPngRenderer, { timeout: 5_000 });
    return () => cancelIdleCallback(idle);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // A code field takes the undo of the image, because the editor also changes its code, for
      // example with a format or an undo, and the undo of the field does not know these changes
      if (isTyping(event.target) && !isCodeField(event.target)) return;
      if (event.key === "?" && !isTyping(event.target)) setAbout(true);
      // Other text fields keep their own undo. Elsewhere the keys undo and redo changes of the image.
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "z" || (key === "y" && event.ctrlKey)) {
        event.preventDefault();
        if (key === "y" || event.shiftKey) redo();
        else undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo]);

  // Opens the spec of an image that tin.so made
  const openImageSpec = useCallback(
    async (fromImage: unknown, name: string) =>
      openSpec(await withPresetPictures(latestVersion(fromImage as SpecInput))).then(
        () => {
          setSelected({ windows: [0] });
          flash(`Opened ${name}`);
          noteMissingImages();
        },
        () => flash(`${name} has an invalid spec`, "error"),
      ),
    [openSpec, flash, noteMissingImages],
  );

  useEffect(() => {
    const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes("Files") ?? false;
    const onDragOver = (event: DragEvent) => {
      if (hasFiles(event)) event.preventDefault();
    };
    // An image that tin.so made opens its spec, and another image becomes an image layer
    const onDrop = (event: DragEvent) => {
      const file = event.dataTransfer?.files[0];
      if (!file) return;
      event.preventDefault();
      void readImageSpec(file).then((fromImage) => {
        if (fromImage) return void openImageSpec(fromImage, file.name);
        if (firstImageFile([file])) return canvas.current?.addImageFile(file);
        flash(`${file.name} is not an image`, "error");
      });
    };
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("drop", onDrop);
    };
  }, [openImageSpec, flash]);

  const exportImage = async (format: ImageFormat) => {
    const spec = withoutMissingParts(specRef.current);
    const name = windowsOf(specRef.current)[0]?.panes[0]?.title?.replace(/\.[^.]+$/, "") ?? "code";
    startExport(`Exporting ${format.toUpperCase()}`, exportHint(spec, format, scale));
    try {
      const { blob } = await renderImage(spec, format, scale, metadata);
      download(blob, `${name}.${format}`);
      endExport(`Saved ${name}.${format}`, "save");
    } catch {
      endExport("Could not export the image", "error");
    }
  };

  const copyImage = async () => {
    const source = withoutMissingParts(specRef.current);
    // Safari needs the clipboard item to start in the click handler, so the blob is a promise
    const blob = renderImage(source, "png", scale, metadata).then((result) => result.blob);
    startExport("Copying PNG", exportHint(source, "png", scale));
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      endExport("PNG copied to clipboard", "copy");
    } catch {
      endExport("Could not copy the image", "error");
    }
  };

  const changeExport = (change: Partial<typeof exportChoice>) => {
    const next = { ...exportChoice, ...change };
    setExportChoice(next);
    writeExportChoice(next);
  };

  const runExport = (action: ExportAction) => {
    changeExport({ action });
    void (action === "copy" ? copyImage() : exportImage(action));
  };

  const copyLink = async () => {
    const base = `${window.location.origin}${window.location.pathname}`;
    try {
      await navigator.clipboard.writeText(
        await createLink(withoutMissingParts(specRef.current), base),
      );
      flash("Link copied to clipboard", "link");
    } catch {
      flash("Could not copy the link", "error");
    }
  };

  if (!spec) return <div className="loading">Loading…</div>;

  // A selection of a removed window or popover ends
  const layerCount = (kind: "text" | "image") => layersOf(spec, kind).length;
  const windows = windowsOf(spec);
  const selection =
    selected &&
    selected.windows.every((index) => index < windows.length) &&
    (selected.layers ?? []).every((layer) => layer.index < layerCount(layer.kind))
      ? selected
      : undefined;
  const selectedIndex =
    selection?.windows.length === 1 && !selection.layers?.length ? selection.windows[0] : undefined;
  const selectedWindow = selectedIndex === undefined ? undefined : windows[selectedIndex];

  return (
    <div className="app">
      <aside className="sidebar">
        <header className="sidebar-header">
          {json ? (
            <button
              type="button"
              className="tool"
              aria-label="Back to the editor"
              title="Back to the editor"
              onClick={() => setJson(false)}
            >
              <BackIcon />
            </button>
          ) : null}
          <h1>
            {json ? (
              "JSON"
            ) : (
              <span className="brand">
                <img className="logo" src="/logo.svg" alt="" />
                <span className="brand-name">tin.so</span>
              </span>
            )}
          </h1>
          {!json && (
            <button
              type="button"
              className="tool"
              aria-label="Show the spec as JSON"
              title="JSON"
              onClick={() => setJson(true)}
            >
              <FormatIcon />
            </button>
          )}
        </header>
        <div className="sidebar-body">
          {json ? (
            <JsonEditor spec={spec} onChange={update} />
          ) : (
            <>
              <Settings
                spec={spec}
                scene={rendered?.scene}
                onChange={update}
                onPreview={preview}
                onError={(message) => flash(message, "error", LINK_ERROR_TIME)}
              />
              <LayerList
                spec={spec}
                scene={rendered?.scene}
                selection={selection}
                open={selection?.added ? undefined : selectedIndex}
                onSelect={setSelected}
                onHover={setHovered}
                onHoverPopover={setHoveredPopover}
                onChange={update}
                layerSettings={
                  rendered &&
                  selection?.layers?.length === 1 &&
                  selection.windows.length === 0 && (
                    <LayerSettings
                      key={`${selection.layers[0]!.kind}-${selection.layers[0]!.index}`}
                      scene={rendered.scene}
                      layer={selection.layers[0]!}
                      text={
                        selection.layers[0]!.kind === "text"
                          ? layersOf(spec, "text")[selection.layers[0]!.index]
                          : undefined
                      }
                      image={
                        selection.layers[0]!.kind === "image"
                          ? layersOf(spec, "image")[selection.layers[0]!.index]
                          : undefined
                      }
                      onChange={update}
                      onError={(message) => flash(message, "error", LINK_ERROR_TIME)}
                    />
                  )
                }
                onAdd={(kind) => canvas.current?.add(kind)}
              >
                {selectedIndex !== undefined && !selection?.added && selectedWindow && (
                  <WindowEditor
                    key={selectedIndex}
                    window={selectedWindow}
                    lineNumbers={spec.lineNumbers ?? false}
                    frameless={rendered?.scene.theme.frameless ?? false}
                    warnings={(rendered?.scene.warnings ?? []).filter((warning) =>
                      warning.path.startsWith(`layers.${spec.layers.indexOf(selectedWindow)}.`),
                    )}
                    onChange={(window) =>
                      update((current) => updateWindow(current, selectedIndex, () => window))
                    }
                    fit={(() => {
                      const box = rendered?.scene.windows[selectedIndex];
                      if (!box || !canFitWindow(spec, box, selectedIndex)) return undefined;
                      return () =>
                        update((current) => fitWindowToCode(current, box, selectedIndex));
                    })()}
                  />
                )}
              </LayerList>
              <p className="sidebar-hint">
                Type in the image. Select code for colors and styles. Right-click code for
                highlights and popovers.
                <span className="sidebar-links">
                  <a href="/languages/">Languages</a>
                  <a href="/themes/">Themes</a>
                </span>
              </p>
            </>
          )}
        </div>
      </aside>
      <main className="stage">
        <ToastMessage toast={toast} />
        <ExportOverlay status={exportStatus} />
        <div className="toolbar">
          <a
            className="tool bordered"
            href="https://x.com/zirkelc"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="@zirkelc on X"
            title="@zirkelc on X"
          >
            <XIcon />
          </a>
          <a
            className="tool bordered"
            href={import.meta.env.VITE_GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Source code on GitHub"
            title="Source code on GitHub"
          >
            <GitHubIcon />
          </a>
          <button
            type="button"
            className="tool bordered"
            aria-label="About and shortcuts"
            title="About and shortcuts"
            onClick={() => setAbout(true)}
          >
            <QuestionIcon />
          </button>
          <AboutDialog open={about} onClose={() => setAbout(false)} />
          <PresetMenu
            spec={spec}
            onChange={update}
            onError={(message) => flash(message, "error", LINK_ERROR_TIME)}
          />
          <button type="button" className="secondary" onClick={() => void copyLink()}>
            <LinkIcon />
            Copy link
          </button>
          <div className="split-button">
            <button type="button" onClick={() => runExport(lastAction)}>
              {EXPORT_ACTIONS.find(({ action }) => action === lastAction)?.label}
            </button>
            <Dropdown label="More export options" trigger={<ChevronIcon />}>
              {(close) => (
                <div className="export-menu">
                  {EXPORT_ACTIONS.map(({ action, label }) => (
                    <button
                      key={action}
                      type="button"
                      role="menuitemradio"
                      aria-checked={action === lastAction}
                      className="menu-item"
                      onClick={() => {
                        close();
                        runExport(action);
                      }}
                    >
                      <span className="menu-check">{action === lastAction ? "✓" : ""}</span>
                      {label}
                    </button>
                  ))}
                  <div className="menu-separator" role="separator" />
                  <div className="export-scale">
                    <span>
                      <HelpTerm help="How many pixels the saved image has for each pixel of the image. 2x is sharp on Retina screens.">
                        Scale
                      </HelpTerm>
                    </span>
                    <div className="segmented" role="radiogroup" aria-label="Scale">
                      {SCALES.map((value) => (
                        <button
                          key={value}
                          type="button"
                          role="radio"
                          aria-checked={value === scale}
                          onClick={() => changeExport({ scale: value })}
                        >
                          {value}x
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={metadata}
                    className="menu-item"
                    title="Writes the code and the settings into the image file. Drop the file here to edit it again."
                    onClick={() => changeExport({ metadata: !metadata })}
                  >
                    <span className="menu-check">{metadata ? "✓" : ""}</span>
                    Embed the spec
                  </button>
                </div>
              )}
            </Dropdown>
          </div>
        </div>
        {issues.length > 0 && (
          <ul className="issues">
            {issues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        )}
        <Preview
          rendered={rendered}
          spec={spec}
          opened={opened}
          stale={issues.length > 0}
          selected={selection}
          onSelect={setSelected}
          onChange={update}
          hovered={hovered}
          hoveredPopover={hoveredPopover}
          onError={(message) => flash(message, "error", LINK_ERROR_TIME)}
          onOpenImageSpec={(fromImage, name) => void openImageSpec(fromImage, name)}
          canUndo={steps.canUndo}
          canRedo={steps.canRedo}
          onUndo={undo}
          onRedo={redo}
          commands={canvas}
        />
      </main>
    </div>
  );
}

/**
 * A backdrop over the image while an export runs, with a bar that moves until the file is ready,
 * and then the result. The export has no measure of its progress, so the bar shows only activity.
 */
function ExportOverlay(props: { status: ExportStatus | undefined }) {
  const { status } = props;
  const Icon = status && !status.busy && TOAST_ICONS[status.kind];
  return (
    <div
      className="export-overlay"
      role="status"
      aria-label="Export"
      data-open={status ? "" : undefined}
      data-busy={status?.busy ? "" : undefined}
      data-kind={status && !status.busy ? status.kind : undefined}
    >
      {status && (
        <div className="export-card" key={status.id}>
          <div className="export-message">
            {Icon && <Icon />}
            {status.busy ? `${status.message}…` : status.message}
          </div>
          {status.busy && (
            <>
              <div className="export-bar" role="progressbar" aria-label={status.message}>
                <span />
              </div>
              <p className="export-hint">{status.hint}</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// The live region stays on the page, so a screen reader reads each new message
function ToastMessage(props: { toast: Toast | undefined }) {
  const { toast } = props;
  const Icon = toast && TOAST_ICONS[toast.kind];
  return (
    <div className="toast-region" role="status" aria-label="Notification" data-kind={toast?.kind}>
      {toast && Icon && (
        <div className="toast" key={toast.id}>
          <Icon />
          {toast.message}
        </div>
      )}
    </div>
  );
}
