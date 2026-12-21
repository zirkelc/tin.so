import type { Scene, SpecInput } from "@tin.so/core";
import { type ReactNode, useState } from "react";
import { PopoverList, type PopoverRef } from "./editors.tsx";
import { ContextMenu } from "./menu.tsx";
import { ChevronIcon, ImageIcon, PlusIcon, TextIcon } from "./icons.tsx";
import type { Selection } from "./Preview.tsx";
import {
  type AnyLayerRef,
  followRefs,
  layerAt,
  orderLayers,
  type PaneInput,
  type SpecUpdate,
  updatePane,
  windowsOf,
  type WindowInput,
} from "./spec-edits.ts";

/** The name of a window in the list: its title, or the file names of its panes */
export function windowName(window: WindowInput, index: number): string {
  const titles = window.panes.flatMap((pane) => (pane.title ? [pane.title] : []));
  return window.title || titles.join(", ") || `Window ${index + 1}`;
}

function layerName(spec: SpecInput, ref: AnyLayerRef): string {
  const layer = layerAt(spec, ref);
  if (ref.kind === "text") return (layer?.type === "text" && layer.text.split("\n")[0]) || "Text";
  if (ref.kind === "image") return `Image ${ref.index + 1}`;
  return layer?.type === "window" ? windowName(layer, ref.index) : `Window ${ref.index + 1}`;
}

function isSelected(selection: Selection | undefined, ref: AnyLayerRef): boolean {
  if (!selection || selection.popover) return false;
  if (ref.kind === "window") return selection.windows.includes(ref.index);
  return (selection.layers ?? []).some(
    (layer) => layer.kind === ref.kind && layer.index === ref.index,
  );
}

function sameRef(a: AnyLayerRef, b: AnyLayerRef): boolean {
  return a.kind === b.kind && a.index === b.index;
}

/** The selected windows, texts and images of a selection */
function selectedItems(selection: Selection | undefined): Array<AnyLayerRef> {
  if (!selection || selection.popover) return [];
  return [
    ...selection.windows.map((index) => ({ kind: "window" as const, index })),
    ...(selection.layers ?? []),
  ];
}

function toSelection(items: Array<AnyLayerRef>, added: boolean): Selection | undefined {
  if (items.length === 0) return undefined;
  const windows = items.flatMap((item) => (item.kind === "window" ? [item.index] : []));
  const layers = items.flatMap((item) =>
    item.kind === "window" ? [] : [{ kind: item.kind, index: item.index }],
  );
  return { windows, ...(layers.length > 0 && { layers }), ...(added && { added }) };
}

/**
 * All windows, texts and images, with the front layer at the top. A window opens its settings
 * below its row, and the popovers of a window are below it. Drag a row, or use its buttons, to
 * put a layer in front of or behind the others.
 */
