/**
 * The HTML of the static pages that search engines read: one page for each language and each theme,
 * and a list page for each group. The build renders their images and writes the files.
 */

export const SITE_URL = "https://tin.so";

/**
 * The script of Cloudflare Web Analytics, as each page of the site loads it at the end of its
 * body. It sets no cookies and stores nothing in the browser, see privacy.html.
 */
export const WEB_ANALYTICS = `<script
      defer
      src="https://static.cloudflareinsights.com/beacon.min.js"
      data-cf-beacon='{"token": "5f286363403e45b19ae538836e0503a5", "spa": false}'
    ></script>`;

export type Link = { slug: string; name: string };

export type Image = { src: string; width: number; height: number };

export type Site = {
  /** The stylesheet of the text pages, with the file name that the build gave it */
  stylesheet: string;
  languages: Array<Link>;
  themes: Array<Link>;
};

export type LanguagePage = Link & {
  /** The file name of the example, such as main.py */
  title: string;
  code: string;
  image: Image;
  /** The theme of the image */
  theme: Link;
  /** The editor link that opens the image */
  link: string;
};

export type ThemePage = Link & {
  /** The images in the modes that the theme has, dark first */
  images: Array<Image & { mode: "dark" | "light"; link: string }>;
};

export function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

const PAGE_STYLE = `
.page { max-width: 80ch; }
.page figure { margin: 32px 0; }
.page figure img { display: block; width: 100%; height: auto; }
.page figcaption { margin-top: 8px; color: var(--text-muted); font-size: 14px; }
.page pre { overflow-x: auto; padding: 16px; border-radius: 8px; background: var(--code-bg); font-size: 14px; line-height: 1.6; }
.page .links { display: flex; flex-wrap: wrap; gap: 4px 16px; padding: 0; list-style: none; }
.page .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 24px; padding: 0; list-style: none; }
.page .cards a { color: var(--text); text-decoration: none; }
.page .cards img { display: block; width: 100%; height: auto; margin-bottom: 8px; }
.page .button { display: inline-block; margin: 8px 0 24px; padding: 8px 16px; border-radius: 8px; background: var(--accent); color: var(--bg); font-weight: 600; text-decoration: none; }
`;

function document(options: {
  path: string;
  title: string;
  description: string;
  image?: string;
  stylesheet: string;
  body: string;
}): string {
  const url = `${SITE_URL}${options.path}`;
  const image = options.image ? `${SITE_URL}${options.image}` : `${SITE_URL}/og.png`;
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(options.title)}</title>
    <meta name="description" content="${escapeHtml(options.description)}" />
    <link rel="canonical" href="${url}" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <meta name="theme-color" content="#0d1117" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="tin.so" />
    <meta property="og:url" content="${url}" />
    <meta property="og:title" content="${escapeHtml(options.title)}" />
    <meta property="og:description" content="${escapeHtml(options.description)}" />
    <meta property="og:image" content="${image}" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="stylesheet" href="${options.stylesheet}" />
    <style>${PAGE_STYLE}</style>
  </head>
  <body>
    <main class="page">
      <nav class="page-nav">
        <a class="brand" href="/">tin.so</a>
        <a href="/">Open the editor</a>
      </nav>
${options.body}
      <footer class="page-footer">
        <a href="/">Editor</a>
        <a href="/languages/">Languages</a>
        <a href="/themes/">Themes</a>
        <a href="/privacy">Privacy</a>
        <a href="/legal">Legal notice</a>
      </footer>
    </main>
    ${WEB_ANALYTICS}
  </body>
