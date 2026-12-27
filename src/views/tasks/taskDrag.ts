import type { TouchDrag } from "./taskTouch";
import { addDaysIso } from "../../dateUtils";
import type { BelkiTask } from "../../types";

type Target =
  | { project: string }
  | { due: string }
  | { due: string; orderedIds: string[]; beforeId: string | null };

export function startTaskDrag(
  start: PointerEvent | null,
  root: HTMLElement,
  row: HTMLElement,
  task: BelkiTask | null,
  drop: (target: Target) => Promise<void>
): TouchDrag {
  const handle = start && ((start.target as Element).closest<HTMLElement>(".belki-task-drag-handle") ?? row);
  const doc = row.ownerDocument;
  const win = doc.defaultView!;
  const main = root.querySelector<HTMLElement>(".belki-main")!;
  const controller = new AbortController();
  const options = { signal: controller.signal };
  let preview: HTMLElement | undefined;
  let days: HTMLElement | undefined;
  let highlight: HTMLElement | null = null;
  let insertion: HTMLElement | null = null;
  let frame = 0;
  let x = start?.clientX ?? 0;
  let y = start?.clientY ?? 0;

  function begin() {
    // Pointer capture sends a click back to the source even after a drop or Escape.
    // Ignore only that click. A new press or keyboard activation is independent.
    const suppressClick = (event: MouseEvent) => {
      if (!event.detail) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    row.addEventListener("click", suppressClick, { capture: true, once: true });
    row.addEventListener("pointerdown", () => row.removeEventListener("click", suppressClick, true),
      { capture: true, once: true });
    root.addClass("belki-drag-active");
    row.addClass("is-dragging");
    preview = doc.body.createDiv({ cls: "belki-moving-task", text: task?.title ?? "New task" });
    const bounds = main.getBoundingClientRect();
    days = doc.body.createDiv({ cls: "belki-drop-days" });
    const width = Math.min(win.innerWidth - 8, 560, Math.max(280, bounds.width - 8));
    const left = Math.max(4, Math.min(bounds.left + (bounds.width - width) / 2, win.innerWidth - width - 4));
    days.setCssStyles({ left: left + "px", top: Math.max(4, bounds.top + 4) + "px", width: width + "px" });
    for (let i = 0; i < 7; i++) {
      const due = addDaysIso(i);
      const date = new Date(due + "T12:00:00");
      const cell = days.createDiv();
      cell.dataset.due = due;
      cell.createSpan({ text: i === 0 ? "Today" : date.toLocaleDateString(undefined, { weekday: "short" }) });
      cell.createEl("strong", { text: String(date.getDate()) });
    }
  }

  function clearTarget() {
    highlight?.removeClass("is-drop-target");
    insertion?.removeClass("belki-insert-before", "belki-insert-after");
    highlight = insertion = null;
  }

  function targetAtPointer(): Target | undefined {
    clearTarget();
    const el = doc.elementFromPoint(x, y);
    let zone = el?.closest<HTMLElement>(".belki-section[data-due], .belki-drop-days > [data-due], .belki-project-drop-zone");
    if (!zone && (el === main || (el?.parentElement === main && el.matches(".belki-sections")))) {
      // The 20px whitespace between consecutive dates belongs half to each date.
      zone = Array.from(main.querySelectorAll<HTMLElement>(".belki-section[data-due]")).find(section => {
        const rect = section.getBoundingClientRect();
        return x >= rect.left - 24 && x <= rect.right + 24 && y >= rect.top - 10 && y < rect.bottom + 10;
      });
    }
    if (!zone || (!root.contains(zone) && !days?.contains(zone))) return;
    const { project, due } = zone.dataset;
    if (project === task?.project && project !== undefined) return;
    if (days?.contains(zone) && due === task?.due) return;
    highlight = zone;
    zone.addClass("is-drop-target");
    if (project !== undefined) return { project };
    if (!due) return;
    if (!task || days?.contains(zone)) return { due };

    const rows = Array.from(zone.querySelectorAll<HTMLElement>(".belki-task-row[data-task-id]"));
    const others = rows.filter(candidate => candidate !== row);
    const before = others.find(candidate => {
      const box = candidate.getBoundingClientRect();
      return y < box.top + box.height / 2;
    });
    // A jitter or a drop back in place must not change the active sorting preference.
    if (rows.indexOf(row) === (before ? others.indexOf(before) : others.length)) return;
    insertion = before ?? others[others.length - 1] ?? null;
    insertion?.addClass(before ? "belki-insert-before" : "belki-insert-after");
    return { due, orderedIds: rows.map(r => r.dataset.taskId!), beforeId: before?.dataset.taskId ?? null };
  }

  function update() {
    if (!preview || !days) return;
    const top = days.getBoundingClientRect().bottom;
    const above = y - preview.offsetHeight - 18;
    const below = y + 24;
    preview.setCssStyles({
      left: Math.max(4, Math.min(x - 24, win.innerWidth - preview.offsetWidth - 4)) + "px",
      top: (above < top && below + preview.offsetHeight < win.innerHeight ? Math.max(top + 4, below) : above) + "px"
    });
    targetAtPointer();
    const bounds = main.getBoundingClientRect();
    if (x < bounds.left || x > bounds.right || y < top || y > bounds.bottom) return;
    const delta = y < top + 36 ? -9 : y > bounds.bottom - 56 ? 9 : 0;
    if (!delta) return;
    const previous = main.scrollTop;
    main.scrollTop += delta;
    if (previous !== main.scrollTop) frame = win.requestAnimationFrame(update);
  }

  function cancel() {
    if (controller.signal.aborted) return;
    controller.abort();
    win.cancelAnimationFrame(frame);
    if (start && handle?.hasPointerCapture(start.pointerId)) handle.releasePointerCapture(start.pointerId);
    root.removeClass("belki-drag-active");
    row.removeClass("is-dragging");
    clearTarget();
    preview?.remove();
    days?.remove();
  }

  const drag: TouchDrag = {
    cancel,
    move(px, py) {
      if (controller.signal.aborted) return;
      x = px;
      y = py;
      if (!preview) {
        if (start && Math.hypot(x - start.clientX, y - start.clientY) < 5) return;
        begin();
      }
      win.cancelAnimationFrame(frame);
      frame = win.requestAnimationFrame(update);
    },
    end(px, py) {
      if (controller.signal.aborted) return;
      x = px;
      y = py;
      const target = preview && targetAtPointer();
      cancel();
      if (target) void drop(target);
    }
  };

  if (start && handle) {
    handle.setPointerCapture(start.pointerId);
    handle.addEventListener("pointermove", e => {
      if (e.pointerId === start.pointerId) drag.move(e.clientX, e.clientY);
    }, options);
    handle.addEventListener("pointerup", e => {
      if (e.pointerId === start.pointerId) drag.end(e.clientX, e.clientY);
    }, options);
    handle.addEventListener("pointercancel", cancel, options);
    handle.addEventListener("lostpointercapture", cancel, options);
  }
  win.addEventListener("blur", cancel, options);
  win.addEventListener("resize", cancel, options);
  doc.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    cancel();
  }, { ...options, capture: true });
  return drag;
}
