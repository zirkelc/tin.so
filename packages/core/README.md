# @tin.so/core

Renders code images from a JSON spec, to SVG and PNG. One image can show several snippets: windows next to each other or below each other, panes in a window, and popovers that point to a word. It has 11 editor themes such as GitHub, Dracula, Nord and Catppuccin, backgrounds as CSS gradients, line highlights, text styles and colors, tabs with file icons, and fixed aspect ratios for social media.

The pipeline is `spec → Shiki tokens → layout → SVG → PNG` and needs no browser. The layout puts every character on a monospace grid with the metrics of the bundled fonts, and [resvg](https://github.com/linebender/resvg) (WebAssembly) rasterizes the SVG. The same code runs in Node and in the browser.

This package is the renderer of the [tin.so](https://tin.so) web editor and of the [`tin` CLI](https://www.npmjs.com/package/tin.so). To make images from the command line, use the CLI.

## Installation

```bash
npm install @tin.so/core
```

Node 22.18 or later.

## Usage

```ts
import { writeFile } from "node:fs/promises";
import { render } from "@tin.so/core/node";

const png = await render({
  theme: "github",
  layers: [
    {
      type: "window",
      tabs: true,
      titleBar: false,
      panes: [
        {
          title: "main.ts",
          code: 'import plans from "./plans.toml";\n\nplans.free.price;',
          highlight: [3],
          marks: [{ line: 1, match: "plans", style: "underline" }],
          annotations: [
            { line: 1, match: "plans", code: "const plans: {\n  free: { price: 0 };\n}" },
          ],
        },
        { title: "plans.toml", code: "[free]\nprice = 0" },
      ],
    },
  ],
});

await writeFile("plans.png", png);
```

`render(spec, { format: "svg" })` gives an SVG with the fonts inside it. `scale` sets the pixel ratio of a PNG (default 2). By default, the image contains the spec and a link that opens it in the web editor. `metadata: false` turns this off.

`createLink(spec)` gives that link without an image:

```ts
import { createLink } from "@tin.so/core";

const link = await createLink(spec); // https://tin.so/#spec=…
```

## The spec

A spec is JSON with the image settings, its layers (windows, texts and images), the panes of each window, and the code of each pane. A spec needs only `layers` and the `type` of each layer, the `panes` and `code` of a window, the `text` of a text, and the `src` of an image.

```json
{
  "$schema": "https://tin.so/schema/v3.json",
  "theme": "dracula",
  "layers": [{ "type": "window", "panes": [{ "title": "main.ts", "code": "const a = 1;" }] }]
}
```

| Level  | Fields                                                                                                                                                                                    |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Image  | `theme`, `mode`, `background` (`color`, `image`, `opacity`), `padding`, `font`, `lineNumbers`, `direction`, `gap`, `aspectRatio`, `width`, `height`, `layers`                             |
| Window | `type: "window"`, `panes`, `split`, `titleBar`, `tabs`, `frame`, `controls`, `background`, `title`, `width`, `height`, `x`, `y`                                                           |
| Text   | `type: "text"`, `text`, `position`, `margin`, `x`, `y`, `align`, `font`, `size`, `weight`, `color`, `opacity`                                                                             |
| Image  | `type: "image"`, `src` (a data URL or an https URL of an SVG, PNG or JPEG; without it, a placeholder), `width`, `height`, `position`, `margin`, `x`, `y`, `opacity`                       |
| Pane   | `code`, `title`, `language`, `highlight`, `marks` (bold, italic, colors, highlighter fills), `annotations` (popovers, with an optional `background` and `padding`), `icon`, `lineNumbers` |

The full spec, with a description, a default and the limits of each field, is the JSON Schema at [`https://tin.so/schema/v3.json`](https://tin.so/schema/v3.json). `specJsonSchema()` gives the same schema.

The order of `layers` is the paint order: the first layer is at the back, and the last layer is in front. Windows without `x` and `y` follow `direction` and `gap` in the order of the list.

A text or an image without `x` and `y` is at a point of the image edge: its `position` is `top-left`, `top-center` (the default), `top-right`, `bottom-left`, `bottom-center` or `bottom-right`. Its `margin` (a number, or an object with `top`, `right`, `bottom` and `left`, 24 px by default) is the space to the image edges and to the windows: the windows move, or the image grows, only when a window would be inside the margin. At a center point, the layers stack in the order of the list. In a corner, they stand side by side, the first nearest to the corner. Between two layers at one point, only the larger of their two margins counts. A layer with both `position` and `x` and `y` is an error.

The `$schema` URL (`/schema/v3.json`) or the field `v` gives the version of the spec. A spec without both is of the latest version. `parseSpec`, `layout` and `render` also take a spec of an older version and change it into the latest version: version 1 has the lists `windows`, `texts` and `images`, with a `z` order, and version 2 has texts and images in rows next to the windows (`position` `top` or `bottom`, `align` and `offset`) and the fields `backgroundImage` and `backgroundOpacity`. `migrateSpec(input)` gives the spec input in the latest version. The `$schema` URL of a preset ([`/schema/preset/v3.json`](https://tin.so/schema/preset/v3.json)) names the spec version of its fields. A preset without it is of the latest version, and a preset of another version is an error. A new version comes only with a change that can break a spec. New optional fields and new themes, fonts or languages come without one.

The renderer ignores keys that start with `x-` in every object, so a spec can carry data of other tools.

An invalid spec throws a `SpecError` that names each problem with its path, for example `layers.0.panes.0.annotations.0.match: "plnas" (occurrence 1) is not in line 1`.

## API

| Function                                                                                | What it does                                                                                                                                                                          |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `render(spec, options?)`                                                                | Renders a spec to PNG or SVG bytes, in Node (`@tin.so/core/node`)                                                                                                                     |
| `parseSpec(input)`                                                                      | Checks a spec and fills in the defaults. Throws a `SpecError`                                                                                                                         |
| `migrateSpec(input)`                                                                    | Checks a spec of an older version and gives it in the latest version. Throws a `SpecError`                                                                                            |
| `layout(spec, options?)`                                                                | Highlights the code and places the windows, panes and popovers. Gives a `Scene`                                                                                                       |
| `toSvg(scene, options?)`                                                                | Writes the SVG of a scene, with or without embedded fonts and metadata                                                                                                                |
| `initPng(load)`, `svgToPng(svg, fonts, options?)`                                       | Loads the resvg WebAssembly once, then rasterizes an SVG                                                                                                                              |
| `loadSceneFonts(scene, loadFont)`                                                       | Loads the font files that a scene uses                                                                                                                                                |
| `createLink(spec, appUrl?)`, `readLink(link)`                                           | Writes a spec into an editor link, and reads it back                                                                                                                                  |
| `encodeSpec(spec)`, `decodeSpec(encoded)`                                               | The compressed spec of a link, without the URL                                                                                                                                        |
| `readImageSpec(image)`                                                                  | Reads the spec from a PNG or SVG that has the metadata. Gives `undefined` for other images                                                                                            |
| `specJsonSchema(version?)`, `SPEC_SCHEMA_URL`                                           | The JSON Schema of the spec (the latest version by default), and its URL                                                                                                              |
| `presetJsonSchema(version?)`, `PRESET_SCHEMA_URL`, `PresetSchema`, `checkPreset(input)` | The JSON Schema of a preset and its URL, the preset schema, and the check of a preset. `checkPreset` throws a `PresetError`, a `SpecError` whose message starts with "Invalid preset" |
| `LATEST_SPEC_VERSION`, `SPEC_SCHEMAS`, `schemaVersion(spec)`, `stampSpecVersion(spec)`  | The spec versions, the schema of each version, and the version of a spec input                                                                                                        |
| `LAYER_TYPES`                                                                           | The layer types: `window`, `text` and `image`                                                                                                                                         |
| `THEME_IDS`, `CODE_FONT_IDS`, `LANGUAGE_IDS`, `ICON_IDS`                                | The ids that the spec accepts                                                                                                                                                         |
| `BACKGROUNDS`, `isCssBackground`                                                        | The background presets of the editor, and the check of a CSS background                                                                                                               |
| `themeBackground(theme, mode)`                                                          | The background preset that a theme uses in a mode when the spec sets no background                                                                                                    |

### In the browser

Import from `@tin.so/core`, and give the steps that read files a loader, because the browser has no file system:

```ts
import { initPng, layout, loadSceneFonts, svgToPng, toSvg } from "@tin.so/core";

const scene = await layout(spec);
// loadFont gets a path in the fonts/ directory of this package, for example "fira-code/fira-code-400.ttf"
const fonts = await loadSceneFonts(scene, loadFont);
await initPng(() => fetch(wasmUrl)); // the index_bg.wasm file of @resvg/resvg-wasm
const png = await svgToPng(toSvg(scene), fonts.values());
```

## Scripts

- `pnpm port-editor-themes` writes `src/themes/editor-themes.json` from the editor themes of Shiki, and their licenses into `EDITOR_THEMES_NOTICES.md`. It also fetches the official light variants of Dracula and Tokyo Night, which Shiki does not have, from their repositories at a pinned commit, and writes them into `src/themes/textmate/`. The list of themes is in the script.
- `pnpm download-fonts` downloads the fonts to `fonts/` and writes their metrics to `src/fonts/fonts.generated.json`.
- `pnpm generate-icons` writes the language icons from Simple Icons.

## License

MIT. The editor themes are under MIT or Apache 2.0 (see [EDITOR_THEMES_NOTICES.md](EDITOR_THEMES_NOTICES.md)), the file icon from Lucide (ISC), the language icons from Simple Icons (CC0), and the fonts are under the SIL Open Font License, except Commit Mono (MIT). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