</html>
`;
}

function linkList(prefix: string, links: Array<Link>, current?: string): string {
  const items = links
    .filter((link) => link.slug !== current)
    .map((link) => `<li><a href="${prefix}/${link.slug}">${escapeHtml(link.name)}</a></li>`);
  return `<ul class="links">${items.join("")}</ul>`;
}

function img(image: Image, alt: string, lazy = false): string {
  return `<img src="${image.src}" width="${image.width}" height="${image.height}" alt="${escapeHtml(alt)}"${lazy ? ' loading="lazy"' : ""} />`;
}

export function languagePage(page: LanguagePage, site: Site): string {
  const { name } = page;
  const body = `
      <h1>${escapeHtml(name)} code screenshots</h1>
      <p>Make an image of ${escapeHtml(name)} code in the browser: paste the code into the tin.so editor, pick a theme and a background, and save a PNG or SVG, or copy the image. The editor finds the language from the file name, such as <code>${escapeHtml(page.title)}</code>, and highlights it with Shiki. It is free and needs no account.</p>
      <figure>
        ${img(page.image, `${name} code in the file ${page.title}, as a code image with the ${page.theme.name} theme`)}
        <figcaption>${escapeHtml(page.title)} with the <a href="/themes/${page.theme.slug}">${escapeHtml(page.theme.name)}</a> theme</figcaption>
      </figure>
      <a class="button" href="${escapeHtml(page.link)}">Open this image in the editor</a>

      <h2>From the command line</h2>
      <p>The <code>tin</code> CLI makes the same image on your machine, without a browser. It prints a link that opens the image in the editor, and an agent skill shows coding agents how to use it.</p>
      <pre><code>npx tin.so ${escapeHtml(page.title)} --theme ${page.theme.slug} -o ${escapeHtml(page.title)}.png</code></pre>

      <h2>The code in the image</h2>
      <pre><code>${escapeHtml(page.code)}</code></pre>

      <h2>More languages</h2>
      ${linkList("/languages", site.languages, page.slug)}

      <h2>Themes</h2>
      ${linkList("/themes", site.themes)}
`;
  return document({
    path: `/languages/${page.slug}`,
    title: `${name} code screenshots · tin.so`,
    description: `Make an image of ${name} code in the browser or with a CLI: editor themes, gradient backgrounds, line highlights and popovers. Free, with no account.`,
    image: page.image.src,
    stylesheet: site.stylesheet,
    body,
  });
}

export function themePage(page: ThemePage, site: Site): string {
  const { name } = page;
  const figures = page.images
    .map(
      (image) => `
      <figure>
        ${img(image, `A code image with the ${name} theme in ${image.mode} mode`)}
        <figcaption>${escapeHtml(name)}, ${image.mode} mode. <a href="${escapeHtml(image.link)}">Open it in the editor</a></figcaption>
      </figure>`,
    )
    .join("");
  const modes = page.images.map((image) => image.mode).join(" and ");
  const body = `
      <h1>${escapeHtml(name)} theme for code images</h1>
      <p>The ${escapeHtml(name)} editor theme in tin.so, in ${modes} mode. Pick it in the editor, or give <code>--theme ${page.slug}</code> to the CLI. The theme colors the code, the window and the default background.</p>
${figures}
      <h2>From the command line</h2>
      <pre><code>npx tin.so main.ts --theme ${page.slug} -o main.png</code></pre>

      <h2>More themes</h2>
      ${linkList("/themes", site.themes, page.slug)}

      <h2>Languages</h2>
      ${linkList("/languages", site.languages)}
`;
  return document({
    path: `/themes/${page.slug}`,
    title: `${name} theme for code screenshots · tin.so`,
    description: `Code images with the ${name} editor theme, in the tin.so web editor or the CLI. Free, with no account.`,
    image: page.images[0]?.src,
    stylesheet: site.stylesheet,
    body,
  });
}

export function cardsPage(options: {
  kind: "languages" | "themes";
  cards: Array<Link & { image: Image }>;
  site: Site;
}): string {
  const { kind, cards, site } = options;
  const items = cards
    .map(
      (card) =>
        `<li><a href="/${kind}/${card.slug}">${img(card.image, `A code image for ${card.name}`, true)}${escapeHtml(card.name)}</a></li>`,
    )
    .join("");
  const heading =
    kind === "languages" ? "Code screenshots for each language" : "Editor themes for code images";
  const intro =
    kind === "languages"
      ? "tin.so highlights more than 200 languages with Shiki. Each page shows a code image of a short example and opens it in the editor."
      : "Each theme colors the code, the window and the default background. Most themes have a dark mode and a light mode.";
  return document({
    path: `/${kind}/`,
    title: `${heading} · tin.so`,
    description: intro,
    image: cards[0]?.image.src,
    stylesheet: site.stylesheet,
    body: `
      <h1>${heading}</h1>
      <p>${intro}</p>
      <ul class="cards">${items}</ul>
`,
  });
}

export function sitemap(paths: Array<string>): string {
  const urls = paths.map((path) => `  <url><loc>${SITE_URL}${path}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join("\n")}
</urlset>
`;
}
