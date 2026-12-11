import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// The service worker caches the editor for use without a network. The dev server has none.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  // The files that loaded before the service worker took control, such as fonts, go into its cache.
  // A new version replaces the cache, so the files go to each new service worker.
  const sendLoadedFiles = () => {
    const cache = performance
      .getEntriesByType("resource")
      .map((entry) => entry.name)
      .filter((url) => new URL(url).origin === location.origin);
    navigator.serviceWorker.controller?.postMessage({ cache });
  };
  navigator.serviceWorker.addEventListener("controllerchange", sendLoadedFiles);
  window.addEventListener("load", () => {
    void navigator.serviceWorker
      .register("/sw.js")
      .then(() => navigator.serviceWorker.ready)
      .then(sendLoadedFiles)
      .catch(() => {});
  });
}
