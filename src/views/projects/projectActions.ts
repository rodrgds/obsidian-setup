import { Platform, setIcon } from "obsidian";
import { createBelkiIcon } from "../../ui/components/BelkiIcon";

interface ProjectActionsMenuOptions {
  header: HTMLElement;
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  onMenuCreated: (menu: HTMLElement) => void;
  onRename: () => void;
  onArchive: () => void;
  onDelete: () => void;
}

export function renderProjectActionsMenu(options: ProjectActionsMenuOptions): (() => void) | null {
  const heading = options.header.querySelector("h2")!;
  const wrapper = Platform.isMobile ? heading : options.header.createDiv({ cls: "belki-project-actions-wrap" });
  const button = wrapper.createEl("button", {
    cls: Platform.isMobile ? "belki-project-heading" : "belki-project-actions-button",
    attr: { type: "button", "aria-label": "Project actions", "aria-expanded": String(options.isOpen) }
  });
  if (Platform.isMobile) {
    // Keep the project name visible and make it the touch target.
    const name = heading.firstChild!;
    button.appendChild(name);
    button.setAttribute("aria-label", name.textContent + " · Project actions");
    setIcon(button.createSpan(), "chevron-down");
  } else {
    createBelkiIcon(button, "more");
  }
  options.header.oncontextmenu = event => {
    event.preventDefault();
    event.stopPropagation();
    options.onToggle();
  };

  button.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    options.onToggle();
  });

  if (!options.isOpen) return null;

  // Appended to body so Obsidian panel transforms don't trap it.
  const ownerDocument = options.header.ownerDocument;
  const ownerWindow = ownerDocument.defaultView || window;
  const menu = ownerDocument.body.createDiv({ cls: "belki-project-menu" });
  options.onMenuCreated(menu);
  menu.setCssStyles({ visibility: "hidden" });

  const renameItem = menu.createEl("button", {
    cls: "belki-project-option",
    text: "Rename project",
    attr: { type: "button" }
  });
  renameItem.addEventListener("click", (event) => {
    event.stopPropagation();
    options.onRename();
  });

  const archiveItem = menu.createEl("button", {
    cls: "belki-project-option",
    text: "Archive project",
    attr: { type: "button" }
  });
  archiveItem.addEventListener("click", (event) => {
    event.stopPropagation();
    options.onArchive();
  });

  const deleteItem = menu.createEl("button", {
    cls: "belki-project-option is-destructive",
    text: "Delete project",
    attr: { type: "button" }
  });
  deleteItem.addEventListener("click", (event) => {
    event.stopPropagation();
    options.onDelete();
  });

  const onDocumentClick = (event: MouseEvent): void => {
    const target = event.target;
    if (!(target instanceof ownerWindow.Node)) return;
    if (button.contains(target) || menu.contains(target)) return;
    options.onClose();
  };

  const onDocumentKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    options.onClose();
  };

  ownerDocument.addEventListener("click", onDocumentClick, true);
  ownerDocument.addEventListener("keydown", onDocumentKeyDown, true);

  // Position after browser layout so getBoundingClientRect returns real values.
  ownerWindow.requestAnimationFrame(() => {
    if (!menu.isConnected) return;
    const btnRect = button.getBoundingClientRect();
    const margin = 8;
    const menuW = menu.offsetWidth || 220;
    const menuH = menu.offsetHeight || 120;

    let left = btnRect.left;
    if (left + menuW > ownerWindow.innerWidth - margin) {
      left = btnRect.right - menuW;
    }
    const fitsBelow = btnRect.bottom + menuH + margin <= ownerWindow.innerHeight;
    const fitsAbove = btnRect.top - menuH - margin >= 0;
    if (!fitsBelow && fitsAbove) {
      menu.setCssStyles({
        left: `${Math.max(margin, left)}px`,
        bottom: `${ownerWindow.innerHeight - btnRect.top + 4}px`,
        visibility: ""
      });
      menu.addClass("is-open-up");
    } else {
      menu.setCssStyles({
        left: `${Math.max(margin, left)}px`,
        top: `${btnRect.bottom + 4}px`,
        visibility: ""
      });
      menu.addClass("is-open-down");
    }
  });

  return () => {
    ownerDocument.removeEventListener("click", onDocumentClick, true);
    ownerDocument.removeEventListener("keydown", onDocumentKeyDown, true);
    menu.remove();
  };
}
