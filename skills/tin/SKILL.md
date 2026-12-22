---
name: tin
description: Makes images of code and terminal output (code screenshots) with the tin.so CLI, on the local machine and without a browser. Use it when the user wants a picture of code to share or show, also when the user names no tool. Examples are a code image or screenshot, a snippet image for X, LinkedIn, a blog post, docs or slides, a "carbon" style image, an image of a diff or of colored terminal output, and several files side by side. Also use it to save or apply tin presets, such as a brand style with a theme, a background, a logo or a handle. It adds popovers on a word, line highlights, text colors, tabs, editor themes, gradient backgrounds and social media sizes. It saves a PNG or SVG, or copies the PNG to the clipboard.
---

# Code images with tin.so

The `tin` CLI renders images of code on the local machine. It needs no browser and no account. Every image comes with a link that opens the same image in the tin.so web editor, where the user can change it by hand.

Run it as `npx -y tin.so <files>` (Node 22.18 or later). If `tin` is already installed, `tin <files>` is the same. Below, `tin` means either form.

Rendering is the default command: `tin main.ts` is the same as `tin render main.ts`. The other commands are `link`, `preset`, `themes`, `languages`, `fonts`, `schema`, `skill` and `help`. A file with the name of a command needs a path, such as `./themes`.

## Choose the path

There are two ways to make an image. Pick the simpler one that can show what the user wants, because it is faster and has fewer ways to fail.

**Quick snapshot:** the code goes in as plain text or as files, and command-line options set the look. Use it for one snippet, or for a few files side by side or in separate windows, with a theme, mode, padding, line numbers, tabs, an aspect ratio and similar options.

**Composed image:** you write a JSON spec. Use it when the image needs something that options cannot express: a popover that points to a word, highlighted lines, bold or colored parts of a line, several snippets that are not files, a window title that is not a file name, or different settings per window. Read [references/spec.md](references/spec.md) before you write the spec.

## Quick snapshot

Pipe one snippet to `tin`. Without input files, tin reads the code from stdin. `--title` is the file name in the title bar and also sets the language from its extension. Use `--language` for code without a file name.

```bash
# Code from the chat: a heredoc keeps quotes, $ and backslashes exactly as they are
tin --language sql -o query.png <<'EOF'
select * from plans where name = 'free';
EOF

# One short line
echo 'const answer = 42;' | tin --title answer.ts -o answer.png

# The code on the clipboard (macOS)
pbpaste | tin --title main.ts -o main.png

# The output of another command, here a file as it is in the last commit
git show HEAD:src/app.py | tin --title app.py -o app.png
```

