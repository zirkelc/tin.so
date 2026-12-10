<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="apps/web/public/logo-dark.svg">
    <img alt="tin.so" src="apps/web/public/logo-light.svg" height="64">
  </picture>
</h1>

<p align="center"><strong>Beautiful code images. For humans and agents.</strong></p>

<p align="center">
  <a href="https://tin.so">Web editor</a> ·
  <a href="#cli">CLI</a> ·
  <a href="#agent-skill">Agent skill</a> ·
  <a href="#the-spec">Spec</a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/tin.so"><img alt="npm" src="https://img.shields.io/npm/v/tin.so?color=6e40c9"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-6e40c9"></a>
</p>

<p align="center">
  <img alt="Two files in one window, with a popover that shows the type of a variable and a highlighted line" src="docs/images/hero.png" width="860">
</p>

tin.so makes images of code that show more than one snippet: split panes, stacked windows and popovers that point to a word. Highlight lines, give any part of the code a style or a color, and pick one of 12 themes and a background. People use the [web editor](https://tin.so), and agents use the [CLI](#cli) and the [agent skill](#agent-skill). Both use the same renderer, so they make the same image without a server or a browser.

## Web editor

<p align="center">
  <img alt="The tin.so web editor with the image settings on the left and a code window on a gradient background" src="docs/images/editor.png" width="860">
</p>

Open [tin.so](https://tin.so), type or paste your code into the window, and save a PNG or SVG. You need no account, and your code stays in your browser: the image renders on your computer, and a shared link keeps the image in the URL fragment, which never goes to a server.

## Features

### Several snippets in one image

<p align="center">
  <img alt="Two windows that overlap: an editor with index.html above main.tsx, and a terminal" src="docs/images/layout.png" width="560">
</p>

- Split a window into panes, side by side or below each other.
- Put several windows below each other or side by side.
- Place windows anywhere in a free layout, where they can overlap.
- Resize the image at its edges.

### Arrange windows

- Move and resize windows, panes and popovers with the mouse. A moved window, text or image and the edges of a resized window snap to the center of the image and to the edges and centers of the other windows, texts, images and popovers. While you move a window, a text or an image, lines show its distances in pixels to the four edges of the image.
- Select several windows, then align or distribute them. Center one window, text or image in the image with the buttons in its toolbar.
- Change the order of overlapping windows, texts and images, as in Figma.
- Duplicate, copy and paste windows, also between browser tabs.
- Remove all windows, also the last one. The image keeps its size, and the "Add window" button below it adds a new window.
- Fit a window to its code, or give all panes of a window the same size.
- Zoom in and out, and move around a zoomed image with the hand tool.

### Popovers

<p align="center">
  <img alt="A popover below the word fetch that shows the signature of the function, in light mode" src="docs/images/popover.png" width="700">
</p>

A popover points to a word in the code and looks like the hover card of an editor. Use it to show a type, a signature or a value next to the code that uses it.

- Right-click a word and choose "Add popover". The popover adds no mark on the word: underline it with ⌘U when you want a line.
- A popover has its own code and language.
- A popover stays on its line when you edit the code.
- Move a popover anywhere in the pane, or attach it to its line again.

### Highlights, styles and colors

<p align="center">
  <img alt="Code with line numbers, a highlighted line, a bold yellow number, a struck-through comment, a green fill and an underlined pink word" src="docs/images/marks.png" width="560">
</p>

- Highlight lines, in the default color or in a color such as blue for a note or red for an error.
- Bold, italic, underline, strikethrough and a wavy error line on any part of a line. An underline or a strikethrough has one color over the whole part: the color of the mark, else the text color of the theme.
- Text colors and highlighter fills from a palette, or any color from a color picker with a hue slider, RGB fields and an eyedropper.
- Line numbers for all panes or for one pane.

### Themes

<p align="center">
  <img alt="The same function in all 12 themes" src="docs/images/themes.png" width="860">
</p>

- 11 editor themes with the exact colors of the original: Ayu, Catppuccin, Dracula, GitHub, Night Owl, Nord, One Dark, Solarized, Tokyo Night, Vitesse and VS Code.
- A Vercel theme, inspired by the code blocks of Vercel and the Vercel theme of ray.so, with grid lines around code without a window. tin.so is not affiliated with Vercel.
- A dark and a light variant of each theme.
- 9 code fonts: JetBrains Mono, Geist Mono, IBM Plex Mono, Fira Code, Roboto Mono, Commit Mono, Space Mono, Source Code Pro and Google Sans Code.
- Point to a theme, a background or a font to preview it on the image.

### Backgrounds

<p align="center">
  <img alt="The background presets: gradients, meshes and solid colors" src="docs/images/backgrounds.png" width="860">
</p>

- Gradients, meshes, solid colors, a color picker, and your own CSS gradients.
- Ambient backgrounds in the colors of the theme or of the code.
- An opacity slider, down to a transparent image.

### Sizes for social media

<p align="center">
  <img alt="A Python window in the Catppuccin theme on a violet gradient, in the 16:9 format" src="docs/images/social.png" width="560">
</p>

- Aspect ratio presets for X, YouTube, Open Graph, LinkedIn, Instagram, Stories, TikTok and slides.
- Any aspect ratio from 1:10 to 10:1 in a spec.

### Windows

<p align="center">
  <img alt="Four windows side by side in the Dracula theme: a terminal with gray controls, a window with color controls and a tab, a window with only a tab, and a window without a title bar" src="docs/images/windows.png" width="860">
</p>

- A title bar with a title, a solid title bar, or no title bar.
- Gray window controls, or red, yellow and green as in macOS.
- A tab for each pane, with the file name and a language icon.
- Edit titles and file names directly in the image.

### Code

<p align="center">
  <img alt="One window with Rust, Python and SQL side by side in the One Dark theme, each tab with the icon of its language" src="docs/images/code.png" width="860">
</p>

- Type the code directly in the image.
- Syntax highlighting with Shiki for all its languages, found from the file name.
- Terminal output with its colors, for example from `git diff --color | tin`.
- An example for each of the 242 languages.
- Format the code with Prettier.
- Edit the full spec as JSON.

### Texts and images

- Add a text, such as a title, and edit it directly in the image. Shift+Enter starts a new line. While you type, a centered text keeps its center and a right-aligned text keeps its right edge.
- Set the font (Inter, Geist or the code font), the size, the weight, the alignment and the color of a text, from the solid colors of the backgrounds or any color from the color picker.
- Add an SVG, PNG or JPEG image, such as a logo, with the button, a drop or a paste. Resize it at its corner and set its opacity. Replace its file with a double-click on it or in its settings, and it keeps its place and its width or height. The other side follows the new file. A large PNG or JPEG gets smaller, so that the link can hold it.
- Add a text or an image with the buttons below the image or from the right-click menu of the background. Drag texts and images anywhere. They snap to the center and to the other windows, texts, images and popovers.
- Select windows, texts and images together with Shift-click or a box, then move, align, distribute or center them in the image as a group.
- Duplicate, copy and paste, and remove texts and images, with the context menu or the shortcuts. The toolbar also has a remove button.
- `--heading "Title"` in the CLI puts a title at the top of the image, and `--image logo.svg` adds an image file, with `--image-width` or `--image-height` for its size. `--heading-position` and `--image-position` put them in a row higher or lower than the windows in the image, at their left edge, center or right edge: `top-left`, `top-center`, `top-right`, `bottom-left`, `bottom-center` or `bottom-right`. A spec has `texts` and `images`: without `x` and `y`, a text or an image goes in a row higher or lower than the windows, and the image grows for it. Its `z` sets only what is in front where layers cover each other. In the CLI, an image can be a path to a file.

### Layers

- One list of all windows, texts and images, with the front layer at the top. Drag a row, or use its arrow buttons, to put a layer in front or behind. The context menu of a window, a text, an image or a selected group also has Bring to front, Bring forward, Send backward and Send to back. A spec keeps the order in the field `z`.
- A selected window, text or image opens its settings in the list. A text has its text, font, weight, size, color, alignment and opacity there, and an image has its file, width, height and opacity. The popovers of a window are below it, and a popover is painted in front of its window. Of the windows after it, only a window that overlaps its window hides it.

### Export

- Save a PNG (1x, 2x or 4x) or an SVG, or copy the image to the clipboard.
- The SVG contains the fonts, so it looks the same everywhere.
- The image file holds its spec. Drop it into the editor to edit it again, or render it again with the CLI.

### Share

- Copy a link that opens the same image in the editor. The image is in the URL fragment, so it never goes to a server.
- Undo and redo every change.

### Keyboard shortcuts

| Keys             | Action                                                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------------------ |
| ⌘B, ⌘I, ⌘U, ⌘⇧X  | Bold, italic, underline, strikethrough                                                                             |
| ⇧⌥F              | Format the code                                                                                                    |
| ⌥-click          | Highlight a line                                                                                                   |
| ⌘Z, ⇧⌘Z          | Undo and redo a change of the image. In a text field, they undo and redo the typing                                |
| ⌘A, Esc          | Select all windows, texts and images, clear the selection                                                          |
| Esc in a field   | Leave the code or title field. The window stays selected, so that the arrow keys move it                           |
| ←, →, ↑, ↓       | Move the selection by 1 px, or by 10 px with Shift. Lines show its distances to the edges of the image             |
| ⌘D               | Duplicate the selected window, text or image                                                                       |
| ⌘C, ⌘V           | Copy and paste windows, texts and images. Paste an image file to add it as an image                                |
| ⌘], ⌘⇧], ⌘[, ⌘⇧[ | Bring the selection forward or to front, or send it backward or to back. In a text field, the field keeps the keys |
| ⌫                | Remove the selected windows, texts, images or popover                                                              |
| V, H             | Select tool, hand tool                                                                                             |
| Space + drag     | Move around the image                                                                                              |
| ?                | Show all shortcuts                                                                                                 |

## CLI

The `tin` CLI renders code files, code on stdin or a JSON spec to a PNG or SVG on your machine, with no browser and no account. Every image comes with a link that opens the same image in the web editor, so a person can change it by hand.

```bash
npx tin.so main.ts        # run it without an installation
npm install -g tin.so     # or install the tin command
```

It needs Node 22.18 or later.

```bash
# One file
tin main.ts

# Two files side by side in one window, with tabs
tin schema.ts route.ts --tabs --no-title-bar -o api.png

# Each file in its own window, with a theme
tin worker.ts main.ts --windows --theme tokyo-night

# Code from the clipboard, copied back as an image
pbpaste | tin --title main.ts --copy

# An image for a post on X
tin main.ts --aspect-ratio 16:9 --background "linear-gradient(135deg, #1e1b4b, #f472b6)"

# A spec, for popovers, highlights and styles
tin spec.json

# An image that tin made, again with another theme
tin auth.png --theme dracula -o auth-dark.png

# Only the editor link, opened in the browser
tin link main.ts --open
```

| Command                | What it does                                                                                   |
| ---------------------- | ---------------------------------------------------------------------------------------------- |
| `tin [render] <input>` | Renders code files, code from stdin or a spec to a PNG or SVG. `render` is the default command |
| `tin link <input>`     | Prints the editor link without an image. `--copy` copies it, `--open` opens it in the browser  |
| `tin themes`           | Lists the themes                                                                               |
| `tin languages`        | Lists the languages                                                                            |
| `tin fonts`            | Lists the fonts                                                                                |
| `tin schema`           | Prints the JSON Schema of the spec                                                             |
| `tin skill`            | Prints the agent skill and how to add it                                                       |
| `tin help [command]`   | Shows the help of tin, or of a command. `tin <command> --help` is the same                     |
| `tin --version`        | Prints the version of tin. `tin -v` is the same                                                |

- Render several files in one image: one pane per file, or one window per file with `--windows`.
- Pipe code from the clipboard or another command, and copy the image back with `--copy`.
- Options set the theme, mode, font, background, padding, line numbers and aspect ratio, and add a heading (`--heading`) or an image such as a logo (`--image`).
- The CLI prints the saved file and an editor link, or JSON with `--json`.
- An error names the closest option, theme or font, and an invalid spec gives a list of all its problems.

The [CLI README](packages/cli/README.md) lists all options.

## Agent skill

The [tin skill](skills/tin/SKILL.md) shows coding agents such as Claude Code, Codex and Cursor how to use the CLI. With the skill, you can ask your agent for "an image of this function for X" or "the schema and the route side by side, with the type of `user` as a popover", and the agent writes the command or the spec, renders the image and gives you the file and the editor link.

```bash
npx skills add zirkelc/tin.so
```

In Claude Code, you can install the skill as a plugin:

```
/plugin install tin --marketplace zirkelc/tin.so
```

### Agents in a browser

The web editor has a versioned API on `window.tin` for agents that drive a browser instead of the CLI: read and set a spec, wait until the first image is ready, and export an image, with or without the spec in the file.

```js
await window.tin.ready;
await window.tin.setSpec(spec); // rejects with the issues of an invalid spec
const { dataUrl, width, height } = await window.tin.export({ format: "png", scale: 2 });
```

## The spec

A spec is JSON that describes the whole image: its windows, the panes of each window, and the code of each pane with its highlights, styles and popovers. The web editor, the CLI, the links and the image files all use the same spec. This spec makes the image at the top of this README, without the code of `schema.ts`:

```json
{
  "$schema": "https://tin.so/schema/v1.json",
  "windows": [
    {
      "tabs": true,
      "titleBar": false,
      "panes": [
        { "title": "schema.ts", "code": "import { z } from \"zod\";\n…" },
        {
          "title": "route.ts",
          "code": "import { User } from \"./schema\";\n…",
          "highlight": [4],
          "marks": [{ "line": 4, "match": "user", "style": "underline" }],
          "annotations": [{ "line": 4, "match": "user", "code": "const user: {\n  id: string;\n…" }]
        }
      ]
    }
  ]
}
```

- [`packages/core/src/spec.ts`](packages/core/src/spec.ts) defines the spec. Its JSON Schema is at `https://tin.so/schema/v1.json`, and `tin schema` prints it. A spec file with `"$schema"` gets checks and completion in editors such as VS Code.
- The spec has a version, so old links and image files keep working when the spec changes.
- Keys that start with `x-` hold data of other tools. The renderer ignores them.

The [spec reference of the skill](skills/tin/references/spec.md) explains every field with examples.

## Development

```bash
pnpm install
pnpm dev     # starts the web editor on http://localhost:5173
pnpm ready   # check, build and test everything
```

[docs/development.md](docs/development.md) describes the packages, the tests, the image scripts and the deploy. [docs/releases.md](docs/releases.md) describes the releases.

## License

[MIT](LICENSE). The editor themes come from their projects, most of them through Shiki (MIT or Apache 2.0), the file icon from Lucide (ISC), the language icons from Simple Icons (CC0), and the fonts are under the SIL Open Font License, except Commit Mono (MIT). See [`packages/core/THIRD_PARTY_NOTICES.md`](packages/core/THIRD_PARTY_NOTICES.md).

<!--
TODO (not shown on GitHub)

- Raycast extension: make a code image from the selected text or the clipboard, with the CLI or the core package.
- VS Code extension: make a code image of the selected code, with the file name and the language of the editor.
- PWA: install the web editor as an app, with offline use and the share target for code and images.
- Hidden watermark: a weak pattern in the pixels of a PNG that marks it as made with tin.so (about 32 bits: a marker and a version, no user or image ID). Phase 1 survives JPEG at the same size (8×8 DCT blocks, repeated bits, a `tin detect` command and a check on drop in the editor), about 1 to 2 days. Phase 2 survives scaling, cropping and screenshots (a sync pattern or a scale search), about a week, with an open result. Risk: noise or banding in the smooth gradients and flat panels of code images. The privacy notice must mention it. A cheap alternative is an optional visible "tin.so" text in a corner.
- Saved preferences: the web editor and the CLI keep the last theme, mode, background, font and other image settings as local state, so a user does not have to give them again. The editor keeps them in the browser storage (it keeps only the export format now). The CLI keeps them in a config file, for example `~/.config/tin/config.json`, with a command to show and reset them. A value in a spec or an option always comes first. Open question: does the CLI save the values of each run, or only the values that `tin config set` writes, so that the output of an agent does not change from one run to the next?
-->
