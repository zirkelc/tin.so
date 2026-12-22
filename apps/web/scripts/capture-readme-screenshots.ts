/**
 * Writes the screenshots of the README to docs/images: the whole editor, and a window that moves
 * with its snap line and its distances. The script starts the dev server of the editor and opens
 * each spec in Chromium at 1440 × 860 px with a pixel ratio of 2.
 */
import { spawn } from "node:child_process";
import { encodeSpec, type SpecInput } from "@tin.so/core";
import { type Browser, chromium, type Page } from "playwright";

const OUT = new URL("../../../docs/images/", import.meta.url);
const PORT = 5_299;
const ORIGIN = `http://localhost:${PORT}`;

const counter = `import { useState } from "react";

// Count the clicks of a button
export function Counter({ step = 1 }: Props) {
  const [count, setCount] = useState(0);
  return (
    <button onClick={() => setCount(count + step)}>
      Clicked {count} times
    </button>
  );
}`;

// The editor with a title above a window, and the window selected
const EDITOR: SpecInput = {
  theme: "github",
  background: { color: "linear-gradient(135deg, #2e1065 0%, #7c3aed 50%, #f97316 100%)" },
  layers: [
    { type: "window", panes: [{ title: "counter.tsx", code: counter }] },
    { type: "text", text: "A counter in React", size: 36, weight: 700, margin: { bottom: 56 } },
  ],
};

// Two windows in a free layout. The second window moves up until its top snaps to the first one.
const ARRANGE: SpecInput = {
  theme: "github",
  background: { color: "linear-gradient(135deg, #1e1b4b 0%, #6d28d9 55%, #db2777 100%)" },
  width: 960,
  height: 400,
  layers: [
    {
      type: "window",
      x: 64,
      y: 150,
      title: "client.ts",
      controls: "color",
      panes: [
        {
          title: "client.ts",
          code: `const res = await fetch("/api/users");\nconst users = await res.json();`,
        },
      ],
    },
    {
      type: "window",
      x: 520,
      y: 250,
      title: "server.ts",
      controls: "color",
      panes: [
        {
          title: "server.ts",
          code: `app.get("/api/users", async () => {\n  return db.users.findMany();\n});`,
        },
      ],
    },
  ],
};

// Each spec gets its own page, because a new URL fragment does not load the editor again
async function open(browser: Browser, spec: SpecInput): Promise<Page> {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 860 },
    deviceScaleFactor: 2,
    colorScheme: "dark",
  });
  await page.goto(`${ORIGIN}/#spec=${await encodeSpec(spec)}`);
  await page.waitForSelector(".handle-header");
  // The zoom fits the image and the fonts load after the first render
  await page.waitForTimeout(1_500);
  return page;
}

async function untilServer(): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      if ((await fetch(ORIGIN)).ok) return;
    } catch {
      // The server is not ready yet
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`The dev server did not start on ${ORIGIN}`);
}

const server = spawn("pnpm", ["exec", "vp", "dev", "--port", String(PORT), "--strictPort"], {
  cwd: new URL("..", import.meta.url),
  stdio: "ignore",
});
const browser = await chromium.launch();
try {
  await untilServer();
  const editor = await open(browser, EDITOR);
  const title = (await editor.locator(".handle-header").first().boundingBox())!;
  await editor.mouse.click(title.x + title.width / 2 + 80, title.y + title.height / 2);
  // The pointer goes away, so that no hover shows in the screenshot
  await editor.mouse.move(1_400, 840);
  await editor.waitForTimeout(800);
  await editor.screenshot({ path: new URL("editor.png", OUT).pathname });

  const page = await open(browser, ARRANGE);
  const headers = page.locator(".handle-header");
  const first = (await headers.nth(0).boundingBox())!;
  const second = (await headers.nth(1).boundingBox())!;
  const start = { x: second.x + second.width / 2 + 60, y: second.y + second.height / 2 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  // 3 px below the top of the first window, so that the snap moves the window the rest of the way
  await page.mouse.move(start.x - 20, start.y + first.y - second.y + 3, { steps: 25 });
  await page.waitForTimeout(400);
  const canvas = (await page.locator(".canvas").boundingBox())!;
  const margin = 20;
  await page.screenshot({
    path: new URL("arrange.png", OUT).pathname,
    clip: {
      x: canvas.x - margin,
      y: canvas.y - margin,
      width: canvas.width + 2 * margin,
      height: canvas.height + margin + 10,
    },
  });
  await page.mouse.up();
  console.log("Wrote editor.png and arrange.png to docs/images");
} finally {
  await browser.close();
  server.kill();
}