Text on stdin and in a `.json` file is plain code, also JSON such as a `package.json`. Only a spec with the tin `"$schema"` is read as a spec (see [Composed image](#composed-image)). `--code 'x = 1'` gives a short snippet as text, without stdin.

### Files

Give files directly to show them. Each file becomes a pane in one window, side by side. `--windows` puts each file in its own window, below each other. `--direction row` puts the windows side by side.

```bash
tin main.ts plans.toml --tabs --no-title-bar -o plans.png
tin worker.ts main.ts --windows --theme tokyo-night -o worker.png
```

To show a part of a long file, pipe its lines and give the file name: `sed -n '10,30p' src/app.ts | tin --title app.ts -o app.png`.

### Options

- `--theme <id>`: the editor theme. `tin themes` lists the themes.
- `--mode light`: the light mode of the theme.
- `--line-numbers`, `--tabs`, `--no-title-bar` and `--controls color` (red, yellow and green window dots).
- `--padding 32`: the space around the windows, in px.
- `--background <value>`: a hex color, `#from,#to` for a gradient, a CSS gradient such as `"linear-gradient(135deg, #2e1065, #a78bfa)"`, or `transparent`. `ambient-theme`, `ambient-code`, `ambient-blur`, `ambient-halo`, `ambient-spotlight` and `ambient-stage` make a background from the colors of the theme or the code. `--background-opacity 0.5` makes the background partly transparent.
- `--aspect-ratio 16:9`: for X and YouTube. Use `1.91:1` for LinkedIn and Open Graph. Other values are `1:1`, `4:5` and `9:16`.
- `--window-background "#1f1e1d"`: the color of the windows.

`tin --help` lists all options. An unknown or misspelled option is an error that names the nearest option.

### Terminal output with colors

tin keeps the colors of terminal output: text with color codes gets the language Terminal Output (`ansi`), drawn in the terminal colors of the theme. Most tools turn their colors off when their output goes into a pipe, so turn them on for the command that you pipe:

```bash
# Most Node.js tools (oxlint, vitest, eslint, tsc) read FORCE_COLOR
FORCE_COLOR=1 npx oxlint -f default | tin -o lint.png

# git ignores FORCE_COLOR and needs its own flag
git diff --color | tin -o diff.png
```

Without the variable or the flag, the image shows the output with no colors. Some tools print a short format with no colors when a coding agent runs them: oxlint prints one line per problem, and `-f default` gives its normal format with the code frames.

## Composed image

Write the spec as JSON and pipe it to `tin`. Do not write the code to temporary files first: the code goes into the spec.

Always start the spec with `"$schema"`, set to the URL in the `$id` field of `tin schema` (`https://tin.so/schema/v3.json`). This field tells the CLI that the JSON on stdin is a spec. Without it, the CLI renders the JSON as code. If you cannot add the field, pass `--spec`.

```bash
tin -o plans.png <<'EOF'
{
  "$schema": "https://tin.so/schema/v3.json",
  "theme": "github",
  "layers": [
    {
      "type": "window",
      "tabs": true,
      "titleBar": false,
      "panes": [
        {
          "title": "main.ts",
          "code": "import plans from \"./plans.toml\";\n\nplans.free.price;",
          "highlight": [3],
          "marks": [{ "line": 1, "match": "plans", "style": "underline" }],
          "annotations": [
            { "line": 1, "match": "plans", "code": "const plans: {\n  free: { price: 0 };\n}" }
          ]
        },
        { "title": "plans.toml", "code": "[free]\nprice = 0" }
      ]
    }
  ]
}
EOF
```

[references/spec.md](references/spec.md) has the fields, recipes for the common cases and the rules behind the usual errors. For a field it does not cover, run `tin schema`: it prints the full JSON Schema, and every field has a description, its default and its limits. Read only the part you need, because the schema is long.

The CLI checks the spec and names every problem with its path, for example `layers.0.panes.0.annotations.0.match: "plnas" (occurrence 1) is not in line 1`. Fix the spec and run it again.

## Defaults and choices

Do not ask the user about each setting. The defaults make a good image: theme `github`, dark mode, the theme's background, padding 64, a window with a title bar, JetBrains Mono, a PNG at 2x. Follow what the user asked for, and choose the rest yourself. For example, a post for X gets `--aspect-ratio 16:9`, and two related files get tabs side by side. Then tell the user what you chose, so that they can ask for changes.

When the user asks for a title, a name or a handle on the image, add a text: `--heading "Title"` for a title at the top of the image (`--heading-position` with another point, such as `bottom-center` or `top-left`), or text layers (`"type": "text"`) in a spec for more texts and their styles. For a logo, use `--image logo.svg --image-width 48`, or add an image layer (`"type": "image"`) with a path to the file as `src` in a spec.

A logo or a text in a corner of the image needs `--heading-position` or `--image-position` with a corner (`"position"` in a spec), for example `--image logo.svg --image-height 16 --image-position bottom-right`. A position is a point of the image edge, and the layer is its margin (24 px, `--heading-margin` or `--image-margin`) from the edges. It works with any aspect ratio, so you do not need to know the image size. Layers in the same corner stand side by side, the first layer nearest to the corner, and the CLI puts `--image` before `--heading`.

The windows stay in place when the margin, the layer height and the margin again are not more than the padding. Otherwise the windows move, or the image grows. With the default padding 64 and margin 24, a layer of 16 px fits. For a larger logo, make the margin smaller, for example `--image-height 28 --image-margin 16`.

Use the code exactly as the user gave it. Do not reformat it or add lines. For a long file, ask which part to show, or show the part that the user talks about: an image with more than about 40 lines is hard to read.

## Presets

A preset keeps image settings for later images: the theme, the mode, the background, the font, the spacing, the size, the window style, and layers such as a logo or a handle. Use a preset when the user wants the same look for several images, or asks for a brand style.

1. Render a sample image with the options, for example `tin sample.ts --theme vitesse --background "#141413" --aspect-ratio 16:9 --image logo.svg --image-height 16 --image-position top-left -o sample.png`. Look at the image.
2. Save the same options with `tin preset save <name>` and the options of step 1. To save the settings of an image that tin made or of a spec file, give it as the input: `tin preset save <name> sample.png`. To keep only some groups, add `--only`, for example `--only theme,background,layers`. The groups are `theme`, `mode`, `background`, `font`, `spacing`, `size`, `window` and `layers`.
3. Check the result with `tin preset show <name>`.
4. Use the preset with `--preset <name>`. To apply it to each image, run `tin preset default <name>`. `tin preset default --clear` removes the default.

The preset folder (`~/.config/tin/presets/<name>/`) keeps a copy of each picture file, so the source file can move. Its `preset.json` has the `"$schema"` `https://tin.so/schema/preset/v3.json`, and `tin schema --preset` prints its fields.

`tin preset list` marks the default preset with "(default)". The default preset applies to each image and link, also over the settings of a spec. Only your command-line options win over it. When a spec needs its own settings, give them as options. When the user wants an image without the preset, use `--no-preset`.

## Output

- `-o <path>` sets the file. Save to the current directory with a short name from the content (for example `./plans.png`), unless the user named a path. Without `-o`, the name comes from the title or the first file.
- A name that ends with `.svg` gives an SVG with the fonts inside it. `--scale 3` makes a larger PNG.
- `--copy` puts the PNG on the clipboard, for a paste into a chat or a post. Without `-o`, it writes no file.
- The image file contains the spec and an editor link, so the user can drop the file into the editor later and change it. The spec holds the full code, also code that a fixed size cuts off. Use `--no-metadata` when the code must not travel with the image.
- To change an image that tin made, give the image as the input with the new options, for example `tin auth.png --theme dracula -o auth-dark.png`. tin reads the spec from the PNG or SVG, so you do not need the code again. Give `-o` with a new name: without `-o`, the output would replace the input, so tin stops.
- `tin link <files>` takes the same input and options as rendering and prints only the editor link, without an image. When the user wants to open the code in the editor, use `tin link <files> --open`: it opens the link in the default browser. `tin link --copy` puts the link on the clipboard. Both still print the link.
- `--json` prints `{ file, format, width, height, copied, link }` for further steps. With `tin link`, it prints `{ link, copied, opened }`.

## Report and stop

Tell the user, in a few short lines:

1. Where the image is: the file path (relative to the current directory when the file is in it), or that it is on the clipboard.
2. That you can open the image in the web editor. Do not print the `Edit:` link: it holds the whole spec and fills many lines of the terminal. When the user wants it, run `tin link <same input> --open`, or give the link if they ask for it.
3. The main settings you chose, and that they can ask for changes or change them in the editor.

Then stop. Do not open or check the image again unless the user asks. For a change, edit the options or the spec and render again.

## Troubleshooting

- **`npx` cannot download the package:** there is no network. If `tin` is installed globally, use it. Otherwise tell the user.
- **A character shows as an empty box:** the fonts have no glyphs for CJK characters and emoji. Replace the character, or tell the user.
- **The image is very wide:** long lines do not wrap. Shorten the lines, or put the panes below each other (`"split": "column"`).
- **`The image is … px wide, at most 8192 px`:** the code is too long or too wide for one image. Show less code.
- **No clipboard tool on Linux:** `--copy` needs `wl-copy` or `xclip`. Save a file with `-o` instead.
- **The image shows the JSON of the spec, not the windows:** the spec has no `"$schema"`. Add it, or pass `--spec`.
- **`No input`:** tin got no files and no text on stdin. Give files, pipe the code, or use a heredoc.
