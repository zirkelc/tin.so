/**
 * Writes the static pages that search engines read into the build output: one page for each popular
 * language and each theme, a list page for each group, and the sitemap. The renderer draws the image
 * of each page, so the pages show what the editor makes.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createLink, initPng, languageName, render, THEMES } from "@tin.so/core/node";
import { SIMPLE_EXAMPLES } from "../src/examples.ts";
import {
  cardsPage,
  type Image,
  type LanguagePage,
  languagePage,
  type Site,
  sitemap,
  type ThemePage,
  themePage,
} from "../src/site-pages.ts";

const DIST = new URL("../dist/", import.meta.url);
const SCALE = 2;

// The languages with a page, by the id of their example. The slug is the last part of the URL.
const LANGUAGES: Array<{ id: string; slug?: string }> = [
  { id: "javascript" },
  { id: "typescript" },
  { id: "jsx" },
  { id: "tsx" },
  { id: "python" },
  { id: "java" },
  { id: "c" },
  { id: "cpp" },
  { id: "csharp" },
  { id: "go" },
  { id: "rust" },
  { id: "php" },
  { id: "ruby" },
  { id: "swift" },
  { id: "kotlin" },
  { id: "dart" },
  { id: "scala" },
  { id: "sql" },
  { id: "shellscript", slug: "shell" },
  { id: "powershell" },
  { id: "html" },
  { id: "css" },
  { id: "scss" },
  { id: "json" },
  { id: "yaml" },
  { id: "toml" },
  { id: "markdown" },
  { id: "docker", slug: "dockerfile" },
  { id: "vue" },
  { id: "svelte" },
  { id: "astro" },
  { id: "elixir" },
  { id: "erlang" },
  { id: "gleam" },
  { id: "haskell" },
  { id: "ocaml" },
  { id: "fsharp" },
  { id: "clojure" },
  { id: "lua" },
  { id: "r" },
  { id: "julia" },
  { id: "perl" },
  { id: "objective-c" },
  { id: "zig" },
  { id: "graphql" },
  { id: "prisma" },
  { id: "terraform" },
  { id: "nix" },
  { id: "solidity" },
];

const THEME_EXAMPLE = {
  title: "route.ts",
  code: `import { User } from "./schema";

// Returns the user, or 404 when there is none
export async function GET(req: Request) {
  const user = await db.users.find(req.id);
  if (!user) return new Response(null, { status: 404 });
  return Response.json(User.parse(user));
}`,
};

await initPng(() =>
  readFile(createRequire(import.meta.url).resolve("@resvg/resvg-wasm/index_bg.wasm")),
);

// The text pages use the stylesheet that the build made for the legal notice
const legal = await readFile(new URL("legal.html", DIST), "utf8");
const stylesheet = legal.match(/<link rel="stylesheet"[^>]*href="([^"]+)"/)?.[1];
if (!stylesheet) throw new Error("dist/legal.html has no stylesheet: build the app first");

const languages = LANGUAGES.map(({ id, slug }) => {
  const example = SIMPLE_EXAMPLES[id];
  if (!example) throw new Error(`The language "${id}" has no example`);
  return { id, slug: slug ?? id, name: languageName(id), ...example };
});
const themes = THEMES.map((theme) => ({ slug: theme.id, name: theme.name, theme }));
const site: Site = {
  stylesheet,
  languages: languages.map(({ slug, name }) => ({ slug, name })),
  themes: themes.map(({ slug, name }) => ({ slug, name })),
};

/** Renders a spec to a PNG in the build output, and returns the image and the editor link */
async function write(path: string, spec: object): Promise<Image & { link: string }> {
  const png = await render(spec, { scale: SCALE });
  await writeFile(new URL(path.slice(1), DIST), png);
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  return {
    src: path,
    width: view.getUint32(16) / SCALE,
    height: view.getUint32(20) / SCALE,
    link: await createLink(spec),
  };
}

await mkdir(new URL("languages/", DIST), { recursive: true });
await mkdir(new URL("themes/", DIST), { recursive: true });

// Each language page uses another theme, in its dark mode when it has one
const languageCards = [];
for (const [index, language] of languages.entries()) {
  const { theme } = themes[index % themes.length]!;
  const mode = theme.syntax.dark ? "dark" : "light";
  const spec = {
    theme: theme.id,
    mode,
    layers: [
      {
        type: "window",
        panes: [{ title: language.title, code: language.code, language: language.id }],
      },
    ],
  };
  const { link, ...image } = await write(`/languages/${language.slug}.png`, spec);
  const page: LanguagePage = {
    slug: language.slug,
    name: language.name,
    title: language.title,
    code: language.code,
    image,
    theme: { slug: theme.id, name: theme.name },
    link,
  };
  await writeFile(new URL(`languages/${language.slug}.html`, DIST), languagePage(page, site));
  languageCards.push({ slug: language.slug, name: language.name, image });
}

const themeCards = [];
for (const { slug, name, theme } of themes) {
  const modes = (["dark", "light"] as const).filter((mode) => theme.syntax[mode]);
  const images = [];
  for (const mode of modes) {
    const spec = { theme: theme.id, mode, layers: [{ type: "window", panes: [THEME_EXAMPLE] }] };
    images.push({ mode, ...(await write(`/themes/${slug}-${mode}.png`, spec)) });
  }
  const page: ThemePage = { slug, name, images };
  await writeFile(new URL(`themes/${slug}.html`, DIST), themePage(page, site));
  const [first] = images;
  if (first) themeCards.push({ slug, name, image: first });
}

await writeFile(
  new URL("languages/index.html", DIST),
  cardsPage({ kind: "languages", cards: languageCards, site }),
);
await writeFile(
  new URL("themes/index.html", DIST),
  cardsPage({ kind: "themes", cards: themeCards, site }),
);

const paths = [
  "/",
  "/languages/",
  ...languages.map((language) => `/languages/${language.slug}`),
  "/themes/",
  ...themes.map((theme) => `/themes/${theme.slug}`),
  "/privacy",
  "/legal",
];
await writeFile(new URL("sitemap.xml", DIST), sitemap(paths));
console.log(
  `Wrote ${languages.length} language pages, ${themes.length} theme pages and the sitemap`,
);
