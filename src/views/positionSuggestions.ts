export function positionSuggestions(input: HTMLInputElement | HTMLTextAreaElement, menu: HTMLElement) {
  const win = input.ownerDocument.defaultView!;
  const rect = input.getBoundingClientRect();
  const viewport = win.visualViewport;
  const top = viewport?.offsetTop ?? 0;
  // Mobile Obsidian may keep the full WebView and publish the keyboard inset instead.
  const inset = parseFloat(win.getComputedStyle(input).getPropertyValue("--keyboard-height")) || 0;
  const bottom = Math.min(top + (viewport?.height ?? win.innerHeight), win.innerHeight - inset);
  const above = rect.top - top - 8;
  const below = bottom - rect.bottom - 8;
  const flip = below < 220 && above > below;
  const width = Math.min(win.innerWidth - 16, Math.max(rect.width, 240));
  menu.setCssStyles({
    left: Math.max(8, Math.min(rect.left, win.innerWidth - width - 8)) + "px",
    width: width + "px",
    top: flip ? "" : rect.bottom + 3 + "px",
    bottom: flip ? win.innerHeight - rect.top + 3 + "px" : "",
    maxHeight: Math.min(220, Math.max(0, flip ? above : below)) + "px"
  });
}
