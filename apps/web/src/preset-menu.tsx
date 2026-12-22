import {
  applyPreset,
  CODE_FONTS,
  DEFAULT_THEME,
  pickPreset,
  type Preset,
  type PresetGroup,
  presetGroups,
  presetPart,
  resolveMode,
  type SpecInput,
  THEMES,
} from "@tin.so/core";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { ThemePalette } from "./editors.tsx";
import { CloseIcon, ImageIcon, PresetIcon, TextIcon, TrashIcon, WindowIcon } from "./icons.tsx";
import { windowName } from "./layer-list.tsx";
import { Dropdown } from "./menu.tsx";
import {
  defaultPresetName,
  deletePreset,
  listPresets,
  savePreset,
  setDefaultPresetName,
  type StoredPreset,
} from "./presets.ts";

const GROUP_NAMES: Record<PresetGroup, string> = {
  theme: "Theme",
  mode: "Mode",
  background: "Background",
  font: "Font",
  spacing: "Spacing",
  size: "Size",
  window: "Window style",
  layers: "Layers",
};

// The groups of settings in the save dialog, in this order
const SETTING_GROUPS = [
  "theme",
  "mode",
  "background",
  "font",
  "spacing",
  "size",
  "window",
] as const satisfies Array<PresetGroup>;

// The groups that the save dialog checks at the start. The mode is not one of them, so that a
// preset works in both modes.
const CHECKED_GROUPS: Array<PresetGroup> = ["theme", "background", "font"];

// A background value that CSS can paint as it is: a color or a gradient
const isCssBackground = (value: string) => value.startsWith("#") || value.includes("gradient(");

/** The value of a group in the image, for the save dialog, or undefined when it has none */
function groupValue(spec: SpecInput, group: PresetGroup): ReactNode {
  const window = spec.layers.find((layer) => layer.type === "window");
  const mode = spec.mode ?? "dark";
  switch (group) {
    case "theme": {
      const theme = THEMES.find((item) => item.id === (spec.theme ?? DEFAULT_THEME));
      if (!theme) return spec.theme;
      return (
        <>
          <ThemePalette theme={theme} mode={resolveMode(theme, mode)} />
          {theme.name}
        </>
      );
    }
    case "mode":
      return mode === "dark" ? "Dark" : "Light";
    case "background": {
      const { color, image, opacity } = spec.background ?? {};
      if (opacity === 0) return "Transparent";
      const percent = opacity !== undefined && opacity < 1 && `${Math.round(opacity * 100)} %`;
      let swatch: ReactNode;
      let name: string | undefined;
      if (image) {
        swatch = <span className="preset-swatch" style={{ backgroundImage: `url("${image}")` }} />;
        name = "Picture";
      } else if (color?.startsWith("ambient-")) name = "Ambient";
      else if (color && isCssBackground(color)) {
        swatch = <span className="preset-swatch" style={{ background: color }} />;
        name = color.startsWith("#") ? color : "Gradient";
      } else name = color ?? (percent ? "Theme" : undefined);
      if (name === undefined) return undefined;
      return (
        <>
          {swatch}
          {[name, percent].filter(Boolean).join(", ")}
        </>
      );
    }
    case "font":
      return CODE_FONTS.find((font) => font.id === spec.font)?.name;
    case "spacing": {
      const parts = [
        spec.padding !== undefined && `Padding ${spec.padding}`,
        spec.gap !== undefined && `Gap ${spec.gap}`,
        spec.direction && (spec.direction === "row" ? "Columns" : "Rows"),
      ].filter(Boolean);
      return parts.length > 0 ? parts.join(", ") : undefined;
    }
    case "size":
      if (spec.aspectRatio) return spec.aspectRatio;
      if (spec.width !== undefined || spec.height !== undefined)
        return `${spec.width ?? "auto"} × ${spec.height ?? "auto"}`;
      return undefined;
    case "window": {
      const parts = [
        window?.frame === false && "No window",
        window?.titleBar === false && "No title bar",
        window?.titleBar === "solid" && "Solid title bar",
        window?.tabs && "Tabs",
        window?.controls === "color" && "Color controls",
        window?.background && `Color ${window.background}`,
        spec.lineNumbers && "Line numbers",
      ].filter(Boolean);
      return parts.length > 0 ? parts.join(", ") : undefined;
    }
    case "layers":
      return undefined;
  }
}

