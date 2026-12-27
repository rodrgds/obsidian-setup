import { Menu, setIcon } from "obsidian";
import { getPriorityDisplayLabel, getPriorityDropdownLabel, isDefaultPriority } from "../priority";
import { PRIORITIES, type Priority } from "../types";

function flag(parent: HTMLElement, priority: Priority) {
  const icon = parent.createSpan({ cls: "belki-priority-flag", attr: { "aria-hidden": "true" } });
  icon.dataset.priority = priority;
  setIcon(icon, "flag");
  return icon;
}

export function priorityMenu(current: Priority, choose: (priority: Priority) => void): Menu {
  // Keep the Obsidian menu on desktop too, so both platforms render the colored flags.
  const menu = new Menu().setUseNativeMenu(false).setNoIcon();
  const selected = isDefaultPriority(current) ? "P4" : current;
  for (const priority of PRIORITIES) {
    if (priority === "none") continue;
    const title = createFragment();
    const row = title.createSpan({ cls: "belki-priority-option" });
    flag(row, priority);
    row.appendText(getPriorityDropdownLabel(priority));
    menu.addItem(item => item.setTitle(title).setChecked(priority === selected).onClick(() => {
      if (priority !== selected) choose(priority);
    }));
  }
  return menu;
}

export function renderPriorityPicker(
  parent: HTMLElement,
  className: string,
  current: Priority,
  change: (priority: Priority) => void,
  beforeOpen?: () => void
) {
  const button = parent.createEl("button", {
    cls: "belki-priority-picker " + className,
    attr: { type: "button", "aria-haspopup": "menu", "aria-expanded": "false" }
  });
  const icon = flag(button, current);
  const caption = button.createSpan({ cls: "belki-priority-caption" });
  const render = () => {
    icon.dataset.priority = current;
    caption.setText(getPriorityDisplayLabel(current));
    button.setAttr("aria-label", getPriorityDropdownLabel(current));
    button.toggleClass("has-priority", !isDefaultPriority(current));
  };
  render();

  const open = () => {
    if (button.getAttribute("aria-expanded") === "true") return;
    beforeOpen?.();
    const menu = priorityMenu(current, priority => {
      current = priority;
      render();
      change(priority);
    });
    button.setAttr("aria-expanded", "true");
    menu.onHide(() => button.setAttr("aria-expanded", "false"));
    const rect = button.getBoundingClientRect();
    menu.showAtPosition({ x: rect.left, y: rect.bottom + 4 }, button.ownerDocument);
  };
  button.addEventListener("click", open);
  button.addEventListener("keydown", event => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    open();
  });
}
