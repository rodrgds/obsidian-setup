// Take ownership only after a downward pull. A horizontal chip strip, text
// selection and content scrolled away from the top keep their native gestures.
export function bindSheetDrag(panel: HTMLElement, canDismiss: () => boolean, close: () => void): void {
  let start: Touch | undefined;
  let sampleY = 0;
  let sampleTime = 0;
  let velocity = 0;
  let pulling = false;
  let animation: Animation | undefined;

  function finish(dismiss: boolean) {
    start = undefined;
    if (!pulling) return;
    pulling = false;
    const from = panel.style.translate;
    panel.style.translate = "";
    const exit = dismiss && canDismiss();
    if (panel.ownerDocument.defaultView!.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      if (exit) close();
      return;
    }
    const to = exit ? "0 calc(100% + 28px)" : "0 0";
    animation = panel.animate([{ translate: from }, { translate: to }], {
      duration: exit ? 155 : 210, easing: "cubic-bezier(.2,.8,.2,1)", fill: exit ? "forwards" : "none"
    });
    if (exit) animation.onfinish = close;
  }

  panel.addEventListener("touchstart", event => {
    if (start) finish(false);
    if (event.touches.length !== 1 || animation?.onfinish) return;
    const target = event.target as HTMLElement;
    if (target.closest(
      "input, textarea, select, [contenteditable=true], .menu, .suggestion-container, " +
      ".belki-subtask-row, .belki-date-popover, .belki-project-menu, .belki-composer-popover"
    )) return;
    for (let el: HTMLElement | null = target; el && el !== panel; el = el.parentElement) {
      if (el.scrollTop > 0) return;
    }
    start = event.touches[0];
    sampleY = start.clientY;
    sampleTime = event.timeStamp;
    velocity = 0;
    event.stopPropagation();
  }, { passive: true, capture: true });

  panel.addEventListener("touchmove", event => {
    if (!start) return;
    const point = event.touches[0];
    if (!event.cancelable || event.touches.length !== 1 || point.identifier !== start.identifier) return finish(false);
    const dy = point.clientY - start.clientY;
    if (!pulling) {
      const dx = Math.abs(point.clientX - start.clientX);
      if (Math.max(dx, Math.abs(dy)) < 5) return;
      if (dy <= dx) return finish(false);
      animation?.cancel();
      pulling = true;
    }
    event.preventDefault();
    event.stopPropagation();
    const elapsed = event.timeStamp - sampleTime;
    if (elapsed >= 16) {
      velocity = (point.clientY - sampleY) / elapsed;
      sampleY = point.clientY;
      sampleTime = event.timeStamp;
    }
    panel.style.translate = "0 " + Math.max(0, dy) + "px";
  }, { passive: false, capture: true });

  panel.addEventListener("touchend", event => {
    if (!start || !pulling) return finish(false);
    event.preventDefault();
    event.stopPropagation();
    const point = event.changedTouches[0];
    const distance = point.clientY - start.clientY;
    const speed = event.timeStamp - sampleTime < 85 ? velocity : 0;
    const threshold = Math.min(140, Math.max(44, panel.offsetHeight * 0.3));
    finish(point.identifier === start.identifier && speed > -0.5 &&
      (distance >= threshold || (distance > 30 && speed > 0.65)));
  }, { passive: false, capture: true });
  panel.addEventListener("touchcancel", () => finish(false), { capture: true });
}
