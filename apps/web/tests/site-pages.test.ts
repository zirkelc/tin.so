import { readFile } from "node:fs/promises";
import { describe, expect, test } from "vite-plus/test";
import { languagePage, sitemap, WEB_ANALYTICS } from "../src/site-pages.ts";

const PYTHON = {
  slug: "python",
  name: "Python",
  title: "main.py",
  code: 'if a < b and c > d:\n    print("&")',
  image: { src: "/languages/python.png", width: 1200, height: 600 },
  theme: { slug: "dracula", name: "Dracula" },
  link: "https://tin.so/#spec=abc",
};

const SITE = {
  stylesheet: "/assets/page-1.css",
  languages: [
    { slug: "python", name: "Python" },
    { slug: "rust", name: "Rust" },
  ],
  themes: [{ slug: "dracula", name: "Dracula" }],
};

describe("languagePage", () => {
  test("should name the language in the title, the heading and the canonical URL", () => {
    // Act
    const html = languagePage(PYTHON, SITE);

    // Assert
    expect(html).toContain("<title>Python code screenshots · tin.so</title>");
    expect(html).toContain("<h1>Python code screenshots</h1>");
    expect(html).toContain('<link rel="canonical" href="https://tin.so/languages/python" />');
  });

  test("should escape the code so that the page shows it as text", () => {
    // Act
    const html = languagePage(PYTHON, SITE);

    // Assert
    expect(html).toContain("if a &lt; b and c &gt; d:\n    print(&quot;&amp;&quot;)");
  });

  test("should link to the other languages and not to itself", () => {
    // Act
    const html = languagePage(PYTHON, SITE);

    // Assert
    expect(html).toContain('<a href="/languages/rust">Rust</a>');
    expect(html).not.toContain('<a href="/languages/python">');
  });
});

describe("sitemap", () => {
  test("should list each page by its full URL", () => {
    // Act
    const xml = sitemap(["/", "/languages/python"]);

    // Assert
    expect(xml).toContain("<url><loc>https://tin.so/</loc></url>");
    expect(xml).toContain("<url><loc>https://tin.so/languages/python</loc></url>");
  });
});

describe("web analytics", () => {
  test("should load the Web Analytics script on a generated page", () => {
    // Act
    const html = languagePage(PYTHON, SITE);

    // Assert
    expect(html).toContain(WEB_ANALYTICS);
  });

  test.each(["index.html", "legal.html", "privacy.html"])(
    "should load the same Web Analytics script on %s",
    async (file) => {
      // Act
      const html = await readFile(new URL(`../${file}`, import.meta.url), "utf8");

      // Assert
      expect(html).toContain(WEB_ANALYTICS);
    },
  );
});
