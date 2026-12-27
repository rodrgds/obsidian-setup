import { setIcon } from "obsidian";
import type { TouchDrag } from "./taskTouch";

export function startTaskSwipe(
  row: HTMLElement, startX: number, done: boolean,
  complete: () => void, remove: () => void
): TouchDrag {
  const parent = row.parentElement!;
  const tray = parent.createDiv({ cls: "setup-swipe-tray", attr: { "aria-hidden": "true" } });
  tray.style.height = row.offsetHeight + "px";
  const icon = tray.createSpan();
  const label = tray.createSpan();
  const threshold = Math.min(108, row.clientWidth * 0.32);
  let direction = 0;
  let armed = false;
  row.addClass("setup-row-swipe");

  function move(x: number) {
    const delta = x - startX;
    const sign = delta < 0 ? -1 : 1;
    const distance = Math.abs(delta);
    if (sign !== direction) {
      direction = sign;
      tray.toggleClass("is-delete", sign === -1);
      setIcon(icon, sign === -1 ? "trash-2" : done ? "rotate-ccw" : "check");
      label.textContent = sign === -1 ? "Delete" : done ? "Reopen" : "Complete";
    }
    const next = distance >= threshold;
    if (next && !armed) navigator.vibrate?.(8);
    armed = next;
    tray.toggleClass("is-ready", armed);
    const shift = Math.min(distance, threshold) + 0.3 * Math.max(0, distance - threshold);
    row.style.transform = "translate3d(" + sign * shift + "px,0,0)";
  }

  function cancel() {
    row.removeClass("setup-row-swipe");
    row.style.removeProperty("transform");
    tray.remove();
  }
  return {
    move, cancel,
    end(x) {
      move(x);
      const from = row.style.transform;
      cancel();
      if (armed) {
        if (direction === -1) remove();
        else complete();
      } else if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
        row.animate([{ transform: from }, { transform: "none" }], { duration: 150, easing: "ease-out" });
      }
    }
  };
}