type LayerRow = { index: number; label: string; name: string; icon: ReactNode };

// The layers with their index in the list and the names of the layer list, front layer first as
// in the layer list
function layerRows(layers: SpecInput["layers"] | NonNullable<Preset["layers"]>): Array<LayerRow> {
  const counts = { window: 0, image: 0 };
  return layers
    .map((layer, index) => {
      if (layer.type === "window") {
        const name = windowName(layer, counts.window++);
        return { index, label: `Window: ${name}`, name, icon: <WindowIcon /> };
      }
      if (layer.type === "text") {
        const name = layer.text.split("\n")[0] || "Text";
        return { index, label: `Text: ${name}`, name, icon: <TextIcon /> };
      }
      const name = `Image ${++counts.image}`;
      const icon = layer.src ? (
        <img className="preset-thumb" src={layer.src} alt="" />
      ) : (
        <ImageIcon />
      );
      return { index, label: name, name, icon };
    })
    .reverse();
}

// The checkboxes of the layers, each with its icon and name
function LayerChecks(props: {
  layers: Array<LayerRow>;
  checked: Array<number>;
  onToggle: (index: number) => void;
}) {
  return (
    <section className="preset-section" aria-label="Layers">
      <span className="field-label">Layers</span>
      <div className="preset-list">
        {props.layers.map((layer) => (
          <CheckRow
            key={layer.index}
            label={layer.label}
            name={
              <>
                <span className="preset-layer-icon">{layer.icon}</span>
                <span className="preset-layer-name">{layer.name}</span>
              </>
            }
            checked={props.checked.includes(layer.index)}
            onChange={() => props.onToggle(layer.index)}
          />
        ))}
      </div>
    </section>
  );
}

const toggle = <VALUE,>(list: Array<VALUE>, value: VALUE) =>
  list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

// A row of a preset dialog: a checkbox, a name and a value at the right
function CheckRow(props: {
  label: string;
  name: ReactNode;
  value?: ReactNode;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label className="preset-check">
      <input
        type="checkbox"
        aria-label={props.label}
        checked={props.checked}
        onChange={props.onChange}
      />
      <span className="preset-check-name">{props.name}</span>
      {props.value !== undefined && <span className="preset-check-value">{props.value}</span>}
    </label>
  );
}

function SavePresetDialog(props: {
  spec: SpecInput;
  names: Array<string>;
  onSave: (stored: StoredPreset) => void;
  onClose: () => void;
}) {
  const { spec } = props;
  const ref = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState("");
  // A group has a row when its preset holds a value, also one that the summary does not name
  const groups = SETTING_GROUPS.filter(
    (group) => Object.keys(pickPreset({ spec, groups: [group] })).length > 0,
  );
  const [checked, setChecked] = useState<Array<PresetGroup>>(
    CHECKED_GROUPS.filter((group) => groups.includes(group as (typeof groups)[number])),
  );
  const layers = layerRows(spec.layers);
  const [checkedLayers, setCheckedLayers] = useState<Array<number>>([]);

  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);

  const trimmed = name.trim();
  const empty = checked.length === 0 && checkedLayers.length === 0;

  const save = () => {
    const preset = pickPreset({
      spec,
      groups: checkedLayers.length > 0 ? [...checked, "layers"] : checked,
      layers: checkedLayers,
    });
    props.onSave({ name: trimmed, preset });
  };

  return (
    <dialog
      ref={ref}
      className="preset-dialog"
      aria-labelledby="preset-dialog-title"
      onClose={props.onClose}
      onClick={(event) => event.target === event.currentTarget && props.onClose()}
    >
      <form
        method="dialog"
        onSubmit={(event) => {
          event.preventDefault();
          if (trimmed && !empty) save();
        }}
      >
        <header className="preset-dialog-header">
          <div>
            <h2 id="preset-dialog-title">Save as preset</h2>
            <p>Apply these settings to other images with one click.</p>
          </div>
          <button type="button" className="tool" aria-label="Close" onClick={props.onClose}>
            <CloseIcon />
          </button>
        </header>
        <label className="preset-name">
          <span className="field-label">Name</span>
          <input
            value={name}
            placeholder="Brand"
            autoFocus
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        {props.names.includes(trimmed) && (
          <p className="preset-note">This replaces the preset {trimmed}.</p>
        )}
        <section className="preset-section" aria-label="Settings">
          <span className="field-label">Settings</span>
          <div className="preset-list">
            {groups.map((group) => (
              <CheckRow
                key={group}
                label={GROUP_NAMES[group]}
                name={GROUP_NAMES[group]}
                value={groupValue(spec, group)}
                checked={checked.includes(group)}
                onChange={() => setChecked(toggle(checked, group))}
              />
            ))}
          </div>
        </section>
        {layers.length > 0 && (
          <LayerChecks
            layers={layers}
            checked={checkedLayers}
            onToggle={(index) => setCheckedLayers(toggle(checkedLayers, index))}
          />
        )}
        <footer className="preset-footer">
          <span className="preset-note">The checked layers are added when the preset applies.</span>
          <button type="button" className="secondary" onClick={props.onClose}>
            Cancel
          </button>
          <button type="submit" disabled={!trimmed || empty}>
            Save preset
          </button>
        </footer>
      </form>
    </dialog>
  );
}

