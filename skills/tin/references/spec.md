# The tin.so spec

A spec is JSON that describes one image: the image settings, its layers (windows, texts and images), the panes of each window, and the code of each pane with its highlights, styles and popovers. Pipe it to `tin`, or give a file: `tin spec.json`.

Always put `"$schema"` first, with the URL from the `$id` field of `tin schema`. On stdin and in a `.json` file, this field is how the CLI knows that the JSON is a spec: JSON without it becomes an image of the JSON text. `--spec` reads the input as a spec also without the field. The URL also gives the version of the spec, so do not add `"v"`.

This page has the fields that matter most, recipes, and the rules behind the usual errors. `tin schema` prints the full JSON Schema with a description, a default and the limits of every field. Use it for a field that is not here.

## Contents

- [Structure](#structure)
- [Fields](#fields)
- [Recipes](#recipes)
- [Rules that cause errors](#rules-that-cause-errors)

## Structure

```json
{
  "$schema": "https://tin.so/schema/v3.json",
  "theme": "dracula",
  "layers": [
    {
      "type": "window",
      "panes": [{ "title": "main.ts", "code": "const a = 1;" }]
    }
  ]
}
```

Only `layers`, the `type` of each layer, the `panes` and `code` of a window, and the `text` of a text are required. Always add `"$schema"`. An image without `src` shows a placeholder of its size. `layers` can be empty or have no window: then the image shows only its background, texts and images, and without `width` and `height` it fits the texts and images without `x` and `y`, with their margins. Leave out every field whose default fits: a short spec is easier to get right.

## Fields

**Image settings** (top level)

| Field                | Default          | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `theme`              | `github`         | a theme of a code editor (such as `github`, `vscode`, `dracula`, `nord`, `catppuccin`, `tokyo-night`, `one-dark`, `vercel`); `tin themes` lists them                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `mode`               | `dark`           | `dark` or `light`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `background`         | the theme        | an object with `color`, `image` and `opacity`, such as `{ "color": "#1e1e2e" }`. Leave it out for the background of the theme                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `background.color`   | the theme        | a color such as `"#1e1e2e"`, or a CSS gradient such as `"linear-gradient(135deg, #2e1065, #a78bfa)"`. Gradients: `linear-gradient` and `radial-gradient` with hex, `rgb()`, `rgba()` or `transparent` colors, several layers separated by commas, and a color as the last layer, such as `"radial-gradient(at 20% 20%, #7c3aed 0px, transparent 50%), #0b0820"` Ambient backgrounds take their colors from the image: `"ambient-theme"` (soft glows of the theme colors), `"ambient-code"` (soft glows of the colors that the code uses most), `"ambient-halo"` (a round glow of the main theme color from the top center), `"ambient-spotlight"` (a glow in the middle, behind the windows), `"ambient-stage"` (a beam of light from the top), `"ambient-blur"` (a blurred copy of the code behind the window). |
| `background.opacity` | `1`              | the opacity of the image background, from `0` (transparent) to `1`. It also applies to the picture                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `background.image`   | none             | a picture over the background, as an https URL or a data URL (`data:image/jpeg;base64,...`, PNG or SVG; the CLI also takes a path to a file). It fills the image and keeps its aspect ratio, so its edges can be cut off. The editor link keeps a URL, but not a data URL                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `padding`            | `64`             | px around the windows. Popovers can reach into it, up to the edge of the image                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `font`               | `jetbrains-mono` | a code font id; `tin fonts` lists them. `vercel` uses `geist-mono`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `lineNumbers`        | `false`          | line numbers in all panes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `direction`          | `column`         | windows below each other (`column`) or side by side (`row`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `gap`                | `24`             | px between the windows                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `aspectRatio`        | none             | `"16:9"`, `"1.91:1"`, `"1:1"`, `"4:5"`, `"9:16"` and so on: the image grows in one direction, and the windows stay in the center                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `width`, `height`    | fit              | the image size in px; the image cuts off what is outside                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `layers`             | required         | the windows, texts and images, each with its `type`. The order is the paint order (see below)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

**Window** (a layer with `"type": "window"`)

| Field             | Default        | What it does                                                                                                                                                                                                             |
| ----------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `panes`           | required       | the panes, from 1 to 20                                                                                                                                                                                                  |
| `split`           | `row`          | panes side by side (`row`) or below each other (`column`)                                                                                                                                                                |
| `titleBar`        | `true`         | the title bar with the three window dots and the title; `"solid"` gives it its own color and a line below it                                                                                                             |
| `tabs`            | `false`        | a tab with the language icon and the file name above each pane                                                                                                                                                           |
| `frame`           | `true`         | `false` puts the code directly on the background, for a theme that allows it. The `vercel` theme draws grid lines along code without a window. The editor themes always show the window, and the CLI warns about `false` |
| `controls`        | `gray`         | `color` gives red, yellow and green window dots                                                                                                                                                                          |
| `background`      | the theme      | a hex color for the window in place of the theme color                                                                                                                                                                   |
| `title`           | the pane title | the title in the title bar                                                                                                                                                                                               |
| `width`, `height` | fit            | a fixed window size in px                                                                                                                                                                                                |
| `x`, `y`          | none           | a fixed place in the image (see the rules)                                                                                                                                                                               |

**Pane** (each item of `panes`)

| Field         | Default       | What it does                                                                                                                                                   |
| ------------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `code`        | required      | the code; `\n` between lines                                                                                                                                   |
| `title`       | none          | the file name; it also sets the language from its extension                                                                                                    |
| `language`    | `auto`        | a Shiki language id or alias, `text`, or `ansi` for terminal output with color codes; `tin languages` lists them. With `auto`, code with color codes is `ansi` |
| `highlight`   | `[]`          | lines to highlight, from 1: `[3]`, `[2, "5-7"]`, or with a color: `[{ "lines": "5-7", "color": "#f85149" }]`                                                   |
| `marks`       | `[]`          | styles and colors on parts of a line (see below)                                                                                                               |
| `annotations` | `[]`          | popovers below a line or a word (see below)                                                                                                                    |
| `icon`        | `auto`        | the tab icon: `auto`, `file`, `none` or an icon id                                                                                                             |
| `lineNumbers` | image setting | line numbers for this pane only                                                                                                                                |
| `size`        | fit           | the pane width in a row split, or its height in a column split, in px                                                                                          |

**Mark** (each item of `marks`): `line` and `match` say which text: the text `match` in line `line` (from 1). `occurrence` picks a later match in the same line (default 1). Then at least one of:

- `style`: `strong` (bold), `emphasis` (italic), `underline`, `strikethrough`, or `wavy` (a wavy line below the text, as an editor marks an error; it is in the error red of the theme, or in `color`, which also colors the text)
- `color`: the text color as a hex color, for example `"#f43f5e"`
- `background`: a fill behind the text, for example `"#fcd34d40"`. Two more hex digits give the alpha: `40` is about 25 %, a highlighter that keeps the text readable

Use several marks on the same text to combine them, for example one with `"style": "strong"` and one with `"color"`.

**Popover** (each item of `annotations`): a card below a line, like the hover card of an editor. It starts below the text `match` in line `line`, or below column `column` of that line. It moves with its line when the code changes. With `x` or `y`, it has a fixed place in its pane instead. The popover draws no line below the word. To mark the word, add a mark on it, for example `{ "line": 2, "match": "user", "style": "underline" }`.

| Field                 | Default             | What it does                                                                                                                                                                          |
| --------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`                | `popover`           | the kind of annotation; the only kind is `popover`                                                                                                                                    |
| `line`                | none                | the line that the popover is below, from 1; without `line` or with `x` or `y`, the popover has a fixed place                                                                          |
| `match`, `occurrence` | none, 1             | the text in the line that the popover starts below; it must be in the line                                                                                                            |
| `column`              | 1                   | the column in the line that the popover starts below, from 1, when there is no `match`                                                                                                |
| `x`, `y`              | none                | a fixed place in px from the top left of the code area of the pane; the popover then stays there, and the image cuts off what is outside of it                                        |
| `code`                | required            | the content, for example a type                                                                                                                                                       |
| `language`            | the pane language   | the language of the popover code                                                                                                                                                      |
| `offsetX`, `offsetY`  | `0`                 | moves the popover from its place below the line, in px                                                                                                                                |
| `width`, `height`     | fit                 | a fixed popover size in px                                                                                                                                                            |
| `padding`             | `18`                | the space between the edge of the popover and its code at the left and right, in px, from 0 to 64; above and below the code it is 4 px less, because the line height adds space there |
| `marks`               | `[]`                | marks on the popover code; `line` counts the lines of the popover code                                                                                                                |
| `background`          | raised window color | a hex color for the popover; without it, the popover is a little lighter than the window in dark mode and darker in light mode                                                        |

**The order of `layers`** is the paint order: the first layer is at the back, and a later layer is in front where layers cover each other, for example a text with `x` and `y` on a window. The same order is the flow order: windows without `x` and `y` follow `direction` and `gap` in the order of the list, and texts and images at one position stack, or stand side by side in a corner, in the order of the list. A popover is painted in front of its window. Of the windows after it, only a window that overlaps its window hides it. A text or an image after it is in front of it.

**Places of texts and images.** Without `x` and `y`, `position` puts a layer at a point of the image edge: `top-left`, `top-center` (the default), `top-right`, `bottom-left`, `bottom-center` or `bottom-right`. `margin` (default `24`) is the space around the layer: a number, or an object with `top`, `right`, `bottom` and `left` (a missing side is 24). The margin to the image edges places the layer. The other sides keep the windows away: the windows move down or up, or the image grows, only when a window would be inside the margin. So a layer whose margin, height and margin again are not more than the padding changes nothing: with padding 64 and margin 24, a 16 px logo fits. For a 28 px logo, give it a margin of 16. With `width` and `height` or an aspect ratio, the windows are centered in the space between the layers at the top and at the bottom. At a center point, the layers stack in their order from top to bottom: at `top-center` the first is at the edge, and at `bottom-center` the first is nearest to the windows. In a corner, they stand side by side, the first nearest to the corner, centered on one line. Between two layers at one point, only the larger of their two margins counts. Layers do not push each other between points. `x` and `y` give a free place of the top left corner instead, and the image does not grow for it. Give both or neither, and never together with `position`.

**Text** (a layer with `"type": "text"`): a title, a subtitle, a name or a handle.

| Field      | Default      | What it does                                                                                                                                           |
| ---------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `text`     | required     | the text; `\n` starts a new line                                                                                                                       |
| `position` | `top-center` | a point of the image edge, see the places above                                                                                                        |
| `margin`   | `24`         | the space around the text, see the places above                                                                                                        |
| `x`, `y`   | none         | a free place in px                                                                                                                                     |
| `align`    | the side     | `left`, `center` or `right`: the alignment of the lines. The default is the side of the position (`left` for `top-left`), and `center` at a free place |
| `font`     | `inter`      | `inter`, `geist`, or `code` for the code font of the image                                                                                             |
| `size`     | `32`         | the font size in px, from 8 to 256                                                                                                                     |
| `weight`   | `600`        | `400`, `500`, `600` or `700`                                                                                                                           |
| `color`    | white        | a hex color; the default is white in dark mode and near black in light mode                                                                            |
| `opacity`  | `1`          | from `0` to `1`                                                                                                                                        |

**Image** (a layer with `"type": "image"`): a logo, an icon or a picture.

| Field             | Default        | What it does                                                                                                                                                                                                                                                                                                                                                                              |
| ----------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src`             | none           | an https URL or a data URL in base64 (`data:image/svg+xml;base64,...`, PNG or JPEG). The CLI also takes a path to a file, relative to the spec file, and loads a URL before it renders. A spec from the metadata of an image reads no files. Without `src`, the image is a placeholder of its size. The editor link keeps a URL, but not a data URL: there, the image shows a placeholder |
| `width`, `height` | the image size | the size in px; with only one of them, the other follows the aspect ratio of the image                                                                                                                                                                                                                                                                                                    |
| `position`        | `top-center`   | a point of the image edge, see the places above                                                                                                                                                                                                                                                                                                                                           |
| `margin`          | `24`           | the space around the image, see the places above                                                                                                                                                                                                                                                                                                                                          |
| `x`, `y`          | none           | a free place in px                                                                                                                                                                                                                                                                                                                                                                        |
| `opacity`         | `1`            | from `0` to `1`                                                                                                                                                                                                                                                                                                                                                                           |

## Recipes

**A title at the top of the image and a handle at the bottom**

```json
{
  "aspectRatio": "16:9",
  "layers": [
    {
      "type": "window",
      "panes": [{ "title": "main.ts", "code": "const add = (a: number, b: number) => a + b;" }]
    },
    { "type": "text", "text": "Lambdas", "weight": 700 },
    {
      "type": "text",
      "text": "@tin_so",
      "position": "bottom-right",
      "font": "code",
      "size": 14,
      "weight": 400,
      "opacity": 0.6
    }
  ]
}
```

From the CLI, `--heading "Lambdas"` adds a title as a new text, also to a spec. `--image logo.svg` adds an image layer. `--heading-position` and `--image-position` set `position`, and `--heading-margin` and `--image-margin` set `margin`.

**A logo in a corner**: add `{ "type": "image", "src": "./logo.svg", "height": 28, "margin": 16, "position": "bottom-right" }` after the windows in `layers`, so that it is in front. The CLI reads the file. More layers with the same `position` (a name, a handle or a second logo) stand next to it, the first nearest to the corner. A smaller `margin`, such as `16`, puts it nearer to the edges.

**A type in a popover, as in an editor hover**

```json
{
  "layers": [
    {
      "type": "window",
      "panes": [
        {
          "title": "user.ts",
          "code": "const user = await getUser(id);\nuser.email;",
          "marks": [{ "line": 1, "match": "user", "style": "underline" }],
          "annotations": [
            {
              "line": 1,
              "match": "user",
              "code": "const user: {\n  id: string;\n  email: string;\n}"
            }
          ]
        }
      ]
    }
  ]
}
```

**Before and after, side by side**

```json
{
  "layers": [
    {
      "type": "window",
      "tabs": true,
      "titleBar": false,
      "panes": [
        {
          "title": "before.js",
          "code": "var x = 1;",
          "marks": [{ "line": 1, "match": "var", "style": "strikethrough", "color": "#f43f5e" }]
        },
        {
          "title": "after.js",
          "code": "const x = 1;",
          "marks": [{ "line": 1, "match": "const", "background": "#22c55e40" }]
        }
      ]
    }
  ]
}
```

**Two related files in separate windows**, for example a worker and the code that starts it. Use `"direction": "row"` to put them side by side.

```json
{
  "theme": "tokyo-night",
  "layers": [
    {
      "type": "window",
      "panes": [{ "title": "main.ts", "code": "const worker = new Worker(\"./worker.ts\");" }]
    },
    {
      "type": "window",
      "panes": [{ "title": "worker.ts", "code": "self.onmessage = (event) => {};" }]
    }
  ]
}
```

**Draw attention to one line and one word**: highlight the line, and color the word.

```json
{
  "layers": [
    {
      "type": "window",
      "panes": [
        {
          "title": "config.ts",
          "code": "export default {\n  retries: 3,\n  timeout: 30_000,\n};",
          "highlight": [3],
          "marks": [{ "line": 3, "match": "30_000", "style": "strong", "color": "#fcd34d" }]
        }
      ]
    }
  ]
}
```

**An error in the code and in the terminal**: a red highlight and a wavy line in the code, and the output of the tool with its color codes. In JSON, write the escape character as `\u001b`.

```json
{
  "layers": [
    {
      "type": "window",
      "controls": "color",
      "titleBar": "solid",
      "panes": [
        {
          "title": "src/users.ts",
          "code": "export function signUp(email: string) {\n  saveUser({ email });\n}",
          "lineNumbers": true,
          "highlight": [{ "lines": 2, "color": "#f85149" }],
          "marks": [{ "line": 2, "match": "saveUser({ email })", "style": "wavy" }]
        }
      ]
    },
    {
      "type": "window",
      "controls": "color",
      "titleBar": "solid",
      "title": "~/acme — zsh",
      "panes": [
        {
          "language": "ansi",
          "code": "$ oxlint\n\u001b[31m× acme(must-use-result):\u001b[0m Unused `Result<User>`"
        }
      ]
    }
  ]
}
```

To show the real output of a tool, turn its colors on and pipe it: `FORCE_COLOR=1 npx oxlint -f default | tin -o lint.png`, or `git diff --color | tin -o diff.png`. The CLI reads the color codes as `ansi`. See "Terminal output with colors" in the skill.

**An image for a post on X**: add `"aspectRatio": "16:9"` at the top level. Use `"1.91:1"` for LinkedIn and link previews, `"4:5"` for an Instagram post, and `"9:16"` for a story.

**Code without a window**: `"frame": false` on the window, with `"theme": "vercel"`. The code sits directly on the background, between grid lines. The other themes always show the window.

## Rules that cause errors

- **`line` counts the lines of `code` from 1**, in highlights, marks and popovers. It does not depend on the line numbers that the image shows.
- **`match` must be in its line exactly**, with the same case and spacing. For popovers and marks inside a popover, `line` counts the lines of the popover code. Check the line in the code before you write the mark.
- **A word that appears twice in a line:** set `occurrence` to 2 for the second one.
- **No `"$schema"` on stdin:** the CLI renders the JSON as code, and says so on stderr. Add the field, or pass `--spec`.
- **There is no `z`.** The place in `layers` sets which layer is in front: a later layer is in front.
- **Each layer needs its `type`:** `window`, `text` or `image`. The type decides which fields the layer can have.
- **Keys that start with `x-` are ignored** in every object. Use them for your own notes or tool data, never for image settings.
- **Unknown fields are errors.** The names are case-sensitive: `lineNumbers`, `titleBar`, `aspectRatio`, `offsetX`. The style names are `strong` and `emphasis`, not `bold` and `italic`.
- **Colors are hex only:** `"#f43f5e"` or `"#f43f5e40"`, not `"red"`. For terminal colors that follow the theme, use `"language": "ansi"` with color codes in place of marks.
- **`aspectRatio` with both `width` and `height` is an error.** Use it alone, or with one of the two.
- **`language` must be a known id.** An unknown language is an error; use `"text"` for plain text, or leave `language` out and give a `title` with the right extension.
- **`position` is a point of the image edge**, such as `"top-center"` or `"bottom-right"`, not `"top"` or `"bottom"`. A text or an image with `position` and also `x` and `y` is an error: give one of the two.
- **`background` is an object**: `{ "color": "#1e1e2e", "image": "...", "opacity": 0.5 }`, not a string and not the fields `backgroundImage` and `backgroundOpacity`.
- **`x` and `y` go together** on a layer: give both or neither. They put a window at a fixed place, and that window no longer follows `direction`, `gap` and `padding`. Its place in `layers` still sets what is in front. Use them only when the user wants overlapping or freely placed windows, and then set them on every window, and set the image `width` and `height`.
- **Limits:** at most 50 windows, 20 texts and 20 images, 20 panes per window, 100,000 characters of code per pane or popover, and 8192 px per image side. A very long or wide snippet hits the size limit: show less code.
