// Re-evaluate the available space whenever the keyboard or month grid changes.
export function menuPosition(
  trigger: Pick<DOMRect, "top" | "bottom">, height: number, viewportHeight: number, offset = 0
) {
  const minimum = offset + 12;
  const maximum = offset + viewportHeight - 12;
  const maxHeight = Math.max(0, maximum - minimum);
  const below = trigger.bottom + 6;
  const above = trigger.top - height - 6;
  const preferred = below + height > maximum && above >= minimum ? above : below;
  return { top: Math.max(minimum, Math.min(preferred, maximum - height)), maxHeight };
}