// A spec with one empty window, to show the values of a preset in its dialog
const EMPTY_SPEC: SpecInput = { layers: [{ type: "window", panes: [{ code: "" }] }] };

/** The settings and the layers of a preset, all checked, to apply all of them or a part */
function ApplyPresetDialog(props: {
  stored: StoredPreset;
  onApply: (preset: Preset) => void;
  onClose: () => void;
}) {
  const { stored } = props;
  const ref = useRef<HTMLDialogElement>(null);
  const groups = presetGroups(stored.preset).filter((group) => group !== "layers");
  const shown = applyPreset({ spec: EMPTY_SPEC, preset: stored.preset, name: stored.name });
  const layers = layerRows(stored.preset.layers ?? []);
  const [checked, setChecked] = useState<Array<PresetGroup>>(groups);
  const [checkedLayers, setCheckedLayers] = useState(layers.map((layer) => layer.index));

  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);

  const empty = checked.length === 0 && checkedLayers.length === 0;
  const title = `Apply ${stored.name}`;

  return (
    <dialog
      ref={ref}
      className="preset-dialog"
      aria-label={title}
      onClose={props.onClose}
      onClick={(event) => event.target === event.currentTarget && props.onClose()}
    >
      <form
        method="dialog"
        onSubmit={(event) => {
          event.preventDefault();
          if (empty) return;
          props.onApply(
            presetPart({
              preset: stored.preset,
              groups: [...checked, "layers"],
              layers: checkedLayers,
            }),
          );
        }}
      >
        <header className="preset-dialog-header">
          <div>
            <h2>{title}</h2>
            <p>Uncheck what this image keeps.</p>
          </div>
          <button type="button" className="tool" aria-label="Close" onClick={props.onClose}>
            <CloseIcon />
          </button>
        </header>
        {groups.length > 0 && (
          <section className="preset-section" aria-label="Settings">
            <span className="field-label">Settings</span>
            <div className="preset-list">
              {groups.map((group) => (
                <CheckRow
                  key={group}
                  label={GROUP_NAMES[group]}
                  name={GROUP_NAMES[group]}
                  value={groupValue(shown, group)}
                  checked={checked.includes(group)}
                  onChange={() => setChecked(toggle(checked, group))}
                />
              ))}
            </div>
          </section>
        )}
        {layers.length > 0 && (
          <LayerChecks
            layers={layers}
            checked={checkedLayers}
            onToggle={(index) => setCheckedLayers(toggle(checkedLayers, index))}
          />
        )}
        <footer className="preset-footer">
          <span className="preset-note">
            The checked layers replace the layers of an earlier preset.
          </span>
          <button type="button" className="secondary" onClick={props.onClose}>
            Cancel
          </button>
          <button type="submit" disabled={empty}>
            Apply
          </button>
        </footer>
      </form>
    </dialog>
  );
}

