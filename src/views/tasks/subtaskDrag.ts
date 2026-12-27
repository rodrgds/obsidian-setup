import type { TouchDrag } from "./taskTouch";

// Detail and board rows have different layouts, but both lists contain only
// sibling sub-tasks. Never infer a new parent from another list under the finger.
export function beginSubtaskDrag(
  row: HTMLElement,
  onDrop: (targetId: string, placement: "before" | "after") => void
): TouchDrag {
  const list = row.parentElement!;
  const doc = row.ownerDocument;
  const win = doc.defaultView!;
  const scroll = list.closest<HTMLElement>(".belki-detail-shell, .belki-main");
  const siblings = Array.from(list.children) as HTMLElement[];
  const originalIndex = siblings.indexOf(row);
  siblings.splice(originalIndex, 1);
  const title = row.querySelector(".belki-subtask-title, .belki-subtask-preview-title");
  const preview = doc.body.createDiv({ cls: "belki-moving-task", text: title?.textContent ?? "" });
  row.addClass("is-dragging");
  let marker: HTMLElement | undefined;
  let frame = 0;

  function target(x: number, y: number) {
    const bounds = list.getBoundingClientRect();
    if (!row.isConnected || x < bounds.left || x > bounds.right || y < bounds.top - 8 || y > bounds.bottom + 8) return;
    const before = siblings.find((el, index) => {
      const box = el.getBoundingClientRect();
      const middle = box.top + box.height / 2;
      // Landing on a sibling's center swaps it in either direction.
      return index < originalIndex ? y <= middle : y < middle;
    });
    if ((before ? siblings.indexOf(before) : siblings.length) === originalIndex) return;
    const anchor = before ?? siblings[siblings.length - 1];
    const id = anchor?.dataset.subtaskId ?? anchor?.dataset.taskId;
    if (id) return { anchor, id, placement: before ? "before" as const : "after" as const };
  }

  function cancel() {
    win.cancelAnimationFrame(frame);
    marker?.removeClass("is-drop-before", "is-drop-after");
    row.removeClass("is-dragging");
    preview.remove();
  }

  function move(x: number, y: number) {
    win.cancelAnimationFrame(frame);
    if (!row.isConnected) return cancel();
    preview.setCssStyles({
      left: Math.max(4, Math.min(x - 24, win.innerWidth - preview.offsetWidth - 4)) + "px",
      top: (y > preview.offsetHeight + 20 ? y - preview.offsetHeight - 16 : y + 24) + "px"
    });
    marker?.removeClass("is-drop-before", "is-drop-after");
    const drop = target(x, y);
    marker = drop?.anchor;
    if (!drop) return;
    drop.anchor.addClass("is-drop-" + drop.placement);

    if (!scroll) return;
    const bounds = scroll.getBoundingClientRect();
    const delta = y < bounds.top + 44 ? -8 : y > bounds.bottom - 44 ? 8 : 0;
    if (!delta) return;
    const previous = scroll.scrollTop;
    scroll.scrollTop += delta;
    if (scroll.scrollTop !== previous) frame = win.requestAnimationFrame(() => move(x, y));
  }

  return {
    move,
    cancel,
    end(x, y) {
      const drop = target(x, y);
      cancel();
      if (drop) onDrop(drop.id, drop.placement);
    }
  };
}
