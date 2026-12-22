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

### Windows

<p align="center">
  <img alt="Four windows of a to-do app side by side in the Dracula theme: a SQL window with a title and gray controls, a TypeScript window with color controls and a tab, a React window with only a tab, and a CSS window without a title bar" src="docs/images/windows.png" width="860">
</p>

- Split a window into panes, side by side or below each other.
- Put several windows below each other or side by side, or anywhere in a free layout, where they can overlap.
- A title bar with a title, a solid title bar, or no title bar.
- Gray window controls, or red, yellow and green as in macOS. A click on the controls in the image changes them.
- A tab for each pane, with the file name and the icon of the language, another icon or no icon.
- Edit titles and file names directly in the image.

### Arrange windows

<p align="center">
  <img alt="The editor while a window moves: a dashed line shows that its top snaps to the top of the other window, and blue lines show its distances to the four edges of the image" src="docs/images/arrange.png" width="860">
</p>

- Move and resize windows, panes and popovers with the mouse. A moved window, text or image and the edges of a resized window snap to the center of the image and to the edges and centers of the other windows, texts, images and popovers. While you move a window, a text or an image, lines show its distances in pixels to the four edges of the image.
- Select several windows, texts and images with Shift-click or a box, then move them as a group, align them, or distribute three or more of them. Center one window, text or image in the image with the buttons in its toolbar.
- Change the order of overlapping windows, texts and images, as in Figma. The same order sets the order of the windows in the flow, and of the texts and images at one point of the image edge: stacked at a center point, side by side in a corner.
- Duplicate, copy and paste windows, texts and images, also between browser tabs.
- Remove all windows, also the last one. The image keeps its size, and the "Add window" button below it adds a new window.
- Fit a window or a popover to its code from its context menu or with a double-click on a resize handle. A window also has a toolbar button for it. Give all panes of a window the same size with its toolbar button, or fit two panes to their code with a double-click on the divider between them.
- Resize the image at its edges.
- Zoom in and out, and move around a zoomed image with the hand tool.

### Popovers

<p align="center">
  <img alt="A popover below the word fetch that shows the signature of the function, in light mode" src="docs/images/popover.png" width="700">
</p>

A popover points to a word in the code and looks like the hover card of an editor. Use it to show a type, a signature or a value next to the code that uses it.

- Select a word, right-click it and choose "Add popover". The popover adds no mark on the word: underline it with ⌘U when you want a line.
- A popover has its own code and language.
- A popover stays on its line when you edit the code.
- Move a popover anywhere in the pane. A double-click on it attaches it to its line again.

### Highlights, styles and colors

<p align="center">
  <img alt="Code with line numbers, a highlighted line, a bold yellow number, a struck-through comment, a green fill and an underlined pink word" src="docs/images/marks.png" width="560">
</p>

- Highlight lines, in the color of the theme or in blue, red, green, yellow or purple, for example blue for a note or red for an error. The image shows a color while you point to it in the menu.
- Bold, italic, underline, strikethrough and a wavy error line on any part of a line. An underline or a strikethrough has one color over the whole part: the color of the mark, else the text color of the theme.
- Text colors and highlighter fills from a palette, or any color from a color picker with a hue slider, RGB fields and an eyedropper.
- Remove the styles and colors of the selected code with "Clear styles" in the right-click menu.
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
  <img alt="The background presets in groups: gradients, meshes and solid colors, and the ambient backgrounds behind a code window" src="docs/images/backgrounds.png" width="860">
</p>

- Gradients, meshes and solid colors, from near black to white, a color picker, and your own CSS gradients.
- Ambient backgrounds from the image: glows of the colors of the theme or of the code, a blurred copy of the code, and a halo, a spotlight or a stage in the main color of the theme.
- An opacity slider, down to a transparent image.
- A background that you chose stays when you change the theme. "Theme default" next to the Background label goes back to the background of the theme.
- A picture as the background: upload an SVG, PNG or JPEG or enter its https URL in the Custom tab of the background panel, or right-click an image layer and choose "Use as background", which moves the picture from the layer to the background. The picture fills the image and keeps its aspect ratio, so its edges can be cut off. In a spec, it is `background.image`, and in a spec file for the CLI it can be a path to a file.

### Sizes for social media

<p align="center">
  <img alt="A Python window in the Catppuccin theme on a violet gradient, in the 16:9 format" src="docs/images/social.png" width="560">
</p>

- Aspect ratio presets for X, YouTube, Open Graph, LinkedIn, Instagram, Stories, TikTok and slides.
- Any aspect ratio from 1:10 to 10:1 in a spec.

### Code