/** The presets of this browser: apply one, make one the default, delete one, or save a new one */
function PresetList(props: {
  presets: Array<StoredPreset> | undefined;
  defaultName: string | undefined;
  onApply: (stored: StoredPreset) => void;
  onDefault: (name: string) => void;
  onDelete: (name: string) => void;
  onSaveNew: () => void;
}) {
  const { presets, defaultName } = props;
  return (
    <div className="preset-menu">
      {presets === undefined ? (
        <p className="preset-note">Loading…</p>
      ) : presets.length === 0 ? (
        <p className="preset-note">
          No presets yet. Save the theme, the background and other settings of this image, and apply
          them to other images.
        </p>
      ) : (
        presets.map((stored) => {
          const isDefault = stored.name === defaultName;
          return (
            <div key={stored.name} className="preset-row">
              <button
                type="button"
                className="menu-item preset-apply"
                aria-label={`Apply ${stored.name}`}
                onClick={() => props.onApply(stored)}
              >
                <span className="preset-row-name">
                  {stored.name}
                  {isDefault && <span className="preset-default"> (default)</span>}
                </span>
                <span className="preset-row-groups">
                  {presetGroups(stored.preset)
                    .map((group) => GROUP_NAMES[group])
                    .join(", ")}
                </span>
              </button>
              <button
                type="button"
                className="tool"
                aria-pressed={isDefault}
                aria-label={`Make ${stored.name} the default preset`}
                title={isDefault ? "The default preset of new images" : "Use for new images"}
                onClick={() => props.onDefault(stored.name)}
              >
                {isDefault ? "★" : "☆"}
              </button>
              <button
                type="button"
                className="tool"
                aria-label={`Delete ${stored.name}`}
                title="Delete"
                onClick={() => props.onDelete(stored.name)}
              >
                <TrashIcon />
              </button>
            </div>
          );
        })
      )}
      <div className="menu-separator" role="separator" />
      <button type="button" className="menu-item" onClick={props.onSaveNew}>
        Save as preset…
      </button>
    </div>
  );
}

/**
 * The Presets button of the toolbar. A preset applies as one change, which the undo takes back.
 * Its layers replace the layers of an earlier preset.
 */
export function PresetMenu(props: {
  spec: SpecInput;
  onChange: (spec: SpecInput) => void;
  onError: (message: string) => void;
}) {
  const { spec, onChange, onError } = props;
  const [presets, setPresets] = useState<Array<StoredPreset>>();
  const [defaultName, setDefaultName] = useState(defaultPresetName);
  const [saving, setSaving] = useState(false);
  const [applying, setApplying] = useState<StoredPreset>();

  const reload = () =>
    listPresets().then(setPresets, () => {
      setPresets([]);
      onError("Could not read the presets of this browser");
    });

  return (
    <>
      <Dropdown
        label="Presets"
        className="secondary"
        trigger={
          <>
            <PresetIcon />
            Presets
          </>
        }
        onOpen={reload}
      >
        {(close) => (
          <PresetList
            presets={presets}
            defaultName={defaultName}
            onApply={(stored) => {
              close();
              setApplying(stored);
            }}
            onDefault={(name) => {
              const next = name === defaultName ? undefined : name;
              setDefaultPresetName(next);
              setDefaultName(next);
            }}
            onDelete={(name) =>
              void deletePreset(name).then(
                () => {
                  setDefaultName(defaultPresetName());
                  return reload();
                },
                () => onError(`Could not delete the preset ${name}`),
              )
            }
            onSaveNew={() => {
              close();
              setSaving(true);
            }}
          />
        )}
      </Dropdown>
      {applying && (
        <ApplyPresetDialog
          stored={applying}
          onClose={() => setApplying(undefined)}
          onApply={(preset) => {
            setApplying(undefined);
            onChange(applyPreset({ spec, preset, name: applying.name }));
          }}
        />
      )}
      {saving && (
        <SavePresetDialog
          spec={spec}
          names={(presets ?? []).map((stored) => stored.name)}
          onClose={() => setSaving(false)}
          onSave={(stored) =>
            void savePreset(stored).then(
              () => setSaving(false),
              () => onError("Could not save the preset in this browser"),
            )
          }
        />
      )}
    </>
  );
}
