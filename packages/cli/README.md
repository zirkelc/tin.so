# tin.so

The `tin` CLI makes images of code (code screenshots) on your machine, without a browser and without an account. Give it code files, pipe code to it, or give it a JSON spec for an image with several windows, panes and popovers. It saves a PNG or SVG, or copies the image to the clipboard, and prints a link that opens the same image in the [tin.so](https://tin.so) web editor.

It has 11 editor themes such as GitHub, Dracula, Nord and Catppuccin, gradient backgrounds, line highlights, text styles and colors, tabs with file icons, and fixed aspect ratios for social media. An [agent skill](https://github.com/zirkelc/tin.so/tree/main/skills/tin) shows coding agents how to use it.

## Installation

```bash
npx tin.so main.ts        # run it without an installation
npm install -g tin.so     # or install the tin command
```

Node 22.18 or later.

## Usage

```bash
# One file
tin main.ts

# Two files side by side in one window, with tabs
tin main.ts plans.toml --tabs --no-title-bar -o plans.png

# Each file in its own window, with a theme
tin worker.ts main.ts --windows --theme tokyo-night

# Code from stdin, copied to the clipboard
pbpaste | tin --title main.ts --copy

# An image for a post on X
tin main.ts --aspect-ratio 16:9

# A heading at the top of the image
tin main.ts --heading "Lambdas"

# A logo at the bottom right of the image
tin main.ts --image logo.svg --image-height 28 --image-position bottom-right

# A JSON spec, for popovers, highlights and styles
tin spec.json

# An image that tin made, again with another theme
tin auth.png --theme dracula -o auth-dark.png

# Only the editor link, opened in the browser
tin link main.ts --open

# Save your settings as a preset, and use it for the next images
tin preset save brand --theme dracula --background "#2e1065,#a78bfa" --heading @me --heading-position bottom-right
tin main.ts --preset brand
```

Each run prints the file and an `Edit:` link. With `--copy` and no `-o`, it copies the image and writes no file. The image file also contains the spec and the link, so you can drop it into the editor later and change it, or give it to `tin` again with other options. `--no-metadata` turns this off.

## Commands

| Command                | What it does                                                                                   |
| ---------------------- | ---------------------------------------------------------------------------------------------- |
| `tin [render] <input>` | Renders code files, code from stdin or a spec to a PNG or SVG. `render` is the default command |
| `tin link <input>`     | Prints the editor link without an image. `--copy` copies it, `--open` opens it in the browser  |
| `tin preset <action>`  | Saves, lists, shows and removes presets, and sets the default preset. See [Presets](#presets)  |
| `tin themes`           | Lists the themes                                                                               |
| `tin languages`        | Lists the languages                                                                            |
| `tin fonts`            | Lists the fonts                                                                                |
| `tin schema`           | Prints the JSON Schema of the spec, or of a preset with `--preset`                             |
| `tin skill`            | Prints the tin skill and how to add it to a coding agent                                       |
| `tin help [command]`   | Shows the help of tin, or of a command. `tin <command> --help` is the same                     |
| `tin --version`        | Prints the version of tin. `tin -v` is the same                                                |

A file with the name of a command needs a path, such as `./themes`.

## Options

| Option                                      | What it does                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `-o, --output <path>`                       | The output file. A name that ends with `.svg` gives an SVG                                                                                                                                                                                                                                                                                         |
| `-f, --format <png\|svg>`                   | The image format (default: from the output name, else PNG)                                                                                                                                                                                                                                                                                         |
| `-s, --scale <n>`                           | The pixel ratio of a PNG (default: 2)                                                                                                                                                                                                                                                                                                              |
| `-c, --copy`                                | Copies the PNG to the clipboard. Writes no file unless you give `-o`                                                                                                                                                                                                                                                                               |
| `--preset <name>`, `--no-preset`            | Applies a saved preset to `tin` and `tin link` (default: the default preset). The other options win over the preset. `--no-preset` uses no preset, also not the default preset                                                                                                                                                                     |
| `-t, --theme <id>`                          | The theme (default: `github`)                                                                                                                                                                                                                                                                                                                      |
| `-m, --mode <dark\|light>`                  | The color mode (default: dark)                                                                                                                                                                                                                                                                                                                     |
| `--font <id>`                               | The code font (default: the theme font, else JetBrains Mono)                                                                                                                                                                                                                                                                                       |
| `--padding <px>`                            | The space around the windows (default: 64)                                                                                                                                                                                                                                                                                                         |
| `--background <css>`, `--no-background`     | `theme` (default), `transparent`, a hex color, `#from,#to` for a gradient, a CSS gradient such as `"linear-gradient(135deg, #2e1065, #a78bfa)"`, or an ambient background from the colors of the image (`ambient-theme`, `ambient-code`, `ambient-blur`, `ambient-halo`, `ambient-spotlight`, `ambient-stage`). `--no-background` is `transparent` |
| `--background-opacity <0-1>`                | The opacity of the background, from 0 (transparent) to 1 (default)                                                                                                                                                                                                                                                                                 |
| `--line-numbers`                            | Shows line numbers                                                                                                                                                                                                                                                                                                                                 |
| `--aspect-ratio <w:h>`                      | `16:9` for X, `1.91:1` for LinkedIn, `1:1`, `4:5`, `9:16`                                                                                                                                                                                                                                                                                          |
| `--heading <text>`                          | A heading at the top of the image. With a spec, it is a new text layer before the first text of the spec, or at the end                                                                                                                                                                                                                            |
| `--heading-position <place>`                | Puts the heading at a point of the image edge: `top-left`, `top-center` (default), `top-right`, `bottom-left`, `bottom-center` or `bottom-right`, such as `bottom-right` for a handle. The windows stay out of its margin                                                                                                                          |
| `--heading-margin <px>`                     | The space around the heading (default: 24): to the image edges, and to the windows, which move or make the image larger only when they would be inside it                                                                                                                                                                                          |
| `--image <path>`                            | An SVG, PNG or JPEG file at the top of the image. With a spec, it is a new image layer after the last image of the spec, or before the first text, or at the end. The path is relative to the current directory                                                                                                                                    |
| `--image-position <place>`                  | Puts the image at a point of the image edge like `--heading-position`, such as `bottom-right` for a logo. A heading at the same corner stands next to it                                                                                                                                                                                           |
| `--image-margin <px>`                       | The space around the image, like `--heading-margin`                                                                                                                                                                                                                                                                                                |
| `--image-width <px>`, `--image-height <px>` | The size of the image. With one of them, the other follows the aspect ratio of the image. With both, the image takes that size and can stretch                                                                                                                                                                                                     |
| `--tabs`                                    | A tab with the file icon and name above each pane                                                                                                                                                                                                                                                                                                  |
| `--no-title-bar`                            | Hides the title bar with the window controls                                                                                                                                                                                                                                                                                                       |
| `--no-frame`                                | No window. The code goes directly on the background, for a theme that allows it, such as `vercel`. The editor themes always show the window                                                                                                                                                                                                        |
| `--controls <gray\|color>`                  | The colors of the window controls (default: gray)                                                                                                                                                                                                                                                                                                  |
| `--window-background <color>`               | The color of the windows, as a hex color such as `#1e1e2e` (default: the color of the theme)                                                                                                                                                                                                                                                       |
| `--split <row\|column>`                     | Panes side by side or below each other (default: row)                                                                                                                                                                                                                                                                                              |
| `--windows`                                 | Each file in its own window                                                                                                                                                                                                                                                                                                                        |
| `--direction <column\|row>`                 | Windows below each other or side by side (default: column)                                                                                                                                                                                                                                                                                         |
| `--title <name>`, `-l, --language <id>`     | The file name and the language of code from stdin or `--code`                                                                                                                                                                                                                                                                                      |
| `--code <text>`                             | Code as text, or `-` for code from stdin. It is never read as a spec                                                                                                                                                                                                                                                                               |
| `--spec`, `--no-spec`                       | Reads the input as a spec, or as plain code (default: detect)                                                                                                                                                                                                                                                                                      |
| `--no-metadata`                             | Writes no spec and no link into the image                                                                                                                                                                                                                                                                                                          |
| `--open`                                    | Opens the link in the browser. Only for `tin link`                                                                                                                                                                                                                                                                                                 |
| `--json`                                    | Prints the result as JSON. `tin link --json` prints `{ link, copied, opened }`                                                                                                                                                                                                                                                                     |

`tin --help` has the full list. An unknown option is an error that names the closest option.

## Presets

A preset is a named set of image settings. Save it once, and apply it to each new image with `--preset`, or make it the default preset.

```bash
# From options
tin preset save brand --theme dracula --background "#2e1065,#a78bfa" --controls color --heading @me --heading-position bottom-right

# From a spec or an image that tin made, with only some groups of settings
tin preset save launch launch.png --only theme,background,layers

tin main.ts --preset brand
tin main.ts --preset brand --mode light   # the options win over the preset

tin preset default brand                  # tin uses brand without --preset
tin preset default --clear
tin preset list
tin preset show brand
tin preset remove brand
```

- A preset holds groups of settings: `theme`, `mode` (dark or light), `background` (background, opacity, background picture), `font`, `spacing` (padding, gap, direction), `size` (aspect ratio, width, height), `window` (frame, title bar, tabs, controls, window color, line numbers) and `layers` (texts and images, such as a handle or a logo). `tin preset save` never keeps the windows of the input, which hold the code.
- Without `--only`, a preset keeps each group that has a value. When a preset applies, it sets all fields of its groups, so a field of such a group that the preset does not have goes back to its default. The groups that it does not hold stay as they are.
- The order is: the spec, then the preset, then the options. So a preset changes the settings of a spec or of an image that tin made. `--heading` and `--image` add a text or an image next to those of the preset.
- The window style of a preset comes from the first window, and applies to each window of the image.
- `save` reads the settings from the options, or from an input and the options. `-` reads a spec from stdin. Without an input, it reads no stdin. A saved preset never gets the settings of the default preset. A preset with the same name is replaced.
- `tin preset default` without a name prints the default preset. When you remove the default preset, there is no default preset.
- The texts and images of a preset get the key `"x-preset": "<name>"` in the spec. When a preset with texts or images applies to an image that already has texts or images of a preset, it replaces them. So `tin image.png --preset brand` does not add a second logo.
- Each preset is a folder `$XDG_CONFIG_HOME/tin/presets/<name>/`, else `~/.config/tin/presets/<name>/`, with a `preset.json` and its pictures as files (`background.<ext>`, `image-1.<ext>`). The `"$schema"` of `preset.json` is `https://tin.so/schema/preset/v3.json`, so an editor such as VS Code checks the file and completes its fields. `tin schema --preset` prints this schema. A picture from an https URL stays a URL. The default preset is in `config.json` in the folder above. A preset name has lowercase letters, digits and dashes.

## Specs

A spec is JSON that describes the whole image: its layers (windows, texts and images), the panes of each window, and the code of each pane with its highlights, styles and popovers. JSON on stdin or in a `.json` file is a spec only when its `"$schema"` is the URL of the tin spec schema, or with `--spec`. Other text, also other JSON, is code.

```bash
tin -o hover.png <<'EOF'
{
  "$schema": "https://tin.so/schema/v3.json",
  "layers": [
    {
      "type": "window",
      "panes": [
        {
          "title": "user.ts",
          "code": "const user = await getUser(id);",
          "marks": [{ "line": 1, "match": "user", "style": "underline" }],
          "annotations": [{ "line": 1, "match": "user", "code": "const user: { id: string }" }]
        }
      ]
    }
  ]
}
EOF
```

The order of `layers` is the paint order: a later layer is in front of an earlier one. It is also the flow order: windows without `x` and `y` follow `direction` and `gap` in this order. Texts and images at one point of the image edge (`position`) stack in this order at a center point, and stand side by side in a corner, the first nearest to the corner. `--image` goes before `--heading`, so a logo and a heading in the same corner have the logo in the corner. A spec of an older version still works when its `$schema` URL or `v` gives the version: `tin` changes it into the latest version for the image and the link. A spec without both is of the latest version.

`tin schema` prints the full JSON Schema, with a description, a default and the limits of each field. The [`@tin.so/core`](https://www.npmjs.com/package/@tin.so/core) README has an overview.

## Images

In a spec, the `src` of an image and the `image` of the `background` can be a path to an SVG, PNG or JPEG file, relative to the spec file (or to the current directory for a spec from stdin), or an https URL. A spec from the metadata of an image reads no files: give its images as data URLs or URLs. The CLI loads a URL before it renders, and stops with an error when the URL does not load. The editor link keeps the URLs, but not the data of image files: there, an image from a file shows a placeholder of its size.

## Environment

- `TIN_APP_URL` changes the web editor of the links (default: `https://tin.so/`).
- `XDG_CONFIG_HOME` changes the folder of the presets (default: `~/.config`).
- `--copy` uses `osascript` on macOS, `wl-copy` or `xclip` on Linux, and PowerShell on Windows. `tin link --copy` uses `pbcopy` on macOS, `wl-copy` or `xclip` on Linux, and `clip` or PowerShell on Windows.
- `tin link --open` uses `open` on macOS, `xdg-open` on Linux, and `start` on Windows.

## License

MIT