<p align="center">
  <img alt="One window with Rust, Python and SQL side by side in the One Dark theme, each tab with the icon of its language" src="docs/images/code.png" width="860">
</p>

- Type the code directly in the image. Tab and Shift+Tab indent and outdent the selected lines.
- Syntax highlighting with Shiki for all its languages, found from the file name.
- Terminal output with its colors, for example from `git diff --color | tin`.
- An example for each of the 242 languages.
- Format the code with Prettier.
- Edit the full spec as JSON.

### Texts

<p align="center">
  <img alt="A bold title and a gray subtitle above a code window, and a handle in a code font below it at the right" src="docs/images/texts.png" width="560">
</p>

- Add a text, such as a title, and edit it directly in the image. Shift+Enter starts a new line, and Enter or Esc ends the edit. While you type, a centered text keeps its center and a right-aligned text keeps its right edge.
- Set the font (Inter, Geist or the code font), the size, the weight, the alignment, the opacity and the color of a text, from the solid colors of the backgrounds or any color from the color picker.
- Put a text or an image at a point of the image edge with the Position buttons in its settings: `top-left`, `top-center` (the default), `top-right`, `bottom-left`, `bottom-center` or `bottom-right`, for example a handle or a logo at the bottom right. Its margin (24 px by default) is the space to the image edges and to the windows: the windows move, or the image grows, only when a window would be inside the margin. Free keeps the layer where you move it, and a move makes the place free.
- Several texts and images at one point: at a center point, they stack in the order of the layer list, and in a corner, they stand side by side, the first nearest to the corner. Between two of them, only the larger of their two margins counts.
- `--heading "Title"` in the CLI puts a title at the top of the image. `--heading-position` puts it at another point, such as `bottom-right` for a handle, and `--heading-margin` sets its margin.
- In a spec, a text is a layer with `"type": "text"`: `position` and `margin` place it at the image edge, or `x` and `y` at a free place. `align` aligns its lines, by default to the side of its position. A layer with `position` and also `x` and `y` is an error.

### Images

<p align="center">
  <img alt="The tin.so logo above a Go window, and a large faded copy of the icon behind the window" src="docs/images/images.png" width="460">
</p>

- Add an SVG, PNG or JPEG image, such as a logo, with the button, a drop anywhere in the editor or a paste. The image keeps the full resolution of its file.
- Load an image from an https URL with the Image URL field in the settings of the image. The browser can load it only when its server allows other sites to load it. If it does not, the editor asks you to download the image and upload the file.
- Resize an image at its corner and set its opacity.
- Replace its file with a double-click on it or in its settings, and it keeps its place and its width or height. The other side follows the new file.
- `--image logo.svg` in the CLI adds an image file, with `--image-width` or `--image-height` for its size, `--image-position` for its point of the image edge, with the same values as `--heading-position`, and `--image-margin` for its margin.
- In a spec, an image is a layer with `"type": "image"`, with `position` and `margin` or `x` and `y`, as a text. Its `src` is a data URL or an https URL, and in the CLI also a path to a file. An image without `src` shows a placeholder, which is square unless the spec sets its width and its height.

### Texts and images together

- Add a window, a text or an image with the buttons below the image, the + menu of the layer list, or the right-click menu of the background. Drag texts and images anywhere. They snap to the center and to the other windows, texts, images and popovers.
- Duplicate texts and images with the context menu or ⌘D, remove them with the context menu, the toolbar or ⌫, and copy and paste them with ⌘C and ⌘V.

### Layers

- One list of all windows, texts and images, with the front layer at the top. Drag a row, or use its arrow buttons, to put a layer in front or behind. Shift-click or ⌘-click selects several rows. The context menu of a window, a text or an image also has Bring to front, Bring forward, Send backward and Send to back, and so does the menu of a selected group when you right-click one of its windows. A spec keeps this order in its `layers` list, from the back to the front. Windows without a fixed place take their place in the flow from it, and texts and images at one point of the image edge stack in this order, or stand side by side in a corner.
- A selected window, text or image opens its settings in the list. A text has its text, font, weight, size, color, alignment, position, margin and opacity there, and an image has its file or URL, width, height, position, margin and opacity. The popovers of a window are below it, and a popover is painted in front of its window. Of the windows after it, only a window that overlaps its window hides it. A text or an image after it is in front of it.

### Presets

