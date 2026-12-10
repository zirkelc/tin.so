import type { PointerEvent } from "react";

/**
 * Keeps the image at its place on the screen while a drag changes its size. The stage centers the
 * image, so a larger image would move away under the pointer. Gives the function that lets the
 * image go back to its place in the stage.
 */
function pinCanvas(target: Element): () => void {
  const canvas = target.closest<HTMLElement>(".canvas");
  if (!canvas) return () => {};
  const start = canvas.getBoundingClientRect();
  let x = 0;
  let y = 0;
  const pin = () => {
    const now = canvas.getBoundingClientRect();
    x += start.left - now.left;
    y += start.top - now.top;
    canvas.style.translate = `${x}px ${y}px`;
  };
  const observer = new ResizeObserver(pin);
  observer.observe(canvas);
  return () => {
    observer.disconnect();
    canvas.style.translate = "";
  };
}

/**
 * Follows the pointer from a pointerdown until it is released. The callback gets the distance
 * in image pixels, at most once per frame.
 */
export function drag(
  event: PointerEvent<HTMLElement>,
  zoom: number,
  onMove: (dx: number, dy: number) => void,
  onEnd?: () => void,
) {
  if (event.button !== 0) return;
  event.preventDefault();
  event.stopPropagation();
  const target = event.currentTarget;
  target.setPointerCapture(event.pointerId);
  const { clientX, clientY } = event;
  const unpin = pinCanvas(target);
  let frame = 0;
  let pending: (() => void) | undefined;
  const move = (moved: globalThis.PointerEvent) => {
    cancelAnimationFrame(frame);
    pending = () => onMove((moved.clientX - clientX) / zoom, (moved.clientY - clientY) / zoom);
    frame = requestAnimationFrame(() => {
      pending?.();
      pending = undefined;
    });
  };
  const end = () => {
    // The last move runs before the end, so that the end has the last word
    cancelAnimationFrame(frame);
    pending?.();
    target.removeEventListener("pointermove", move);
    target.removeEventListener("pointerup", end);
    target.removeEventListener("pointercancel", end);
    unpin();
    onEnd?.();
  };
  target.addEventListener("pointermove", move);
  target.addEventListener("pointerup", end);
  target.addEventListener("pointercancel", end);
}
