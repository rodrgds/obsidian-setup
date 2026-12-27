import { setIcon } from "obsidian";

// Keep custom artwork local to each vault. Never fetch images when rendering tasks.
export function projectMark(el: HTMLElement, color: string, icon?: string) {
  el.empty();
  el.setAttribute("aria-hidden", "true");
  const image =
    typeof icon === "string" && /^data:image\/(?:png|webp|svg\+xml);base64,[A-Za-z0-9+/]+=*$/.test(icon);
  const glyph = typeof icon === "string" && /^[a-z][a-z0-9-]*$/.test(icon);
  if (image) el.createEl("img", { attr: { src: icon!, alt: "", draggable: "false" } });
  else if (glyph) setIcon(el, icon!);
  el.toggleClass("has-icon", !!el.childElementCount);
  el.setCssStyles({ color, backgroundColor: el.childElementCount ? "transparent" : color });
}
