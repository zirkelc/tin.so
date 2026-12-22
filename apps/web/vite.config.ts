import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  LATEST_SPEC_VERSION,
  PRESET_SCHEMA_VERSIONS,
  presetJsonSchema,
  presetSchemaUrl,
  specJsonSchema,
  specSchemaUrl,
} from "@tin.so/core";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite-plus";
import { playwright } from "vite-plus/test/browser-playwright";

// The links of the site. An environment variable or a .env file can replace each one.
const SITE_DEFAULTS = {
  VITE_GITHUB_URL: "https://github.com/zirkelc/tin.so",
};

type Site = typeof SITE_DEFAULTS;

// The JSON Schema of each spec version and of its presets on the site, at the path of its URL, for
// editors and agents. The schema of an older version stays, so that the files that name it keep
// their checks.
const schemaFile = (url: string, schema: unknown) => ({
  path: new URL(url).pathname.slice(1),
  source: `${JSON.stringify(schema, null, 2)}\n`,
});
const SCHEMA_FILES = [
  ...Array.from({ length: LATEST_SPEC_VERSION }, (_, i) =>
    schemaFile(specSchemaUrl(i + 1), specJsonSchema(i + 1)),
  ),
  ...PRESET_SCHEMA_VERSIONS.map((version) =>
    schemaFile(presetSchemaUrl(version), presetJsonSchema(version)),
  ),
];

function specSchemaFile(): Plugin {
  return {
    name: "tin:spec-schema",
    configureServer(server) {
      for (const { path, source } of SCHEMA_FILES)
        server.middlewares.use(`/${path}`, (_request, response) => {
          response.setHeader("Content-Type", "application/schema+json");
          response.end(source);
        });
    },
    generateBundle() {
      for (const { path, source } of SCHEMA_FILES)
        this.emitFile({ type: "asset", fileName: path, source });
    },
  };
}

/**
 * Writes the service worker into the build. Its version comes from the names of the built files, so
 * that each build with changed files installs a new one. It caches the editor page, its entry script,
 * the scripts and styles that the entry loads at start, and the PNG renderer. The other files go into
 * the cache when they first load.
 */
function serviceWorker(): Plugin {
  return {
    name: "tin:service-worker",
    apply: "build",
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle).sort();
      const version = createHash("sha256").update(files.join("\n")).digest("hex").slice(0, 12);
      const entry = Object.values(bundle).find(
        (file) =>
          file.type === "chunk" && file.isEntry && file.facadeModuleId?.endsWith("/index.html"),
      );
      if (entry?.type !== "chunk") throw new Error("The build has no entry script for index.html");
      // The PNG worker fetches its wasm itself, so the page cannot send that file to the cache
      const pngRenderer = files.filter(
        (file) => file.startsWith("assets/png-worker-") || file.endsWith(".wasm"),
      );
      const precache = [
        "/",
        ...[
          entry.fileName,
          ...entry.imports,
          ...(entry.viteMetadata?.importedCss ?? []),
          ...pngRenderer,
        ].map((file) => `/${file}`),
      ];
      const template = readFileSync(new URL("./src/service-worker.js", import.meta.url), "utf8");
      const source = template
        .replace('"__VERSION__"', JSON.stringify(version))
        .replace("__PRECACHE__", JSON.stringify(precache));
      this.emitFile({ type: "asset", fileName: "sw.js", source });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const site: Site = {
    VITE_GITHUB_URL: env.VITE_GITHUB_URL || SITE_DEFAULTS.VITE_GITHUB_URL,
  };
  return {
    plugins: [react(), specSchemaFile(), serviceWorker()],
    define: Object.fromEntries(
      Object.entries(site).map(([key, value]) => [`import.meta.env.${key}`, JSON.stringify(value)]),
    ),
    server: { port: 5_173 },
    build: {
      rollupOptions: {
        input: {
          main: "index.html",
          privacy: "privacy.html",
          legal: "legal.html",
          notFound: "404.html",
        },
      },
    },
    test: {
      // Each test starts with the real functions and globals, without the spies of the tests before it
      clearMocks: true,
      restoreMocks: true,
      unstubEnvs: true,
      unstubGlobals: true,
      projects: [
        {
          extends: true,
          test: {
            name: "unit",
            environment: "node",
            include: ["tests/*.test.ts"],
          },
        },
        {
          extends: true,
          test: {
            name: "browser",
            include: ["tests/browser/**/*.test.{ts,tsx}"],
            browser: {
              enabled: true,
              provider: playwright(),
              headless: true,
              // The editor has a sidebar and a stage, so it needs a desktop viewport
              viewport: { width: 1_280, height: 800 },
              instances: [{ browser: "chromium" }],
            },
          },
        },
      ],
    },
  };
});