export function LayerList(props: {
  spec: SpecInput;
  scene: Scene | undefined;
  selection: Selection | undefined;
  /** The window that shows its settings */
  open: number | undefined;
  onSelect: (selection: Selection | undefined) => void;
  onHover: (window: number | undefined) => void;
  onHoverPopover: (
    popover: { window: number; pane: number; annotation: number } | undefined,
  ) => void;
  onAdd: (kind: "window" | "text" | "image") => void;
  onChange: (update: SpecUpdate) => void;
  /** The settings of the open window */
  children?: ReactNode;
  /** The settings of the open text or image */
  layerSettings?: ReactNode;
}) {
  const { spec, scene, selection, onChange } = props;
  const [dragged, setDragged] = useState<number>();
  const [target, setTarget] = useState<number>();
  // The place of the menu of the add button, below the button
  const [addMenu, setAddMenu] = useState<{ x: number; y: number }>();
  // The rows from the front to the back. Before the first render, the windows in their order.
  const rows: Array<AnyLayerRef> = scene
    ? [...scene.layers].reverse()
    : windowsOf(spec)
        .map((_, index) => ({ kind: "window" as const, index }))
        .reverse();
  const items = selectedItems(selection);
  // A text or an image opens its settings when it is the only selected item
  const openLayer =
    items.length === 1 && items[0]!.kind !== "window" && !selection?.added ? items[0] : undefined;
  const isOpen = (ref: AnyLayerRef) =>
    ref.kind === "window" ? props.open === ref.index : !!openLayer && sameRef(openLayer, ref);
  const reorder = (from: number, to: number) => {
    if (from === to) return;
    const next = [...rows];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved!);
    // The order of the list is also the order of the windows that follow direction and gap. The
    // selection follows its layers to their new indexes.
    const order = [...next].reverse();
    onChange((current) => orderLayers(current, order));
    if (items.length > 0)
      props.onSelect(toSelection(followRefs(spec, orderLayers(spec, order), items), false));
  };
  const select = (ref: AnyLayerRef, additive: boolean) => {
    const member = items.some((item) => sameRef(item, ref));
    if (additive) {
      props.onSelect(
        toSelection(member ? items.filter((item) => !sameRef(item, ref)) : [...items, ref], true),
      );
      return;
    }
    // A click on the open window, text or image closes it
    if (isOpen(ref)) props.onSelect(undefined);
    else props.onSelect(toSelection([ref], false));
  };
  const selectPopover = (windowIndex: number, popover: PopoverRef | undefined) =>
    props.onSelect({ windows: [windowIndex], ...(popover && { popover }) });

  return (
    <section className="section">
      <div className="section-header">
        <h2 className="section-title">Layers</h2>
        {items.length > 1 && <span className="badge">{items.length} selected</span>}
        <button
          type="button"
          className="tool"
          aria-label="Add layer"
          title="Add layer"
          aria-haspopup="menu"
          aria-expanded={!!addMenu}
          onClick={(event) => {
            const box = event.currentTarget.getBoundingClientRect();
            setAddMenu(addMenu ? undefined : { x: box.left, y: box.bottom + 4 });
          }}
        >
          <PlusIcon />
        </button>
        {addMenu && (
          <ContextMenu
            x={addMenu.x}
            y={addMenu.y}
            onClose={() => setAddMenu(undefined)}
            items={[
              { label: "Window", onSelect: () => props.onAdd("window") },
              { label: "Text", onSelect: () => props.onAdd("text") },
              { label: "Image", onSelect: () => props.onAdd("image") },
            ]}
          />
        )}
      </div>
      <ul className="window-list layer-list" onPointerLeave={() => props.onHover(undefined)}>
        {rows.map((ref, row) => {
          const name = layerName(spec, ref);
          const selected = isSelected(selection, ref);
          const over = target === row && dragged !== undefined && dragged !== row;
          const window = ref.kind === "window" ? windowsOf(spec)[ref.index] : undefined;
          return (
            <li
              key={`${ref.kind}-${ref.index}`}
              className={[
                selected && "selected",
                over && (dragged! > row ? "drop-above" : "drop-below"),
              ]
                .filter(Boolean)
                .join(" ")}
              onDragOver={(event) => {
                if (dragged === undefined) return;
                event.preventDefault();
                setTarget(row);
              }}
              onDrop={(event) => {
                event.preventDefault();
                if (dragged !== undefined) reorder(dragged, row);
                setDragged(undefined);
                setTarget(undefined);
              }}
            >
              {/* Only the row line starts a drag, so that a drag in the fields below selects their text */}
              <div
                className="layer-row-line"
                draggable
                onDragStart={(event) => {
                  setDragged(row);
                  event.dataTransfer.effectAllowed = "move";
                }}
                onDragEnd={() => {
                  setDragged(undefined);
                  setTarget(undefined);
                }}
              >
                <button
                  type="button"
                  className={ref.kind === "window" ? "window-row" : "window-row layer-row"}
                  aria-pressed={selected}
                  aria-expanded={isOpen(ref)}
                  onPointerEnter={() =>
                    props.onHover(ref.kind === "window" ? ref.index : undefined)
                  }
                  // Shift does not select the text of the list
                  onMouseDown={(event) => event.shiftKey && event.preventDefault()}
                  onClick={(event) => select(ref, event.shiftKey || event.metaKey || event.ctrlKey)}
                >
                  {ref.kind === "window" ? (
                    <ChevronIcon />
                  ) : ref.kind === "text" ? (
                    <TextIcon />
                  ) : (
                    <ImageIcon />
                  )}
                  <span className="window-row-name">{name}</span>
                  {window && window.panes.length > 1 && (
                    <span className="window-row-meta">{window.panes.length} panes</span>
                  )}
                </button>
                <span className="layer-order">
                  <button
                    type="button"
                    className="tool"
                    aria-label={`Bring ${name} forward`}
                    title="Bring forward"
                    disabled={row === 0}
                    onClick={() => reorder(row, row - 1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="tool"
                    aria-label={`Send ${name} backward`}
                    title="Send backward"
                    disabled={row === rows.length - 1}
                    onClick={() => reorder(row, row + 1)}
                  >
                    ↓
                  </button>
                </span>
              </div>
              {ref.kind === "window" && props.open === ref.index && (
                <div className="window-row-body">{props.children}</div>
              )}
              {ref.kind !== "window" && isOpen(ref) && (
                <div className="window-row-body">{props.layerSettings}</div>
              )}
              {window?.panes.map((pane: PaneInput, paneIndex) =>
                (pane.annotations ?? []).length > 0 ? (
                  <div key={paneIndex} className="layer-popovers">
                    <PopoverList
                      pane={pane}
                      paneIndex={paneIndex}
                      selected={
                        selection?.popover &&
                        selection.windows[0] === ref.index &&
                        selection.popover.pane === paneIndex
                          ? selection.popover.annotation
                          : undefined
                      }
                      onSelect={(annotation) =>
                        selectPopover(
                          ref.index,
                          annotation === undefined ? undefined : { pane: paneIndex, annotation },
                        )
                      }
                      onHover={(annotation) =>
                        props.onHoverPopover(
                          annotation === undefined
                            ? undefined
                            : { window: ref.index, pane: paneIndex, annotation },
                        )
                      }
                      onChange={(changed) =>
                        onChange((current) =>
                          updatePane(current, ref.index, paneIndex, () => changed),
                        )
                      }
                    />
                  </div>
                ) : null,
              )}
            </li>
          );
        })}
      </ul>
      {items.length > 1 && (
        <p className="hint">
          Drag one of them in the image to move all. The toolbar above them aligns them.
        </p>
      )}
    </section>
  );
}
