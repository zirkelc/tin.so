import { LATEST_SPEC_VERSION, specJsonSchema, specSchemaUrl } from "@tin.so/core";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite-plus";
import { playwright } from "vite-plus/test/browser-playwright";

// The links of the site. An environment variable or a .env file can replace each one.
const SITE_DEFAULTS = {
  VITE_GITHUB_URL: "https://github.com/zirkelc/tin.so",
};

type Site = typeof SITE_DEFAULTS;

// The JSON Schema of each spec version on the site, at the path of its URL, for editors and agents.
// The schema of an older version stays, so that the specs that name it keep their checks.
const SCHEMA_FILES = Array.from({ length: LATEST_SPEC_VERSION }, (_, i) => {
  const version = i + 1;
  return {
    path: new URL(specSchemaUrl(version)).pathname.slice(1),
    source: `${JSON.stringify(specJsonSchema(version), null, 2)}\n`,
  };
});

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

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const site: Site = {
    VITE_GITHUB_URL: env.VITE_GITHUB_URL || SITE_DEFAULTS.VITE_GITHUB_URL,
  };
  return {
    plugins: [react(), specSchemaFile()],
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