- Save the settings of the image as a named preset with "Save as preset…" in the Presets menu of the toolbar. Select which settings the preset keeps: the theme, the mode (dark or light, apart from the theme, so that a preset can work in both modes), the background, the font, the spacing, the size, the window style with the window color and the line numbers, and each layer: a window with its code, a text or an image (for example a handle or a logo). The dialog shows only the settings that the image has, and all layers in the order of the layer list.
- Apply a preset from the same menu. A dialog shows the settings and the layers of the preset, all checked: uncheck what the image keeps. Each checked group of settings replaces the same group in the image, and the other groups stay. The window style of the first window, with its color, goes to all windows. The layers of the preset are added to the image and replace the layers that an earlier preset added, so the image never gets a second logo. Undo removes the whole preset in one step.
- Make a preset the default preset with its star: a new image starts with it. A link opens without it. The presets stay in the browser (IndexedDB), with their pictures. A PNG or JPEG picture with a side longer than 2048 px is scaled down when the preset saves it. A link does not hold uploaded pictures, but when it opens in a browser that has the preset, the images and the background of the preset get their pictures from it. The CLI has its own presets: `tin preset save` can read an image that the editor exported.

### Export

- Save a PNG (1x, 2x or 4x) or an SVG, or copy the image to the clipboard. The export menu keeps your last choice.
- The SVG contains the fonts, so it looks the same everywhere.
- The image file holds its spec, unless you turn off "Embed the spec" in the export menu. Drop the file into the editor to edit it again, or render it again with the CLI.

### Share

- Copy a link that opens the same image in the editor. The image is in the URL fragment, so it never goes to a server.
- A link holds the URLs of images, but not the files that you uploaded, so that it stays short. An uploaded image shows a placeholder of the same size when the link opens, and a double-click on the placeholder uploads the file again. An uploaded background picture is not in the link either, so the link shows only the background behind it. A browser that has the preset that added a picture gets the picture back from the preset (see Presets). The same applies to the link in an exported image.
- Undo and redo the last 100 changes.

### Install as an app

- Install the web editor as an app from your browser, for example with the install button in the address bar of Chrome or with File > Add to Dock in Safari.
- After the first visit, the editor opens, renders and exports without a network. A language, a theme or a font loads from the network the first time you use it, and then also works offline. An update of tin.so removes these files from the cache, so each one loads again the next time you use it.
- Open a code file with the app that you installed from Chrome or Edge, for example with Open With in the Finder. The code replaces the image in the editor, and the file name becomes the file name in the window and sets the language.
- On Android and ChromeOS, share code from another app to the installed app. The code replaces the image in the editor. If the shared title is a file name, such as `main.py`, it becomes the file name in the window and sets the language.

### Keyboard shortcuts

