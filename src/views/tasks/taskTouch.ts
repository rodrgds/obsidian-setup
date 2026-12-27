export interface TouchDrag {
  move(x: number, y: number): void;
  end(x: number, y: number): void;
  cancel(): void;
}

const HOLD_MS = 300;
const SLOP = 8; // CSS pixels of finger movement before a tap becomes a swipe.

// Keep touch scrolling native until the hold has actually fired. Changing
// touch-action after pointerdown is too late to capture an active swipe.
export function bindTaskTouch(
  row: HTMLElement,
  openMenu: () => void,
  beginDrag?: (x: number, y: number) => TouchDrag,
  beginSwipe?: (x: number, y: number) => TouchDrag
): void {
  const win = row.ownerDocument.defaultView!;
  let start: Touch | undefined;
  let timer: number | undefined;
  let held = false;
  let swiping = false;
  let drag: TouchDrag | undefined;

  function reset() {
    win.clearTimeout(timer);
    win.removeEventListener("blur", cancel);
    start = drag = undefined;
    held = swiping = false;
    row.removeClass("belki-held");
  }

  function cancel() {
    drag?.cancel();
    reset();
  }

  row.addEventListener("touchstart", event => {
    if (start) cancel();
    if (event.touches.length !== 1 || (event.target as Element).closest(
      "a, input, textarea, select, [contenteditable=true], .belki-task-checkbox, .belki-subtask-checkbox"
    )) return;
    start = event.touches[0];
    win.addEventListener("blur", cancel);
    timer = win.setTimeout(() => {
      if (!row.isConnected) return cancel();
      held = true;
      row.addClass("belki-held");
    }, HOLD_MS);
  }, { passive: true });

  row.addEventListener("touchmove", event => {
    if (!start) return;
    const point = event.touches[0];
    if (event.touches.length !== 1 || point.identifier !== start.identifier || !row.isConnected) return cancel();
    const moved = Math.hypot(point.clientX - start.clientX, point.clientY - start.clientY) >= SLOP;
    if (!held && !swiping) {
      if (!moved) return;
      const dx = Math.abs(point.clientX - start.clientX);
      const dy = Math.abs(point.clientY - start.clientY);
      if (!beginSwipe || dx < 1.5 * dy || !event.cancelable) return cancel();
      win.clearTimeout(timer);
      swiping = true;
      drag = beginSwipe(start.clientX, start.clientY);
    }
    if (!event.cancelable) return cancel();
    event.preventDefault();
    event.stopPropagation();
    if (!drag && moved && beginDrag) drag = beginDrag(start.clientX, start.clientY);
    drag?.move(point.clientX, point.clientY);
  }, { passive: false });

  row.addEventListener("touchend", event => {
    if (!start) return;
    const point = event.changedTouches[0];
    if ((!held && !swiping) || !row.isConnected || point.identifier !== start.identifier || event.touches.length) return cancel();
    event.preventDefault();
    const active = drag;
    reset();
    if (active) active.end(point.clientX, point.clientY);
    else openMenu();
  }, { passive: false });

  row.addEventListener("touchcancel", cancel);
  row.addEventListener("contextmenu", event => {
    // Android may send this while the finger is still down.
    if (start) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  });
}
