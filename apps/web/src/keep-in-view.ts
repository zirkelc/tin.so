import { useLayoutEffect, useRef } from "react";

// The space between a toolbar and the edge of the visible stage, in screen pixels
const MARGIN = 8;

/**
 * Keeps a toolbar in the image inside the visible part of the stage, so that the side panel or the
 * edge of the window does not hide it. The toolbar moves after each render, by margins in image
 * pixels, because the image scales with the zoom.
 */
export function useKeepInView<ELEMENT extends HTMLElement>() {
  const ref = useRef<ELEMENT>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    const stage = element?.closest(".preview");
    const content = element?.closest<HTMLElement>(".canvas-content");
    if (!element || !stage || !content) return;
    element.style.marginLeft = "";
    element.style.marginTop = "";
    const zoom = Number(getComputedStyle(content).getPropertyValue("--zoom")) || 1;
    const box = element.getBoundingClientRect();
    const view = stage.getBoundingClientRect();
    const dx =
      box.left < view.left + MARGIN
        ? view.left + MARGIN - box.left
        : box.right > view.right - MARGIN
          ? Math.max(view.left + MARGIN - box.left, view.right - MARGIN - box.right)
          : 0;
    const dy = box.top < view.top + MARGIN ? view.top + MARGIN - box.top : 0;
    if (dx !== 0) element.style.marginLeft = `${dx / zoom}px`;
    if (dy !== 0) element.style.marginTop = `${dy / zoom}px`;
  });
  return ref;
}