| Keys                                | Action                                                                                                                        |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| ⌘B, ⌘I, ⌘U, ⌘⇧X                     | Bold, italic, underline, strikethrough                                                                                        |
| ⇧⌥F                                 | Format the code of the pane that you edit                                                                                     |
| Tab, ⇧Tab                           | Indent and outdent the selected lines                                                                                         |
| ⌥-click                             | Highlight a line                                                                                                              |
| Right-click on code                 | Highlights, popovers and "Clear styles"                                                                                       |
| ⌘Z, ⇧⌘Z or Ctrl+Y                   | Undo and redo a change of the image, also in a code field. In a title, file name or text field, they undo and redo the typing |
| ⌘A, Esc                             | Select all windows, texts and images, clear the selection                                                                     |
| Shift-click, drag on the background | Add an item to the selection, select the items in a box                                                                       |
| Esc in a field                      | Leave the code or title field. The window stays selected, so that the arrow keys move it                                      |
| Enter or Esc in a text              | End the edit of a text. Shift+Enter starts a new line                                                                         |
| ←, →, ↑, ↓                          | Move the selection by 1 px, or by 10 px with Shift. Lines show its distances to the edges of the image                        |
| Double-click on a resize handle     | Fit the window or the popover to its code, or the whole image to its windows                                                  |
| ⌘D                                  | Duplicate the selected window, text or image                                                                                  |
| ⌘C, ⌘V                              | Copy and paste the selected windows, texts and images. Paste an image file to add it as an image                              |
| ⌘], ⌘⇧], ⌘[, ⌘⇧[                    | Bring the selection forward or to front, or send it backward or to back. In a text field, the field keeps the keys            |
| ⌫                                   | Remove the selected windows, texts, images or popover                                                                         |
| V, H                                | Select tool, hand tool                                                                                                        |
| Space + drag                        | Move around the image                                                                                                         |
| Drop a file                         | Edit an image that tin.so exported, or add an SVG, PNG or JPEG image                                                          |
| ?                                   | Show all shortcuts                                                                                                            |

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

# Code as an argument, saved as an SVG
tin --code 'console.log("hi")' --title hi.js -o hi.svg

# Only the editor link, opened in the browser
tin link main.ts --open
```

| Command                | What it does                                                                                   |
| ---------------------- | ---------------------------------------------------------------------------------------------- |
| `tin [render] <input>` | Renders code files, code from stdin or a spec to a PNG or SVG. `render` is the default command |
| `tin link <input>`     | Prints the editor link without an image. `--copy` copies it, `--open` opens it in the browser  |
| `tin preset <action>`  | Saves, lists, shows and removes presets, and sets the default preset                           |
| `tin themes`           | Lists the themes                                                                               |
| `tin languages`        | Lists the languages                                                                            |
| `tin fonts`            | Lists the fonts                                                                                |
| `tin schema`           | Prints the JSON Schema of the spec, or of a preset with `--preset`                             |
| `tin skill`            | Prints the agent skill and how to add it                                                       |
| `tin help [command]`   | Shows the help of tin, or of a command. `tin <command> --help` is the same                     |
| `tin --version`        | Prints the version of tin. `tin -v` is the same                                                |

- Render several files in one image: one pane per file, or one window per file with `--windows`.
- Pipe code from the clipboard or another command, and copy the image back with `--copy`.
- Options set the theme, mode, font, background, window color, padding, line numbers and aspect ratio, and add a heading (`--heading`) or an image such as a logo (`--image`), at a point of the image edge, such as a corner (`--heading-position`, `--image-position`), with a margin (`--heading-margin`, `--image-margin`).
- Save your image settings as a preset (theme, mode, background, font, spacing, size, window style with the window color, a handle or a logo) with `tin preset save`, and apply it with `--preset`, or make it the default preset. The texts and images of a preset replace the texts and images that an earlier preset added, so the image never gets a second logo.
- The CLI prints the saved file and an editor link, or JSON with `--json`. With `--copy` and no `-o`, it copies the image and saves no file.
- Each PNG or SVG holds its spec, so that the editor and the CLI can open it again. `--no-metadata` leaves the spec out.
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
await window.tin.setSpec(spec); // an invalid spec rejects with an error that lists its issues in `issues`
const { dataUrl, width, height } = await window.tin.export({ format: "png", scale: 2 });
```

## The spec

A spec is JSON that describes the whole image: its layers (windows, texts and images), the panes of each window, and the code of each pane with its highlights, styles and popovers. The web editor, the CLI, the links and the image files all use the same spec. This spec makes the image at the top of this README, with the code of the panes shortened:

```json
{
  "$schema": "https://tin.so/schema/v3.json",
  "layers": [
    {
      "type": "window",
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

- [`packages/core/src/spec.ts`](packages/core/src/spec.ts) defines the spec and the preset. The JSON Schema of the spec is at `https://tin.so/schema/v3.json`, and `tin schema` prints it. The JSON Schema of a preset is at `https://tin.so/schema/preset/v3.json`, and `tin schema --preset` prints it. Each preset that the editor or the CLI saves has this URL in `"$schema"`. A spec file with `"$schema"` gets checks and completion in editors such as VS Code. The schemas of the older versions stay at `https://tin.so/schema/v1.json` and `https://tin.so/schema/v2.json`, so old spec files keep their checks.
- The spec has a version, so old links and image files keep working when the spec changes. The `$schema` URL or the field `v` gives the version, and a spec without both is of the latest version. The web editor and the CLI change a spec of an older version into the latest version: version 1 has the lists `windows`, `texts` and `images` with a `z` order, and version 2 has texts and images in rows next to the windows and the separate fields `backgroundImage` and `backgroundOpacity`.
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

- [Raycast extension: make a code image from the selection or the clipboard](https://github.com/zirkelc/tin.so/issues/28)
- [VS Code extension: make a code image of the selected code](https://github.com/zirkelc/tin.so/issues/29)
- [PWA: share images to the installed app](https://github.com/zirkelc/tin.so/issues/30)
- Hidden watermark: a weak pattern in the pixels of a PNG that marks it as made with tin.so (about 32 bits: a marker and a version, no user or image ID). Phase 1 survives JPEG at the same size (8×8 DCT blocks, repeated bits, a `tin detect` command and a check on drop in the editor), about 1 to 2 days. Phase 2 survives scaling, cropping and screenshots (a sync pattern or a scale search), about a week, with an open result. Risk: noise or banding in the smooth gradients and flat panels of code images. The privacy notice must mention it. A cheap alternative is an optional visible "tin.so" text in a corner.
- [Saved preferences in the web editor and the CLI](https://github.com/zirkelc/tin.so/issues/31)
- [Custom theme builder: own colors for the window and the token kinds](https://github.com/zirkelc/tin.so/issues/41)
-->
