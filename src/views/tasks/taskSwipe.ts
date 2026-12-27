import { setIcon } from "obsidian";
import type { TouchDrag } from "./taskTouch";

export function startTaskSwipe(
  row: HTMLElement, startX: number, remove: () => void
): TouchDrag {
  const parent = row.parentElement!;
  const tray = parent.createDiv({ cls: "setup-swipe-tray", attr: { "aria-hidden": "true" } });
  tray.style.height = row.offsetHeight + "px";
  setIcon(tray.createSpan(), "trash-2");
  tray.createSpan({ text: "Delete" });
  const threshold = Math.min(108, row.clientWidth * 0.32);
  let armed = false;
  row.addClass("setup-row-swipe");

  function move(x: number) {
    const distance = Math.max(0, startX - x);
    const next = distance >= threshold;
    if (next && !armed) navigator.vibrate?.(8);
    armed = next;
    tray.toggleClass("is-ready", armed);
    const shift = Math.min(distance, threshold) + 0.3 * Math.max(0, distance - threshold);
    row.style.transform = "translate3d(" + -shift + "px,0,0)";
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
        remove();
      } else if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
        row.animate([{ transform: from }, { transform: "none" }], { duration: 150, easing: "ease-out" });
      }
    }
  };
}
