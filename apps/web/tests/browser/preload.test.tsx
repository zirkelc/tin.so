// A file of its own, so that the page has no PNG worker from an export of another test
import { afterEach, describe, expect, test } from "vite-plus/test";
import { mountApp, unmountApp } from "./app.tsx";

afterEach(() => {
  unmountApp();
});

describe("PNG renderer", () => {
  test("should start the PNG worker before the first export", async () => {
    // Arrange
    const workerLoads = () =>
      performance.getEntriesByType("resource").filter((entry) => entry.name.includes("png-worker"))
        .length;

    // Act
    await mountApp();

    // Assert
    await expect.poll(workerLoads, { timeout: 5_000 }).toBe(1);
  });
});
